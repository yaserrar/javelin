import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'executors-and-completablefuture',
  title: 'Executors and CompletableFuture',
  summary: 'Thread pools, Futures and CompletableFuture: how Java runs tasks concurrently, how to shut pools down properly, and how it all maps to Promises and async/await.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Explain why application code submits tasks to an `ExecutorService` instead of creating threads',
    'Submit `Callable`s, read their `Future`s, and shut a pool down without leaking threads',
    'Compose async work with `supplyAsync`, `thenApply`, `thenCompose`, `thenCombine` and `allOf`',
    'Handle failures with `exceptionally` and `handle`, and know what `join()` throws',
    'Translate Promise and async/await code into `CompletableFuture`, and know where structured concurrency fits',
  ],
  prerequisites: ['java/threads-and-synchronization', 'java/lambdas'],
  sections: [
    {
      id: 'why-not-raw-threads',
      title: 'Why not raw threads',
      blocks: [
        {
          type: 'p',
          text: '`new Thread(...).start()` works for a demo, but not for a server. A platform thread is an operating-system thread: creating one costs time and memory, and nothing stops a burst of requests from creating ten thousand of them. Raw threads also give you no result value, no standard way to report an exception, and no single place to stop them all.',
        },
        {
          type: 'p',
          text: 'An **executor** separates *what* to run (a task) from *how* it runs (which thread, when, how many at once). You hand it tasks; it keeps a **thread pool**, a fixed set of reusable threads, and a queue of tasks waiting for a free thread. The `java.util.concurrent` package has had this since Java 5, and Spring builds its `@Async` and scheduling support on it.',
        },
        {
          type: 'table',
          head: ['Factory', 'What you get', 'Watch out for'],
          rows: [
            ['`Executors.newFixedThreadPool(n)`', '`n` threads, unbounded queue', 'The queue can grow until memory runs out'],
            ['`Executors.newCachedThreadPool()`', 'Creates threads as needed, reuses idle ones', 'No upper limit on threads'],
            ['`Executors.newSingleThreadExecutor()`', 'One thread, tasks run in order', 'One slow task blocks the rest'],
            ['`Executors.newScheduledThreadPool(n)`', 'Delayed and periodic tasks', 'A task that throws stops repeating'],
            ['`Executors.newVirtualThreadPerTaskExecutor()`', 'A new virtual thread per task (Java 21)', 'See [Virtual threads](/java/virtual-threads/)'],
          ],
        },
      ],
    },
    {
      id: 'executor-service-and-future',
      title: 'ExecutorService and Future',
      blocks: [
        {
          type: 'p',
          text: 'You submit a `Runnable` (no result) or a `Callable<T>` (returns a `T` and may throw a checked exception). `submit` returns immediately with a `Future<T>`: a handle to a result that may not exist yet. `future.get()` **blocks** the calling thread until the result is ready.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InvoiceTotals.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class InvoiceTotals {
    record Invoice(String customer, List<Long> lines) {}

    static long total(Invoice invoice) {
        return invoice.lines().stream().mapToLong(Long::longValue).sum();
    }

    public static void main(String[] args) throws InterruptedException, ExecutionException {
        var invoices = List.of(
                new Invoice("Amal", List.of(1200L, 300L)),
                new Invoice("Karim", List.of(450L)),
                new Invoice("Sara", List.of(99L, 1L, 900L)));

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Future<Long>> futures = new ArrayList<>();
            for (Invoice invoice : invoices) {
                futures.add(pool.submit(() -> total(invoice))); // a Callable<Long>
            }
            for (int i = 0; i < invoices.size(); i++) {
                long total = futures.get(i).get(); // blocks until this task is done
                System.out.println(invoices.get(i).customer() + ": " + total + " MAD");
            }
        } // close(): no new tasks, wait for running ones
    }
}`,
          highlight: [21, 24, 27, 30],
          output: `Amal: 1500 MAD
Karim: 450 MAD
Sara: 1000 MAD`,
          caption: 'The tasks may finish in any order; printing in list order keeps the output stable.',
        },
        {
          type: 'list',
          items: [
            '`get()` wraps any exception the task threw in an `ExecutionException`; the original is `getCause()`.',
            '`get(2, TimeUnit.SECONDS)` gives up with a `TimeoutException`. Always use a timeout when the task calls the network.',
            '`cancel(true)` interrupts the task\'s thread. The task only stops if its code reacts to interruption (blocking calls like `sleep` or a socket read do).',
            '`invokeAll(tasks)` submits a list and waits for all of them; `invokeAny` returns the first success.',
          ],
        },
        {
          type: 'p',
          text: 'The weakness of `Future` is that the only way to use the result is to block on `get()`. You can\'t say "when this finishes, do that". That is what `CompletableFuture` adds.',
        },
      ],
    },
    {
      id: 'shutting-down',
      title: 'Shutting down properly',
      blocks: [
        {
          type: 'p',
          text: 'Pool threads are not daemon threads by default: a pool you forget to shut down keeps the JVM alive after `main` returns, and in a server it leaks threads every time the code runs. Since Java 19, `ExecutorService` is `AutoCloseable`: `close()` stops accepting tasks and waits for the submitted ones, so try-with-resources is the simplest correct pattern for a short-lived pool.',
        },
        {
          type: 'p',
          text: 'For a long-lived pool, shut it down when the application stops. The classic two-phase shutdown, from the `ExecutorService` Javadoc, looks like this:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'PoolShutdown.java',
          code: `import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

public class PoolShutdown {
    // A bounded pool: 4 threads, at most 100 waiting tasks,
    // and when full the caller runs the task itself (natural back-pressure).
    static ExecutorService reportPool() {
        return new ThreadPoolExecutor(
                4, 4, 0L, TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<>(100),
                new ThreadPoolExecutor.CallerRunsPolicy());
    }

    static void shutdownAndAwait(ExecutorService pool) {
        pool.shutdown(); // stop accepting new tasks
        try {
            if (!pool.awaitTermination(30, TimeUnit.SECONDS)) {
                pool.shutdownNow(); // interrupt the running tasks
                if (!pool.awaitTermination(30, TimeUnit.SECONDS)) {
                    System.err.println("Pool did not terminate");
                }
            }
        } catch (InterruptedException e) {
            pool.shutdownNow();
            Thread.currentThread().interrupt(); // keep the interrupt status
        }
    }
}`,
          highlight: [10, 11, 12, 13, 17, 20],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Unbounded queues hide overload',
          text: '`newFixedThreadPool` uses an unbounded `LinkedBlockingQueue`. If tasks arrive faster than they finish, the queue grows silently until `OutOfMemoryError`. In production, build a `ThreadPoolExecutor` with a bounded queue and a rejection policy. Spring Boot\'s auto-configured executor has the same trap (8 threads, unbounded queue by default): set `spring.task.execution.pool.queue-capacity` and `max-size`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'In Spring, let the container own the pools',
          text: 'Declare pools as beans (or use the auto-configured `AsyncTaskExecutor`) and Spring shuts them down when the context closes. Creating a pool inside a request handler and never closing it is a classic thread leak. See [Async work and scheduling](/spring/async-and-scheduling/).',
        },
      ],
    },
    {
      id: 'completable-future',
      title: 'Composing work with CompletableFuture',
      blocks: [
        {
          type: 'p',
          text: '`CompletableFuture<T>` (Java 8) is a `Future` you can chain, the closest thing Java has to a Promise. `supplyAsync` starts a task and returns immediately. You then attach **stages** that run when the previous one completes:',
        },
        {
          type: 'list',
          items: [
            '`thenApply(fn)`: transform the value, like `.then(x => x * 2)`.',
            '`thenCompose(fn)`: the function itself returns a `CompletableFuture`; flatten it, like returning a promise from `.then`.',
            '`thenCombine(other, fn)`: wait for two independent futures and combine their values.',
            '`thenAccept(consumer)`: use the value, return nothing.',
            '`join()`: block and get the value (like `get()`, but throws the unchecked `CompletionException`).',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'CheckoutFlow.java',
          code: `import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class CheckoutFlow {
    record User(long id, String name, String city) {}
    record Cart(long userId, long totalCents) {}

    static User loadUser(long id) { return new User(id, "Youssef", "Rabat"); }
    static Cart loadCart(long userId) { return new Cart(userId, 25_000); }
    static long shippingCents(String city) { return city.equals("Casablanca") ? 0 : 3_000; }

    public static void main(String[] args) {
        try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
            CompletableFuture<User> user =
                    CompletableFuture.supplyAsync(() -> loadUser(7), pool);

            // Two calls that depend on the user, running in parallel
            CompletableFuture<Cart> cart =
                    user.thenCompose(u -> CompletableFuture.supplyAsync(() -> loadCart(u.id()), pool));
            CompletableFuture<Long> shipping =
                    user.thenApplyAsync(u -> shippingCents(u.city()), pool);

            CompletableFuture<String> summary = cart
                    .thenCombine(shipping, (c, s) -> c.totalCents() + s)
                    .thenApply(total -> "Total for " + user.join().name() + ": " + total / 100 + " MAD");

            System.out.println(summary.join());
        }
    }
}`,
          highlight: [16, 20, 22, 25, 26],
          output: 'Total for Youssef: 280 MAD',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Always pass an executor',
          text: 'Without the second argument, `supplyAsync` and the `...Async` methods run on `ForkJoinPool.commonPool()`, a small pool (about one thread per core) shared by the whole JVM, including parallel streams. One blocking HTTP call in there can starve unrelated code. Pass your own executor for anything that blocks. The non-async stages (`thenApply`, `thenCompose`, ...) take no executor: they run on whichever thread completes the previous stage, or on the calling thread if it is already complete, so use `thenApplyAsync(fn, pool)` when a stage itself blocks.',
        },
      ],
    },
    {
      id: 'errors',
      title: 'Handling failures',
      blocks: [
        {
          type: 'p',
          text: 'If a stage throws, every stage that depends on it is skipped and the failure travels down the chain, like a rejected promise. Two methods let you recover:',
        },
        {
          type: 'list',
          items: [
            '`exceptionally(ex -> fallback)`: runs only on failure, returns a replacement value. The `.catch` of Java.',
            '`handle((value, ex) -> result)`: runs always; exactly one of `value` and `ex` is non-null. Use it to map both outcomes to one result.',
            '`whenComplete((value, ex) -> ...)`: runs always for side effects (logging), and passes the original outcome on. The `.finally`.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RateFallback.java',
          code: `import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class RateFallback {
    static double fetchRate(String currency) {
        if (currency.equals("EUR")) throw new IllegalStateException("rates API down");
        return 1.0;
    }

    public static void main(String[] args) {
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            double eur = CompletableFuture.supplyAsync(() -> fetchRate("EUR"), pool)
                    .exceptionally(ex -> {
                        System.out.println("Fallback because: " + ex.getCause().getMessage());
                        return 10.9; // last known rate
                    })
                    .join();
            System.out.println("EUR rate: " + eur);

            String status = CompletableFuture.supplyAsync(() -> fetchRate("MAD"), pool)
                    .handle((rate, ex) -> ex == null ? "MAD ok: " + rate : "MAD failed")
                    .join();
            System.out.println(status);

            try {
                CompletableFuture.supplyAsync(() -> fetchRate("EUR"), pool).join();
            } catch (CompletionException e) {
                System.out.println("join() threw " + e.getClass().getSimpleName()
                        + " caused by " + e.getCause().getClass().getSimpleName());
            }
        }
    }
}`,
          highlight: [15, 23, 28, 29],
          output: `Fallback because: rates API down
EUR rate: 10.9
MAD ok: 1.0
join() threw CompletionException caused by IllegalStateException`,
          caption: 'The exception reaches `exceptionally` wrapped in a `CompletionException`, so unwrap with `getCause()` before checking its type.',
        },
        {
          type: 'p',
          text: 'Add a deadline with `orTimeout(2, TimeUnit.SECONDS)` (fail with a `TimeoutException`) or `completeOnTimeout(fallback, 2, TimeUnit.SECONDS)` (use a default value). Both exist since Java 9.',
        },
      ],
    },
    {
      id: 'promises-compared',
      title: 'Promises and async/await, translated',
      blocks: [
        {
          type: 'compare',
          title: 'Fetch three prices in parallel, then add them',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `async function cartTotal(skus: string[]): Promise<number> {
  const prices = await Promise.all(
    skus.map((sku) => fetchPrice(sku)),
  );
  return prices.reduce((a, b) => a + b, 0);
}

const total = await cartTotal(['pen', 'book', 'lamp']);
console.log(\`Total: \${total} MAD\`);`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'CartTotal.java',
            code: `import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class CartTotal {
    static final Map<String, Long> PRICES = Map.of("pen", 15L, "book", 120L, "lamp", 260L);

    static long fetchPrice(String sku) { return PRICES.get(sku); }

    static CompletableFuture<Long> cartTotal(List<String> skus, ExecutorService pool) {
        List<CompletableFuture<Long>> prices = skus.stream()
                .map(sku -> CompletableFuture.supplyAsync(() -> fetchPrice(sku), pool))
                .toList();
        return CompletableFuture.allOf(prices.toArray(CompletableFuture[]::new))
                .thenApply(done -> prices.stream().mapToLong(CompletableFuture::join).sum());
    }

    public static void main(String[] args) {
        try (ExecutorService pool = Executors.newFixedThreadPool(3)) {
            long total = cartTotal(List.of("pen", "book", "lamp"), pool).join();
            System.out.println("Total: " + total + " MAD");
        }
    }
}`,
            output: 'Total: 395 MAD',
          },
          note: '`allOf` returns a `CompletableFuture<Void>`: it only tells you when all are done, so you read the values from the original futures, which no longer block.',
        },
        {
          type: 'table',
          head: ['JavaScript', 'CompletableFuture'],
          rows: [
            ['`Promise.resolve(v)`', '`CompletableFuture.completedFuture(v)`'],
            ['`new Promise(...)` running work', '`supplyAsync(supplier, executor)`'],
            ['`.then(x => y)`', '`thenApply`'],
            ['`.then(x => otherPromise)`', '`thenCompose`'],
            ['`Promise.all([...])`', '`allOf(...)` then `join` each'],
            ['`Promise.race`', '`anyOf(...)` (first to complete, success or failure; there is no built-in `Promise.any`)'],
            ['`.catch(e => v)`', '`exceptionally`'],
            ['`.finally(...)`', '`whenComplete`'],
            ['`await p`', '`p.join()`, but it **blocks** the current thread'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'await suspends, join blocks',
          text: 'In Node, `await` gives the event loop back while you wait. In Java, `join()` and `get()` hold a thread hostage until the result arrives. With platform threads that is why reactive and `CompletableFuture` chains exist. With [virtual threads](/java/virtual-threads/) blocking becomes cheap again, and plain sequential code is often the better choice.',
        },
      ],
    },
    {
      id: 'structured-concurrency',
      title: 'What comes next: structured concurrency',
      blocks: [
        {
          type: 'p',
          text: 'Executors and futures are *unstructured*: a task can outlive the method that started it. If one of two parallel calls fails, nothing cancels the other one, and it keeps running as a leaked thread. **Structured concurrency** ties subtasks to a code block: they all finish (or are cancelled) before the block exits, and a failure in one cancels the others.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          code: `// Java 25 preview API (JEP 505): needs --enable-preview, may still change
Response handle() throws InterruptedException {
    try (var scope = StructuredTaskScope.open()) {
        Subtask<User> user = scope.fork(() -> findUser());
        Subtask<Order> order = scope.fork(() -> fetchOrder());
        scope.join(); // waits for both; if one fails, the other is cancelled
        return new Response(user.get(), order.get());
    }
}`,
          caption: 'The shape of the API in Java 25. Java 21 had an earlier preview with different classes.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Still a preview',
          text: '`StructuredTaskScope` is a **preview API**: first previewed in Java 21 (JEP 453), changed substantially in Java 25 (JEP 505, fifth preview), and still in preview in Java 26 and 27. Don\'t use it in production code on Java 21, but know the idea: interviewers like to hear that you know where Java concurrency is heading.',
        },
      ],
    },
  ],
  takeaways: [
    'Submit tasks to an `ExecutorService` instead of creating threads; prefer bounded pools in production.',
    'Close pools: try-with-resources for short-lived ones, `shutdown` then `awaitTermination` (or let Spring do it) for long-lived ones.',
    '`Future.get()` only blocks; `CompletableFuture` lets you chain with `thenApply`, `thenCompose`, `thenCombine` and `allOf`.',
    'Recover with `exceptionally` or `handle`; failures arrive wrapped in `CompletionException`.',
    'Always pass your own executor to `supplyAsync` for blocking work, never rely on the common pool.',
    'Structured concurrency is the future direction, but it is still a preview API.',
  ],
  interview: [
    {
      q: 'What is the difference between `Future` and `CompletableFuture`?',
      a: 'A `Future` is a handle to a result you can only wait for with a blocking `get()`, cancel, or poll with `isDone()`. `CompletableFuture` also implements `CompletionStage`, so you can attach callbacks that run when the result arrives: transform with `thenApply`, chain another async call with `thenCompose`, combine two with `thenCombine`, and recover with `exceptionally` or `handle`. It can also be completed manually, which makes it useful for adapting callback APIs.',
    },
    {
      q: 'What is the difference between `thenApply` and `thenCompose`?',
      a: '`thenApply` takes a function from `T` to `U` and gives a `CompletableFuture<U>`, like `map`. `thenCompose` takes a function that itself returns a `CompletableFuture<U>` and flattens it, like `flatMap`. If you use `thenApply` with an async call you end up with a `CompletableFuture<CompletableFuture<U>>`. In JavaScript both are just `.then`, because promises flatten automatically.',
    },
    {
      q: 'How do you shut down an `ExecutorService` correctly?',
      a: 'Call `shutdown()` so it stops accepting tasks, then `awaitTermination` with a timeout to let running tasks finish, and if that times out call `shutdownNow()` to interrupt them. If the waiting thread is interrupted, call `shutdownNow()` and restore the interrupt flag. Since Java 19 `ExecutorService` is `AutoCloseable`, so try-with-resources does an orderly shutdown and wait for you. In Spring I declare pools as beans so the context shuts them down.',
    },
    {
      q: 'Why is it risky to call `supplyAsync` without an executor?',
      a: 'It then runs on `ForkJoinPool.commonPool()`, which is sized for CPU work, roughly one thread per core, and is shared by the whole JVM, including parallel streams and other libraries. If those tasks block on I/O, a few slow calls exhaust the pool and unrelated work stalls. For anything that blocks I pass a dedicated, bounded executor, or on Java 21 a virtual-thread executor.',
    },
  ],
  quiz: [
    {
      q: 'What does `future.get()` do when the task has not finished yet?',
      options: [
        'Returns `null`',
        'Throws `IllegalStateException`',
        'Blocks the calling thread until the result is ready',
        'Returns immediately and runs a callback later',
      ],
      answer: 2,
      explain: '`get()` blocks. It is not like `await` in Node, which frees the event loop while waiting. For callbacks you need `CompletableFuture` stages such as `thenApply`.',
    },
    {
      q: '`loadUser(id)` returns `CompletableFuture<User>`. You have a `CompletableFuture<Long> id`. Which call gives a `CompletableFuture<User>`?',
      options: [
        '`id.thenApply(this::loadUser)`',
        '`id.thenCompose(this::loadUser)`',
        '`id.thenAccept(this::loadUser)`',
        '`id.thenCombine(this::loadUser)`',
      ],
      answer: 1,
      explain: '`thenCompose` flattens a function that returns a future. `thenApply` would produce `CompletableFuture<CompletableFuture<User>>`, the most common mistake for developers used to `.then` flattening for free.',
    },
    {
      q: 'A task in `supplyAsync` throws `IllegalStateException`. What does `join()` throw?',
      options: [
        '`IllegalStateException`',
        '`ExecutionException` wrapping it',
        '`CompletionException` wrapping it',
        'Nothing: it returns `null`',
      ],
      answer: 2,
      explain: '`join()` throws the unchecked `CompletionException` with the original as its cause. `ExecutionException` is what `get()` throws, and it is checked.',
    },
    {
      q: 'Your service creates `Executors.newFixedThreadPool(10)` inside a method called on every request and never closes it. What happens?',
      options: [
        'Nothing: the garbage collector stops idle pools',
        'Threads leak on every call until the JVM runs out of threads or memory',
        'Java reuses the same pool automatically',
        'It fails to compile',
      ],
      answer: 1,
      explain: 'A pool\'s worker threads are live threads, so they are GC roots and the pool is never collected while they wait for work. Each call adds up to ten more threads. Create pools once (as Spring beans) and close them on shutdown.',
    },
  ],
  sources: [
    {
      title: 'ExecutorService (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html',
    },
    {
      title: 'CompletableFuture (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html',
    },
    { title: 'JEP 453: Structured Concurrency (Preview, Java 21)', url: 'https://openjdk.org/jeps/453' },
    { title: 'JEP 505: Structured Concurrency (Fifth Preview, Java 25)', url: 'https://openjdk.org/jeps/505' },
    {
      title: 'Spring Boot reference: Task Execution and Scheduling',
      url: 'https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html',
    },
  ],
  related: ['java/threads-and-synchronization', 'java/virtual-threads', 'spring/async-and-scheduling'],
  glossary: [
    {
      term: 'Thread pool',
      definition: 'A set of reusable threads plus a queue of tasks waiting for a free thread, managed by an `ExecutorService`.',
    },
    {
      term: 'CompletableFuture',
      definition: 'A `Future` you can chain and combine with callbacks (`thenApply`, `thenCompose`, `allOf`), Java\'s closest equivalent of a Promise.',
    },
    {
      term: 'Structured concurrency',
      definition: 'A model where concurrent subtasks are scoped to a code block, so they finish or are cancelled together; a preview API (`StructuredTaskScope`) in current Java.',
    },
  ],
};

export default lesson;

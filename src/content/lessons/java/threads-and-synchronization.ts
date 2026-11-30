import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'threads-and-synchronization',
  title: 'Threads and synchronization',
  summary: 'Real shared-memory threads after a career on the event loop: race conditions, locks, volatile, happens-before, deadlock, atomics, and why your Spring singletons must be stateless.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Explain how Java threads differ from the Node.js event loop, and what that changes in everyday code',
    'Reproduce a lost update and fix it with `synchronized`, a `ReentrantLock` or an atomic',
    'Explain visibility, `volatile` and the happens-before rule in plain words',
    'Recognise a deadlock and prevent it with lock ordering or `tryLock`',
    'Keep Spring singleton beans thread-safe by keeping them stateless',
  ],
  prerequisites: ['java/lambdas', 'java/collections'],
  sections: [
    {
      id: 'event-loop-vs-threads',
      title: 'From the event loop to real threads',
      blocks: [
        {
          type: 'p',
          text: 'In Node.js your JavaScript runs on **one thread**. Concurrency comes from the event loop: while a database query is in flight, the loop runs other callbacks. Two pieces of your code never execute *at the same instant*, so `count++` is always safe. The only interleaving happens at `await` points, which you can see in the code.',
        },
        {
          type: 'p',
          text: 'Java is different. A JVM runs many **threads** at once, truly in parallel on several CPU cores, and they all share the same heap. A Spring Boot app on Tomcat handles each HTTP request on its own thread, so two requests can run the same method of the same object at the same moment. Interleaving can happen between *any* two machine instructions, not only at visible points.',
        },
        {
          type: 'compare',
          title: 'The same counter, two concurrency models',
          left: {
            label: 'Node.js',
            lang: 'ts',
            code: `let views = 0;

async function handle() {
  views++; // safe: only one callback runs at a time
  await saveToDb();
  views++; // still safe, but other requests ran during the await
}

await Promise.all([handle(), handle()]);
console.log(views); // always 4`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'compile',
            file: 'TwoThreads.java',
            code: `public class TwoThreads {
    private static int views = 0;

    public static void main(String[] args) throws InterruptedException {
        Runnable handle = () -> {
            views++; // two threads may do this at the same instant
        };
        Thread a = new Thread(handle);
        Thread b = new Thread(handle);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println(views); // usually 2, but not guaranteed
    }
}`,
          },
          note: 'With two increments the race is rare, but it exists: both threads can read 0 and both write 1. Under real load it becomes a bug report. The next sections show why and how to fix it.',
        },
        {
          type: 'table',
          head: ['', 'Node.js', 'Java'],
          rows: [
            ['Threads running your code', 'One (plus worker threads you start explicitly)', 'Many, in parallel'],
            ['Shared mutable state', 'Safe between `await`s', 'Unsafe unless you synchronize'],
            ['Waiting for I/O', 'Non-blocking, callback or `await`', 'Usually blocking: the thread waits'],
            ['Typical server model', 'One loop for all requests', 'One thread per request'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Shared, mutable, concurrent: pick two',
          text: 'A bug needs all three: data that is **shared** between threads, that is **mutable**, and accessed **concurrently**. Remove any one and the problem disappears: confine data to one thread, make it immutable (records, `List.copyOf`), or coordinate access with a lock. See [Immutability](/java/immutability/).',
        },
      ],
    },
    {
      id: 'creating-threads',
      title: 'Creating and joining threads',
      blocks: [
        {
          type: 'p',
          text: 'A `Thread` runs a `Runnable`, a functional interface with one `run()` method, so a lambda works. Call `start()` to run it on a new thread. `join()` makes the caller wait until that thread finishes, a bit like `await`ing a promise.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RegionTotals.java',
          code: `import java.util.List;

public class RegionTotals {
    static long sum(List<Integer> amounts) {
        long total = 0;
        for (int amount : amounts) total += amount;
        return total;
    }

    public static void main(String[] args) throws InterruptedException {
        long[] totals = new long[2];

        Thread casablanca = new Thread(() -> totals[0] = sum(List.of(120, 80, 300)));
        Thread rabat = Thread.ofPlatform().name("rabat").unstarted(
                () -> totals[1] = sum(List.of(50, 75)));

        casablanca.start();
        rabat.start();
        casablanca.join(); // wait, and see everything the thread wrote
        rabat.join();

        System.out.println("Casablanca: " + totals[0] + " MAD");
        System.out.println("Rabat: " + totals[1] + " MAD");
        System.out.println("All regions: " + (totals[0] + totals[1]) + " MAD");
    }
}`,
          highlight: [13, 14, 17, 18, 19, 20],
          output: `Casablanca: 500 MAD
Rabat: 125 MAD
All regions: 625 MAD`,
          caption: 'Each thread writes its own array slot, and `join()` guarantees main sees the values. `Thread.ofPlatform()` is the Java 21 builder API.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '`run()` is not `start()`',
          text: 'Calling `thread.run()` executes the code **on the current thread**, like a normal method call. No new thread is created. It is a classic interview question and a real bug: the code works, just never in parallel.',
        },
        {
          type: 'p',
          text: 'In application code you rarely create threads by hand. You submit tasks to an `ExecutorService` or, since Java 21, use virtual threads. Those are the next two lessons: [Executors and CompletableFuture](/java/executors-and-completablefuture/) and [Virtual threads](/java/virtual-threads/). The rules in this lesson apply to all of them.',
        },
      ],
    },
    {
      id: 'race-conditions',
      title: 'Race conditions and synchronized',
      blocks: [
        {
          type: 'p',
          text: '`count++` looks like one step, but the CPU does three: **read** the value, **add** one, **write** it back. If two threads read 41 at the same time, both write 42, and one increment is lost. This is a **race condition**: the result depends on the timing of threads.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'LostUpdate.java',
          code: `public class LostUpdate {
    private int count = 0;

    void increment() {
        count++; // read, add, write: another thread can run in between
    }

    public static void main(String[] args) throws InterruptedException {
        var counter = new LostUpdate();
        Runnable work = () -> {
            for (int i = 0; i < 100_000; i++) counter.increment();
        };
        Thread a = new Thread(work);
        Thread b = new Thread(work);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println("Expected 200000, got " + counter.count);
    }
}`,
          output: 'Expected 200000, got 131877',
          caption: 'The number changes from run to run and machine to machine. Sometimes it is even right, which is what makes these bugs hard to catch.',
        },
        {
          type: 'p',
          text: 'The fix is **mutual exclusion**: only one thread at a time may run the read-add-write. Every Java object has an **intrinsic lock** (also called a monitor). A `synchronized` method takes the lock of `this` before it runs and releases it when it returns, even if it throws. Other threads that want the same lock wait.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'SafeCounter.java',
          code: `public class SafeCounter {
    private int count = 0;
    private final Object lock = new Object();

    synchronized void increment() { // locks "this"
        count++;
    }

    // The other style: a private lock object that outside code can't take.
    // Pick ONE lock per field: mixing this method with increment() would race,
    // because they lock different objects.
    void incrementWithBlock() {
        synchronized (lock) {
            count++;
        }
    }

    synchronized int get() { // reads need the lock too, for visibility
        return count;
    }

    public static void main(String[] args) throws InterruptedException {
        var counter = new SafeCounter();
        Thread a = new Thread(() -> {
            for (int i = 0; i < 100_000; i++) counter.increment();
        });
        Thread b = new Thread(() -> {
            for (int i = 0; i < 100_000; i++) counter.increment();
        });
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println("Count: " + counter.get());
    }
}`,
          highlight: [5, 13, 18],
          output: 'Count: 200000',
        },
        {
          type: 'list',
          items: [
            '**Same lock, or no protection.** `synchronized` only excludes threads that synchronize on the *same object*. Two different `SafeCounter` instances don\'t block each other, and neither do `increment()` (lock `this`) and `incrementWithBlock()` (lock `lock`) on the same instance.',
            '**Reentrant.** A thread that holds a lock can take it again (a synchronized method can call another one on `this`) without deadlocking itself.',
            '**`static synchronized`** locks the `Class` object, shared by all instances.',
            '**Keep the block short.** Never call a slow API or do I/O while holding a lock: every other thread waits behind you.',
          ],
        },
      ],
    },
    {
      id: 'visibility-and-volatile',
      title: 'Visibility, volatile and happens-before',
      blocks: [
        {
          type: 'p',
          text: 'Races are not only about lost updates. For speed, the JIT compiler and the CPU may keep a value in a register or a core\'s cache, and may reorder instructions. Without synchronization, a thread may **never see** a write made by another thread. A loop waiting for a `boolean` flag can spin forever.',
        },
        {
          type: 'p',
          text: 'A `volatile` field fixes visibility: every read sees the latest write, and the compiler can\'t cache or reorder around it. It is the right tool for a simple flag written by one thread and read by others.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'StopFlag.java',
          code: `public class StopFlag {
    private static volatile boolean running = true; // remove volatile and the worker may never stop

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            long polls = 0;
            while (running) {
                polls++; // pretend to poll a queue
            }
            System.out.println("Worker saw the flag and stopped");
        });
        worker.start();
        Thread.sleep(50);
        running = false;
        worker.join();
        System.out.println("Main: worker finished");
    }
}`,
          highlight: [2, 7, 14],
          output: `Worker saw the flag and stopped
Main: worker finished`,
        },
        {
          type: 'p',
          text: 'The Java Memory Model states these guarantees with one relation, **happens-before**: if action A happens-before action B, then B sees everything A did. In plain words, you get visibility in these cases:',
        },
        {
          type: 'list',
          items: [
            '**Locks:** everything a thread did before releasing a lock is visible to the next thread that takes the *same* lock.',
            '**volatile:** a write to a volatile field is visible to every later read of that field, and so is everything the writer did before it.',
            '**start and join:** a new thread sees what its starter did before `start()`; after `join()` returns, you see everything the finished thread did.',
            '**Concurrency utilities:** putting an object into a `ConcurrentHashMap` or a `BlockingQueue`, or submitting a task to an executor, happens-before the other thread gets it out.',
            '**Final fields:** once a constructor finishes, other threads see the correct values of the object\'s `final` fields. This is one reason immutable objects are thread-safe.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'volatile is not atomic',
          text: '`volatile int count; count++;` is still a lost update: each thread sees the latest value, but read-add-write is still three steps. Use `volatile` for flags and published references; use a lock or an `AtomicInteger` for compound actions.',
        },
      ],
    },
    {
      id: 'locks-and-deadlock',
      title: 'Deadlock and ReentrantLock',
      blocks: [
        {
          type: 'p',
          text: 'A **deadlock** happens when two threads each hold a lock and wait for the other\'s. Neither can continue, forever. The classic case is a money transfer that locks the source account, then the target. If Amal sends to Karim while Karim sends to Amal, each thread holds one account and waits for the other.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'DeadlockProne.java',
          code: `public class DeadlockProne {
    static class Account {
        long balance;
        Account(long balance) { this.balance = balance; }
    }

    // Thread 1: transfer(amal, karim)  locks amal, waits for karim
    // Thread 2: transfer(karim, amal)  locks karim, waits for amal
    static void transfer(Account from, Account to, long amount) {
        synchronized (from) {
            synchronized (to) {
                from.balance -= amount;
                to.balance += amount;
            }
        }
    }
}`,
          highlight: [10, 11],
        },
        {
          type: 'p',
          text: 'The standard fix is a **global lock order**: always lock the account with the smaller id first. Then no cycle of waiting threads can form.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'OrderedTransfers.java',
          code: `public class OrderedTransfers {
    static class Account {
        final long id;
        long balance;
        Account(long id, long balance) { this.id = id; this.balance = balance; }
    }

    static void transfer(Account from, Account to, long amount) {
        Account first = from.id < to.id ? from : to; // smaller id first, always
        Account second = first == from ? to : from;
        synchronized (first) {
            synchronized (second) {
                from.balance -= amount;
                to.balance += amount;
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        var amal = new Account(1, 1_000);
        var karim = new Account(2, 1_000);

        Thread t1 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(amal, karim, 1); });
        Thread t2 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(karim, amal, 1); });
        t1.start();
        t2.start();
        t1.join();
        t2.join();

        System.out.println("Amal: " + amal.balance);
        System.out.println("Karim: " + karim.balance);
    }
}`,
          highlight: [9, 10, 11, 12],
          output: `Amal: 1000
Karim: 1000`,
          caption: 'Opposite transfers in two threads, and the program always finishes with the money conserved.',
        },
        {
          type: 'p',
          text: '`java.util.concurrent.locks.ReentrantLock` does what `synchronized` does, with extras: `tryLock` with a timeout (give up instead of waiting forever), interruptible waiting, optional fairness, and several `Condition`s. The price is that you must unlock yourself, always in a `finally`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'SeatBooking.java',
          code: `import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;

public class SeatBooking {
    private final ReentrantLock lock = new ReentrantLock();
    private final Set<String> booked = new HashSet<>();

    public boolean book(String seat) throws InterruptedException {
        if (!lock.tryLock(200, TimeUnit.MILLISECONDS)) {
            return false; // busy: let the caller retry instead of hanging
        }
        try {
            return booked.add(seat);
        } finally {
            lock.unlock(); // always, even if the body throws
        }
    }
}`,
          highlight: [11, 14, 16, 17],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Which one to choose',
          text: 'Use `synchronized` by default: shorter, and impossible to forget the unlock. Reach for `ReentrantLock` when you need `tryLock`, timeouts or interruption, and for `ReentrantReadWriteLock` when many readers share data that is rarely written. In Java 21, `synchronized` also matters for virtual threads; see [pinning](/java/virtual-threads/#pinning).',
        },
      ],
    },
    {
      id: 'atomics-and-concurrent-collections',
      title: 'Atomics and concurrent collections',
      blocks: [
        {
          type: 'p',
          text: 'For a single counter or reference, locks are heavy. `java.util.concurrent.atomic` offers lock-free classes built on the CPU\'s compare-and-swap instruction: `AtomicInteger`, `AtomicLong`, `AtomicReference`. Their methods (`incrementAndGet`, `updateAndGet`, `compareAndSet`) are atomic.',
        },
        {
          type: 'p',
          text: '`LongAdder` is a counter optimised for many threads writing at once: it spreads updates over several cells and adds them up when you call `sum()`. Use it for metrics that are written often and read rarely. For a map shared between threads, use `ConcurrentHashMap` and its atomic methods `merge`, `compute` and `computeIfAbsent`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'PageViews.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.LongAdder;

public class PageViews {
    public static void main(String[] args) throws InterruptedException {
        var finishedVisitors = new AtomicInteger();
        var totalViews = new LongAdder();
        var viewsByPage = new ConcurrentHashMap<String, Integer>();
        List<String> pages = List.of("/tasks", "/projects", "/tasks", "/login");

        Runnable visitor = () -> {
            for (int i = 0; i < 1_000; i++) {
                for (String page : pages) {
                    totalViews.increment();
                    viewsByPage.merge(page, 1, Integer::sum); // atomic read-modify-write
                }
            }
            finishedVisitors.incrementAndGet();
        };

        var threads = new ArrayList<Thread>();
        for (int i = 0; i < 4; i++) threads.add(new Thread(visitor));
        for (Thread t : threads) t.start();
        for (Thread t : threads) t.join();

        System.out.println("Visitors: " + finishedVisitors.get());
        System.out.println("Total views: " + totalViews.sum());
        System.out.println(new TreeMap<>(viewsByPage)); // sorted, for a stable print
    }
}`,
          highlight: [10, 11, 12, 18, 19, 22],
          output: `Visitors: 4
Total views: 16000
{/login=4000, /projects=4000, /tasks=8000}`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Check-then-act is still a race',
          text: '`if (!map.containsKey(k)) map.put(k, v);` is two calls, so another thread can insert between them, even on a `ConcurrentHashMap`. Each method is thread-safe; the *combination* is not. Use `putIfAbsent`, `computeIfAbsent` or `merge`, which do the whole thing atomically.',
        },
        {
          type: 'table',
          head: ['Need', 'Use', 'Avoid'],
          rows: [
            ['Shared map', '`ConcurrentHashMap`', '`HashMap` (corrupts under concurrent writes), `Hashtable` (one global lock)'],
            ['Counter', '`AtomicLong`, `LongAdder` under heavy writes', '`volatile long` with `++`'],
            ['Producer/consumer queue', '`ArrayBlockingQueue`, `LinkedBlockingQueue`', '`ArrayList` with `wait`/`notify`'],
            ['List read often, written rarely', '`CopyOnWriteArrayList`', '`Collections.synchronizedList` when you iterate a lot'],
          ],
        },
      ],
    },
    {
      id: 'spring-singletons',
      title: 'Thread safety of Spring singleton beans',
      blocks: [
        {
          type: 'p',
          text: 'By default a Spring bean is a **singleton**: one instance shared by every request thread. Spring does nothing to make it thread-safe. That is fine, because a well-designed service holds only **dependencies** (other beans, injected through the constructor into `final` fields) and keeps request data in local variables and parameters, which live on each thread\'s own stack.',
        },
        {
          type: 'compare',
          title: 'Request data in a field: annoying in Nest, a real bug in Spring',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class InvoiceService {
  private currentCustomer?: string; // shared by all requests

  async export(customer: string) {
    this.currentCustomer = customer;
    await this.pdf.render(); // other requests run here...
    return this.currentCustomer; // ...and may have changed it
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'InvoiceNumbers.java',
            code: `package com.example.taskflow;

import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;

@Service
public class InvoiceNumbers {
    // Shared on purpose, and thread-safe: an atomic
    private final AtomicLong next = new AtomicLong(1000);

    // Request data stays in parameters and locals
    public String nextNumber(String customerCode) {
        long number = next.incrementAndGet();
        return customerCode + "-" + number;
    }
}`,
          },
          note: 'In Node the field is only overwritten at an `await`. In Spring two threads write it at the same time, so customer A can receive customer B\'s invoice. Keep beans stateless; if state must be shared, make it a thread-safe type.',
        },
        {
          type: 'list',
          items: [
            '**Safe:** `final` fields holding other beans, configuration values, immutable objects, thread-safe clients (`RestClient`, `JdbcTemplate`, a `DataSource`).',
            '**Unsafe:** mutable fields like a `HashMap` cache, a `SimpleDateFormat`, a `StringBuilder` or "the current user" stored on the bean.',
            '**Per-request state:** pass it as parameters. For cross-cutting data (the current user, a trace id), Spring uses `ThreadLocal`-based holders such as `SecurityContextHolder`; don\'t invent your own fields.',
          ],
        },
        {
          type: 'p',
          text: 'Bean scopes (`prototype`, `request`) are covered in [Beans, scopes and lifecycle](/spring/beans-and-scopes/). In practice, a stateless singleton is almost always the right design.',
        },
      ],
    },
  ],
  takeaways: [
    'Java threads run in parallel and share the heap: any unsynchronized read-modify-write on shared data is a race.',
    '`synchronized` gives mutual exclusion **and** visibility, but only between threads that use the same lock.',
    '`volatile` gives visibility, not atomicity: right for flags, wrong for counters.',
    'Happens-before in plain words: lock release then acquire, volatile write then read, `start`, `join`, and handing data through concurrent collections.',
    'Prevent deadlocks with a fixed lock order or `tryLock` with a timeout; prefer atomics and `ConcurrentHashMap.merge` over hand-written locking.',
    'Spring singletons are shared by all request threads: keep them stateless, with only `final` dependencies.',
  ],
  interview: [
    {
      q: 'What is the difference between `synchronized` and `volatile`?',
      a: '`synchronized` gives mutual exclusion: only one thread at a time runs the block for a given lock, and it also makes the changes visible to the next thread that takes the lock. `volatile` only gives visibility and ordering for one field: every read sees the latest write, but compound actions like `count++` are still not atomic. I use `volatile` for a stop flag or a published immutable reference, and a lock or an atomic class when I need read-modify-write.',
    },
    {
      q: 'Are Spring beans thread-safe?',
      a: 'Not by themselves. A singleton bean is one instance shared by every request thread, and Spring adds no synchronization. They are safe in practice because we design them stateless: only `final` injected dependencies, with request data in parameters and local variables. If a bean must hold shared state, I use a thread-safe type like `ConcurrentHashMap` or `AtomicLong`, or move that state to a cache or the database.',
    },
    {
      q: 'How does a deadlock happen, and how do you avoid it?',
      a: 'Two or more threads each hold a lock and wait for a lock another one holds, so the wait forms a cycle and nobody progresses. The classic example is transferring between two accounts in opposite directions with nested locks. I avoid it by always acquiring locks in a global order (for example by id), by holding locks as briefly as possible and never calling out to unknown code while holding one, or by using `ReentrantLock.tryLock` with a timeout. A thread dump (`jcmd <pid> Thread.print`) shows deadlocked threads.',
      code: {
        lang: 'java',
        verify: 'compile',
        code: `public class LockOrder {
    record Account(long id) {}

    static void withBoth(Account a, Account b, Runnable action) {
        Account first = a.id() < b.id() ? a : b;
        Account second = first == a ? b : a;
        synchronized (first) {
            synchronized (second) {
                action.run();
            }
        }
    }
}`,
      },
    },
    {
      q: 'Why use `ConcurrentHashMap` rather than `Collections.synchronizedMap` or `Hashtable`?',
      a: '`Hashtable` and `synchronizedMap` use one lock for the whole map, so every read and write is serialized. `ConcurrentHashMap` lets reads proceed without locking and locks only small parts of the table on writes, so it scales with many threads. It also offers atomic compound operations like `merge`, `compute` and `computeIfAbsent`, and its iterators never throw `ConcurrentModificationException`. It rejects `null` keys and values, so `get` returning `null` always means "absent".',
    },
  ],
  quiz: [
    {
      q: 'Two threads each call `count++` 100,000 times on a shared `int` without synchronization. What can the final value be?',
      options: [
        'Always 200,000, because `++` is a single operation',
        'Any value up to 200,000, often less',
        'Always 100,000',
        'The program throws a `ConcurrentModificationException`',
      ],
      answer: 1,
      explain: '`count++` is read, add, write. When two threads interleave, increments are lost, so the result varies and is often below 200,000. `ConcurrentModificationException` is about modifying a collection during iteration, not about fields.',
    },
    {
      q: 'Which change makes a shared counter `count++` safe across threads?',
      options: [
        'Declare the field `volatile`',
        'Declare the field `final`',
        'Replace it with an `AtomicInteger` and call `incrementAndGet()`',
        'Make the method `static`',
      ],
      answer: 2,
      explain: '`AtomicInteger.incrementAndGet()` performs the read-modify-write atomically. `volatile` is the tempting answer, but it only guarantees visibility: two threads can still read the same value and both write the same result.',
    },
    {
      q: 'Thread T writes a field (not volatile) and then finishes. Main calls `t.join()` and then reads the field. What does main see?',
      options: [
        'The value T wrote, because `join()` creates a happens-before edge',
        'Possibly a stale value, because the field isn\'t volatile',
        'Always the default value `0`',
        'It depends on the number of CPU cores',
      ],
      answer: 0,
      explain: 'Everything a thread does happens-before another thread returns from `join()` on it. That is why the `RegionTotals` example can safely read the array after joining. Without the `join()`, the stale-value answer would be correct.',
    },
    {
      q: 'A Spring `@Service` (default scope) stores the current customer in a mutable field during a request. What happens under load?',
      options: [
        'Nothing: Spring creates one instance per request',
        'Nothing: Spring synchronizes bean methods automatically',
        'Requests can overwrite each other\'s customer, because one instance is shared by all request threads',
        'Spring refuses to start because beans must be immutable',
      ],
      answer: 2,
      explain: 'The default scope is singleton: one instance for the whole application, used by every request thread at once, with no automatic synchronization. A per-request instance only exists if you declare `request` scope.',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, Chapter 17: Threads and Locks (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html',
    },
    {
      title: 'The Java Tutorials: Concurrency',
      url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/',
    },
    {
      title: 'ConcurrentHashMap (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html',
    },
    {
      title: 'LongAdder (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/LongAdder.html',
    },
  ],
  related: ['java/executors-and-completablefuture', 'java/virtual-threads', 'java/immutability', 'spring/beans-and-scopes'],
  glossary: [
    {
      term: 'Race condition',
      definition: 'A bug where the result depends on the timing of threads, such as two threads losing an update to a shared counter.',
    },
    {
      term: 'Intrinsic lock',
      definition: 'The lock (monitor) every Java object has, taken by `synchronized` methods and blocks.',
    },
    {
      term: 'Happens-before',
      definition: 'The Java Memory Model rule that guarantees one action\'s effects are visible to another, for example a lock release before the next acquire of the same lock.',
    },
    {
      term: 'Deadlock',
      definition: 'Two or more threads waiting forever for locks held by each other.',
    },
  ],
};

export default lesson;

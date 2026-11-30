import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'virtual-threads',
  title: 'Virtual threads',
  summary: 'Java 21\'s lightweight threads: millions of cheap threads for blocking I/O, how they differ from platform threads, pinning, one property in Spring Boot, and why they compete with reactive programming.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Explain the difference between a platform thread and a virtual thread (mounting, carriers, the scheduler)',
    'Create virtual threads with `Thread.ofVirtual()` and `Executors.newVirtualThreadPerTaskExecutor()`',
    'Say when virtual threads help (blocking I/O) and when they don\'t (CPU-bound work)',
    'Explain pinning in Java 21 and what JEP 491 changed in Java 24',
    'Enable virtual threads in Spring Boot and compare the model with reactive programming',
  ],
  prerequisites: ['java/threads-and-synchronization', 'java/executors-and-completablefuture'],
  sections: [
    {
      id: 'the-problem',
      title: 'The problem: one thread per request',
      blocks: [
        {
          type: 'p',
          text: 'A classic Spring MVC app handles each request on its own thread, and most of that thread\'s life is spent **waiting**: for the database, for another API, for a file. Writing blocking code is easy to read and debug. The limit is the number of threads: a platform thread is an OS thread with a large stack reserved, so a server tops out at a few hundred or a few thousand. Tomcat\'s default pool is 200 threads. Under load, requests queue while threads sit idle waiting on I/O.',
        },
        {
          type: 'p',
          text: 'Node avoided this with the event loop and non-blocking I/O, at the price of `async`/`await` everywhere. Java\'s earlier answer was **reactive programming** (Project Reactor, Spring WebFlux): the same non-blocking idea, written as `Mono` and `Flux` pipelines. It scales, but it is harder to read, to debug and to profile. **Virtual threads** (final in Java 21, [JEP 444](https://openjdk.org/jeps/444)) take a third path: keep the simple blocking code and make threads cheap enough that you can have one per task, even a million of them.',
        },
        {
          type: 'compare',
          title: 'Same intent: call another service and return the result',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Get('projects/:id/report')
async report(@Param('id') id: string): Promise<Report> {
  // await gives the event loop back while waiting
  const res = await fetch(\`http://reports.internal/reports/\${id}\`);
  return res.json();
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'ProjectReportController.java',
            code: `package com.example.taskflow;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;

@RestController
class ProjectReportController {
    record Report(long projectId, int openTasks) {}

    private final RestClient client;

    ProjectReportController(RestClient.Builder builder) {
        this.client = builder.baseUrl("http://reports.internal").build();
    }

    @GetMapping("/projects/{id}/report")
    Report report(@PathVariable long id) {
        // Blocks this thread until the response arrives.
        // On a virtual thread, blocking is cheap: the carrier is released.
        return client.get().uri("/reports/{id}", id).retrieve().body(Report.class);
    }
}`,
          },
          note: 'No `async`, no `Mono`. With virtual threads enabled, this plain blocking code scales like the Node version, because the waiting thread costs almost nothing.',
        },
      ],
    },
    {
      id: 'platform-vs-virtual',
      title: 'Platform threads and virtual threads',
      blocks: [
        {
          type: 'p',
          text: 'A **platform thread** is a thin wrapper around an OS thread, for its whole life. A **virtual thread** is a Java object managed by the JDK. To run, it is **mounted** on a platform thread, called its **carrier**. When it blocks on I/O, a lock or `sleep`, the JDK **unmounts** it: its stack is copied to the heap and the carrier is free to run another virtual thread. When the I/O completes, the virtual thread is scheduled again, maybe on a different carrier.',
        },
        {
          type: 'table',
          head: ['', 'Platform thread', 'Virtual thread'],
          rows: [
            ['Backed by', 'One OS thread, for its whole life', 'Borrows a carrier only while running'],
            ['Cost', 'Expensive: big reserved stack, OS scheduling', 'Cheap: a small heap object whose stack grows as needed'],
            ['How many', 'Thousands', 'Millions'],
            ['Scheduled by', 'The OS', 'The JDK (a `ForkJoinPool`, about one carrier per core)'],
            ['Pool them?', 'Yes, they are costly to create', 'Never: create one per task'],
            ['Daemon', 'Configurable', 'Always daemon'],
            ['Good for', 'CPU-bound work, long-lived background threads', 'Many concurrent tasks that mostly wait'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Scale, not speed',
          text: 'Virtual threads don\'t run code any faster. They let you have far more threads *waiting* at the same time, which raises throughput when the bottleneck is waiting on I/O. The JEP says it directly: they exist to provide scale (higher throughput), not speed (lower latency).',
        },
      ],
    },
    {
      id: 'creating-virtual-threads',
      title: 'Creating virtual threads',
      blocks: [
        {
          type: 'p',
          text: 'A virtual thread is still a `java.lang.Thread`, so existing APIs work. You create one with the Java 21 builder `Thread.ofVirtual()`, with the shortcut `Thread.startVirtualThread(runnable)`, or, most often, with an executor that starts a new virtual thread for every task.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'VirtualBasics.java',
          code: `public class VirtualBasics {
    public static void main(String[] args) throws InterruptedException {
        Thread mailer = Thread.ofVirtual()
                .name("mailer")
                .start(() -> System.out.println("Sending the welcome email to Sara"));
        mailer.join();

        System.out.println("Virtual: " + mailer.isVirtual());
        System.out.println("Daemon: " + mailer.isDaemon());

        Thread platform = Thread.ofPlatform().start(() -> {});
        platform.join();
        System.out.println("Platform is virtual: " + platform.isVirtual());
    }
}`,
          highlight: [3, 4, 5, 8, 11],
          output: `Sending the welcome email to Sara
Virtual: true
Daemon: true
Platform is virtual: false`,
        },
        {
          type: 'p',
          text: 'Ten thousand tasks that each wait 100 ms would need ten thousand platform threads, or take a long time on a pool of 200. With one virtual thread per task they all wait at the same time, and the whole run takes a fraction of a second (the 100 ms wait plus the cost of creating and scheduling ten thousand threads).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'TenThousandWaits.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class TenThousandWaits {
    static int callSlowService(int taskId) throws InterruptedException {
        Thread.sleep(100); // stands in for a 100 ms HTTP or JDBC call
        return taskId;
    }

    public static void main(String[] args) throws InterruptedException, ExecutionException {
        List<Future<Integer>> results = new ArrayList<>();

        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) {
                int taskId = i;
                results.add(executor.submit(() -> callSlowService(taskId)));
            }
        } // close() waits for all 10,000 tasks

        long sum = 0;
        for (Future<Integer> result : results) sum += result.get();
        System.out.println("Tasks: " + results.size());
        System.out.println("Sum of ids: " + sum);
    }
}`,
          highlight: [16, 19, 21],
          output: `Tasks: 10000
Sum of ids: 49995000`,
          caption: 'The same code with `Executors.newFixedThreadPool(200)` takes about 5 seconds: 50 rounds of 100 ms.',
        },
      ],
    },
    {
      id: 'when-they-help',
      title: 'When they help, and when they don\'t',
      blocks: [
        {
          type: 'list',
          items: [
            '**They help** when you have many concurrent tasks that spend most of their time blocked: HTTP calls, JDBC queries, message brokers, file access. That describes most web backends.',
            '**They don\'t help** CPU-bound work (image resizing, big calculations). The number of carriers is about the number of cores, so more threads only add switching. Use a fixed pool sized to the cores, or parallel streams.',
            '**Don\'t pool them.** A pool exists to reuse expensive threads; virtual threads are cheap. A fixed pool of virtual threads also brings back the limit you wanted to remove.',
            '**Limit resources, not threads.** If a partner API allows 20 concurrent calls, guard the call with a `Semaphore(20)` instead of using a pool of 20 threads.',
            '**Careful with `ThreadLocal`.** It works, but with a million threads, a cache stored per thread (a parser, a buffer) is created a million times. Java 25 has **scoped values** (JEP 506) as a lighter alternative for passing context.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'PartnerApiGate.java',
          code: `import java.util.concurrent.Semaphore;
import java.util.function.Supplier;

public class PartnerApiGate {
    // The payment partner accepts at most 20 calls in flight.
    private final Semaphore permits = new Semaphore(20);

    public <T> T call(Supplier<T> request) throws InterruptedException {
        permits.acquire(); // a virtual thread waiting here costs almost nothing
        try {
            return request.get();
        } finally {
            permits.release();
        }
    }
}`,
          highlight: [6, 9, 13],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The bottleneck moves',
          text: 'Switching to virtual threads can let 5,000 requests reach the database at once, where a pool of 200 threads used to protect it. The connection pool (HikariCP, 10 connections by default) becomes the queue. That is usually fine, but size it deliberately and watch it in your metrics.',
        },
      ],
    },
    {
      id: 'pinning',
      title: 'Pinning',
      blocks: [
        {
          type: 'p',
          text: 'Sometimes a virtual thread can\'t unmount when it blocks: it is **pinned** to its carrier, and the OS thread underneath is blocked too. In **Java 21** this happens in two cases: while it runs code inside a `synchronized` block or method, and while it runs a native method. Pinning doesn\'t make code wrong, but if many virtual threads block while pinned, all carriers are taken and everything stalls.',
        },
        {
          type: 'p',
          text: 'The advice for Java 21 is therefore: don\'t do long blocking I/O inside `synchronized`; for hot paths that must lock around I/O, use a `ReentrantLock`, which never pins.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TokenCache.java',
          code: `import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

public class TokenCache {
    private final ReentrantLock lock = new ReentrantLock();
    private final Supplier<String> fetchToken; // an HTTP call to the auth server
    private String token;

    public TokenCache(Supplier<String> fetchToken) {
        this.fetchToken = fetchToken;
    }

    // Java 21: a synchronized method here would pin the virtual thread during the HTTP call
    public String get() {
        lock.lock();
        try {
            if (token == null) {
                token = fetchToken.get();
            }
            return token;
        } finally {
            lock.unlock();
        }
    }
}`,
          highlight: [5, 15, 18, 22],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Fixed in Java 24',
          text: '[JEP 491](https://openjdk.org/jeps/491) (Java 24) changed how the JVM implements `synchronized`, so virtual threads can now unmount inside it. Java 25, the current LTS, has the fix; Java 21 does not. Pinning still happens around native code. On Java 21 you can find pinning with the JFR event `jdk.VirtualThreadPinned` or `-Djdk.tracePinnedThreads=full` (that property was removed in 24).',
        },
      ],
    },
    {
      id: 'spring-boot',
      title: 'Virtual threads in Spring Boot',
      blocks: [
        {
          type: 'p',
          text: 'Spring Boot switches the whole app over with one property (Java 21 or later):',
        },
        {
          type: 'code',
          lang: 'properties',
          file: 'application.properties',
          code: `spring.threads.virtual.enabled=true

# Virtual threads are daemon threads: keep the JVM alive if nothing else does
# (for example an app that only runs @Scheduled jobs)
spring.main.keep-alive=true`,
        },
        {
          type: 'list',
          items: [
            'Tomcat and Jetty handle every request on a new virtual thread, so your controllers, services and repositories run on virtual threads.',
            'The auto-configured `AsyncTaskExecutor` used by `@Async` becomes a `SimpleAsyncTaskExecutor` on virtual threads, and the scheduler becomes a `SimpleAsyncTaskScheduler`. The `spring.task.*.pool` properties no longer apply.',
            'Your code doesn\'t change: keep writing blocking `RestClient` and JPA calls.',
          ],
        },
        {
          type: 'table',
          head: ['', 'Virtual threads + Spring MVC', 'Reactive (WebFlux)'],
          rows: [
            ['Code style', 'Plain, sequential, blocking', '`Mono`/`Flux` pipelines'],
            ['Stack traces, debugger', 'Normal', 'Hard to follow'],
            ['Libraries', 'Any blocking library (JDBC, JPA)', 'Must be non-blocking end to end (R2DBC, WebClient)'],
            ['Back-pressure, streaming', 'Limited', 'Built in'],
            ['Learning curve', 'None beyond threads', 'Steep'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'What to say in an interview',
          text: 'Virtual threads give most of the scalability of reactive code while keeping the thread-per-request model, so for a typical CRUD or integration API on Java 21+ they are the simpler choice. Reactive still makes sense for streaming, back-pressure, or a codebase already built on it.',
        },
      ],
    },
  ],
  takeaways: [
    'Virtual threads (final in Java 21, JEP 444) are cheap JDK-managed threads mounted on a few carrier platform threads.',
    'Blocking a virtual thread unmounts it and frees the carrier, so blocking I/O code scales without `async` or reactive pipelines.',
    'They raise throughput for I/O-bound work, not speed for CPU-bound work; never pool them, limit scarce resources with a `Semaphore`.',
    'In Java 21, `synchronized` and native code pin a virtual thread; JEP 491 removed the `synchronized` case in Java 24.',
    'Spring Boot: `spring.threads.virtual.enabled=true` moves request handling, `@Async` and scheduling to virtual threads.',
  ],
  interview: [
    {
      q: 'What are virtual threads, and how do they differ from platform threads?',
      a: 'A platform thread wraps one OS thread for its whole life, so it is expensive and limited to thousands. A virtual thread is a lightweight thread managed by the JDK: it runs mounted on a carrier platform thread, and when it blocks on I/O the JDK unmounts it, stores its stack on the heap and reuses the carrier for another virtual thread. That lets you have millions of them and keep the simple thread-per-request style. They became final in Java 21 with JEP 444.',
    },
    {
      q: 'When would you not use virtual threads?',
      a: 'For CPU-bound work, because there are only about as many carriers as cores, so more threads don\'t add compute. Also when code on Java 21 does long blocking operations inside `synchronized` on hot paths, since that pins the carrier; there I would switch to `ReentrantLock` or move to Java 24+, where JEP 491 fixed it. And I would not pool them or rely on `ThreadLocal` caches, because they are meant to be created per task.',
    },
    {
      q: 'What is pinning?',
      a: 'A virtual thread is pinned when it can\'t unmount from its carrier while blocking, so the underlying OS thread is blocked too. In Java 21 that happens inside `synchronized` code and during native calls. A few short pins are harmless, but many long pinned blocks can exhaust the carriers and stall the app. JFR\'s `jdk.VirtualThreadPinned` event finds them, and since Java 24 `synchronized` no longer pins.',
    },
    {
      q: 'Do virtual threads make reactive programming obsolete?',
      a: 'Mostly for the use case that motivated reactive in typical services: handling many concurrent requests that wait on I/O. Virtual threads give similar throughput with ordinary blocking code, normal stack traces and the whole JDBC/JPA ecosystem. Reactive still has strengths in streaming data and back-pressure, and in systems that are non-blocking end to end. For a new Spring MVC API on Java 21, I would start with virtual threads.',
    },
  ],
  quiz: [
    {
      q: 'You enable virtual threads for a service that resizes images all day (pure CPU work). What happens to throughput?',
      options: [
        'It multiplies, because you can have millions of threads',
        'Roughly nothing changes, because the work is limited by the CPU cores',
        'The app fails to start',
        'Each image is resized faster',
      ],
      answer: 1,
      explain: 'Virtual threads help when threads spend their time waiting. CPU-bound work is limited by the number of cores, and the carriers are about one per core. "Millions of threads" only helps if they are mostly blocked.',
    },
    {
      q: 'What is the recommended way to run 10,000 blocking tasks on virtual threads?',
      options: [
        '`Executors.newFixedThreadPool(10_000)`',
        'A pool of 200 virtual threads, reused',
        '`Executors.newVirtualThreadPerTaskExecutor()`, one new virtual thread per task',
        '`ForkJoinPool.commonPool()`',
      ],
      answer: 2,
      explain: 'Virtual threads are cheap, so you create one per task and never pool them. Pooling them brings back the limit that virtual threads remove; if a downstream resource needs a limit, use a `Semaphore`.',
    },
    {
      q: 'On Java 21, a virtual thread makes a slow HTTP call inside a `synchronized` method. What happens?',
      options: [
        'The virtual thread unmounts as usual',
        'The virtual thread is pinned: its carrier OS thread is blocked for the whole call',
        'The JVM throws `IllegalMonitorStateException`',
        'The lock is released during the call',
      ],
      answer: 1,
      explain: 'In Java 21 `synchronized` pins the virtual thread to its carrier, so blocking inside it blocks the OS thread too. JEP 491 removed this limitation in Java 24; on 21, use `ReentrantLock` for such code.',
    },
    {
      q: 'Which property enables virtual threads in Spring Boot?',
      options: [
        '`server.tomcat.threads.virtual=true`',
        '`spring.threads.virtual.enabled=true`',
        '`spring.virtual-threads=on`',
        '`java.threads.virtual=true`',
      ],
      answer: 1,
      explain: '`spring.threads.virtual.enabled` (default `false`) switches the embedded web server, the `@Async` executor and the task scheduler to virtual threads, on Java 21 or later.',
    },
  ],
  sources: [
    { title: 'JEP 444: Virtual Threads (Java 21)', url: 'https://openjdk.org/jeps/444' },
    { title: 'JEP 491: Synchronize Virtual Threads without Pinning (Java 24)', url: 'https://openjdk.org/jeps/491' },
    {
      title: 'Virtual Threads (Java SE 21 Core Libraries guide)',
      url: 'https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html',
    },
    {
      title: 'Spring Boot reference: Task Execution and Scheduling',
      url: 'https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html',
    },
    {
      title: 'Spring Boot 3.2 Release Notes: Support for Virtual Threads',
      url: 'https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.2-Release-Notes',
    },
  ],
  related: ['java/executors-and-completablefuture', 'java/threads-and-synchronization', 'spring/async-and-scheduling', 'spring/http-clients'],
  glossary: [
    {
      term: 'Virtual thread',
      definition: 'A lightweight thread managed by the JDK (Java 21) that releases its carrier thread when it blocks, so millions can exist at once.',
    },
    {
      term: 'Carrier thread',
      definition: 'The platform thread a virtual thread is mounted on while it runs.',
    },
    {
      term: 'Pinning',
      definition: 'When a virtual thread can\'t unmount while blocking, so its carrier OS thread is blocked too; in Java 21 caused by `synchronized` and native code.',
    },
  ],
};

export default lesson;

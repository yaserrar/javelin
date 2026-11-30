import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'memory-and-gc',
  title: 'Memory and garbage collection',
  summary: 'Where Java puts your data, how the garbage collector finds garbage, G1 and ZGC on JDK 21, the flags you will meet, how Java apps still leak memory, and the tools to investigate.',
  level: 'advanced',
  minutes: 14,
  objectives: [
    'Explain stack versus heap, and what a reference really is',
    'Describe reachability, GC roots and generational collection, and what G1 and ZGC do on JDK 21',
    'Read the common JVM memory flags: `-Xms`, `-Xmx`, `-XX:MaxRAMPercentage`, heap dump options',
    'Recognise the classic Java memory leaks: static collections, listeners, `ThreadLocal`',
    'Tell `OutOfMemoryError` from `StackOverflowError`, and investigate with `jcmd`, JFR and heap dumps',
  ],
  prerequisites: ['java/jdk-jvm-jre', 'java/classes-and-objects'],
  sections: [
    {
      id: 'stack-and-heap',
      title: 'Stack, heap and references',
      blocks: [
        {
          type: 'p',
          text: 'Each thread has its own **stack**: one **frame** per method call in progress, holding that call\'s local variables and parameters. A frame disappears when its method returns. All **objects** live on the **heap**, shared by every thread, and stay there until the garbage collector reclaims them.',
        },
        {
          type: 'p',
          text: 'A local variable of a primitive type (`int`, `long`, `boolean`) holds the value itself, in the frame. A variable of any other type holds a **reference**: an address of an object on the heap. Java passes everything **by value**, and for objects the value copied is the reference. That is exactly how JavaScript objects behave, so your instincts carry over.',
        },
        {
          type: 'compare',
          title: 'Mutating through a reference vs reassigning it',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `class Task { constructor(public title: string) {} }

function rename(task: Task) { task.title = 'Review PR'; }
function replace(task: Task) { task = new Task('Other'); }

const task = new Task('Write tests');
const alias = task;
rename(task);
replace(task);
console.log(task.title);      // Review PR
console.log(alias === task);  // true`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'References.java',
            code: `public class References {
    static class Task {
        String title;
        Task(String title) { this.title = title; }
    }

    static void rename(Task task) { task.title = "Review PR"; } // same object
    static void replace(Task task) { task = new Task("Other"); } // local copy only

    public static void main(String[] args) {
        int retries = 3;                     // the value lives in main's frame
        Task task = new Task("Write tests"); // the reference is in the frame, the object on the heap
        Task alias = task;                   // a second reference to the same object
        rename(task);
        replace(task);
        System.out.println(task.title);
        System.out.println(alias == task);
        System.out.println(retries);
    }
}`,
            output: `Review PR
true
3`,
          },
          note: '`replace` reassigns its own copy of the reference; the caller never sees it. After `replace` returns, the `Task("Other")` object is unreachable: garbage.',
        },
        {
          type: 'p',
          text: 'Besides the heap and the stacks, the JVM uses native memory for **Metaspace** (class metadata, since Java 8 replaced PermGen), the JIT\'s compiled code, thread stacks and direct buffers. That is why a Java process uses more memory than its `-Xmx`.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Escape analysis',
          text: 'The JIT compiler checks whether an object can **escape** the method that creates it (returned, stored in a field, passed to another thread). If it can\'t, HotSpot may skip the heap allocation entirely and keep the fields in registers (scalar replacement). It is an optimisation you can\'t control or rely on; it is one reason short-lived small objects are cheaper than you might expect.',
        },
      ],
    },
    {
      id: 'how-gc-works',
      title: 'How the garbage collector finds garbage',
      blocks: [
        {
          type: 'p',
          text: 'Java has no `free` or `delete`. An object is **garbage** when nothing can reach it any more. The collector starts from the **GC roots** (local variables in the frames of live threads, static fields, live threads themselves, JNI references) and follows references. Everything it reaches is alive; everything else is reclaimed. Cycles are not a problem: two objects pointing at each other but unreachable from a root are both garbage.',
        },
        {
          type: 'p',
          text: 'Most objects die young: a request DTO, a stream pipeline, a temporary `String`. Collectors exploit this with **generations**. New objects are allocated in the **young generation**, which is collected often and cheaply because most of it is already dead. Objects that survive several young collections are **promoted** to the **old generation**, collected less often. V8, the engine behind Node.js, uses the same idea.',
        },
        {
          type: 'table',
          head: ['Collector', 'Enable with', 'Use it for'],
          rows: [
            ['**G1** (Garbage-First)', 'default; `-XX:+UseG1GC`', 'The general-purpose default: balances throughput and pauses (pause goal 200 ms by default)'],
            ['**ZGC**', '`-XX:+UseZGC`, plus `-XX:+ZGenerational` on JDK 21', 'Very low latency: pauses under a millisecond, heaps up to 16 TB'],
            ['**Parallel**', '`-XX:+UseParallelGC`', 'Batch jobs: maximum throughput, longer pauses are acceptable'],
            ['**Serial**', '`-XX:+UseSerialGC`', 'Tiny heaps and single-CPU containers'],
          ],
          caption: 'Shenandoah, another low-pause collector, ships in many OpenJDK builds but not in Oracle\'s.',
        },
        {
          type: 'p',
          text: '**G1** splits the heap into many equal regions; each region is eden, survivor or old at a given time. Young collections are short stop-the-world pauses that copy live objects out of eden. Marking the old generation runs **concurrently** with your threads, and G1 then reclaims the regions with the most garbage first, hence the name. It became the default in Java 9.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'G1 is not always the default on JDK 21',
          text: 'On JDK 21, G1 is chosen on "server-class" machines. If the JVM sees fewer than two CPUs or less than about 1.8 GB of memory, a common container size, it picks **Serial** instead. Set the collector explicitly in small containers. [JEP 523](https://openjdk.org/jeps/523) makes G1 the default in all environments from JDK 27.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'ZGC on JDK 21',
          text: 'Generational ZGC arrived in JDK 21 ([JEP 439](https://openjdk.org/jeps/439)) as an option: on 21, `-XX:+UseZGC` alone selects the older non-generational mode, so add `-XX:+ZGenerational`. Generational mode became the default in JDK 23 and the only mode in JDK 24.',
        },
      ],
    },
    {
      id: 'flags',
      title: 'Flags you will see',
      blocks: [
        {
          type: 'p',
          text: 'Without flags, the JVM sizes the heap from the machine (or the container limit): initial heap 1/64 and maximum heap 1/4 of the memory. A typical production command line, or a Dockerfile `JAVA_TOOL_OPTIONS`, looks like this:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `java \\
  -Xms512m -Xmx512m \\
  -XX:+HeapDumpOnOutOfMemoryError \\
  -XX:HeapDumpPath=/var/dumps \\
  -Xlog:gc*:file=/var/log/taskflow-gc.log \\
  -jar taskflow.jar

# In containers, size the heap relative to the memory limit instead:
java -XX:MaxRAMPercentage=75 -jar taskflow.jar`,
        },
        {
          type: 'table',
          head: ['Flag', 'Meaning'],
          rows: [
            ['`-Xms512m`', 'Initial heap size. Setting it equal to `-Xmx` avoids resizing at runtime.'],
            ['`-Xmx512m`', 'Maximum heap size. Beyond it: `OutOfMemoryError`. The cousin of Node\'s `--max-old-space-size`.'],
            ['`-XX:MaxRAMPercentage=75`', 'Maximum heap as a percentage of the available memory (default 25). The usual choice in Kubernetes.'],
            ['`-Xss1m`', 'Stack size of each platform thread: deeper recursion needs more.'],
            ['`-XX:MaxGCPauseMillis=100`', 'Pause-time goal for G1 (a hint, not a guarantee).'],
            ['`-XX:+HeapDumpOnOutOfMemoryError`', 'Write a heap dump when the heap runs out, so you can see what filled it.'],
            ['`-Xlog:gc*`', 'Unified GC logging: every collection, its cause and its pause time.'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Tune last',
          text: 'Most services need only a heap size and the default collector. Before tuning GC flags, check the GC log and allocation profile: a pause problem is usually an allocation or leak problem.',
        },
      ],
    },
    {
      id: 'memory-leaks',
      title: 'Memory leaks in a garbage-collected language',
      blocks: [
        {
          type: 'p',
          text: 'A Java leak is not forgotten `free`: it is a reference you forgot to drop. As long as something reachable points at an object, the GC must keep it. The usual suspects:',
        },
        {
          type: 'list',
          items: [
            '**Static collections that only grow**: a `static Map` used as a cache with no size limit or expiry.',
            '**Listeners and callbacks** registered and never removed: the publisher keeps every subscriber alive.',
            '**`ThreadLocal` on pooled threads**: a pool thread lives forever, and so does whatever you stored in its `ThreadLocal` unless you call `remove()`.',
            '**Unclosed resources**: streams, connections, executors (whose threads are GC roots). Use try-with-resources.',
          ],
        },
        {
          type: 'p',
          text: 'The fix for a cache is a bound. A `LinkedHashMap` in access order with `removeEldestEntry` is the smallest LRU cache in the JDK; in a Spring app you would use Caffeine through [Spring caching](/spring/caching/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'BoundedCache.java',
          code: `import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

public class BoundedCache {
    // Leaks: grows forever, and static means it is never collected
    static final Map<String, String> AVATARS = new HashMap<>();

    // Bounded: evicts the least recently used entry beyond 2 items
    static <K, V> Map<K, V> lru(int maxSize) {
        return new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                return size() > maxSize;
            }
        };
    }

    public static void main(String[] args) {
        Map<String, String> profiles = lru(2);
        profiles.put("amal", "Amal Idrissi");
        profiles.put("karim", "Karim Benali");
        profiles.get("amal"); // amal is now the most recently used
        profiles.put("sara", "Sara Alaoui"); // evicts karim
        System.out.println(profiles.keySet());
    }
}`,
          highlight: [7, 11, 13, 14],
          output: '[amal, sara]',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskEvents.java',
          code: `import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

public class TaskEvents {
    private final List<Consumer<String>> listeners = new CopyOnWriteArrayList<>();

    // Return a handle, so whoever subscribes can also unsubscribe
    public AutoCloseable subscribe(Consumer<String> listener) {
        listeners.add(listener);
        return () -> listeners.remove(listener);
    }

    public void publish(String taskId) {
        listeners.forEach(listener -> listener.accept(taskId));
    }
}`,
          highlight: [9, 11],
          caption: 'A long-lived publisher keeps every listener (and everything the listener captures) alive until it is removed.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'RequestContext.java',
          code: `public class RequestContext {
    private static final ThreadLocal<String> TENANT = new ThreadLocal<>();

    public static void runForTenant(String tenantId, Runnable work) {
        TENANT.set(tenantId);
        try {
            work.run();
        } finally {
            TENANT.remove(); // without this, the pool thread keeps the value (and leaks it to the next request)
        }
    }

    public static String currentTenant() {
        return TENANT.get();
    }
}`,
          highlight: [5, 9],
          caption: 'Forgetting `remove()` is both a leak and a security bug: the next request on that thread sees the previous tenant.',
        },
      ],
    },
    {
      id: 'oom-vs-soe',
      title: 'OutOfMemoryError and StackOverflowError',
      blocks: [
        {
          type: 'p',
          text: 'Both extend `Error`, not `Exception`: they signal a broken JVM state, not a business failure, and you should not catch them in normal code. They come from different memory areas:',
        },
        {
          type: 'table',
          head: ['', '`StackOverflowError`', '`OutOfMemoryError`'],
          rows: [
            ['Memory area', 'One thread\'s stack', 'The heap (or Metaspace, native memory)'],
            ['Typical cause', 'Infinite or very deep recursion', 'A leak, or a heap too small for the load'],
            ['Typical message', '(none; a long repeated stack trace)', '`Java heap space`, `Metaspace`'],
            ['First fix', 'Fix the recursion (or a loop); `-Xss` only as a last resort', 'Heap dump, find what holds the memory; then size `-Xmx`'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'DeepRecursion.java',
          code: `public class DeepRecursion {
    // A bug: no base case, so every call adds a frame until the stack is full
    static long countdown(long n) {
        return countdown(n - 1) + 1;
    }

    public static void main(String[] args) {
        try {
            countdown(10);
        } catch (StackOverflowError e) { // demo only: don't catch Errors in real code
            Throwable thrown = e;
            System.out.println("Caught " + thrown.getClass().getSimpleName());
            System.out.println("Is an Exception: " + (thrown instanceof Exception));
            System.out.println("Is an Error: " + (thrown instanceof Error));
        }
    }
}`,
          highlight: [3, 4],
          output: `Caught StackOverflowError
Is an Exception: false
Is an Error: true`,
        },
        {
          type: 'code',
          lang: 'text',
          code: `Exception in thread "http-nio-8080-exec-7" java.lang.OutOfMemoryError: Java heap space
Dumping heap to /var/dumps/java_pid4127.hprof ...
Heap dump file created [536870912 bytes in 2.143 secs]`,
          caption: 'Example output (not produced here): what an OOM looks like with `-XX:+HeapDumpOnOutOfMemoryError`.',
        },
      ],
    },
    {
      id: 'tools',
      title: 'Tools to investigate',
      blocks: [
        {
          type: 'p',
          text: 'The JDK ships the tools you need. `jcmd` is the Swiss army knife: it talks to a running JVM by process id and replaces older tools like `jmap` and `jstack`.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `jcmd                                   # list running JVMs and their pids
jcmd 4127 GC.heap_info                 # heap usage per generation
jcmd 4127 GC.class_histogram           # instance count and bytes per class
jcmd 4127 GC.heap_dump /tmp/taskflow.hprof
jcmd 4127 Thread.print                 # thread dump (also reports deadlocks)
jcmd 4127 JFR.start duration=60s filename=/tmp/taskflow.jfr
jcmd 4127 VM.flags                     # the flags the JVM actually uses`,
        },
        {
          type: 'list',
          items: [
            '**JDK Flight Recorder (JFR)**: a low-overhead recorder built into the JVM (allocation, GC, locks, I/O, CPU). Safe to run in production. Open the `.jfr` file in **JDK Mission Control** or read it with `jfr print`.',
            '**Heap dumps** (`.hprof`): a snapshot of every object. Open them in **Eclipse MAT** or **VisualVM** and look at the *dominator tree*: which objects keep the most memory alive.',
            '**VisualVM**: a free desktop tool (a separate download since JDK 9) for live heap, threads and sampling.',
            '**Spring Boot Actuator**: `/actuator/heapdump`, `/actuator/threaddump` and JVM memory metrics in `/actuator/metrics`. Secure them; a heap dump contains your data. See [Actuator and observability](/spring/actuator-and-observability/).',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Measure before you guess',
          text: 'For a memory problem the order is: GC log or metrics to confirm the heap keeps growing after full collections, a heap dump to find what holds it, then the code. Raising `-Xmx` without that only delays the next crash.',
        },
      ],
    },
  ],
  takeaways: [
    'Locals and parameters live in per-thread stack frames; objects live on the shared heap; object variables hold references, passed by value.',
    'An object is garbage when no GC root can reach it; generational collectors exploit that most objects die young.',
    'On JDK 21, G1 is the default on server-class machines (Serial on tiny ones); ZGC gives sub-millisecond pauses, with `-XX:+ZGenerational` on 21.',
    'Size the heap with `-Xmx` or `-XX:MaxRAMPercentage`, and always enable `-XX:+HeapDumpOnOutOfMemoryError` in production.',
    'Java leaks are forgotten references: unbounded static caches, unremoved listeners, `ThreadLocal` on pooled threads.',
    'Use `jcmd`, JFR and heap dumps (MAT, VisualVM) to find the cause before tuning.',
  ],
  interview: [
    {
      q: 'What is the difference between the stack and the heap in Java?',
      a: 'Each thread has its own stack with one frame per method call, holding local variables, parameters and return addresses; it is freed automatically when the method returns. The heap is shared by all threads and holds every object; it is managed by the garbage collector. A local variable of an object type is a reference on the stack pointing to an object on the heap, and Java passes that reference by value. Stack overflow is a `StackOverflowError`, heap exhaustion is an `OutOfMemoryError`.',
    },
    {
      q: 'How does garbage collection decide what to free?',
      a: 'It traces from GC roots, such as local variables of live threads, static fields and JNI references, and marks everything reachable; the rest is garbage, including unreachable cycles. Modern collectors are generational: new objects go to the young generation, collected often and cheaply because most die young, and survivors are promoted to the old generation. G1, the default, splits the heap into regions, marks the old generation concurrently, and reclaims the regions with the most garbage first.',
    },
    {
      q: 'Can a Java application have a memory leak? Give examples.',
      a: 'Yes: the GC frees unreachable objects, so a leak is an object that stays reachable by mistake. Classic examples are a static map used as a cache without eviction, listeners registered on a long-lived publisher and never removed, and `ThreadLocal` values on pool threads that are never removed, which also leak data between requests. I find them with a heap dump on `OutOfMemoryError`, opened in Eclipse MAT, by looking at the dominator tree.',
    },
    {
      q: 'Which garbage collector would you choose, and when?',
      a: 'I start with the default G1, which balances throughput and pause times well for most services, and only set the heap size. If the service has strict latency requirements, for example p99 under 10 ms with a large heap, I try ZGC, which keeps pauses under a millisecond; on JDK 21 that means `-XX:+UseZGC -XX:+ZGenerational`. For batch jobs where only total throughput matters, Parallel GC. And in very small containers I set the collector explicitly, because JDK 21 falls back to Serial there.',
    },
  ],
  quiz: [
    {
      q: 'A method receives a `List<String>` parameter and calls `list.add("x")`, then `list = new ArrayList<>()`. What does the caller see?',
      options: [
        'The original list, now containing `"x"`',
        'An empty new list',
        'The original list, unchanged',
        'It doesn\'t compile: parameters are final',
      ],
      answer: 0,
      explain: 'The method gets a copy of the reference. `add` changes the shared object, so the caller sees `"x"`. Reassigning the parameter only changes the method\'s own copy. "Java passes objects by reference" is the tempting wrong mental model.',
    },
    {
      q: 'Which of these is most likely to cause a memory leak in a long-running Spring service?',
      options: [
        'Creating many short-lived DTOs per request',
        'A `static final Map` that caches every customer ever loaded, with no eviction',
        'Using records instead of classes',
        'Deep but finite recursion',
      ],
      answer: 1,
      explain: 'A static map is reachable from a GC root forever, so everything in it stays alive. Many short-lived objects are cheap: they die in the young generation. Recursion affects the stack, not the heap.',
    },
    {
      q: 'You run a service on JDK 21 with `-XX:+UseZGC` and no other GC flag. Which ZGC mode do you get?',
      options: [
        'Generational ZGC',
        'Non-generational ZGC',
        'G1, because ZGC needs a license',
        'The JVM refuses to start',
      ],
      answer: 1,
      explain: 'In JDK 21 generational ZGC is opt-in with `-XX:+ZGenerational`. It became the default mode in JDK 23 and the only mode in JDK 24, which is why people remember "ZGC is generational" and get it wrong for 21.',
    },
    {
      q: 'What is true about `OutOfMemoryError` and `StackOverflowError`?',
      options: [
        'Both are checked exceptions you must declare',
        'Both extend `Error`; the first is about the heap (or Metaspace), the second about a thread\'s stack',
        '`StackOverflowError` means the heap is full of stack frames',
        'Raising `-Xmx` fixes both',
      ],
      answer: 1,
      explain: 'Both are `Error`s, unchecked and not meant to be caught in business code. Stack frames live on each thread\'s stack, which `-Xss` sizes; `-Xmx` only sizes the heap.',
    },
  ],
  sources: [
    {
      title: 'HotSpot GC Tuning Guide (Java SE 21): Ergonomics',
      url: 'https://docs.oracle.com/en/java/javase/21/gctuning/ergonomics1.html',
    },
    {
      title: 'HotSpot GC Tuning Guide (Java SE 21): Garbage-First (G1) Garbage Collector',
      url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html',
    },
    { title: 'JEP 439: Generational ZGC (Java 21)', url: 'https://openjdk.org/jeps/439' },
    { title: 'JEP 474: ZGC: Generational Mode by Default (Java 23)', url: 'https://openjdk.org/jeps/474' },
    {
      title: 'Java SE 21 Troubleshooting Guide: Diagnostic Tools',
      url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html',
    },
  ],
  related: ['java/jdk-jvm-jre', 'java/virtual-threads', 'spring/actuator-and-observability', 'spring/docker-packaging'],
  glossary: [
    {
      term: 'GC root',
      definition: 'A starting point for reachability, such as a live thread\'s local variable or a static field; anything not reachable from a root is garbage.',
    },
    {
      term: 'Generational collection',
      definition: 'Splitting the heap into young and old areas so short-lived objects are collected often and cheaply.',
    },
    {
      term: 'Heap dump',
      definition: 'A snapshot of all objects on the heap (`.hprof`), used to find what keeps memory alive.',
    },
  ],
};

export default lesson;

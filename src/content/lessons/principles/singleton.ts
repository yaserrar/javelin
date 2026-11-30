import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'singleton',
  title: 'Singleton',
  summary: 'One instance and a global access point: the eager, lazy-holder and enum implementations, thread safety, why the pattern is often an anti-pattern, and why a Spring singleton bean is one instance *per container*, not a GoF singleton.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Implement a singleton three ways (eager field, lazy holder, enum) and explain the thread-safety of each',
    'Explain why naive lazy initialisation is broken and what `volatile` does in double-checked locking',
    'Argue why the GoF singleton is often an anti-pattern: global state, hidden dependencies, hard tests',
    'Explain Spring\'s singleton scope (per container, per bean definition) and the thread-safety rule for singleton beans',
  ],
  prerequisites: ['java/static-and-final', 'java/threads-and-synchronization'],
  sections: [
    {
      id: 'the-idea',
      title: 'The idea',
      blocks: [
        {
          type: 'p',
          text: 'The **Singleton** pattern (Gang of Four) ensures a class has only one instance and provides a global point of access to it. The intent is reasonable: some things should exist once per process, like an expensive cache of exchange rates or a connection pool. If every class does `new ExchangeRates()`, the rates are loaded ten times and each copy can disagree with the others.',
        },
        {
          type: 'p',
          text: 'The JDK has a few: `Runtime.getRuntime()` returns the one `Runtime` of the JVM, and `Collections.emptyList()` returns a shared empty list. Every **enum constant** is a singleton by language guarantee.',
        },
        {
          type: 'compare',
          title: 'You already use singletons in TypeScript',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `// prisma.ts
import { PrismaClient } from '@prisma/client';

// one instance per process: the module is evaluated once
// and cached, every import gets the same object
export const prisma = new PrismaClient();`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'compile',
            code: `public final class ConnectionPool {
    // created when the class is initialised, once per class loader
    public static final ConnectionPool INSTANCE = new ConnectionPool();

    private ConnectionPool() {
        // open connections
    }
}`,
          },
          note: 'A module-level `export const` is a singleton thanks to the module cache. Java has no module cache for objects; a `private` constructor and a `static final` field play that role. Both have the same downside: whoever imports it is tied to that one instance.',
        },
      ],
    },
    {
      id: 'implementations',
      title: 'Three implementations',
      blocks: [
        {
          type: 'p',
          text: '**Eager**: a `static final` field, as above. The JVM initialises a class at most once, under a lock (JLS §12.4.2), so it is thread-safe without any code. The instance is created when the class is first used, which is usually lazy enough.',
        },
        {
          type: 'p',
          text: '**Lazy holder** (initialisation-on-demand holder): when creating the instance is expensive and the class has other static members, put the field in a nested class. The nested class is initialised only when `getInstance()` first touches it, and class initialisation is still thread-safe.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'LazyHolderDemo.java',
          code: `public class LazyHolderDemo {
    static final class ExchangeRates {
        private ExchangeRates() {
            System.out.println("loading exchange rates (expensive)");
        }

        private static final class Holder {
            static final ExchangeRates INSTANCE = new ExchangeRates();
        }

        static ExchangeRates getInstance() {
            return Holder.INSTANCE;
        }

        static String baseCurrency() {
            return "MAD"; // doesn't touch Holder, so nothing is loaded
        }

        double rate(String to) {
            return switch (to) {
                case "EUR" -> 0.092;
                case "USD" -> 0.1;
                default -> throw new IllegalArgumentException(to);
            };
        }
    }

    public static void main(String[] args) {
        System.out.println("start");
        System.out.println(ExchangeRates.baseCurrency());

        var a = ExchangeRates.getInstance();
        var b = ExchangeRates.getInstance();
        System.out.println(a == b);
        System.out.println(a.rate("EUR"));
    }
}`,
          highlight: [7, 8, 9, 11, 12, 13],
          output: `start
MAD
loading exchange rates (expensive)
true
0.092`,
        },
        {
          type: 'p',
          text: '**Enum**: *Effective Java* (item 3) calls a single-element enum "often the best way to implement a singleton". The JVM guarantees one instance per constant, it survives serialisation without extra code, and reflection can\'t create a second one. A `private` constructor alone doesn\'t stop reflection:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'EnumSingletonDemo.java',
          code: `import java.lang.reflect.Constructor;
import java.util.concurrent.atomic.AtomicLong;

public class EnumSingletonDemo {
    enum TaskKeys {
        INSTANCE;

        private final AtomicLong next = new AtomicLong(1000);

        String nextKey() {
            return "TF-" + next.getAndIncrement();
        }
    }

    static final class EagerRegistry {
        static final EagerRegistry INSTANCE = new EagerRegistry();
        private EagerRegistry() {}
    }

    public static void main(String[] args) throws Exception {
        System.out.println(TaskKeys.INSTANCE.nextKey());
        System.out.println(TaskKeys.INSTANCE.nextKey());

        Constructor<EagerRegistry> ctor = EagerRegistry.class.getDeclaredConstructor();
        ctor.setAccessible(true);
        System.out.println(ctor.newInstance() == EagerRegistry.INSTANCE); // a second instance

        Constructor<?> enumCtor = TaskKeys.class.getDeclaredConstructors()[0];
        enumCtor.setAccessible(true);
        try {
            enumCtor.newInstance("SECOND", 1);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [5, 6, 8, 26, 31],
          output: `TF-1000
TF-1001
false
Cannot reflectively create enum objects`,
          caption: 'The enum\'s state is an `AtomicLong`: one instance shared by every thread must still make its own state thread-safe.',
        },
        {
          type: 'table',
          head: ['Implementation', 'Lazy?', 'Thread-safe?', 'Note'],
          rows: [
            ['`static final` field', 'on first use of the class', 'yes, by class initialisation', 'simplest; usually enough'],
            ['lazy holder', 'on first `getInstance()`', 'yes, by class initialisation', 'when the class has other static members'],
            ['enum', 'on first use of the enum', 'yes', 'safe against serialisation and reflection; can\'t extend a class'],
            ['`synchronized getInstance()`', 'yes', 'yes, with a lock on every call', 'correct but needlessly slow'],
            ['double-checked locking', 'yes', 'only with a `volatile` field', 'easy to get wrong; prefer the holder'],
          ],
        },
      ],
    },
    {
      id: 'thread-safety',
      title: 'Thread safety: the broken lazy singleton',
      blocks: [
        {
          type: 'p',
          text: 'The version everyone writes first is broken under concurrency. Two threads can both see `null` and both create an instance; worse, without a happens-before relationship, a thread can see a non-null reference to an object whose fields aren\'t written yet.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'FeatureFlags.java',
          code: `import java.util.Map;

public final class FeatureFlags {
    private static FeatureFlags instance; // BROKEN: not volatile, no lock

    private final Map<String, Boolean> flags;

    private FeatureFlags() {
        flags = Map.of("new-board", true);
    }

    public static FeatureFlags getInstance() {
        if (instance == null) {            // two threads can both pass this check
            instance = new FeatureFlags();
        }
        return instance;
    }

    public boolean isOn(String flag) {
        return flags.getOrDefault(flag, false);
    }
}`,
          caption: 'Works in every single-threaded test, then fails once in a while in production. Concurrency bugs rarely show up on a laptop.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'FeatureFlags.java',
          code: `import java.util.Map;

public final class FeatureFlags {
    private static volatile FeatureFlags instance;

    private final Map<String, Boolean> flags;

    private FeatureFlags() {
        flags = Map.of("new-board", true);
    }

    public static FeatureFlags getInstance() {
        var result = instance;             // one volatile read on the fast path
        if (result == null) {
            synchronized (FeatureFlags.class) {
                result = instance;
                if (result == null) {
                    instance = result = new FeatureFlags();
                }
            }
        }
        return result;
    }

    public boolean isOn(String flag) {
        return flags.getOrDefault(flag, false);
    }
}`,
          highlight: [4, 13, 15, 16, 17, 18],
          caption: 'Double-checked locking. `volatile` makes the write of the fully built object visible to other threads; without it, the pattern is broken. Interviewers ask for it; in real code, use the holder or an enum.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'One instance means shared state',
          text: 'Making the *creation* thread-safe is the easy part. A singleton is used by every thread at once, so any mutable field it has must be thread-safe too (immutable, atomic, concurrent collection or guarded by a lock). See [Threads and synchronization](/java/threads-and-synchronization/).',
        },
      ],
    },
    {
      id: 'anti-pattern',
      title: 'Why it is often an anti-pattern',
      blocks: [
        {
          type: 'p',
          text: 'The problem isn\'t "one instance"; it is the **global access point**. `FeatureFlags.getInstance()` can be called from anywhere, so:',
        },
        {
          type: 'list',
          items: [
            '**Hidden dependencies.** A class that calls `getInstance()` inside a method doesn\'t declare that it needs feature flags. You find out by reading every line, or when it breaks.',
            '**Hard to test.** You can\'t give the class a fake, because it fetches the real one itself. Tests that change the singleton\'s state leak into other tests, so they pass alone and fail together.',
            '**Global mutable state.** Anyone can change it, from anywhere, at any time; reasoning about the program means reasoning about all of it.',
            '**Fixed lifecycle.** It lives as long as its class loader, and "exactly one" becomes wrong the day you need two (two tenants, two currencies, a test with a different config).',
          ],
        },
        {
          type: 'p',
          text: 'The alternative is to keep "one instance" but drop the global access point: create the object once at startup and **pass it in** through constructors. That is [dependency injection](/principles/dependency-inversion/), and it is exactly what a Spring container does for you.',
        },
        {
          type: 'compare',
          title: 'Fetching the singleton vs receiving it',
          left: {
            label: 'GoF singleton',
            lang: 'java',
            verify: 'compile',
            file: 'BoardService.java',
            code: `class BoardService {
    boolean showNewBoard(String userId) {
        // hidden dependency, real instance in every test
        return FeatureFlags.getInstance().isOn("new-board");
    }
}`,
          },
          right: {
            label: 'Injected (Spring bean)',
            lang: 'java',
            verify: 'fragment',
            code: `@Service
class BoardService {
    private final FeatureFlags flags; // declared, replaceable in tests

    BoardService(FeatureFlags flags) {
        this.flags = flags;
    }

    boolean showNewBoard(String userId) {
        return flags.isOn("new-board");
    }
}`,
          },
          note: 'Still one `FeatureFlags` in production, but a test can pass its own instance (once `FeatureFlags` is an ordinary class with a public constructor, e.g. taking a `Map` of flags) or a mock.',
        },
      ],
    },
    {
      id: 'spring-singleton-scope',
      title: 'Spring\'s singleton scope is not the GoF singleton',
      blocks: [
        {
          type: 'p',
          text: 'Every Spring bean is a singleton by default, and interviewers love to ask whether that is the same thing. It isn\'t. The reference documentation: "The GoF singleton hard-codes the scope of an object such that one and only one instance of a particular class is created per ClassLoader. The scope of the Spring singleton is best described as being **per-container and per-bean**."',
        },
        {
          type: 'list',
          items: [
            '**Per bean definition, not per class.** Two `@Bean` methods returning the same class give two singletons.',
            '**Per container.** Two application contexts (two test contexts with different configuration, for example) each have their own instance.',
            '**Not enforced by the class.** The class has a normal constructor; nothing stops `new` in a test. The container simply creates it once and injects the same instance everywhere.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PerContainerDemo.java',
          code: `package com.example.scopes;

import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

public class PerContainerDemo {

    static class RateCache {}

    @Configuration
    static class RatesConfig {
        @Bean
        RateCache eurRates() { return new RateCache(); }

        @Bean
        RateCache usdRates() { return new RateCache(); }
    }

    public static void main(String[] args) {
        try (var first = new AnnotationConfigApplicationContext(RatesConfig.class);
             var second = new AnnotationConfigApplicationContext(RatesConfig.class)) {
            var eur = first.getBean("eurRates", RateCache.class);
            System.out.println(eur == first.getBean("eurRates", RateCache.class)); // same bean
            System.out.println(eur == first.getBean("usdRates", RateCache.class)); // same class, other bean
            System.out.println(eur == second.getBean("eurRates", RateCache.class)); // other container
        }
    }
}`,
          output: `true
false
false`,
          caption: 'Output from running it against Spring Framework 7.1: one instance per bean definition, per container.',
        },
        {
          type: 'p',
          text: 'The rule that matters day to day: a singleton bean serves **every request thread at the same time**. A field that holds per-request data is a race condition, and one user can see another user\'s data.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvoiceNumbers.java',
          code: `package com.example.scopes;

import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;

@Service
class BrokenInvoiceService {
    private String currentCustomer; // BUG: shared by all threads
    private long counter;           // BUG: counter++ is not atomic

    String createInvoice(String customer) {
        currentCustomer = customer;
        counter++;
        return "INV-" + counter + " for " + currentCustomer; // may print another request's customer
    }
}

@Service
class InvoiceNumbers {
    private final AtomicLong counter = new AtomicLong(); // thread-safe shared state

    String createInvoice(String customer) {               // per-request data stays in locals
        return "INV-" + counter.incrementAndGet() + " for " + customer;
    }
}`,
          highlight: [8, 9, 20, 22, 23],
          caption: 'Keep singleton beans stateless, or make their state thread-safe. In production, invoice numbers come from a database sequence, which also survives restarts and multiple instances.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Other scopes exist: `prototype` (a new instance per injection or lookup), `request` and `session` in web apps. Injecting a prototype into a singleton gives you **one** prototype instance forever; inject `ObjectProvider<T>` and call `getObject()` when you need a fresh one. Details in [Beans, scopes and lifecycle](/spring/beans-and-scopes/).',
        },
      ],
    },
    {
      id: 'when-to-use',
      title: 'When a hand-written singleton is fine',
      blocks: [
        {
          type: 'list',
          items: [
            '**Stateless constants and strategies**: `Comparator.naturalOrder()`, an `enum` implementing an interface, `Collections.emptyList()`. No state, so no global state.',
            '**Below the container**: code that must work without Spring (a library, a logging framework\'s `LoggerFactory`).',
            '**Not in application code that runs in Spring.** If you want one instance of a service, make it a bean. A `static getInstance()` in a Spring app is a design smell, and anything it holds is invisible to configuration and tests.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Static helpers that hide a singleton',
          text: 'Calls like `LocalDate.now()` or `UUID.randomUUID()` reach a global (the system clock, a random source) just like a singleton does, and make tests non-deterministic. Inject a `java.time.Clock` bean and call `LocalDate.now(clock)`; tests pass `Clock.fixed(...)`.',
        },
      ],
    },
  ],
  takeaways: [
    'A singleton guarantees one instance with a global access point; enum constants and `Runtime.getRuntime()` are JDK examples.',
    'Prefer a `static final` field, the lazy holder or an enum: class initialisation makes them thread-safe; the enum also resists serialisation and reflection.',
    'Naive lazy initialisation is a race; double-checked locking needs `volatile`. The singleton\'s own mutable state must be thread-safe too.',
    'The global access point is the problem: hidden dependencies, global state, tests that can\'t substitute it. Inject the instance instead.',
    'A Spring singleton is one instance per bean definition per container, not per class loader; singleton beans are shared by all threads, so keep them stateless.',
  ],
  interview: [
    {
      q: 'How do you implement a thread-safe singleton in Java?',
      a: 'The simplest is a `private` constructor and a `public static final` instance field: the JVM initialises a class once, under a lock, so creation is thread-safe. If creation is expensive and the class has other static members, I use the lazy holder idiom, a nested class holding the field. *Effective Java* recommends a single-element enum, which also handles serialisation and blocks reflective instantiation. Double-checked locking works only with a `volatile` field and is easy to get wrong.',
    },
    {
      q: 'Why is the singleton pattern considered an anti-pattern?',
      a: 'Because of the global access point, not the single instance. Code that calls `getInstance()` hides its dependency, can\'t be given a fake in tests, and shares mutable global state with the whole program, so tests interfere with each other. It also hard-codes "exactly one" for the life of the class loader. Keeping one instance but passing it in through constructors, which is what DI containers do, keeps the benefit without those costs.',
    },
    {
      q: 'Is a Spring singleton bean the same as the singleton pattern?',
      a: 'No. The GoF singleton is one instance per class per class loader, enforced by the class itself. Spring\'s singleton scope is one instance per bean definition per container: two `@Bean` methods of the same class give two instances, two contexts give two instances, and the class itself has an ordinary constructor you can call in tests. What it shares with the pattern is that one instance serves all callers, so singleton beans must be stateless or thread-safe.',
    },
    {
      q: 'What is wrong with storing the current user in a field of a `@Service`?',
      a: 'The service is a singleton shared by all request threads, so two concurrent requests overwrite each other\'s value and one user can act on, or see, the other\'s data. Per-request data belongs in method parameters and local variables, in a thread-bound holder such as Spring Security\'s `SecurityContextHolder`, or in a request-scoped bean.',
    },
  ],
  quiz: [
    {
      q: 'Why does double-checked locking need the field to be `volatile`?',
      options: [
        'To make `synchronized` faster',
        'So that another thread can\'t see a reference to a partially constructed object',
        'Because `static` fields can\'t be read without it',
        'It doesn\'t; `synchronized` is enough',
      ],
      answer: 1,
      explain: 'The fast path reads the field *outside* the lock. Without `volatile` there is no happens-before edge, so a thread may see a non-null reference before the constructor\'s writes are visible. `synchronized` alone protects only the threads that enter the block.',
    },
    {
      q: 'Which implementation is safe against creating a second instance through reflection?',
      options: [
        'A `private` constructor with a `static final` field',
        'The lazy holder idiom',
        'A single-element `enum`',
        'Double-checked locking',
      ],
      answer: 2,
      explain: 'Reflection can call a `private` constructor after `setAccessible(true)`. For enums, `Constructor.newInstance` throws "Cannot reflectively create enum objects".',
    },
    {
      q: 'A `@Configuration` class has two `@Bean` methods that both return `new RateCache()`. How many `RateCache` instances does the context hold?',
      options: [
        'One, because beans are singletons',
        'Two: singleton scope is per bean definition, not per class',
        'Zero until `getBean` is called',
        'It fails at startup with a duplicate bean error',
      ],
      answer: 1,
      explain: 'Each bean definition gets its own singleton. Injecting `RateCache` by type would then be ambiguous and need `@Qualifier` or `@Primary`, but both instances exist.',
    },
    {
      q: 'What is the main problem with `FeatureFlags.getInstance().isOn("x")` inside a service method?',
      options: [
        'It is slow',
        'The dependency is hidden and can\'t be replaced in a test',
        'It doesn\'t compile in Spring',
        'Enums can\'t have methods',
      ],
      answer: 1,
      explain: 'The global access point is the issue: the service fetches the real instance itself, so its constructor doesn\'t show the dependency and a test can\'t pass a fake. Injecting `FeatureFlags` keeps one instance and fixes both.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: Bean scopes (the singleton scope)',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html',
    },
    {
      title: 'Java Language Specification §12.4.2: Detailed initialization procedure (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.4.2',
    },
    {
      title: 'Runtime (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Runtime.html',
    },
    { title: 'Singleton (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/singleton' },
    { title: 'Effective Java, 3rd edition (Joshua Bloch, publisher page)', url: 'https://www.informit.com/store/effective-java-9780134685991' },
  ],
  related: ['spring/beans-and-scopes', 'principles/dependency-inversion', 'java/threads-and-synchronization', 'java/enums'],
  glossary: [
    {
      term: 'Singleton',
      definition: 'A class that allows only one instance and gives global access to it; in Spring, also the default bean scope (one instance per bean definition per container).',
    },
    {
      term: 'Lazy holder idiom',
      definition: 'A singleton whose instance lives in a nested class, created thread-safely by class initialisation on the first call to `getInstance()`.',
    },
    {
      term: 'Double-checked locking',
      definition: 'Lazy initialisation that checks the field before and inside a `synchronized` block; correct in Java only when the field is `volatile`.',
    },
  ],
};

export default lesson;

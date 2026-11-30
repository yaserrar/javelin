import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'java-for-ts-devs',
  title: 'Java for TypeScript developers',
  summary: 'The differences that trip up TypeScript developers: nominal types, classes everywhere, primitives, `null` without `undefined`, checked exceptions, no union types, erased generics and real threads.',
  level: 'core',
  minutes: 14,
  objectives: [
    'Map the TypeScript concepts you already know to their Java equivalents, and spot the ones that have none',
    'Explain **nominal** versus **structural** typing and what it changes in everyday code',
    'Model a TypeScript union type in Java with a sealed interface and records',
    'Explain why Java uses threads where Node uses an event loop',
    'Write code that looks idiomatic to a Java reviewer: naming, layout, conventions',
  ],
  prerequisites: ['java/first-program'],
  sections: [
    {
      id: 'big-picture',
      title: 'The big picture',
      blocks: [
        {
          type: 'p',
          text: 'TypeScript and Java look alike: C-style syntax, classes, interfaces, generics, `public`/`private`. That similarity is the trap. Many words mean something slightly different, and the habits that make you good at TypeScript produce code that a Java reviewer finds odd. Here is the map; the rest of the lesson goes through the rows that matter most.',
        },
        {
          type: 'table',
          head: ['Topic', 'TypeScript / Node', 'Java'],
          rows: [
            ['Type system', 'Structural: same shape, same type', '**Nominal**: a type is its declared name; you must say `implements`'],
            ['Types at run time', 'Erased completely', 'Kept (classes, `instanceof`, reflection); only generic arguments are erased'],
            ['Where code lives', 'Modules with top-level functions and values', 'Everything inside a class, interface, enum or record'],
            ['Compile step', 'Optional; tools can strip types without checking', 'Mandatory; `javac` refuses to produce code that doesn\'t type-check'],
            ['Numbers', '`number` (a double) and `bigint`', '`byte` `short` `int` `long` `float` `double`, plus `BigInteger`/`BigDecimal`'],
            ['Primitives', '`string`, `number`, `boolean` behave like values', '8 primitives are not objects; each has a wrapper class (`int` / `Integer`)'],
            ['Absence', '`null` and `undefined`', '`null` only; fields default to `null`, `0` or `false`'],
            ['Equality', '`===` for everything', '`==` compares primitives or references; `equals()` compares values'],
            ['Errors', 'Throw anything, untyped `catch (e)`', '`Throwable` hierarchy; **checked** exceptions must be declared or caught'],
            ['"One of these"', 'Union types `A | B`, discriminated unions', '**Sealed** interfaces with records, and pattern-matching `switch`'],
            ['Overloading', 'One implementation with union parameters', 'Several methods with the same name and different parameter types'],
            ['Concurrency', 'One thread, event loop, `async`/`await`', 'Many threads, shared memory, blocking calls; virtual threads since 21'],
            ['Imports', 'A file path: `import { Task } from \'./task\'`', 'A fully qualified type name: `import com.taskflow.domain.Task;`'],
            ['Packages', 'npm, `package.json`', 'Maven Central, via Maven (`pom.xml`) or Gradle (`build.gradle.kts`)'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Explicit over clever',
          text: 'TypeScript rewards inference and expressive types. Java culture rewards code that is explicit, conventional and easy to navigate in an IDE: named types instead of anonymous shapes, one class per file, names that say what things are. When in doubt, choose the boring version.',
        },
      ],
    },
    {
      id: 'nominal-typing',
      title: 'Types are names, not shapes',
      blocks: [
        {
          type: 'p',
          text: 'In TypeScript, an object fits a type if it has the right properties. In Java, an object is of type `Notifier` only if its class **declares** that it implements `Notifier`. Two interfaces with identical methods are unrelated types.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript: structural',
            lang: 'ts',
            code: `interface Notifier {
  send(to: string, text: string): void;
}

class EmailClient {
  send(to: string, text: string) { /* ... */ }
}

// OK: EmailClient has the right shape
const notifier: Notifier = new EmailClient();`,
          },
          right: {
            label: 'Java: nominal',
            lang: 'java',
            verify: 'compile',
            file: 'Notifier.java',
            code: `interface Notifier {
    void send(String to, String text);
}

class EmailClient implements Notifier { // must be declared
    @Override
    public void send(String to, String text) {
        System.out.println("Email to " + to + ": " + text);
    }
}

class Notifications {
    static Notifier notifier() {
        return new EmailClient();
    }
}`,
          },
          note: 'Without `implements Notifier`, `Notifier n = new EmailClient()` is a compile error ("incompatible types") even though the method matches. `@Override` asks the compiler to check that the method really implements one from the interface.',
        },
        {
          type: 'p',
          text: 'The consequence is that you can\'t make a class from a library fit your interface after the fact. You write an **adapter**: a small class that implements your interface and delegates to the library. It sounds like more work, and it is, but it also means a type never matches by accident, and "find all implementations" in the IDE is exact.',
        },
        {
          type: 'p',
          text: 'There is one place where Java feels structural: **lambdas**. Any lambda whose parameters and return type fit can become an instance of an interface with a single abstract method (a *functional interface*). That is how `tasks.sort((a, b) -> a.title().compareTo(b.title()))` works. See [Lambdas](/java/lambdas/).',
        },
      ],
    },
    {
      id: 'values-and-null',
      title: 'Primitives, objects and null',
      blocks: [
        {
          type: 'p',
          text: 'Java has eight **primitive** types (`int`, `long`, `double`, `boolean`, `char`, `byte`, `short`, `float`). They are plain values: no methods, can\'t be `null`, stored directly in variables and arrays. Everything else is an **object**, accessed through a reference that may be `null`. Each primitive has a wrapper class (`Integer`, `Long`, `Boolean`, ...) used wherever an object is required, for example in collections: you write `List<Integer>`, never `List<int>`. The details are in [Types and variables](/java/types-and-variables/).',
        },
        {
          type: 'p',
          text: 'There is no `undefined`. A field you don\'t initialise gets a default value (`null` for references, `0` for numbers, `false` for booleans). A **local** variable gets nothing: reading it before assigning it is a compile error. And there is no `?.` or `??` operator, so a `null` you didn\'t expect becomes a `NullPointerException` (NPE) at the first method call.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'NullDemo.java',
          code: `public class NullDemo {
    static class User {
        String email;    // no initialiser: defaults to null
        int loginCount;  // defaults to 0

        String normalisedEmail() {
            return email.toLowerCase();
        }
    }

    public static void main(String[] args) {
        var user = new User();
        System.out.println(user.email);
        System.out.println(user.loginCount);
        try {
            user.normalisedEmail();
        } catch (NullPointerException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          output: `null
0
Cannot invoke "String.toLowerCase()" because "this.email" is null`,
          caption: 'Since Java 14 (on by default since 15), NPE messages say exactly which reference was `null`.',
        },
        {
          type: 'compare',
          title: 'Handling absence',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `function findUser(id: string): User | undefined { /* ... */ }

const city = findUser('42')?.address?.city ?? 'Unknown';`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Absence.java',
            code: `import java.util.Map;
import java.util.Optional;

public class Absence {
    record User(String id, String city) {}

    static final Map<String, User> USERS = Map.of("42", new User("42", "Rabat"));

    static Optional<User> findUser(String id) {
        return Optional.ofNullable(USERS.get(id));
    }

    public static void main(String[] args) {
        String city = findUser("42").map(User::city).orElse("Unknown");
        String missing = findUser("7").map(User::city).orElse("Unknown");
        System.out.println(city + ", " + missing);
    }
}`,
            output: 'Rabat, Unknown',
          },
          note: '`Optional` is the Java way to say "may be absent" in a **return type**. Don\'t use it for fields or parameters; there, document and check `null`. See [Optional](/java/optional/).',
        },
      ],
    },
    {
      id: 'exceptions',
      title: 'Checked exceptions',
      blocks: [
        {
          type: 'p',
          text: 'In TypeScript, any function may throw anything, and the type system says nothing about it. Java splits exceptions in two. **Unchecked** exceptions (`RuntimeException` and its subclasses, like `IllegalArgumentException` or `NullPointerException`) work like JavaScript errors. **Checked** exceptions (subclasses of `Exception` that are not `RuntimeException`, like `IOException`) are part of the method signature: the compiler forces every caller to catch them or declare them with `throws`.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `import { readFile } from 'node:fs/promises';

// The signature doesn't say this can fail
async function loadTemplate(path: string): Promise<string> {
  return readFile(path, 'utf8');
}`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'compile',
            file: 'Templates.java',
            code: `import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class Templates {
    // The signature says it: callers must handle IOException
    static String load(Path path) throws IOException {
        return Files.readString(path);
    }

    // Or translate it to an unchecked exception at the boundary
    static String loadOrFail(Path path) {
        try {
            return Files.readString(path);
        } catch (IOException e) {
            throw new UncheckedIOException("Can't read template " + path, e);
        }
    }
}`,
            highlight: [8, 16, 17],
          },
          note: 'Remove `throws IOException` from `load` and it no longer compiles: "unreported exception IOException; must be caught or declared to be thrown".',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t swallow it to make the compiler happy',
          text: 'The TS reflex is to wrap the call in `try { } catch (Exception e) { }` and move on. An empty catch hides real failures. Either declare the exception, handle it meaningfully, or wrap it in an unchecked exception **with the cause** (`new UncheckedIOException(msg, e)`). Spring itself mostly uses unchecked exceptions (`DataAccessException` is a `RuntimeException`), and so does most modern Java. See [Exceptions](/java/exceptions/).',
        },
      ],
    },
    {
      id: 'unions-and-generics',
      title: 'No union types; erased generics',
      blocks: [
        {
          type: 'p',
          text: 'Java has no `A | B` type for values. The idiomatic replacement for a discriminated union is a **sealed interface** that lists its implementations, usually records, and a `switch` that pattern-matches on them. The compiler knows every possible case, so a `switch` that forgets one doesn\'t compile, exactly like an exhaustive check with `never` in TypeScript.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type PaymentResult =
  | { kind: 'paid'; transactionId: string }
  | { kind: 'declined'; reason: string }
  | { kind: 'pending' };

function describe(r: PaymentResult): string {
  switch (r.kind) {
    case 'paid': return \`paid (\${r.transactionId})\`;
    case 'declined': return \`declined: \${r.reason}\`;
    case 'pending': return 'pending';
  }
}`,
          },
          right: {
            label: 'Java 21',
            lang: 'java',
            verify: 'run',
            file: 'Payments.java',
            code: `public class Payments {
    sealed interface PaymentResult permits Paid, Declined, Pending {}
    record Paid(String transactionId) implements PaymentResult {}
    record Declined(String reason) implements PaymentResult {}
    record Pending() implements PaymentResult {}

    static String describe(PaymentResult r) {
        return switch (r) {
            case Paid p -> "paid (" + p.transactionId() + ")";
            case Declined d -> "declined: " + d.reason();
            case Pending p -> "pending";
        };
    }

    public static void main(String[] args) {
        System.out.println(describe(new Paid("tx-981")));
        System.out.println(describe(new Declined("insufficient funds")));
        System.out.println(describe(new Pending()));
    }
}`,
            output: `paid (tx-981)
declined: insufficient funds
pending`,
          },
          note: 'The type itself is the discriminator: no `kind` field. Add a fourth record to `permits` and `describe` stops compiling until you handle it. See [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
        {
          type: 'p',
          text: 'Generics look the same as in TypeScript (`List<Task>`, `Map<String, Integer>`, `<T extends Comparable<T>>`), and like TypeScript types they are checked at compile time and **erased** at run time. The difference is that the rest of Java\'s types are *not* erased, so the gap shows: you can test `obj instanceof Task`, but not `obj instanceof List<Task>`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Erasure.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class Erasure {
    public static void main(String[] args) {
        List<String> titles = new ArrayList<>();
        List<Integer> estimates = new ArrayList<>();

        // At run time both are just ArrayList
        System.out.println(titles.getClass() == estimates.getClass());
        System.out.println(titles.getClass().getName());

        Object value = titles;
        System.out.println(value instanceof List<?>); // OK: no type argument to check
        // value instanceof List<String>  -> compile error in this context
    }
}`,
          output: `true
java.util.ArrayList
true`,
          caption: 'Erasure is why you can\'t write `new T()`, why `List<int>` is impossible (only objects), and why Spring sometimes needs a `ParameterizedTypeReference` to know the element type. See [Generics](/java/generics/).',
        },
      ],
    },
    {
      id: 'threads',
      title: 'Threads instead of an event loop',
      blocks: [
        {
          type: 'p',
          text: 'Node runs your JavaScript on one thread. I/O is asynchronous, and `async`/`await` lets you write it in sequence. Java runs code on many **threads** at once, sharing the same memory. A Spring MVC server traditionally handles each request on its own thread, and code simply **blocks**: a JDBC query or an HTTP call waits, and other requests run on other threads meanwhile. There is no `await`, no colouring of functions into sync and async.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `async function loadDashboard(userId: string) {
  const [tasks, projects] = await Promise.all([
    fetchTasks(userId),
    fetchProjects(userId),
  ]);
  return { tasks, projects };
}`,
          },
          right: {
            label: 'Java 21',
            lang: 'java',
            verify: 'run',
            file: 'Dashboard.java',
            code: `import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;

public class Dashboard {
    record DashboardView(List<String> tasks, List<String> projects) {}

    static List<String> fetchTasks(String userId) {   // a blocking call
        return List.of("Write spec", "Review PR");
    }

    static List<String> fetchProjects(String userId) { // another one
        return List.of("TaskFlow");
    }

    static DashboardView load(String userId) throws InterruptedException, ExecutionException {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var tasks = executor.submit(() -> fetchTasks(userId));
            var projects = executor.submit(() -> fetchProjects(userId));
            return new DashboardView(tasks.get(), projects.get()); // get() blocks
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println(load("amal"));
    }
}`,
            highlight: [17, 18, 19, 20],
            output: 'DashboardView[tasks=[Write spec, Review PR], projects=[TaskFlow]]',
          },
          note: 'Each task runs on its own **virtual thread** (Java 21): cheap, so you can have millions. `get()` blocks the calling thread until the result is ready, which is fine because blocking a virtual thread costs almost nothing.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Shared memory needs care',
          text: 'In Node, two callbacks never run at the same time, so `count++` on a shared variable is safe. In Java, two threads can run `count++` at the same moment and lose an update. A Spring singleton service is shared by every request thread, so it must not keep per-request state in fields. See [Threads and synchronization](/java/threads-and-synchronization/) and [Virtual threads](/java/virtual-threads/).',
        },
      ],
    },
    {
      id: 'conventions',
      title: 'Conventions a Java reviewer expects',
      blocks: [
        {
          type: 'table',
          head: ['Thing', 'Convention', 'Example'],
          rows: [
            ['Classes, interfaces, records, enums', 'PascalCase nouns', '`TaskService`, `PaymentResult`'],
            ['Methods and variables', 'camelCase; methods are verbs', '`findByProject()`, `dueDate`'],
            ['Constants (`static final`)', 'UPPER_SNAKE_CASE', '`MAX_TITLE_LENGTH`'],
            ['Packages', 'lowercase, reversed domain, no hyphens', '`com.taskflow.tasks`'],
            ['Interfaces', 'No `I` prefix', '`TaskRepository`, not `ITaskRepository`'],
            ['Getters on classes', '`getX()`, `isX()` for booleans (JavaBeans); records use `x()`', '`getTitle()`, `isDone()`'],
            ['Files', 'One top-level type per file, named after it', '`TaskService.java`'],
            ['Layout', '4-space indent, braces on the same line, `final` where it helps', ''],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskTitles.java',
          code: `import java.util.List;
import java.util.Locale;

public final class TaskTitles {
    public static final int MAX_TITLE_LENGTH = 120;

    private TaskTitles() {
        // utility class: no instances
    }

    public static boolean isValid(String title) {
        return title != null && !title.isBlank() && title.length() <= MAX_TITLE_LENGTH;
    }

    public static List<String> normalise(List<String> titles) {
        return titles.stream()
                .map(String::strip)
                .map(t -> t.toLowerCase(Locale.ROOT))
                .toList();
    }
}`,
          caption: 'What TypeScript would write as exported top-level functions becomes a `final` class with static methods and a private constructor.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Lombok',
          text: 'You will meet **Lombok** in many codebases: annotations such as `@Getter`, `@Builder` and `@RequiredArgsConstructor` that generate code at compile time. This course doesn\'t use it: records cover most of what it was used for, and you need to know what the generated code is before hiding it.',
        },
      ],
    },
  ],
  takeaways: [
    'Java is nominal: a class has a type only if it declares it with `implements` or `extends`; write adapters instead of relying on shape.',
    'Primitives are values that can\'t be `null`; everything else is a reference. There is no `undefined`, and no `?.`: use `Optional` for "may be absent" return values.',
    'Checked exceptions are part of a method\'s signature; handle them, declare them, or wrap them with their cause.',
    'Sealed interfaces plus records plus `switch` replace discriminated unions, with exhaustiveness checked by the compiler.',
    'Generic type arguments are erased at run time, but classes are not: `instanceof Task` works, `instanceof List<Task>` does not.',
    'Java runs blocking code on many threads (virtual threads since 21) instead of an event loop; shared mutable state needs care.',
  ],
  interview: [
    {
      q: 'What is the difference between structural and nominal typing? Which does Java use?',
      a: 'In structural typing, like TypeScript, a value is compatible with a type if it has the required members. In nominal typing a value has a type only if its class explicitly declares it, through `extends` or `implements`. Java is nominal, so two interfaces with the same methods are unrelated, and you integrate a third-party class with an adapter. The benefit is that relationships are explicit and searchable, and nothing matches by accident.',
    },
    {
      q: 'How would you model a TypeScript discriminated union in Java?',
      a: 'With a sealed interface whose permitted subtypes are records, one per case, each carrying its own data. Code that consumes it uses a `switch` with type patterns, such as `case Paid p -> ...`, and because the hierarchy is sealed the compiler checks that the switch is exhaustive without a `default`. Adding a case then breaks compilation everywhere it must be handled, which is the same guarantee as a `never` check in TypeScript.',
      code: {
        lang: 'java',
        verify: 'compile',
        file: 'Shipping.java',
        code: `public class Shipping {
    sealed interface Delivery permits Pickup, HomeDelivery {}
    record Pickup(String storeId) implements Delivery {}
    record HomeDelivery(String address, int feeMad) implements Delivery {}

    static int fee(Delivery delivery) {
        return switch (delivery) {
            case Pickup p -> 0;
            case HomeDelivery h -> h.feeMad();
        };
    }
}`,
      },
    },
    {
      q: 'What are checked exceptions, and what is your opinion of them?',
      a: 'Checked exceptions are subclasses of `Exception` outside `RuntimeException`; the compiler forces callers to catch them or declare them with `throws`. They make failure modes visible, which suits recoverable conditions like a missing file. In practice they don\'t compose well with lambdas and layered code, so most modern Java and Spring use unchecked exceptions, and I translate checked ones at the boundary into a meaningful unchecked exception that keeps the cause.',
    },
    {
      q: 'Node is single-threaded with an event loop. How does a typical Spring MVC application handle concurrency instead?',
      a: 'Each incoming request runs on a thread from the server\'s pool, or on its own virtual thread when virtual threads are enabled, and the code blocks on I/O such as JDBC queries. Other requests run in parallel on other threads, using all CPU cores. The price is shared memory: singleton beans are used by many threads at once, so they must be stateless or properly synchronised. Spring WebFlux offers an event-loop, non-blocking model, but since virtual threads most new services stay with the simpler blocking style.',
    },
  ],
  quiz: [
    {
      q: 'Given `interface Priced { int priceMad(); }` and `class Ticket { public int priceMad() { return 50; } }`, what happens with `Priced p = new Ticket();`?',
      options: [
        'It compiles: `Ticket` has the right method',
        'It compiles with a warning',
        'Compile error: `Ticket` does not implement `Priced`',
        'It compiles but throws `ClassCastException` at run time',
      ],
      answer: 2,
      explain: 'Java is nominal. Having the same method is not enough; `Ticket` must declare `implements Priced`. The TypeScript habit says "same shape, same type", which is exactly what Java rejects.',
    },
    {
      q: 'What is the value of an `int` field and a `String` field that were never assigned?',
      options: ['`undefined` and `undefined`', '`0` and `null`', '`null` and `null`', 'Compile error'],
      answer: 1,
      explain: 'Fields get default values: `0` for numbers, `false` for booleans, `null` for references. Java has no `undefined`. A compile error only happens for **local** variables read before assignment.',
    },
    {
      q: 'Which statement about Java generics is true?',
      options: [
        '`List<int>` is a valid type',
        '`obj instanceof List<String>` checks the element type at run time',
        '`List<String>` and `List<Integer>` have the same class at run time',
        'Generics are fully kept at run time, unlike TypeScript',
      ],
      answer: 2,
      explain: 'Type arguments are erased, so both are `ArrayList` (or whatever implementation) at run time. That is also why `instanceof List<String>` can\'t check anything; and type arguments must be objects, so it is `List<Integer>`.',
    },
    {
      q: 'Which exception must a method either catch or declare with `throws`?',
      options: ['`IllegalArgumentException`', '`NullPointerException`', '`IOException`', '`IllegalStateException`'],
      answer: 2,
      explain: '`IOException` extends `Exception` but not `RuntimeException`, so it is checked. The other three are `RuntimeException` subclasses, which the compiler doesn\'t track.',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, Chapter 4: Types, Values, and Variables (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html',
    },
    { title: 'JEP 441: Pattern Matching for switch (Java 21)', url: 'https://openjdk.org/jeps/441' },
    { title: 'JEP 358: Helpful NullPointerExceptions (Java 14)', url: 'https://openjdk.org/jeps/358' },
    { title: 'Type Erasure (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/generics/erasure.html' },
  ],
  related: ['java/types-and-variables', 'java/sealed-and-pattern-matching', 'java/exceptions', 'java/generics', 'java/virtual-threads', 'spring/spring-for-nestjs-developers'],
  glossary: [
    {
      term: 'Nominal typing',
      definition: 'A type system where compatibility comes from declared names and relationships (`implements`, `extends`), not from matching members.',
    },
    {
      term: 'Checked exception',
      definition: 'An exception the compiler forces callers to catch or declare with `throws`: any `Exception` that is not a `RuntimeException`.',
    },
    {
      term: 'Type erasure',
      definition: 'The compiler removes generic type arguments after checking them, so `List<String>` is a plain `List` at run time.',
    },
  ],
};

export default lesson;

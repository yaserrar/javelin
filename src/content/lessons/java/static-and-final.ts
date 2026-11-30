import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'static-and-final',
  title: 'static and final',
  summary: 'What belongs to the class instead of the object, static nested versus inner classes, constants, the four uses of `final`, effectively final, and why static state is the enemy of testable Spring code.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Use static fields, methods and initialisers, and know when a class is initialised',
    'Choose a static nested class over an inner class, and explain the hidden reference an inner class carries',
    'Apply `final` to variables, parameters, fields, methods and classes, and tell `final` from immutable',
    'Explain *effectively final* and why lambdas need it',
    'Replace static state and static dependencies with Spring beans to keep code testable',
  ],
  prerequisites: ['java/classes-and-objects', 'java/methods'],
  sections: [
    {
      id: 'static-members',
      title: 'static: members of the class, not of an object',
      blocks: [
        {
          type: 'p',
          text: 'A **static** field exists once per class, shared by all instances (and readable without any instance). A static method has no `this`, so it can only use its parameters and other static members. You call both through the class name: `Invoice.count()`, `Math.max(a, b)`. TypeScript has the same `static` keyword on class members; Java just uses it much more, because Java has no top-level functions or variables.',
        },
        {
          type: 'p',
          text: 'A **static initialiser** (`static { ... }`) runs once, when the class is **initialised**. That happens lazily, the first time the class is really used: a static method is called, a static field (that isn\'t a compile-time constant) is read, or an instance is created. Static fields and static blocks run in the order they appear in the source.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'StaticDemo.java',
          code: `import java.util.Map;

public class StaticDemo {
    static class VatRates {
        static final Map<String, Integer> PERCENT_BY_COUNTRY;

        static {                                       // runs once, on first use
            System.out.println("Loading VAT rates");
            PERCENT_BY_COUNTRY = Map.of("MA", 20, "FR", 20, "ES", 21);
        }

        static int percentFor(String country) {
            return PERCENT_BY_COUNTRY.getOrDefault(country, 0);
        }
    }

    static class Invoice {
        private static int created = 0;                // one counter for the class
        private final int number;

        Invoice() {
            created++;
            number = created;
        }

        static int created() {
            return created;
        }
    }

    public static void main(String[] args) {
        System.out.println("main starts");
        System.out.println(VatRates.percentFor("MA"));  // triggers initialisation
        System.out.println(VatRates.percentFor("ES"));  // already initialised

        var first = new Invoice();
        var second = new Invoice();
        System.out.println(first.number + " " + second.number + " of " + Invoice.created());
    }
}`,
          highlight: [7, 8, 9, 18],
          output: `main starts
Loading VAT rates
20
21
1 2 of 2`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Static methods are not overridden',
          text: 'A subclass can declare a static method with the same signature, but that **hides** the parent\'s method instead of overriding it: which one runs depends on the declared type at compile time, not on the object. Calling a static method through an instance (`invoice.created()`) compiles, with a warning in most IDEs, and hides this. Always call static members through the class name. See [Inheritance and polymorphism](/java/inheritance-and-polymorphism/).',
        },
      ],
    },
    {
      id: 'nested-classes',
      title: 'Static nested classes versus inner classes',
      blocks: [
        {
          type: 'p',
          text: 'A class declared inside another class is a **nested class**. With `static`, it is a *static nested class*: an ordinary class that happens to live in the outer class\'s namespace (`Order.Line`) and can see its private members. Without `static`, it is an **inner class**: every instance carries a hidden reference to an instance of the outer class, and you can only create one from an outer object.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'NestedDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class NestedDemo {
    static class Order {
        private final String customer;
        private final List<Line> lines = new ArrayList<>();

        Order(String customer) {
            this.customer = customer;
        }

        static class Line {                       // static nested: no outer instance
            final String product;
            final int quantity;

            Line(String product, int quantity) {
                this.product = product;
                this.quantity = quantity;
            }
        }

        class Receipt {                           // inner: tied to one Order
            String header() {
                return "Receipt for " + customer + ", " + lines.size() + " line(s)";
            }
        }

        void add(Line line) {
            lines.add(line);
        }
    }

    public static void main(String[] args) {
        var line = new Order.Line("Mint tea", 2);      // no Order needed
        var order = new Order("Amal");
        order.add(line);

        Order.Receipt receipt = order.new Receipt();   // needs an Order
        System.out.println(receipt.header());
    }
}`,
          highlight: [13, 23, 25, 35, 39],
          output: 'Receipt for Amal, 1 line(s)',
        },
        {
          type: 'list',
          items: [
            '**Prefer static nested classes.** An inner class keeps its outer object alive as long as it lives, a classic memory leak when the inner object is cached or handed to another thread, and it makes serialisation and frameworks awkward.',
            'Use an inner class only when each instance really belongs to one outer instance and needs its state, as `Receipt` does here.',
            'Nested records, enums and interfaces are implicitly static. That is why the `record` DTOs nested in controllers throughout this course need no `static` keyword.',
            'Spring and Jackson can\'t instantiate an inner class on their own (there is no outer instance to give it), so nested configuration or DTO classes must be static.',
          ],
        },
      ],
    },
    {
      id: 'final',
      title: 'final: assigned once, not overridden, not extended',
      blocks: [
        {
          type: 'table',
          head: ['On a…', '`final` means', 'Typical use'],
          rows: [
            ['local variable or parameter', 'it can be assigned only once', 'documenting intent; most teams rely on *effectively final* instead of writing it'],
            ['field', 'it must be assigned exactly once, by the end of every constructor', 'dependencies and state that never changes: the default for fields'],
            ['method', 'subclasses can\'t override it', 'protecting a step a subclass must not change (template methods)'],
            ['class', 'no class can extend it', '`String`, `Integer`, records, value types, utility classes'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'FinalDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class FinalDemo {
    static final class Project {                 // final class: no subclasses
        private final String name;               // final field: set once
        private final List<String> members = new ArrayList<>();

        Project(String name) {
            this.name = name;                    // every constructor must assign it
        }

        void addMember(String member) {
            members.add(member);                 // the list changes, the field doesn't
        }

        List<String> members() {
            return List.copyOf(members);
        }
    }

    public static void main(String[] args) {
        final var project = new Project("TaskFlow");
        project.addMember("Karim");
        project.addMember("Sara");
        // project = new Project("Other");       // doesn't compile: final variable
        System.out.println(project.name + " " + project.members());
    }
}`,
          highlight: [5, 6, 14],
          output: 'TaskFlow [Karim, Sara]',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'final is not immutable',
          text: '`final` freezes the **reference**, not the object. A `final List<String>` can still gain elements, exactly like a `const` array in TypeScript. To make the object itself unchangeable, use immutable types (`List.of`, `List.copyOf`, records with immutable components). See [Immutability](/java/immutability/).',
        },
        {
          type: 'p',
          text: 'In a Spring bean, mark injected dependencies `private final` and assign them in the constructor. The compiler then guarantees that every dependency is set and never replaced, which is one of the reasons constructor injection beats field injection.',
        },
      ],
    },
    {
      id: 'constants-and-effectively-final',
      title: 'Constants, and effectively final',
      blocks: [
        {
          type: 'p',
          text: 'A **constant** is a `static final` field, named in `UPPER_SNAKE_CASE`. If its type is a primitive or `String` and its value is known at compile time, it is a *compile-time constant* and the compiler copies the value into every class that uses it ([Types and variables](/java/types-and-variables/) shows the consequence). Fields in an interface are implicitly `public static final`, but an interface full of constants is an old anti-pattern: put constants in the class they belong to.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskLimits.java',
          code: `import java.time.Duration;
import java.util.List;
import java.util.Set;

public final class TaskLimits {
    public static final int MAX_TITLE_LENGTH = 120;                 // compile-time constant
    public static final Duration DEFAULT_REMINDER = Duration.ofHours(24);
    public static final Set<String> PRIORITIES = Set.of("LOW", "MEDIUM", "HIGH");
    public static final List<String> DEFAULT_LABELS = List.of("backend", "frontend");

    private TaskLimits() {                                          // no instances
    }

    public static boolean isValidTitle(String title) {
        return title != null && !title.isBlank() && title.length() <= MAX_TITLE_LENGTH;
    }
}`,
          caption: 'A **utility class**: `final`, a private constructor, only static members. The JDK has many (`Math`, `Objects`, `Collections`).',
        },
        {
          type: 'p',
          text: 'A local variable is **effectively final** if it is never reassigned after its initialisation, even without the keyword. Lambdas and anonymous or local classes may only capture local variables that are final or effectively final. The reason: the lambda receives a *copy* of the value and may run later, even on another thread, so Java forbids a variable whose value could change underneath it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Capture.java',
          code: `import java.util.List;

public class Capture {
    public static void main(String[] args) {
        String prefix = "TF-";                  // effectively final: never reassigned
        List<String> ids = List.of("1", "2", "3").stream()
                .map(id -> prefix + id)         // captured by the lambda
                .toList();
        System.out.println(ids);

        int total = 0;
        for (int n : List.of(3, 4, 5)) {
            total += n;                         // reassigned: not effectively final
        }
        // List.of(1).forEach(n -> System.out.println(total));  // doesn't compile
        System.out.println(total);
    }
}`,
          highlight: [5, 7, 13],
          output: `[TF-1, TF-2, TF-3]
12`,
        },
        {
          type: 'code',
          lang: 'text',
          file: 'javac',
          code: `Capture.java:15: error: local variables referenced from a lambda expression must be final or effectively final
        List.of(1).forEach(n -> System.out.println(total));  // doesn't compile
                                                   ^
1 error`,
          caption: 'The error you get if you uncomment that line. Fix it by computing the value into a new variable, or by using a stream (`mapToInt(...).sum()`).',
        },
      ],
    },
    {
      id: 'static-and-testing',
      title: 'Why static state hurts, and what Spring does instead',
      blocks: [
        {
          type: 'p',
          text: 'Static methods that are pure functions of their arguments are fine: `TaskLimits.isValidTitle(title)` is easy to test. The trouble starts with **static mutable state** (a static counter, cache or "current user") and **static dependencies** (a method that calls `LocalDate.now()` or a static `Database.query(...)` inside).',
        },
        {
          type: 'list',
          items: [
            'Static state is global state: one test leaves a value behind and another test fails, depending on the order they run in.',
            'It is shared by every thread, so a Spring application serving many requests at once needs it to be thread-safe.',
            'A static call is hard-wired: you can\'t pass a fake to the code that uses it. (Mockito\'s `mockStatic` exists, but needing it is usually a design smell.)',
          ],
        },
        {
          type: 'compare',
          title: 'Make it a bean and inject it',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class InvoiceNumbers {
  private next = 1;

  constructor(private readonly clock: Clock) {}

  nextNumber(): string {
    const year = this.clock.today().getFullYear();
    return \`INV-\${year}-\${this.next++}\`;
  }
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'spring',
            file: 'InvoiceNumbers.java',
            code: `package com.taskflow.billing;

import java.time.Clock;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Component;

@Component
public class InvoiceNumbers {
    private final AtomicInteger next = new AtomicInteger(1);  // instance state, thread-safe
    private final Clock clock;

    public InvoiceNumbers(Clock clock) {
        this.clock = clock;
    }

    public String nextNumber() {
        int year = LocalDate.now(clock).getYear();
        return "INV-%d-%d".formatted(year, next.getAndIncrement());
    }
}`,
          },
          note: 'Spring creates one instance (a *singleton bean*) and injects it wherever it\'s needed. That gives you "one per application" without `static`, and a test can build its own instance with a fixed clock.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvoiceNumbersTest.java',
          code: `package com.taskflow.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class InvoiceNumbersTest {

    @Test
    void numbersIncreaseAndUseTheCurrentYear() {
        var clock = Clock.fixed(Instant.parse("2026-03-15T10:00:00Z"), ZoneOffset.UTC);
        var numbers = new InvoiceNumbers(clock);            // fresh state per test

        assertThat(numbers.nextNumber()).isEqualTo("INV-2026-1");
        assertThat(numbers.nextNumber()).isEqualTo("INV-2026-2");
    }
}`,
          caption: 'No Spring context, no static reset between tests: a new object per test. The application would declare a `Clock` bean, such as `Clock.systemUTC()`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'A good rule for Spring code: `static` for constants, pure helpers and factory methods; beans for anything with state or dependencies. If you are tempted to write a static singleton (`Registry.getInstance()`), you probably want a bean. See [Singleton](/principles/singleton/) and [Beans, scopes and lifecycle](/spring/beans-and-scopes/).',
        },
      ],
    },
  ],
  takeaways: [
    'Static members belong to the class; a class is initialised lazily on first use, running static initialisers in source order.',
    'Prefer static nested classes: inner classes hold a hidden reference to their outer instance.',
    '`final` means assigned once (variables, fields), not overridable (methods) or not extendable (classes). It freezes references, not objects.',
    'Lambdas capture only effectively final local variables, because they get a copy of the value.',
    'Keep `static` for constants and pure helpers; put state and dependencies in Spring beans so tests can create fresh instances.',
  ],
  interview: [
    {
      q: 'What is the difference between a static nested class and an inner class?',
      a: 'A static nested class is an ordinary class scoped inside another one: it needs no outer instance and can be created anywhere with `new Outer.Nested()`. An inner class has an implicit reference to an instance of the outer class, so it can read that instance\'s fields, but it must be created from an outer object and it keeps that object alive. I default to static nested classes, because the hidden reference causes memory leaks and frameworks like Jackson and Spring can\'t instantiate inner classes.',
    },
    {
      q: 'Can you override a static method?',
      a: 'No. A subclass can declare a static method with the same signature, but that hides the parent\'s method rather than overriding it. The call is resolved at compile time from the declared type, so there is no dynamic dispatch: `Parent p = new Child(); p.staticMethod()` runs the parent\'s version. That is also why calling static methods through an instance is misleading.',
    },
    {
      q: 'What is the difference between `final` and immutable?',
      a: '`final` on a variable or field means the reference can be assigned only once; the object it points to can still change if it is mutable, like a `final ArrayList`. Immutable means the object\'s state can\'t change after construction: all fields final, no setters, mutable components copied defensively, and usually a final class so a subclass can\'t add mutable state. `String` and records with immutable components are immutable; a final field holding a mutable list is not.',
    },
    {
      q: 'Why do variables captured by a lambda have to be effectively final?',
      a: 'A lambda captures the value of a local variable, not the variable itself, because local variables live on the stack of a method that may have returned by the time the lambda runs. If the variable could still change, the copy and the original could disagree, and with threads it would be a data race. Requiring final or effectively final makes the copy always correct. If you need to accumulate, use a stream reduction or an explicit object such as an `AtomicInteger`.',
    },
    {
      q: 'Why is static state a problem in a Spring application?',
      a: 'It is global and shared: every request thread sees it, so it must be thread-safe, and every test in the same JVM sees it, so tests leak state into each other. Code that calls static methods with side effects or hidden dependencies, like `LocalDate.now()`, can\'t be given a fake. Spring already gives you one shared instance through singleton beans, so I keep state in beans and inject dependencies such as a `Clock`.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizStatic.java',
        code: `public class QuizStatic {
    static class Ticket {
        static int issued = 0;
        int id;

        Ticket() {
            issued++;
            id = issued;
        }
    }

    public static void main(String[] args) {
        var a = new Ticket();
        var b = new Ticket();
        var c = new Ticket();
        System.out.println(a.id + " " + c.id + " " + Ticket.issued);
    }
}`,
        output: '1 3 3',
      },
      options: ['`1 3 3`', '`1 1 1`', '`3 3 3`', '`1 3 1`'],
      answer: 0,
      explain: '`issued` is static, so the three tickets share one counter, while `id` is an instance field that keeps the value at the time each ticket was created. Answering `3 3 3` mixes the two up.',
    },
    {
      q: 'Given `final List<String> tags = new ArrayList<>();`, which line compiles?',
      options: [
        '`tags = new ArrayList<>();`',
        '`tags.add("urgent");`',
        'Neither: `final` makes the list read-only',
        'Both, `final` only affects fields',
      ],
      answer: 1,
      explain: '`final` stops the variable from being reassigned, but the `ArrayList` object is still mutable. For a read-only list you need an unmodifiable one, such as `List.of(...)`.',
    },
    {
      q: 'Why should a nested DTO or configuration class in a Spring controller be `static` (or a record)?',
      options: [
        'Static classes are faster',
        'An inner class needs an instance of the outer class, which Jackson or Spring can\'t provide',
        'Non-static nested classes can\'t have fields',
        'Spring only scans static classes',
      ],
      answer: 1,
      explain: 'An inner class can only be constructed from an outer instance (`outer.new Inner()`), and the framework has none to use. Static nested classes and records (which are implicitly static) have no such requirement.',
    },
    {
      q: 'When does a static initialiser block run?',
      options: [
        'When the JVM starts, for every class on the classpath',
        'Every time an instance is created',
        'Once, when the class is first initialised, for example on its first static method call or instantiation',
        'Only if you call it explicitly',
      ],
      answer: 2,
      explain: 'Classes are initialised lazily, on first active use, and the static initialiser runs exactly once at that moment. Running at JVM start for every class would make startup very slow; instance initialisation is what runs per object.',
    },
  ],
  sources: [
    {
      title: 'Understanding Class Members (The Java Tutorials)',
      url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/classvars.html',
    },
    { title: 'Nested Classes (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/nested.html' },
    {
      title: 'Java Language Specification, §4.12.4 final Variables (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.12.4',
    },
    {
      title: 'Java Language Specification, §12.4 Initialization of Classes and Interfaces (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.4',
    },
  ],
  related: ['java/immutability', 'java/lambdas', 'spring/beans-and-scopes', 'principles/singleton', 'java/testing-junit'],
  glossary: [
    {
      term: 'Inner class',
      definition: 'A non-static nested class whose instances hold an implicit reference to an instance of the enclosing class.',
    },
    {
      term: 'Effectively final',
      definition: 'A local variable that is never reassigned after initialisation, so lambdas and local classes may capture it without the `final` keyword.',
    },
    {
      term: 'Utility class',
      definition: 'A `final` class with a private constructor and only static members, such as `Math` or `Objects`.',
    },
  ],
};

export default lesson;

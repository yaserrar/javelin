import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'inheritance-and-polymorphism',
  title: 'Inheritance and polymorphism',
  summary: '`extends` and `super`, constructor chaining, overriding and dynamic dispatch, the overloading-versus-overriding interview classic, casts and `instanceof`, `Object` at the root, and why inheritance breaks so easily.',
  level: 'core',
  minutes: 14,
  objectives: [
    'Extend a class, chain constructors with `super(...)` and know the construction order',
    'Override methods correctly with `@Override`, and explain dynamic dispatch',
    'Tell overloading (chosen at compile time) from overriding (chosen at run time) on any code sample',
    'Upcast, downcast and test types with `instanceof` without risking a `ClassCastException`',
    'Explain the fragile base class problem and why Spring can\'t proxy `final` methods',
  ],
  prerequisites: ['java/classes-and-objects', 'java/packages-and-access'],
  sections: [
    {
      id: 'extends-and-super',
      title: 'extends, super and constructor chaining',
      blocks: [
        {
          type: 'p',
          text: 'A class **extends** exactly one other class (single inheritance) and inherits its fields and methods. The parent is the *superclass*, the child the *subclass*. The subclass can add members, override methods, and reach the parent\'s version with `super.method()`. It does **not** inherit constructors, and it can\'t touch the parent\'s `private` members even though they exist in every object.',
        },
        {
          type: 'p',
          text: 'Every constructor starts by running a superclass constructor. Write `super(...)` as the first statement to choose one; if you don\'t, the compiler inserts `super()`. So if the parent has no no-argument constructor, every subclass constructor must call `super(...)` explicitly, or it doesn\'t compile. Construction runs top-down: `Object`, then the parent, then the child.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Chaining.java',
          code: `public class Chaining {
    static class Notification {
        protected final String recipient;

        Notification(String recipient) {
            this.recipient = recipient;
            System.out.println("Notification(" + recipient + ")");
        }

        String render() {
            return "Hello " + recipient;
        }
    }

    static class EmailNotification extends Notification {
        private final String subject;

        EmailNotification(String recipient, String subject) {
            super(recipient);                              // must come first
            this.subject = subject;
            System.out.println("EmailNotification(" + subject + ")");
        }

        @Override
        String render() {
            return "[" + subject + "] " + super.render();  // reuse the parent's version
        }
    }

    public static void main(String[] args) {
        var email = new EmailNotification("Amal", "Task assigned");
        System.out.println(email.render());
    }
}`,
          highlight: [15, 19, 24, 26],
          output: `Notification(Amal)
EmailNotification(Task assigned)
[Task assigned] Hello Amal`,
        },
        {
          type: 'compare',
          title: 'The syntax is almost the same as TypeScript',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `class EmailNotification extends Notification {
  constructor(recipient: string, private subject: string) {
    super(recipient);
  }

  override render(): string {
    return \`[\${this.subject}] \${super.render()}\`;
  }
}`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'fragment',
            code: `class EmailNotification extends Notification {
    private final String subject;

    EmailNotification(String recipient, String subject) {
        super(recipient);
        this.subject = subject;
    }

    @Override
    String render() {
        return "[" + subject + "] " + super.render();
    }
}`,
          },
          note: 'TypeScript\'s `override` keyword and Java\'s `@Override` annotation do the same job: the compiler fails if nothing is actually overridden.',
        },
      ],
    },
    {
      id: 'overriding',
      title: 'Overriding and dynamic dispatch',
      blocks: [
        {
          type: 'p',
          text: 'A subclass **overrides** a method by declaring one with the same name and parameter types. At run time, a call goes to the version of the object\'s **actual class**, whatever the declared type of the variable: this is **dynamic dispatch**, and it is what makes **polymorphism** work. One loop over `List<PaymentMethod>` runs a different `feeCents` for each element.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Dispatch.java',
          code: `import java.util.List;

public class Dispatch {
    static class PaymentMethod {
        long feeCents(long amountCents) {
            return 0;
        }

        String name() {
            return "generic";
        }
    }

    static class Card extends PaymentMethod {
        @Override
        long feeCents(long amountCents) {
            return amountCents * 2 / 100;          // 2%
        }

        @Override
        String name() {
            return "card";
        }
    }

    static class CashOnDelivery extends PaymentMethod {
        @Override
        long feeCents(long amountCents) {
            return 1_500;                          // flat 15 MAD
        }

        @Override
        String name() {
            return "cash on delivery";
        }
    }

    public static void main(String[] args) {
        List<PaymentMethod> methods = List.of(new PaymentMethod(), new Card(), new CashOnDelivery());
        for (PaymentMethod method : methods) {     // declared type: PaymentMethod
            System.out.println(method.name() + ": " + method.feeCents(50_000));
        }
    }
}`,
          highlight: [16, 40, 41],
          output: `generic: 0
card: 1000
cash on delivery: 1500`,
        },
        {
          type: 'list',
          items: [
            'The parameter types must match exactly. The return type may be a subtype (*covariant return*): a `Card copy()` can override a `PaymentMethod copy()`.',
            'An override can\'t be less visible (a `public` method stays `public`) and can\'t declare broader checked exceptions.',
            '`private`, `static` and `final` methods are not overridden. Private methods are invisible to the subclass, static ones are *hidden*, final ones are locked.',
            '**Fields are not polymorphic.** A subclass field with the same name *hides* the parent\'s field, and which one you read depends on the declared type. Never redeclare a parent\'s field.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Always write @Override',
          text: 'Without it, a typo or a wrong parameter type silently creates a **new** method instead of an override. The classic case: `public boolean equals(Task other)` overloads `equals(Object)` instead of overriding it, so `HashSet` and `List.contains` never call it. With `@Override` the compiler reports the mistake. See [equals, hashCode and toString](/java/equals-hashcode-tostring/).',
        },
      ],
    },
    {
      id: 'overloading-vs-overriding',
      title: 'Overloading versus overriding',
      blocks: [
        {
          type: 'p',
          text: 'This is an interview classic because the two look similar and follow opposite rules. **Overloading** is several methods with the same name and *different parameter lists*; the compiler picks one, using the **declared (static) types** of the arguments. **Overriding** is a subclass replacing a method with the *same signature*; the JVM picks it at run time, using the **actual class of the receiver** (the object before the dot).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'OverloadVsOverride.java',
          code: `public class OverloadVsOverride {
    static class Auditor {
        String log(Object value) {
            return "Auditor/Object";
        }

        String log(String value) {                  // overload
            return "Auditor/String";
        }
    }

    static class SecureAuditor extends Auditor {
        @Override
        String log(Object value) {                  // override of log(Object)
            return "SecureAuditor/Object";
        }
    }

    public static void main(String[] args) {
        Auditor auditor = new SecureAuditor();
        Object message = "task created";            // declared Object, really a String

        System.out.println(auditor.log("task created"));
        System.out.println(auditor.log(message));
    }
}`,
          highlight: [20, 21, 23, 24],
          output: `Auditor/String
SecureAuditor/Object`,
        },
        {
          type: 'p',
          text: 'Read it in two steps. First, at compile time, the compiler looks at the declared types: `log("task created")` has a `String` argument, so it picks `log(String)`; `log(message)` has an `Object` argument, so it picks `log(Object)`. Second, at run time, the JVM finds the most specific override of the chosen method in the object\'s class. `SecureAuditor` doesn\'t override `log(String)`, so the first call runs `Auditor`\'s; it does override `log(Object)`, so the second call runs its version.',
        },
        {
          type: 'table',
          head: ['', 'Overloading', 'Overriding'],
          rows: [
            ['What differs', 'the parameter list', 'nothing: same signature, in a subclass'],
            ['Decided', 'at compile time', 'at run time'],
            ['Based on', 'declared types of the arguments', 'actual class of the receiver object'],
            ['Return type', 'can be anything', 'same or a subtype (covariant)'],
            ['Also called', 'static or compile-time polymorphism', 'dynamic or run-time polymorphism'],
          ],
        },
      ],
    },
    {
      id: 'casts-and-instanceof',
      title: 'Upcasting, downcasting and instanceof',
      blocks: [
        {
          type: 'p',
          text: '**Upcasting** (treating a `Card` as a `PaymentMethod`) is implicit and always safe. **Downcasting** goes the other way and needs an explicit cast: `(Card) method`. It is checked at run time, and if the object isn\'t really a `Card`, the JVM throws `ClassCastException`. This is a real difference from TypeScript, where `as Card` is only a compile-time assertion and never fails at run time.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Casting.java',
          code: `public class Casting {
    static class PaymentMethod {}

    static class Card extends PaymentMethod {
        String last4() {
            return "4242";
        }
    }

    static class Cash extends PaymentMethod {}

    static String describe(PaymentMethod method) {
        if (method instanceof Card card) {          // test and bind in one step
            return "card ending " + card.last4();
        }
        return "other";
    }

    public static void main(String[] args) {
        PaymentMethod method = new Card();          // upcast: implicit
        System.out.println(describe(method));
        System.out.println(describe(new Cash()));

        PaymentMethod cash = new Cash();
        try {
            Card card = (Card) cash;                // downcast: checked at run time
            System.out.println(card.last4());
        } catch (ClassCastException e) {
            System.out.println("ClassCastException");
        }
    }
}`,
          highlight: [13, 20, 26],
          output: `card ending 4242
other
ClassCastException`,
        },
        {
          type: 'p',
          text: '`method instanceof Card card` is **pattern matching for instanceof** (Java 16): if the test succeeds, `card` is already typed and cast. Use it instead of the old `instanceof` plus cast. But a chain of `instanceof` checks on your own types is often a sign that the behaviour belongs in an overridden method, or that the hierarchy should be a sealed type checked by a `switch`: see [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
      ],
    },
    {
      id: 'object-root',
      title: 'Object, the root of every class',
      blocks: [
        {
          type: 'p',
          text: 'A class without `extends` implicitly extends `java.lang.Object`, so every object has its methods. That is why a `List<Object>` can hold anything and why every class can be printed or put in a `HashMap`.',
        },
        {
          type: 'table',
          head: ['Method', 'Default behaviour', 'Override it?'],
          rows: [
            ['`equals(Object)`', 'identity, like `==`', 'for value-like classes, always together with `hashCode`'],
            ['`hashCode()`', 'an identity-based number', 'whenever you override `equals`'],
            ['`toString()`', '`ClassName@hexHash`', 'usually, for logs and debugging'],
            ['`getClass()`', 'the run-time class', 'can\'t: it is `final`'],
            ['`wait`, `notify`, `notifyAll`', 'low-level thread coordination', 'can\'t: `final`; prefer `java.util.concurrent`'],
            ['`clone()`, `finalize()`', 'copying; cleanup before GC', 'avoid: copy constructors are clearer, `finalize` is deprecated'],
          ],
        },
        {
          type: 'p',
          text: 'Java has single inheritance of **classes** but multiple inheritance of **types**: a class extends one class and can implement many interfaces. That is the subject of [Abstract classes and interfaces](/java/abstract-classes-and-interfaces/).',
        },
      ],
    },
    {
      id: 'fragile-base-class',
      title: 'Why inheritance breaks: the fragile base class',
      blocks: [
        {
          type: 'p',
          text: 'Inheritance couples the subclass to the parent\'s **implementation**, not just its public contract. A subclass that overrides a method relies on when and how the parent calls it, which is usually undocumented. The parent can change in a harmless-looking way and break every subclass: the **fragile base class problem**.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Fragile.java',
          code: `import java.util.Collection;
import java.util.HashSet;
import java.util.List;

public class Fragile {
    static class CountingSet extends HashSet<String> {
        int added = 0;

        @Override
        public boolean add(String value) {
            added++;
            return super.add(value);
        }

        @Override
        public boolean addAll(Collection<? extends String> values) {
            added += values.size();
            return super.addAll(values);         // which, inside, calls add() again
        }
    }

    public static void main(String[] args) {
        var tags = new CountingSet();
        tags.addAll(List.of("backend", "urgent", "bug"));
        System.out.println(tags.added);          // expected 3
    }
}`,
          highlight: [17, 18],
          output: '6',
          caption: '`HashSet.addAll` happens to be implemented by calling `add` for each element, so every element is counted twice. Nothing in the `addAll` contract says so.',
        },
        {
          type: 'list',
          items: [
            '**Prefer composition**: wrap a `Set` in a field and forward calls to it. The wrapper depends only on the public contract. See [Composition over inheritance](/principles/composition-over-inheritance/).',
            '**Design for inheritance or prohibit it**: if a class isn\'t meant to be extended, make it `final`. If it is, document which methods call which, and make the rest `final`.',
            '**Don\'t call overridable methods from a constructor.** The parent constructor runs before the subclass fields are assigned, so the override sees `null` and `0`.',
            'A subclass must keep the parent\'s promises, so that it can be used anywhere the parent is expected: the [Liskov substitution](/principles/liskov-substitution/) principle.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ConstructorTrap.java',
          code: `public class ConstructorTrap {
    static class Report {
        Report() {
            System.out.println("Title: " + title());   // calls the override too early
        }

        String title() {
            return "Report";
        }
    }

    static class ProjectReport extends Report {
        private final String project;

        ProjectReport(String project) {
            super();                                    // runs before this.project is set
            this.project = project;
        }

        @Override
        String title() {
            return "Report for " + project;
        }
    }

    public static void main(String[] args) {
        System.out.println(new ProjectReport("TaskFlow").title());
    }
}`,
          highlight: [4, 16],
          output: `Title: Report for null
Report for TaskFlow`,
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Inheritance under Spring\'s annotations',
          text: 'Spring implements `@Transactional`, `@Cacheable` and `@Async` with proxies. For a bean class without interfaces (and by default in Spring Boot), the proxy is a **subclass generated at run time** that overrides your methods to add the behaviour. So `final` methods can\'t be advised (the annotation is silently ignored, and the call runs on the proxy instance itself, whose injected fields are `null`) and `final` classes can\'t be proxied. Inheritance you never wrote is at work. See [Decorator and proxy](/principles/decorator-and-proxy/).',
        },
      ],
    },
  ],
  takeaways: [
    'A class extends one class; constructors are not inherited, and every constructor starts with `super(...)`, written or implicit.',
    'Overriding is resolved at run time from the object\'s class (dynamic dispatch); overloading is resolved at compile time from declared argument types.',
    'Always write `@Override`; fields, static methods and private methods are never polymorphic.',
    'Downcasts are checked at run time and can throw `ClassCastException`; use `instanceof` patterns, or better, a polymorphic method or a sealed type.',
    'Inheritance couples you to the parent\'s implementation: prefer composition, make classes `final` unless designed for extension, never call overridable methods from constructors.',
  ],
  interview: [
    {
      q: 'What is the difference between overloading and overriding?',
      a: 'Overloading means several methods with the same name and different parameter lists in one class or hierarchy; the compiler picks one from the declared types of the arguments, so it is compile-time polymorphism. Overriding means a subclass redefines a method with the same signature; the JVM picks the implementation from the actual class of the object at run time, which is dynamic dispatch. The trap is mixing them: an argument declared as `Object` selects the `Object` overload even when it holds a `String`, and only then does overriding choose the subclass version of that overload.',
    },
    {
      q: 'What are the rules for overriding a method in Java?',
      a: 'Same name and parameter types; a return type that is the same or a subtype; access that is the same or wider; no new or broader checked exceptions. Private, static and final methods can\'t be overridden: private ones aren\'t inherited, static ones are hidden, final ones are locked. I always add `@Override` so the compiler catches a signature that accidentally overloads instead.',
    },
    {
      q: 'Why is calling an overridable method from a constructor dangerous?',
      a: 'The superclass constructor runs before the subclass\'s fields are initialised. If it calls a method the subclass overrides, the override runs on a half-built object and sees `null` or zero for its fields, even `final` ones. The fix is to call only `private` or `final` methods from constructors, or to use a static factory that finishes initialisation after construction.',
    },
    {
      q: 'What is the fragile base class problem, and how do you avoid it?',
      a: 'A subclass depends on implementation details of its superclass, such as which public methods call which. When the superclass changes, even without changing its API, subclasses can break, like a counting `HashSet` subclass that double-counts because `addAll` calls `add`. I avoid it by preferring composition and delegation, making classes `final` unless they are designed and documented for extension, and keeping inheritance hierarchies shallow, mostly abstract base classes I control.',
    },
    {
      q: 'Why can\'t Spring apply `@Transactional` to a `final` method?',
      a: 'For classes, Spring creates a CGLIB proxy, which is a subclass generated at run time that overrides each public method to start and commit the transaction around a call to the real bean. A `final` method can\'t be overridden, so the proxy can\'t intercept it: the call runs without a transaction and with no error, and because it executes on the proxy instance rather than the real bean, injected fields are `null` and it often ends in a `NullPointerException`. A `final` class can\'t be proxied at all. Self-invocation is a related trap: a call through `this` goes to the target object, not the proxy, so it skips the transaction too.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizDispatch.java',
        code: `public class QuizDispatch {
    static class Task {
        String label() { return "task"; }
    }

    static class Bug extends Task {
        @Override
        String label() { return "bug"; }
    }

    static String describe(Task t) { return "Task:" + t.label(); }

    static String describe(Bug b) { return "Bug:" + b.label(); }

    public static void main(String[] args) {
        Task item = new Bug();
        System.out.println(describe(item));
    }
}`,
        output: 'Task:bug',
      },
      options: ['`Bug:bug`', '`Task:task`', '`Task:bug`', '`Bug:task`'],
      answer: 2,
      explain: 'The overload is chosen at compile time from the declared type `Task`, so `describe(Task)` runs. Inside it, `t.label()` is dispatched at run time to `Bug`\'s override. `Bug:bug` assumes overloads are chosen at run time, which they are not.',
    },
    {
      q: 'A parent class has only the constructor `Account(String owner)`. What must a subclass constructor do?',
      options: [
        'Nothing, Java inherits the parent\'s constructor',
        'Call `super(owner)` (or another `super(...)`) as its first statement',
        'Call `this(owner)`',
        'Declare the `owner` field again',
      ],
      answer: 1,
      explain: 'Constructors are not inherited, and without an explicit call the compiler inserts `super()`, which doesn\'t exist here. So the subclass must call `super(...)` with arguments, first.',
    },
    {
      q: 'What happens when `(Card) payment` runs and `payment` is actually a `Cash` object?',
      options: [
        'The compiler rejects it',
        'It returns `null`',
        'It throws `ClassCastException` at run time',
        'It works, and calls on the result fail later',
      ],
      answer: 2,
      explain: 'Downcasts compile when the types are related, and are checked by the JVM at run time. Unlike TypeScript\'s `as`, a wrong Java cast fails immediately with `ClassCastException`.',
    },
    {
      q: 'Which of these is polymorphic (resolved from the object\'s run-time class)?',
      options: [
        'A field with the same name in the subclass',
        'A static method with the same signature in the subclass',
        'A public instance method overridden in the subclass',
        'A private method with the same signature in the subclass',
      ],
      answer: 2,
      explain: 'Only overridden instance methods use dynamic dispatch. Fields and static methods with the same name are hidden, and resolved from the declared type; private methods aren\'t inherited, so a same-named method in the subclass is unrelated.',
    },
  ],
  sources: [
    { title: 'Inheritance (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/IandI/subclasses.html' },
    {
      title: 'Overriding and Hiding Methods (The Java Tutorials)',
      url: 'https://docs.oracle.com/javase/tutorial/java/IandI/override.html',
    },
    {
      title: 'Java Language Specification, §8.4.8 Inheritance, Overriding, and Hiding (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.4.8',
    },
    { title: 'Object (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html' },
    {
      title: 'Spring Framework: Proxying Mechanisms',
      url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html',
    },
  ],
  related: [
    'java/abstract-classes-and-interfaces',
    'principles/composition-over-inheritance',
    'principles/liskov-substitution',
    'java/sealed-and-pattern-matching',
    'spring/transactions',
  ],
  glossary: [
    {
      term: 'Dynamic dispatch',
      definition: 'Choosing which override of a method to run at run time, from the actual class of the object it is called on.',
    },
    {
      term: 'Fragile base class problem',
      definition: 'Subclasses breaking when a superclass changes its implementation, because they depended on details such as which methods call which.',
    },
    {
      term: 'Covariant return type',
      definition: 'An overriding method returning a subtype of the overridden method\'s return type.',
    },
  ],
};

export default lesson;

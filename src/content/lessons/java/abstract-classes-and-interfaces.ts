import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'abstract-classes-and-interfaces',
  title: 'Abstract classes and interfaces',
  summary: 'Abstract classes for shared state and skeletons, interfaces with default, static and private methods, the default-method diamond, and why Java interfaces are real run-time types while TypeScript\'s vanish.',
  level: 'core',
  minutes: 13,
  objectives: [
    'Write an abstract class with abstract and concrete methods, and know why it can\'t be instantiated',
    'Design interfaces with default, static and private methods, and implement several at once',
    'Resolve a default-method conflict between two interfaces with `X.super.method()`',
    'Choose between an abstract class and an interface, and defend the choice in an interview',
    'Explain the difference between TypeScript\'s structural, erased interfaces and Java\'s nominal, run-time ones, and what it means for dependency injection',
  ],
  prerequisites: ['java/inheritance-and-polymorphism'],
  sections: [
    {
      id: 'abstract-classes',
      title: 'Abstract classes: a partial implementation',
      blocks: [
        {
          type: 'p',
          text: 'An **abstract class** is a class marked `abstract`: you can\'t create it with `new`, only extend it. It may declare **abstract methods**, which have no body and must be implemented by every concrete subclass. Unlike an interface, it can hold instance fields, constructors and `protected` helpers, so it is the place for state and code that every subclass shares.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Exporters.java',
          code: `import java.util.List;

public class Exporters {
    record Task(String title, String status) {}

    static abstract class TaskExporter {
        private final String projectName;                 // shared state

        protected TaskExporter(String projectName) {      // constructor for subclasses
            this.projectName = projectName;
        }

        public final String export(List<Task> tasks) {    // the fixed skeleton
            var out = new StringBuilder(header(projectName));
            for (Task task : tasks) {
                out.append(row(task));
            }
            return out.toString();
        }

        protected abstract String header(String project); // the steps that vary
        protected abstract String row(Task task);
    }

    static class CsvExporter extends TaskExporter {
        CsvExporter(String projectName) {
            super(projectName);
        }

        @Override
        protected String header(String project) {
            return "title,status\\n";
        }

        @Override
        protected String row(Task task) {
            return task.title() + "," + task.status() + "\\n";
        }
    }

    static class MarkdownExporter extends TaskExporter {
        MarkdownExporter(String projectName) {
            super(projectName);
        }

        @Override
        protected String header(String project) {
            return "# " + project + "\\n";
        }

        @Override
        protected String row(Task task) {
            return "- [" + ("DONE".equals(task.status()) ? "x" : " ") + "] " + task.title() + "\\n";
        }
    }

    public static void main(String[] args) {
        var tasks = List.of(new Task("Write spec", "DONE"), new Task("Review PR", "TODO"));
        System.out.print(new CsvExporter("TaskFlow").export(tasks));
        System.out.print(new MarkdownExporter("TaskFlow").export(tasks));
        // new TaskExporter("x") would not compile: the class is abstract
    }
}`,
          highlight: [6, 13, 21, 22],
          output: `title,status
Write spec,DONE
Review PR,TODO
# TaskFlow
- [x] Write spec
- [ ] Review PR`,
          caption: 'A `final` skeleton method calling abstract steps is the [template method](/principles/template-method/) pattern.',
        },
        {
          type: 'p',
          text: 'A class with at least one abstract method must itself be abstract. An abstract class may also have no abstract methods at all, when it only exists to be extended. Its constructor is usually `protected`, since only subclasses call it.',
        },
      ],
    },
    {
      id: 'interfaces',
      title: 'Interfaces: contracts with default, static and private methods',
      blocks: [
        {
          type: 'p',
          text: 'An **interface** declares what a type can do, not how. Its abstract methods are implicitly `public abstract`, its fields are implicitly `public static final` constants, and it has no instance state and no constructors. A class can **implement any number** of interfaces, which is how Java gives you multiple inheritance of type without multiple inheritance of state.',
        },
        {
          type: 'list',
          items: [
            '**Default methods** (Java 8): a method with a body, marked `default`, that implementing classes inherit and may override. They were added so the JDK could grow existing interfaces, for example `Collection.stream()` and `List.sort()`, without breaking every class that implemented them.',
            '**Static methods** (Java 8): helpers and factories called on the interface itself: `List.of(...)`, `Comparator.comparing(...)`. They are not inherited by implementing classes.',
            '**Private methods** (Java 9): helpers shared by default methods, invisible outside the interface.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Notifiers.java',
          code: `import java.util.List;

public class Notifiers {
    interface Notifier {
        void send(String recipient, String message);         // abstract

        default void sendToAll(List<String> recipients, String message) {
            for (String r : recipients) {
                send(r, decorate(message));
            }
        }

        static Notifier console(String channel) {             // static factory
            return (recipient, message) ->
                    System.out.println(channel + " -> " + recipient + ": " + message);
        }

        private String decorate(String message) {             // private helper
            return "[TaskFlow] " + message;
        }
    }

    interface Auditable {
        String auditName();
    }

    static class SmsNotifier implements Notifier, Auditable {  // several interfaces
        @Override
        public void send(String recipient, String message) {
            System.out.println("SMS to " + recipient + ": " + message);
        }

        @Override
        public String auditName() {
            return "sms";
        }
    }

    public static void main(String[] args) {
        Notifier sms = new SmsNotifier();
        sms.sendToAll(List.of("Karim", "Sara"), "Sprint starts Monday");

        Notifier slack = Notifier.console("slack");
        slack.send("Amal", "Build is green");
        System.out.println(((Auditable) sms).auditName());
    }
}`,
          highlight: [7, 13, 18, 27],
          output: `SMS to Karim: [TaskFlow] Sprint starts Monday
SMS to Sara: [TaskFlow] Sprint starts Monday
slack -> Amal: Build is green
sms`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Implementations must be public',
          text: 'Interface methods are public, and an override can\'t reduce visibility. Writing `void send(...)` without `public` in the implementing class is a compile error ("attempting to assign weaker access privileges"). It is the one place where forgetting `public` is caught immediately.',
        },
      ],
    },
    {
      id: 'diamond',
      title: 'The default-method diamond',
      blocks: [
        {
          type: 'p',
          text: 'If a class inherits two default methods with the same signature from two interfaces, Java refuses to guess. Three rules decide, in order:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Classes win.** A method declared in the class or inherited from a superclass beats any default method.',
            '**The more specific interface wins.** If `B extends A` and both define the default, `B`\'s version is used.',
            '**Otherwise it doesn\'t compile** until the class overrides the method. Inside the override it can call a specific parent with `InterfaceName.super.method()`.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Diamond.java',
          code: `public class Diamond {
    interface Billable {
        default String describe() {
            return "billable";
        }
    }

    interface Trackable {
        default String describe() {
            return "trackable";
        }
    }

    static class Timesheet implements Billable, Trackable {
        @Override
        public String describe() {                  // required: both defaults clash
            return Billable.super.describe() + " and " + Trackable.super.describe();
        }
    }

    public static void main(String[] args) {
        System.out.println(new Timesheet().describe());
    }
}`,
          highlight: [16, 17],
          output: 'billable and trackable',
        },
        {
          type: 'code',
          lang: 'text',
          file: 'javac',
          code: `Diamond.java:14: error: types Billable and Trackable are incompatible;
    static class Timesheet implements Billable, Trackable {
           ^
  class Timesheet inherits unrelated defaults for describe() from types Billable and Trackable
1 error`,
          caption: 'What `javac` (JDK 21) reports if `Timesheet` doesn\'t override `describe()`.',
        },
        {
          type: 'p',
          text: 'There is no diamond problem for **state**, because interfaces have no instance fields. That is the main reason Java allows many interfaces but only one superclass.',
        },
      ],
    },
    {
      id: 'functional-interfaces',
      title: 'Functional interfaces',
      blocks: [
        {
          type: 'p',
          text: 'An interface with exactly **one abstract method** is a **functional interface**, and a lambda or method reference can implement it. Default and static methods don\'t count towards the one. `@FunctionalInterface` is optional and only asks the compiler to check the rule. The JDK ships the common shapes in `java.util.function` (`Function`, `Predicate`, `Supplier`, ...); [Lambdas and functional interfaces](/java/lambdas/) covers them.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Discounts.java',
          code: `public class Discounts {
    @FunctionalInterface
    interface DiscountRule {
        long apply(long totalCents);

        default DiscountRule then(DiscountRule next) {
            return total -> next.apply(apply(total));
        }
    }

    public static void main(String[] args) {
        DiscountRule tenPercent = total -> total * 90 / 100;
        DiscountRule minus50Mad = total -> Math.max(0, total - 5_000);

        System.out.println(tenPercent.then(minus50Mad).apply(100_000));
    }
}`,
          highlight: [2, 4, 12, 13],
          output: '85000',
        },
      ],
    },
    {
      id: 'choosing',
      title: 'Abstract class or interface?',
      blocks: [
        {
          type: 'table',
          head: ['', 'Interface', 'Abstract class'],
          rows: [
            ['A class can have', 'many', 'one'],
            ['Instance fields', 'no (only constants)', 'yes'],
            ['Constructors', 'no', 'yes, called by subclasses'],
            ['Member access', 'public (plus private helpers)', 'any: `protected` hooks, `private` state'],
            ['Method bodies', '`default`, `static`, `private`', 'any concrete method, including `final` ones'],
            ['Expresses', '"can do": a capability or a role', '"is a kind of", with a shared partial implementation'],
            ['Typical use', 'service contracts, ports, strategies, callbacks', 'skeletons and template methods: `AbstractList`'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Start with an interface',
          text: 'Interfaces are the lighter commitment: implementers keep their single superclass free, and tests can implement them with a fake or a lambda. Reach for an abstract class only when implementations really share state or a fixed algorithm. The JDK often offers both: the `List` interface, plus `AbstractList` as an optional skeleton.',
        },
        {
          type: 'p',
          text: 'Don\'t add an interface for every class out of habit, though. A Spring service with exactly one implementation and no plans for another doesn\'t need a `TaskServiceImpl` behind a `TaskService` interface: Mockito can mock classes, and Spring can proxy them. Add the interface when there are, or will be, several implementations, or when it marks a boundary such as a port in [hexagonal architecture](/principles/hexagonal-architecture/).',
        },
      ],
    },
    {
      id: 'from-typescript',
      title: 'TypeScript interfaces vanish; Java interfaces don\'t',
      blocks: [
        {
          type: 'p',
          text: 'A TypeScript interface is **structural** and **erased**: any object with the right shape satisfies it, and after compilation it no longer exists, so `x instanceof PaymentGateway` is impossible. A Java interface is **nominal** and **real at run time**: only classes that declare `implements PaymentGateway` are gateways, and the JVM knows it. You can test it with `instanceof`, find it by reflection, and inject by it.',
        },
        {
          type: 'compare',
          title: 'Injecting "a payment gateway"',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `export interface PaymentGateway {
  charge(cents: number): string;
}

// The interface is gone at run time, so Nest needs a token
export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

@Module({
  providers: [{ provide: PAYMENT_GATEWAY, useClass: CmiGateway }],
})
export class PaymentsModule {}

@Injectable()
export class CheckoutService {
  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'spring',
            file: 'CheckoutService.java',
            code: `package com.taskflow.payments;

import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

interface PaymentGateway {
    String charge(long cents);
}

@Component
class CmiGateway implements PaymentGateway {
    @Override
    public String charge(long cents) {
        return "cmi-" + cents;
    }
}

@Service
public class CheckoutService {
    private final PaymentGateway gateway;          // the type is the token

    public CheckoutService(PaymentGateway gateway) {
        this.gateway = gateway;
    }

    public String pay(long cents) {
        return gateway.charge(cents);
    }
}`,
          },
          note: 'Spring finds the bean whose class implements `PaymentGateway`. With two implementations it fails at startup unless you pick one (`@Primary`, `@Qualifier`) or inject them all as `List<PaymentGateway>`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RuntimeTypes.java',
          code: `import java.util.Arrays;

public class RuntimeTypes {
    interface Refundable {
        String refund();
    }

    interface PaymentGateway {
        String charge(long cents);
    }

    static class CardGateway implements PaymentGateway, Refundable {
        public String charge(long cents) { return "charged " + cents; }
        public String refund() { return "refunded"; }
    }

    record LookAlike() {
        String charge(long cents) { return "same shape"; }    // not a PaymentGateway
    }

    public static void main(String[] args) {
        Object gateway = new CardGateway();
        Object lookAlike = new LookAlike();

        System.out.println(gateway instanceof PaymentGateway);
        System.out.println(lookAlike instanceof PaymentGateway);
        if (gateway instanceof Refundable r) {
            System.out.println(r.refund());
        }
        System.out.println(Arrays.stream(CardGateway.class.getInterfaces())
                .map(Class::getSimpleName)
                .toList());
    }
}`,
          highlight: [18, 25, 26, 27],
          output: `true
false
refunded
[PaymentGateway, Refundable]`,
          caption: 'Same method, same shape, but `LookAlike` is not a `PaymentGateway`: Java types are names.',
        },
      ],
    },
  ],
  takeaways: [
    'An abstract class can\'t be instantiated; it holds shared state, constructors and concrete methods, and forces subclasses to implement its abstract methods.',
    'Interfaces declare public contracts; since Java 8 they can have `default` and `static` methods, and since Java 9 `private` helpers, but never instance state.',
    'A class extends one class but implements many interfaces; clashing defaults must be overridden, optionally calling `X.super.method()`.',
    'Prefer interfaces for contracts and roles, abstract classes for skeletons with shared state; don\'t create one-implementation interfaces by reflex.',
    'Java interfaces are nominal and exist at run time, so Spring injects by interface type where NestJS needs a token.',
  ],
  interview: [
    {
      q: 'What is the difference between an abstract class and an interface, and when do you use each?',
      a: 'An abstract class can have state, constructors, any access level and concrete methods, but a class can extend only one. An interface has no instance state or constructors, its members are public, and a class can implement many; since Java 8 it can have default and static methods, and since Java 9 private ones. I use interfaces for contracts and roles, such as a `PaymentGateway` or a repository port, and an abstract class when several implementations share state or a fixed algorithm, like a template method. Often both: an interface for the contract and an abstract skeleton implementation.',
    },
    {
      q: 'Why were default methods added, and what happens when two interfaces define the same default?',
      a: 'They were added in Java 8 so existing interfaces could gain methods, like `Collection.stream()`, without breaking every implementing class. If a class inherits the same default from two unrelated interfaces, it doesn\'t compile until the class overrides the method. Methods from the class hierarchy always win over defaults, and a more specific sub-interface wins over its parent. Inside the override you can delegate to one of them with `Billable.super.describe()`.',
      code: {
        lang: 'java',
        verify: 'compile',
        code: `interface Billable {
    default String describe() { return "billable"; }
}

interface Trackable {
    default String describe() { return "trackable"; }
}

class Timesheet implements Billable, Trackable {
    @Override
    public String describe() {
        return Billable.super.describe();
    }
}`,
      },
    },
    {
      q: 'Does every Spring service need an interface?',
      a: 'No. That habit comes from older Spring, when proxies required interfaces, but CGLIB class proxies and Mockito class mocks made it unnecessary. I add an interface when there are several implementations, when it is a boundary I want to keep stable, such as a port to an external system, or when another module should depend on an abstraction. Otherwise a `FooService` plus a `FooServiceImpl` is ceremony.',
    },
    {
      q: 'How do Java interfaces differ from TypeScript interfaces?',
      a: 'TypeScript interfaces are structural and erased: any object with the right shape fits, and nothing remains at run time. Java interfaces are nominal and reified as types: a class must declare `implements`, and the JVM knows it, so `instanceof`, reflection and dependency injection by type all work. That is why Spring can inject a `PaymentGateway` by its type, while NestJS needs an injection token for an interface.',
    },
  ],
  quiz: [
    {
      q: 'Which of these can an interface declare?',
      options: [
        'A `protected` method that implementing classes override',
        'An instance field that each implementation gets its own copy of',
        'A `private` method used by its default methods',
        'A constructor',
      ],
      answer: 2,
      explain: 'Since Java 9, interfaces can have private methods to share code between default methods. Interface fields are always `public static final` constants, there are no constructors, and members are public, not protected.',
    },
    {
      q: '`class Timesheet implements Billable, Trackable {}`, and both interfaces have `default String describe()`. What happens?',
      options: [
        'The first interface listed wins',
        'The last interface listed wins',
        'It doesn\'t compile until `Timesheet` overrides `describe()`',
        'It compiles, and calling `describe()` throws at run time',
      ],
      answer: 2,
      explain: 'Java never picks by declaration order. Two unrelated defaults with the same signature are a compile error; the class must override the method, and may call `Billable.super.describe()` inside.',
    },
    {
      q: 'Which interface is a functional interface?',
      code: {
        lang: 'java',
        verify: 'compile',
        code: `interface A { void run(); default void log() {} }
interface B { void start(); void stop(); }
interface C { static C create() { return null; } }`,
      },
      options: ['`A`', '`B`', '`C`', 'None of them'],
      answer: 0,
      explain: 'A functional interface has exactly one abstract method; default and static methods don\'t count. `A` has one (`run`), `B` has two, and `C` has none.',
    },
    {
      q: 'An object has a method `charge(long)` but its class doesn\'t declare `implements PaymentGateway`. Is `obj instanceof PaymentGateway` true?',
      options: [
        'Yes, it has the right shape',
        'No: Java types are nominal, the class must declare the interface',
        'Only if `PaymentGateway` is a functional interface',
        'It doesn\'t compile, interfaces can\'t be used with `instanceof`',
      ],
      answer: 1,
      explain: 'Structural matching is the TypeScript habit. In Java a class is a subtype of an interface only if it (or a superclass) declares `implements`. Interfaces exist at run time, so `instanceof` works with them.',
    },
  ],
  sources: [
    {
      title: 'Abstract Methods and Classes (The Java Tutorials)',
      url: 'https://docs.oracle.com/javase/tutorial/java/IandI/abstract.html',
    },
    { title: 'Default Methods (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/IandI/defaultmethods.html' },
    {
      title: 'Java Language Specification, Chapter 9: Interfaces (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-9.html',
    },
    { title: 'JEP 213: Milling Project Coin (private interface methods, Java 9)', url: 'https://openjdk.org/jeps/213' },
  ],
  related: [
    'java/inheritance-and-polymorphism',
    'java/lambdas',
    'principles/template-method',
    'principles/interface-segregation',
    'spring/ioc-and-dependency-injection',
  ],
  glossary: [
    {
      term: 'Abstract class',
      definition: 'A class that can\'t be instantiated and may declare abstract methods that concrete subclasses must implement.',
    },
    {
      term: 'Default method',
      definition: 'An interface method with a body, inherited by implementing classes unless they override it (Java 8).',
    },
    {
      term: 'Functional interface',
      definition: 'An interface with exactly one abstract method, which a lambda or method reference can implement.',
    },
  ],
};

export default lesson;

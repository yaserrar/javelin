import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'classes-and-objects',
  title: 'Classes and objects',
  summary: 'Fields, constructors and `this`, encapsulation without reflexive getters and setters, and what a variable really holds: a reference, which can be shared or `null`.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Declare a class with private fields, constructors and instance methods',
    'Chain overloaded constructors with `this(...)` and know when Java writes a default constructor for you',
    'Protect an object\'s invariants with encapsulation, and decide when a getter or setter is the wrong design',
    'Explain references, aliasing and `null`, and why `==` on objects compares identity',
    'Name the differences from TypeScript classes that trip up a TS developer: nominal types and no public-by-default',
  ],
  prerequisites: ['java/types-and-variables', 'java/methods'],
  sections: [
    {
      id: 'anatomy',
      title: 'Anatomy of a class',
      blocks: [
        {
          type: 'p',
          text: 'A **class** is a template for objects: it declares the **fields** (the state each object carries), the **constructors** (how an object is created) and the **methods** (what it can do). An **object**, or *instance*, is one value created from the class with `new`. You know all of this from TypeScript; the differences are in the details, and the details are what a Java reviewer notices.',
        },
        {
          type: 'compare',
          title: 'The same `Task`, in both languages',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `export class Task {
  private done = false;

  constructor(
    readonly id: number,
    private title: string,
  ) {}

  rename(title: string): void {
    this.title = title;
  }

  complete(): void {
    this.done = true;
  }
}`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'compile',
            code: `public class Task {
    private final long id;
    private String title;
    private boolean done;

    public Task(long id, String title) {
        this.id = id;
        this.title = title;
    }

    public void rename(String title) {
        this.title = title;
    }

    public void complete() {
        this.done = true;
    }
}`,
          },
          note: 'Java has no parameter properties: fields are declared on their own and assigned in the constructor. `final` plays the role of `readonly`. Every member says its access level, because the default is **not** public.',
        },
        {
          type: 'list',
          items: [
            '**Fields** have a type and an optional initialiser. A field you never assign gets a default: `0` for numbers, `false` for `boolean`, `null` for references. Local variables get no default; the compiler forces you to assign them.',
            'A **constructor** has the class name and no return type. It runs after the fields have their defaults and initialisers.',
            '**Instance methods** run on one object and see its fields, through `this` or directly by name.',
            'One `public` top-level class per file, and the file is named after it: `Task.java`.',
          ],
        },
      ],
    },
    {
      id: 'constructors',
      title: 'Constructors, overloading and this(...)',
      blocks: [
        {
          type: 'p',
          text: 'If a class declares no constructor at all, the compiler adds a **default constructor**: no parameters, empty body. The moment you write any constructor, that default disappears. This matters in practice: JPA and some serialisers need a no-argument constructor, and adding a constructor with parameters silently removes it.',
        },
        {
          type: 'p',
          text: 'Java has no default parameter values, so the usual way to offer "optional" arguments is several **overloaded** constructors. To avoid repeating the assignments, each short constructor delegates to the full one with `this(...)`, which must be the **first statement** of the constructor. All the rules then live in one place.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'BookingDemo.java',
          code: `import java.util.Objects;

public class BookingDemo {
    static class Booking {
        private final String guest;
        private final int nights;
        private final String room;

        Booking(String guest, int nights, String room) {     // the canonical one
            if (nights < 1) {
                throw new IllegalArgumentException("nights must be >= 1");
            }
            this.guest = Objects.requireNonNull(guest, "guest");
            this.nights = nights;
            this.room = room;
        }

        Booking(String guest, int nights) {
            this(guest, nights, "standard");                  // delegate
        }

        Booking(String guest) {
            this(guest, 1);                                   // delegate again
        }

        String describe() {
            return guest + ", " + nights + " night(s), " + room;
        }
    }

    public static void main(String[] args) {
        System.out.println(new Booking("Amal").describe());
        System.out.println(new Booking("Karim", 3).describe());
        System.out.println(new Booking("Sara", 2, "suite").describe());
        try {
            new Booking("Youssef", 0);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [19, 23],
          output: `Amal, 1 night(s), standard
Karim, 3 night(s), standard
Sara, 2 night(s), suite
nights must be >= 1`,
          caption: 'Every path goes through the three-argument constructor, so the validation can\'t be skipped.',
        },
        {
          type: 'p',
          text: '`this` is the current object. Inside a constructor or method, `this.title` is the field and a bare `title` is the parameter when the two share a name (the parameter *shadows* the field). `this(...)` is different: it calls another constructor of the same class. Calling the parent constructor with `super(...)` is covered in [Inheritance and polymorphism](/java/inheritance-and-polymorphism/).',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Many optional arguments?',
          text: 'Two or three overloads are fine. Beyond that the combinations explode and calls like `new Booking("Amal", 2, null, true)` become unreadable. Use a static factory with a clear name (`Booking.weekend("Amal")`) or a [builder](/principles/builder/).',
        },
      ],
    },
    {
      id: 'encapsulation',
      title: 'Encapsulation, and when not to add getters and setters',
      blocks: [
        {
          type: 'p',
          text: '**Encapsulation** means the object owns its state: fields are `private`, and the only way to change them is through methods that keep the object valid. The rules the object must always satisfy are its **invariants**, for example "an invoice total is never negative" or "a paid invoice can\'t get new lines".',
        },
        {
          type: 'p',
          text: 'The reflex from many tutorials is to make every field private and then generate a getter and setter for each. That is encapsulation in name only: `setStatus(PAID)` lets any caller skip the payment rules. Prefer methods named after what happens in the domain, and add a getter only when someone needs to read the value.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InvoiceRules.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class InvoiceRules {
    static class Invoice {
        private final List<Long> lineCents = new ArrayList<>();
        private boolean paid;

        void addLine(long cents) {
            if (paid) {
                throw new IllegalStateException("Invoice already paid");
            }
            if (cents <= 0) {
                throw new IllegalArgumentException("Line must be positive");
            }
            lineCents.add(cents);
        }

        void markPaid() {
            if (lineCents.isEmpty()) {
                throw new IllegalStateException("Nothing to pay");
            }
            paid = true;
        }

        long totalCents() {                     // a derived getter, no setter
            return lineCents.stream().mapToLong(Long::longValue).sum();
        }

        boolean isPaid() {
            return paid;
        }

        List<Long> lines() {
            return List.copyOf(lineCents);      // never hand out the internal list
        }
    }

    public static void main(String[] args) {
        var invoice = new Invoice();
        invoice.addLine(25_000);
        invoice.addLine(4_999);
        invoice.markPaid();
        System.out.println(invoice.totalCents() + " paid=" + invoice.isPaid());
        try {
            invoice.addLine(1_000);
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
        try {
            invoice.lines().add(1L);
        } catch (UnsupportedOperationException e) {
            System.out.println("lines() is read-only");
        }
    }
}`,
          highlight: [10, 26, 34, 35],
          output: `29999 paid=true
Invoice already paid
lines() is read-only`,
        },
        {
          type: 'table',
          head: ['Add it when…', 'Skip it when…'],
          rows: [
            ['a getter: callers really need to read the value (display, mapping to a DTO)', 'the value is an internal detail, or a method could answer the real question (`isOverdue()` instead of `getDueDate()` plus caller logic)'],
            ['a setter: the field is free-form and has no rules (a description, a note)', 'the change has rules or side effects: write `rename`, `reschedule`, `markPaid` instead'],
            ['a mutable class: a JPA entity or a framework needs it', 'the object is a value: make it immutable, often a [record](/java/records/)'],
          ],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'JavaBeans getters',
          text: 'Frameworks expect `getTitle()` and `isDone()` (for `boolean`) on classes: that naming convention is called **JavaBeans**. Jackson, JPA and Spring\'s data binding use it. Records use `title()` instead; Jackson and Spring\'s data binding understand that too (JPA entities, though, stay classes with getters). Many codebases generate getters and setters with **Lombok**; know what it generates before you use it.',
        },
      ],
    },
    {
      id: 'references',
      title: 'Variables hold references',
      blocks: [
        {
          type: 'p',
          text: '`new Task(1, "Write spec")` allocates an object on the heap and returns a **reference** to it, a pointer you can\'t do arithmetic on. A variable of a class type holds that reference, not the object. Assigning the variable copies the reference, so two variables can point at the same object: this is **aliasing**, and a change through one is visible through the other. JavaScript objects behave exactly the same way, so the model is familiar; what changes is how you compare.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Aliasing.java',
          code: `public class Aliasing {
    static class Project {
        String name;

        Project(String name) {
            this.name = name;
        }
    }

    public static void main(String[] args) {
        Project a = new Project("TaskFlow");
        Project b = a;                      // copies the reference
        Project c = new Project("TaskFlow"); // a second object

        b.name = "TaskFlow v2";
        System.out.println(a.name);         // same object as b

        System.out.println(a == b);         // same reference
        System.out.println(a == c);         // different objects
        System.out.println(a.equals(c));    // Object.equals is == by default
    }
}`,
          highlight: [12, 18, 19, 20],
          output: `TaskFlow v2
true
false
false`,
        },
        {
          type: 'p',
          text: 'For objects, `==` asks "is this the **same object**?" (identity). Asking "do these two objects hold the same data?" is what `equals` is for, and a plain class inherits an `equals` from `Object` that is identity again. You decide what equality means for your class by overriding it: see [equals, hashCode and toString](/java/equals-hashcode-tostring/). Passing an object to a method copies the reference too, which is why Java is pass-by-value even for objects ([Methods](/java/methods/)).',
        },
      ],
    },
    {
      id: 'null',
      title: 'null and how to keep it out',
      blocks: [
        {
          type: 'p',
          text: 'Any reference variable can hold `null`: "no object". There is no `undefined` and no `?.` operator. Calling a method or reading a field through `null` throws a `NullPointerException` (NPE) at run time. Since Java 14 (on by default since Java 15) the message names the exact expression that was null: *helpful NullPointerExceptions*.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'NullDemo.java',
          code: `import java.util.Objects;

public class NullDemo {
    static class User {
        private final String email;
        private String nickname;               // may stay null

        User(String email) {
            this.email = Objects.requireNonNull(email, "email must not be null");
        }

        String displayName() {
            return nickname != null ? nickname : email;
        }
    }

    public static void main(String[] args) {
        System.out.println(new User("sara@example.ma").displayName());
        try {
            new User(null);
        } catch (NullPointerException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [9, 13],
          output: `sara@example.ma
email must not be null`,
        },
        {
          type: 'list',
          items: [
            '**Fail fast**: reject `null` in the constructor with `Objects.requireNonNull`, so the error points at the caller that passed it instead of at a distant method that used it.',
            'Initialise collections to empty (`new ArrayList<>()`, `List.of()`), never leave them `null`.',
            'For a return value that may be absent, return [`Optional`](/java/optional/) instead of `null`. Don\'t use `Optional` for fields or parameters.',
          ],
        },
      ],
    },
    {
      id: 'from-typescript',
      title: 'What changes coming from TypeScript',
      blocks: [
        {
          type: 'compare',
          title: 'Structural in TypeScript, nominal in Java',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `class Task { constructor(public title: string) {} }
class Note { constructor(public title: string) {} }

function show(task: Task) {
  console.log(task.title);
}

show(new Note('groceries')); // compiles: same shape`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Nominal.java',
            code: `public class Nominal {
    interface Titled {
        String title();
    }

    record Task(String title) implements Titled {}

    record Note(String title) implements Titled {}

    static void show(Titled item) {
        System.out.println(item.title());
    }

    public static void main(String[] args) {
        show(new Task("Write spec"));
        show(new Note("groceries"));
        // show(Task) with a Note would not compile:
        // a type is its name, not its shape.
    }
}`,
            output: `Write spec
groceries`,
          },
          note: 'In Java a `Note` is never a `Task`, however similar they look. To accept both, give them a common type explicitly with `implements`.',
        },
        {
          type: 'table',
          head: ['TypeScript', 'Java', 'Trap for a TS developer'],
          rows: [
            ['Members are `public` unless marked', 'No modifier means **package-private**', 'Forgetting `public` on a method another package needs, or leaving fields wide open "because TS did"'],
            ['`private` is checked only by the compiler (`#field` is enforced at run time)', '`private` is enforced by the compiler and the JVM', 'None: `private` really means private (reflection aside)'],
            ['Parameter properties: `constructor(private x: T)`', 'Declare the field, assign it in the constructor', 'Records are the closest thing to the TS shortcut'],
            ['`readonly`', '`final` field, assigned exactly once', 'A `final` field must be assigned in every constructor, or it doesn\'t compile'],
            ['Optional and default parameters', 'Overloaded constructors and `this(...)`', 'No `new Booking({ guest, nights })` object-literal style'],
            ['Structural typing', 'Nominal typing', 'Same shape is not same type'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Objects with behaviour',
          text: 'TypeScript code often separates plain data objects from functions that work on them. Idiomatic Java puts the rules next to the data: a method on the class that owns the state. Use [records](/java/records/) for plain data, and classes with behaviour for things that change over time.',
        },
      ],
    },
  ],
  takeaways: [
    'A class declares fields, constructors and methods; every member states its access level, because the default is package-private, not public.',
    'Java writes a no-argument default constructor only if you declare none; overloaded constructors should delegate to one canonical constructor with `this(...)`.',
    'Encapsulation means private fields plus methods that keep invariants; a setter per field defeats it.',
    'Variables hold references: assignment shares the object, `==` compares identity, `equals` compares whatever the class defines.',
    'Reject `null` early with `Objects.requireNonNull`, initialise collections to empty, and return `Optional` when a result may be absent.',
  ],
  interview: [
    {
      q: 'When does Java give a class a default constructor, and why does it matter?',
      a: 'Only when the class declares no constructor at all: the compiler then adds a no-argument constructor with the same access as the class. As soon as you write any constructor, it is gone. It matters because frameworks such as JPA need a no-argument constructor, and subclasses implicitly call `super()`, so adding a constructor with parameters to a base class can break code elsewhere.',
    },
    {
      q: 'Should every private field have a getter and a setter?',
      a: 'No. Getters and setters for every field turn the class into a struct with extra steps: any caller can put it in an invalid state. I expose behaviour named after the domain, like `markPaid()` or `reschedule(date)`, which enforce the invariants, and add getters only for values that callers need to read. Values that don\'t change are better as immutable classes or records; mutable JavaBeans-style classes are mainly for frameworks such as JPA.',
    },
    {
      q: 'What is the difference between `==` and `equals` for objects?',
      a: '`==` compares references: it is true only if both sides are the same object. `equals` is a method that a class can override to define logical equality, such as two `Money` values with the same amount and currency. If a class doesn\'t override it, it inherits `Object.equals`, which is identity again. Strings, wrappers and records override it, which is why you compare them with `equals`.',
    },
    {
      q: 'How does object creation with `new` work?',
      a: 'The JVM allocates memory for the object on the heap and sets every field to its default (zero, `false` or `null`). Then the constructor runs: first the superclass constructor (explicitly with `super(...)` or implicitly), then the field initialisers, then the rest of the constructor body. `new` returns a reference, and the object lives until nothing references it and the garbage collector reclaims it.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizAlias.java',
        code: `public class QuizAlias {
    static class Counter {
        int value;
    }

    public static void main(String[] args) {
        Counter a = new Counter();
        Counter b = a;
        b.value = 5;
        a = new Counter();
        System.out.println(a.value + " " + b.value);
    }
}`,
        output: '0 5',
      },
      options: ['`5 5`', '`0 5`', '`0 0`', '`5 0`'],
      answer: 1,
      explain: '`b = a` shares the first object, so `b.value = 5` changes it. Then `a` is pointed at a brand-new `Counter` whose `value` defaults to `0`; `b` still points at the first object. Reassigning a variable never changes the object it used to point at.',
    },
    {
      q: 'A class declares only `Invoice(String customer)`. What does `new Invoice()` do?',
      options: [
        'It calls the default constructor Java always provides',
        'It doesn\'t compile: the default constructor exists only when no constructor is declared',
        'It creates an invoice with `customer` set to `null`',
        'It throws `NoSuchMethodException` at run time',
      ],
      answer: 1,
      explain: 'Java adds a no-argument constructor only if the class declares none. Once you write `Invoice(String)`, there is no `Invoice()` unless you write it. The error is at compile time, not at run time.',
    },
    {
      q: 'Where must `this(...)` appear in a constructor?',
      options: [
        'Anywhere, as long as it runs once',
        'As the first statement',
        'As the last statement',
        'Only in the class\'s longest constructor',
      ],
      answer: 1,
      explain: 'A call to another constructor with `this(...)` (or to the parent with `super(...)`) must be the first statement, so the object is fully initialised by one constructor before the rest runs. On Java 21 nothing may come before it; Java 25 relaxes this with flexible constructor bodies.',
    },
    {
      q: 'In a Java class, which access does a method without any modifier have?',
      options: ['public', 'private', 'package-private: visible only inside its package', 'protected'],
      answer: 2,
      explain: 'Coming from TypeScript, the tempting answer is public. In Java, no modifier means package-private: classes in the same package can call it, everything else can\'t. See [Packages and access modifiers](/java/packages-and-access/).',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, Chapter 8: Classes (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html',
    },
    {
      title: 'Providing Constructors for Your Classes (The Java Tutorials)',
      url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/constructors.html',
    },
    { title: 'Using the this Keyword (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/thiskey.html' },
    { title: 'Objects (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Objects.html' },
    { title: 'JEP 358: Helpful NullPointerExceptions (Java 14)', url: 'https://openjdk.org/jeps/358' },
  ],
  related: ['java/packages-and-access', 'java/records', 'java/equals-hashcode-tostring', 'java/immutability', 'java/optional'],
  glossary: [
    {
      term: 'Default constructor',
      definition: 'The no-argument constructor the compiler adds to a class that declares no constructor of its own.',
    },
    {
      term: 'Invariant',
      definition: 'A rule about an object\'s state that must hold after every public operation, such as "a paid invoice has no new lines".',
    },
    {
      term: 'Aliasing',
      definition: 'Two or more variables holding references to the same object, so a change through one is visible through the others.',
    },
  ],
};

export default lesson;

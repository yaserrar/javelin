import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'immutability',
  title: 'Immutability',
  summary: 'Why immutable objects make code safer, how to build them (final fields, defensive copies, records, withers), why final alone is not enough, and when mutability is the right call.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Explain the benefits of immutability: thread safety, local reasoning, safe hash keys',
    'Build an immutable class with final fields, no setters and **defensive copies**',
    'Tell `final`, unmodifiable and immutable apart',
    'Write immutable value objects with **wither** methods, and know when mutability is fine',
  ],
  prerequisites: ['java/records', 'java/static-and-final', 'java/collections'],
  sections: [
    {
      id: 'why',
      title: 'Why immutability',
      blocks: [
        {
          type: 'p',
          text: 'An **immutable** object can\'t change after it is constructed. Every "change" produces a new object. In React you already work this way: you never mutate state, you create a new object with the spread operator, because mutation makes it impossible to know what changed and when. The same reasons apply on a Java server, with one more: many threads share the same objects.',
        },
        {
          type: 'list',
          items: [
            '**Thread safety for free.** An object that never changes can be shared by any number of threads without locks. There is nothing to race on.',
            '**Local reasoning.** When you pass an immutable `Money` to a method, you know it comes back unchanged. No "who modified this?" debugging.',
            '**Safe keys and caches.** An immutable key keeps the same `hashCode` forever, so it can\'t get lost in a `HashMap` (see [Collections](/java/collections/#how-hashmap-works)). `String` caches its hash for this reason.',
            '**Validated once.** If the constructor checks the invariants, the object stays valid for its whole life.',
          ],
        },
        {
          type: 'compare',
          title: 'Read-only in TypeScript is a compile-time promise',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type Order = { readonly id: string; readonly lines: string[] };

const order: Order = { id: 'ORD-1', lines: ['book'] };
// order.id = 'ORD-2';     // compile error
order.lines.push('pen');   // fine: readonly is shallow

const frozen = Object.freeze({ id: 'ORD-3', lines: ['lamp'] });
frozen.lines.push('desk'); // also fine: freeze is shallow too`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Shallow.java',
            code: `import java.util.ArrayList;
import java.util.List;

public class Shallow {
    record Order(String id, List<String> lines) {}

    record SafeOrder(String id, List<String> lines) {
        SafeOrder {
            lines = List.copyOf(lines);
        }
    }

    public static void main(String[] args) {
        var lines = new ArrayList<>(List.of("book"));
        var order = new Order("ORD-1", lines);
        order.lines().add("pen"); // final field, mutable list
        System.out.println(order);

        var safe = new SafeOrder("ORD-2", lines);
        try {
            safe.lines().add("desk");
        } catch (UnsupportedOperationException e) {
            System.out.println("SafeOrder can't change: " + safe);
        }
    }
}`,
            highlight: [9, 16],
            output: `Order[id=ORD-1, lines=[book, pen]]
SafeOrder can't change: SafeOrder[id=ORD-2, lines=[book, pen]]`,
          },
          note: 'Both languages give you *shallow* protection by default. Real immutability means every reachable part is immutable too.',
        },
      ],
    },
    {
      id: 'final-is-not-immutable',
      title: 'final is not immutability',
      blocks: [
        {
          type: 'p',
          text: '`final` on a variable or field means the **reference** can\'t be reassigned, exactly like `const` in TypeScript. It says nothing about the object it points to. A `final List<String>` can still be cleared; a `final StringBuilder` can still be appended to. Immutability is a property of the **object\'s class**, not of the variable.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'FinalRef.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class FinalRef {
    static final List<String> ADMINS = new ArrayList<>(List.of("amal"));
    static final List<String> SAFE_ADMINS = List.of("amal");

    public static void main(String[] args) {
        // ADMINS = new ArrayList<>(); // does not compile: final reference
        ADMINS.add("intruder");        // compiles and works
        System.out.println(ADMINS);

        String name = "karim";
        String upper = name.toUpperCase(); // String is immutable: a new object
        System.out.println(name + " " + upper);

        try {
            SAFE_ADMINS.add("intruder");
        } catch (UnsupportedOperationException e) {
            System.out.println("immutable list");
        }
    }
}`,
          highlight: [5, 10],
          output: `[amal, intruder]
karim KARIM
immutable list`,
          caption: 'A `public static final` mutable collection is a classic security and correctness bug: any code can change the "constant".',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'What final fields do give you',
          text: 'The Java memory model gives `final` fields a special guarantee (JLS §17.5): once the constructor finishes, every thread that sees the object sees the correct values of its final fields, without synchronization, as long as `this` didn\'t escape during construction. That is why immutable objects built from final fields are safe to share.',
        },
      ],
    },
    {
      id: 'recipe',
      title: 'How to build an immutable class',
      blocks: [
        {
          type: 'p',
          text: 'The rules, as Oracle\'s tutorial and *Effective Java* state them:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'No setters and no methods that change state.',
            'All fields `private final`.',
            'Make the class `final` (or the constructor private with static factories), so a subclass can\'t add mutable state or override methods.',
            'For every mutable component, make a **defensive copy** when it comes in (constructor) and don\'t hand out the original (getters return an unmodifiable copy or view).',
            'Don\'t let `this` escape from the constructor (for example by registering a listener).',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public final class Invoice {
    private final String number;
    private final String customer;
    private final List<String> lines;

    public Invoice(String number, String customer, List<String> lines) {
        this.number = Objects.requireNonNull(number);
        this.customer = Objects.requireNonNull(customer);
        this.lines = List.copyOf(lines); // copy in: the caller keeps no handle
    }

    public String number() { return number; }
    public String customer() { return customer; }

    public List<String> lines() {
        return lines; // already unmodifiable, safe to share
    }

    public Invoice withLine(String line) {
        var next = new ArrayList<>(lines);
        next.add(line);
        return new Invoice(number, customer, next);
    }

    @Override public boolean equals(Object o) {
        return o instanceof Invoice i && number.equals(i.number)
                && customer.equals(i.customer) && lines.equals(i.lines);
    }

    @Override public int hashCode() { return Objects.hash(number, customer, lines); }
}`,
          highlight: [5, 6, 13, 23],
          caption: 'This is what a record writes for you, plus the copy in the constructor. As a record it would be six lines.',
        },
        {
          type: 'p',
          text: 'Defensive copies matter in both directions. Without the copy in the constructor, the caller keeps a reference to the list and can change the invoice later. Without care in the getter, every caller gets the internal list:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Leak.java',
          code: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class Leak {
    static final class Team {
        private final List<String> members;

        Team(List<String> members) {
            this.members = new ArrayList<>(members); // copy in
        }

        List<String> leakyMembers() { return members; }
        List<String> members() { return Collections.unmodifiableList(members); }
    }

    public static void main(String[] args) {
        var team = new Team(List.of("Sara", "Youssef"));

        team.leakyMembers().clear(); // a caller empties the team
        System.out.println(team.members());

        try {
            team.members().add("Amal");
        } catch (UnsupportedOperationException e) {
            System.out.println("read-only view");
        }
    }
}`,
          highlight: [10, 13, 14],
          output: `[]
read-only view`,
        },
      ],
    },
    {
      id: 'unmodifiable-vs-immutable',
      title: 'Unmodifiable versus immutable',
      blocks: [
        {
          type: 'p',
          text: 'These words are often mixed up, and interviewers check:',
        },
        {
          type: 'table',
          head: ['', 'Can you change it through this reference?', 'Can it change at all?', 'Example'],
          rows: [
            ['**Unmodifiable view**', 'No', 'Yes, through the original collection', '`Collections.unmodifiableList(list)`'],
            ['**Unmodifiable copy**', 'No', 'Not the collection; its elements might be mutable', '`List.copyOf(list)`, `List.of(...)`, `stream.toList()`'],
            ['**Immutable**', 'No', 'No: the collection is unmodifiable and every element is immutable', '`List.of("a", "b")`, a `List.copyOf` of records with immutable fields'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'DeepOrNot.java',
          code: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class DeepOrNot {
    static final class Seat { // mutable element
        boolean taken;

        @Override public String toString() { return taken ? "X" : "_"; }
    }

    public static void main(String[] args) {
        var source = new ArrayList<>(List.of(new Seat(), new Seat()));
        List<Seat> view = Collections.unmodifiableList(source);
        List<Seat> copy = List.copyOf(source);

        source.add(new Seat());     // the view sees it, the copy doesn't
        System.out.println(view.size() + " " + copy.size());

        copy.get(0).taken = true;   // an unmodifiable list of mutable objects
        System.out.println(copy + " " + view);
    }
}`,
          highlight: [17, 20],
          output: `3 2
[X, _] [X, _, _]`,
          caption: 'The copy is unmodifiable, but not immutable: the first seat changed in both lists, because they share the element.',
        },
      ],
    },
    {
      id: 'withers',
      title: 'Value objects with wither methods',
      blocks: [
        {
          type: 'p',
          text: 'To "modify" an immutable object you return a changed copy. By convention a method that returns a copy with one field replaced is called a **wither**: `withStatus`, `withNights`. It is the Java version of `{ ...booking, status: \'CONFIRMED\' }`. Operations on value objects follow the same style: `money.plus(other)`, `date.plusDays(1)`, `string.trim()` all return new objects.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Withers.java',
          code: `import java.time.LocalDate;

public class Withers {
    enum Status { PENDING, CONFIRMED, CANCELLED }

    record Booking(String guest, LocalDate checkIn, int nights, Status status) {
        Booking {
            if (nights < 1) throw new IllegalArgumentException("At least one night");
        }

        Booking withStatus(Status newStatus) {
            return new Booking(guest, checkIn, nights, newStatus);
        }

        Booking withNights(int newNights) {
            return new Booking(guest, checkIn, newNights, status); // validated again
        }

        LocalDate checkOut() {
            return checkIn.plusDays(nights);
        }
    }

    public static void main(String[] args) {
        var pending = new Booking("Amal", LocalDate.of(2026, 12, 24), 3, Status.PENDING);
        var confirmed = pending.withStatus(Status.CONFIRMED).withNights(4);

        System.out.println(pending.status() + " " + pending.checkOut());
        System.out.println(confirmed.status() + " " + confirmed.checkOut());

        try {
            confirmed.withNights(0);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [11, 12, 16, 26],
          output: `PENDING 2026-12-27
CONFIRMED 2026-12-28
At least one night`,
          caption: 'Every wither goes through the canonical constructor, so the invariants are checked on every copy.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'Java has no built-in spread or `copy()` for records yet. JEP 468 (*Derived Record Creation*) proposes `booking with { status = CONFIRMED; }`, but it is still a candidate and not part of Java 21 or 25. Lombok\'s `@With` generates withers for classes; in modern code a record with a few hand-written withers is usually enough. For objects with many optional fields, see [Builder](/principles/builder/).',
        },
      ],
    },
    {
      id: 'costs',
      title: 'The cost, and when mutability is fine',
      blocks: [
        {
          type: 'p',
          text: 'Immutability is not free. Each change allocates a new object, and copying a large collection on every change is O(n). In practice short-lived objects are very cheap on the JVM (allocation is a pointer bump and young-generation garbage collection is fast, see [Memory and garbage collection](/java/memory-and-gc/)), so for business objects the cost rarely shows. It does show in tight loops:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Builders.java',
          code: `import java.util.List;

public class Builders {
    public static void main(String[] args) {
        var skus = List.of("TF-1", "TF-2", "TF-3", "TF-4");

        String csv = "";
        for (String sku : skus) {
            csv = csv + sku + ";"; // a new String on every iteration: O(n^2) for big inputs
        }

        var sb = new StringBuilder(); // mutable, local, never shared
        for (String sku : skus) {
            sb.append(sku).append(';');
        }

        System.out.println(csv);
        System.out.println(sb.toString().equals(csv));
        System.out.println(String.join(";", skus) + ";"); // or let the library do it
    }
}`,
          highlight: [9, 12, 14],
          output: `TF-1;TF-2;TF-3;TF-4;
true
TF-1;TF-2;TF-3;TF-4;`,
        },
        {
          type: 'list',
          items: [
            '**Local mutable state is fine.** A `StringBuilder`, an `ArrayList` or a counter inside one method, never shared, can\'t surprise anyone. Return an immutable result.',
            '**JPA entities are mutable by design.** Hibernate loads them, tracks changes to their fields and writes the changes back. Keep them as classes with controlled setters or domain methods, and use records for DTOs around them. See [JPA entities](/spring/jpa-entities/).',
            '**Builders are mutable on purpose**, to assemble an immutable object step by step.',
            '**Hot paths and large data** (buffers, matrices, big in-memory indexes) may need mutation for performance. Measure first.',
          ],
        },
        {
          type: 'p',
          text: 'In Spring, configuration is a good place to default to immutable: Spring Boot binds `@ConfigurationProperties` to a record through its constructor, so settings can\'t be changed at run time by accident.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'MailProperties.java',
          code: `package com.example.taskflow.config;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "taskflow.mail")
public record MailProperties(String from, Duration timeout, List<String> admins) {
    public MailProperties {
        admins = admins == null ? List.of() : List.copyOf(admins);
    }
}`,
          caption: 'Register it with `@ConfigurationPropertiesScan` or `@EnableConfigurationProperties(MailProperties.class)`.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `taskflow:
  mail:
    from: no-reply@taskflow.ma
    timeout: 5s
    admins:
      - amal@taskflow.ma
      - karim@taskflow.ma`,
        },
      ],
    },
  ],
  takeaways: [
    'Immutable objects are thread-safe without locks, easy to reason about, and safe as map keys.',
    '`final` fixes the reference, not the object: a `final List` can still change.',
    'An immutable class has private final fields, no setters, is final, and copies mutable inputs and outputs defensively.',
    '`Collections.unmodifiableList` is a view of a list that can still change; `List.copyOf` is an unmodifiable copy; true immutability also needs immutable elements.',
    'Return changed copies with wither methods; records plus a few withers cover most value objects.',
    'Mutability is fine for local, unshared state, builders and JPA entities.',
  ],
  interview: [
    {
      q: 'How do you make a class immutable in Java?',
      a: 'Make all fields `private final`, provide no setters or other mutating methods, and make the class `final` so subclasses can\'t add mutable state. For any mutable component, such as a list, copy it in the constructor and never return the internal instance, for example by storing a `List.copyOf`. Don\'t let `this` escape during construction. Today I usually write a record and add the defensive copies in its compact constructor.',
    },
    {
      q: 'Is a `final` field enough to make an object immutable?',
      a: 'No. `final` only stops the field from being reassigned; if it points to a mutable object like an `ArrayList` or a `Date`, that object can still change. The class is immutable only if the state reachable through its fields can\'t change either. `final` does still matter, because the memory model guarantees that other threads see final fields correctly initialized after construction.',
    },
    {
      q: 'What is the difference between an unmodifiable and an immutable collection?',
      a: 'Unmodifiable means you can\'t change the collection through that reference. `Collections.unmodifiableList` is only a view, so changes to the underlying list are visible through it. `List.of` and `List.copyOf` create unmodifiable collections with no other reference to change them. Immutable additionally requires the elements to be immutable; an unmodifiable list of mutable objects can still change in content.',
    },
    {
      q: 'Why are immutable objects thread-safe?',
      a: 'Thread-safety problems come from shared mutable state: one thread writing while another reads. If an object can\'t change after construction, there is no write to race with, so it can be shared without locks. With final fields, the Java memory model also guarantees that every thread sees the fully constructed values, provided the reference to the object didn\'t escape during construction.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizFinal.java',
        code: `import java.util.ArrayList;
import java.util.List;

public class QuizFinal {
    public static void main(String[] args) {
        final List<String> tags = new ArrayList<>();
        tags.add("urgent");
        tags.add("backend");
        System.out.println(tags.size());
    }
}`,
        output: '2',
      },
      options: ['`2`', 'It doesn\'t compile: `tags` is final', '`UnsupportedOperationException`', '`0`'],
      answer: 0,
      explain: '`final` prevents `tags = ...`, not changes to the list. `ArrayList` is mutable, so both `add` calls work. Coming from TypeScript, this is the same as `const tags: string[] = []`.',
    },
    {
      q: 'An immutable class takes a `List<String>` in its constructor and stores it with `this.items = items;`. What is the problem?',
      options: [
        'Nothing, the field is final',
        'The caller still holds the list and can change the object\'s state later',
        'It doesn\'t compile',
        'Lists can\'t be fields of immutable classes',
      ],
      answer: 1,
      explain: 'Without a defensive copy (`List.copyOf(items)`), the object shares the caller\'s mutable list. The final field keeps the same reference, but the content behind it can change.',
    },
    {
      q: '`view = Collections.unmodifiableList(source)`. Then `source.add("x")`. What happens to `view`?',
      options: [
        'Nothing: `view` is a copy',
        '`view` now contains `"x"`',
        '`source.add` throws `UnsupportedOperationException`',
        '`view` throws on the next read',
      ],
      answer: 1,
      explain: '`unmodifiableList` returns a read-only view backed by `source`, so changes to `source` show through. For a snapshot, use `List.copyOf(source)`.',
    },
    {
      q: 'Which of these is a good reason to keep a class **mutable**?',
      options: [
        'It is used as a `HashMap` key',
        'It is shared between request threads',
        'It is a JPA entity whose changes Hibernate tracks',
        'It is a DTO returned by a controller',
      ],
      answer: 2,
      explain: 'JPA entities are designed to be loaded, modified and flushed by Hibernate. Map keys, shared objects and DTOs are exactly where immutability helps most.',
    },
  ],
  sources: [
    { title: 'A Strategy for Defining Immutable Objects (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/imstrat.html' },
    { title: 'Java Language Specification, §17.5 final Field Semantics (Java SE 21)', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html#jls-17.5' },
    { title: 'List: Unmodifiable Lists (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#unmodifiable' },
    { title: 'JEP 468: Derived Record Creation (Preview), candidate', url: 'https://openjdk.org/jeps/468' },
    { title: 'Spring Boot: Constructor Binding for @ConfigurationProperties', url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.typesafe-configuration-properties.constructor-binding' },
  ],
  related: ['java/records', 'java/collections', 'java/threads-and-synchronization', 'principles/builder'],
  glossary: [
    { term: 'Immutable object', definition: 'An object whose observable state can\'t change after construction; changes produce new objects.' },
    { term: 'Defensive copy', definition: 'A copy of a mutable argument or field made so that callers can\'t change an object\'s internal state through a shared reference.' },
    { term: 'Wither', definition: 'A method such as `withStatus(...)` that returns a copy of an immutable object with one value replaced.' },
  ],
};

export default lesson;

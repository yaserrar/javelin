import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'records',
  title: 'Records',
  summary: 'Immutable data carriers in one line: what a record generates for you, how to validate it, and where records belong in a Spring app.',
  level: 'core',
  minutes: 11,
  objectives: [
    'Declare a record and know exactly which members Java generates',
    'Validate and normalise data in a **compact constructor**',
    'Explain why records are shallowly immutable, and how to make them fully immutable',
    'Choose between a record and a class, and use records as DTOs',
  ],
  prerequisites: ['java/classes-and-objects'],
  sections: [
    {
      id: 'why-records',
      title: 'Why records exist',
      blocks: [
        {
          type: 'p',
          text: 'In TypeScript a piece of data is often just a `type` and an object literal. Before Java 16, the same "point with an x and a y" needed a class with private final fields, a constructor, two getters, `equals`, `hashCode` and `toString`: about 40 lines that nobody reads and everybody gets subtly wrong.',
        },
        {
          type: 'p',
          text: 'A **record** is a class whose whole meaning is its data. You declare the components once and the compiler writes the rest, correctly, every time. Records became final (no longer a preview) in **Java 16**, so on Java 21 they are everyday Java.',
        },
        {
          type: 'compare',
          title: 'A value with two fields, in both languages',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type Point = { readonly x: number; readonly y: number };

const a: Point = { x: 1, y: 2 };
const b: Point = { x: 1, y: 2 };

console.log(a === b); // false: compares references`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Points.java',
            code: `public class Points {
    record Point(int x, int y) {}

    public static void main(String[] args) {
        Point a = new Point(1, 2);
        Point b = new Point(1, 2);

        System.out.println(a.equals(b)); // compares the data
        System.out.println(a);
    }
}`,
            output: `true
Point[x=1, y=2]`,
          },
          note: 'Two records with the same components are `equals`, and `toString` prints them. In TypeScript you would need a helper (or a library) for value equality.',
        },
      ],
    },
    {
      id: 'what-is-generated',
      title: 'What the compiler generates',
      blocks: [
        {
          type: 'p',
          text: 'For `record Money(long cents, String currency) {}` Java generates:',
        },
        {
          type: 'list',
          items: [
            'a `private final` field per component;',
            'the **canonical constructor** `Money(long cents, String currency)`;',
            'one **accessor** per component, named like the component: `cents()` and `currency()`, *not* `getCents()`;',
            '`equals` and `hashCode` based on all components, and a readable `toString`.',
          ],
        },
        {
          type: 'p',
          text: 'A record is implicitly `final` (no subclass can break its equality) and extends `java.lang.Record`, so it can\'t extend another class. It **can** implement interfaces, declare static fields and methods, and add instance methods.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'MoneyDemo.java',
          code: `public class MoneyDemo {
    interface Priced {
        long cents();
    }

    record Money(long cents, String currency) implements Priced {
        static final Money ZERO_MAD = new Money(0, "MAD");

        Money plus(Money other) {
            return new Money(cents + other.cents, currency);
        }
    }

    public static void main(String[] args) {
        Money price = new Money(1999, "MAD");
        Money total = price.plus(new Money(500, "MAD"));

        System.out.println(total.cents());
        System.out.println(total.currency());
        System.out.println(total.equals(new Money(2499, "MAD")));
        System.out.println(Money.ZERO_MAD);
    }
}`,
          highlight: [6, 9, 10, 11],
          output: `2499
MAD
true
Money[cents=0, currency=MAD]`,
          caption: '`plus` returns a new record instead of changing this one: the usual style for values.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Accessors are not getters',
          text: 'The accessor of `currency` is `currency()`. Libraries that only look for `getX()` methods may not see record components. Jackson (used by Spring MVC) and Spring Data both understand records, so in Spring you rarely notice.',
        },
      ],
    },
    {
      id: 'compact-constructor',
      title: 'Validation with a compact constructor',
      blocks: [
        {
          type: 'p',
          text: 'A record should never exist in an invalid state. Put the checks in a **compact constructor**: it has no parameter list, sees the parameters as local variables, and the fields are assigned *after* its body runs. You may also reassign a parameter to normalise it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'EmailDemo.java',
          code: `import java.util.Locale;

public class EmailDemo {
    record Email(String value) {
        Email {
            if (value == null || !value.contains("@")) {
                throw new IllegalArgumentException("Not an email: " + value);
            }
            value = value.trim().toLowerCase(Locale.ROOT);
        }
    }

    public static void main(String[] args) {
        System.out.println(new Email("  Youssef@Example.COM "));
        try {
            new Email("nope");
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [5, 6, 7, 8, 9, 10],
          output: `Email[value=youssef@example.com]
Not an email: nope`,
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Make invalid states unrepresentable',
          text: 'If the only way to get an `Email` is through its constructor, and the constructor rejects bad input, then every `Email` in your program is valid. Methods that receive one don\'t need to check it again. This is the Java version of branded types in TypeScript.',
        },
        {
          type: 'p',
          text: 'You can add other constructors too, but each must delegate to the canonical one with `this(...)`, so validation can\'t be skipped. Static factory methods are often clearer:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `public record Temperature(double celsius) {
    public Temperature {
        if (celsius < -273.15) {
            throw new IllegalArgumentException("Below absolute zero");
        }
    }

    public static Temperature ofFahrenheit(double f) {
        return new Temperature((f - 32) * 5 / 9);
    }
}`,
        },
      ],
    },
    {
      id: 'immutability',
      title: 'Shallow immutability',
      blocks: [
        {
          type: 'p',
          text: 'The fields of a record are `final`, so you can\'t point them at something else. But if a component is a mutable object, like a `List`, the list itself can still change. A record is only as immutable as its components.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ShallowDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class ShallowDemo {
    record Team(String name, List<String> members) {}

    record SafeTeam(String name, List<String> members) {
        SafeTeam {
            members = List.copyOf(members); // defensive, unmodifiable copy
        }
    }

    public static void main(String[] args) {
        List<String> people = new ArrayList<>(List.of("Amal"));

        Team team = new Team("core", people);
        SafeTeam safe = new SafeTeam("core", people);

        people.add("Karim");
        System.out.println(team.members());  // changed behind its back
        System.out.println(safe.members());  // unaffected

        try {
            safe.members().add("Sara");
        } catch (UnsupportedOperationException e) {
            System.out.println("SafeTeam can't be modified");
        }
    }
}`,
          highlight: [9],
          output: `[Amal, Karim]
[Amal]
SafeTeam can't be modified`,
        },
        {
          type: 'callout',
          kind: 'tip',
          text: '`List.copyOf`, `Set.copyOf` and `Map.copyOf` return unmodifiable copies (and return the same instance if it is already an unmodifiable copy, so the cost is small). They also reject `null` elements.',
        },
      ],
    },
    {
      id: 'records-in-spring',
      title: 'Records in a Spring application',
      blocks: [
        {
          type: 'p',
          text: 'Records are the natural shape for **DTOs**: request bodies, responses, query results and configuration. Jackson reads and writes them, Bean Validation annotations work on their components, and `@ConfigurationProperties` can bind to them.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateTaskRequest.java',
          code: `package com.example.tasks;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreateTaskRequest(
        @NotBlank @Size(max = 120) String title,
        @Size(max = 2000) String description,
        LocalDate dueDate) {
}`,
          caption: 'A request body: Spring MVC binds the JSON to it, and `@Valid` checks the constraints. See [Validation](/spring/validation/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.example.tasks;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/tasks")
class TaskController {

    record TaskResponse(long id, String title) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TaskResponse create(@Valid @RequestBody CreateTaskRequest request) {
        return new TaskResponse(1L, request.title());
    }
}`,
          highlight: [15, 19, 20],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Not for JPA entities',
          text: 'JPA entities need a no-argument constructor, mutable state and identity based on the database id, which is the opposite of a record. Keep entities as classes and use records for everything that travels in and out of them. See [JPA entities](/spring/jpa-entities/).',
        },
      ],
    },
    {
      id: 'record-or-class',
      title: 'Record or class?',
      blocks: [
        {
          type: 'table',
          head: ['Use a record when…', 'Use a class when…'],
          rows: [
            ['the object *is* its data (a value, a DTO, a message, a key)', 'it has identity that outlives its data (an entity, a session)'],
            ['two instances with the same data should be equal', 'equality should be by identity or by an id'],
            ['it should not change after creation', 'it has state that changes over time'],
            ['you would otherwise write the boilerplate by hand', 'you need inheritance from another class'],
          ],
        },
        {
          type: 'p',
          text: 'Records also pair well with **sealed interfaces** and pattern matching: a sealed interface whose implementations are records models "one of these shapes" exactly like a TypeScript discriminated union. That is the topic of [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
      ],
    },
  ],
  takeaways: [
    'A record declares its components once; Java generates the fields, the canonical constructor, the accessors, `equals`, `hashCode` and `toString`.',
    'Accessors are named like the components (`email()`), not `getEmail()`.',
    'Validate and normalise in a compact constructor, so an invalid instance can never exist.',
    'Records are shallowly immutable: copy mutable components with `List.copyOf` and friends.',
    'Use records for DTOs, values and configuration; keep JPA entities as classes.',
  ],
  interview: [
    {
      q: 'What does the compiler generate for a record?',
      a: 'Private final fields for each component, a canonical constructor, one accessor per component named like the component, and `equals`, `hashCode` and `toString` based on all components. The record is implicitly final and extends `java.lang.Record`, so it cannot extend another class, but it can implement interfaces.',
    },
    {
      q: 'Are records immutable?',
      a: 'Shallowly. The fields are final, so a record can\'t be re-pointed to other values, but a mutable component such as an `ArrayList` can still change. To make a record fully immutable, copy mutable components in the compact constructor, for example with `List.copyOf`, and only use immutable component types.',
      code: {
        lang: 'java',
        verify: 'compile',
        code: `import java.util.List;

public record Order(String id, List<String> lines) {
    public Order {
        lines = List.copyOf(lines);
    }
}`,
      },
    },
    {
      q: 'Why shouldn\'t a JPA entity be a record?',
      a: 'JPA needs a no-argument constructor, mutable fields it can populate and change, and often proxies created by subclassing, while records are final, immutable and have no no-arg constructor. Entity identity is also the database id, not the value of every field. Records are a good fit for DTOs and projections around entities instead.',
    },
  ],
  quiz: [
    {
      q: 'Given `record User(String name) {}`, how do you read the name?',
      options: ['`user.getName()`', '`user.name()`', '`user.name`', '`user.get("name")`'],
      answer: 1,
      explain: 'Record accessors have the same name as the component. There is no `getName()`, and the field itself is private.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizRecord.java',
        code: `public class QuizRecord {
    record Pair(String a, String b) {}

    public static void main(String[] args) {
        System.out.println(new Pair("x", "y").equals(new Pair("x", "y")));
    }
}`,
        output: 'true',
      },
      options: ['`true`', '`false`', 'It doesn\'t compile', 'It depends on the JVM'],
      answer: 0,
      explain: 'Records get an `equals` that compares all components, so two pairs with the same values are equal. A plain class would print `false`, because `Object.equals` compares references.',
    },
    {
      q: 'Where do you put validation in a record?',
      options: [
        'In a setter',
        'In a compact constructor',
        'In `toString`',
        'Records can\'t validate their data',
      ],
      answer: 1,
      explain: 'A compact constructor runs before the fields are assigned and can throw or normalise the parameters. Records have no setters.',
    },
    {
      q: 'Which of these is **not** allowed in a record?',
      options: [
        'Implementing an interface',
        'A static factory method',
        'Extending another class',
        'An instance method that returns a new record',
      ],
      answer: 2,
      explain: 'Every record already extends `java.lang.Record`, and Java has single inheritance of classes. Interfaces, static members and extra methods are all fine.',
    },
  ],
  sources: [
    { title: 'JEP 395: Records (Java 16)', url: 'https://openjdk.org/jeps/395' },
    {
      title: 'Java Language Specification, §8.10 Record Classes (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.10',
    },
    {
      title: 'Record Classes (Java SE 21 guide)',
      url: 'https://docs.oracle.com/en/java/javase/21/language/records.html',
    },
  ],
  related: ['java/equals-hashcode-tostring', 'java/immutability', 'java/sealed-and-pattern-matching', 'spring/dtos-and-mapping'],
  glossary: [
    {
      term: 'Record',
      definition: 'A final class declared by its components; Java generates the constructor, accessors, `equals`, `hashCode` and `toString`.',
    },
    {
      term: 'Compact constructor',
      definition: 'A record constructor without a parameter list, used to validate or normalise the components before the fields are assigned.',
    },
  ],
};

export default lesson;

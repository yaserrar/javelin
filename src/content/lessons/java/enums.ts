import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'enums',
  title: 'Enums',
  summary: 'Java enums are full classes: constants with fields, constructors and methods, exhaustive switches, per-constant behaviour, `EnumMap` and `EnumSet`, and the rule never to store `ordinal()` in a database.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Declare enums with fields, a constructor and methods, and explain why they are type-safe singletons',
    'Use `values()`, `valueOf()`, `name()` and `ordinal()`, and say why persisting the ordinal is a bug waiting to happen',
    'Write exhaustive switch expressions over enums and give constants their own behaviour',
    'Pick `EnumMap` and `EnumSet` over `HashMap` and `HashSet` for enum keys',
    'Map an enum to a database column with `@Enumerated(EnumType.STRING)`',
  ],
  prerequisites: ['java/classes-and-objects', 'java/control-flow'],
  sections: [
    {
      id: 'enums-are-classes',
      title: 'An enum is a class with a fixed set of instances',
      blocks: [
        {
          type: 'p',
          text: 'An **enum** declares a type and, in the same breath, every instance it will ever have. `TaskStatus.TODO` is not a number or a string: it is an object, created once when the class is initialised, and the only `TaskStatus` objects that can exist are the listed constants. That makes enums type-safe (a method taking `TaskStatus` can\'t receive `"DOEN"`), and it makes `==` a correct way to compare them.',
        },
        {
          type: 'compare',
          title: 'A task status, three ways',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `// Most TS code prefers a string union...
type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

// ...over a TS enum, which is a plain object at run time
enum Priority { LOW, MEDIUM, HIGH }
Priority[0];           // 'LOW': numeric enums map both ways
Priority.LOW === 0;    // true: just numbers underneath`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'StatusDemo.java',
            code: `public class StatusDemo {
    enum TaskStatus { TODO, IN_PROGRESS, DONE }

    static boolean isOpen(TaskStatus status) {
        return status != TaskStatus.DONE;        // == is safe for enums
    }

    public static void main(String[] args) {
        TaskStatus status = TaskStatus.IN_PROGRESS;
        System.out.println(status);
        System.out.println(isOpen(status));
        System.out.println(status.getClass().getSimpleName());
    }
}`,
            output: `IN_PROGRESS
true
TaskStatus`,
          },
          note: 'A Java enum is closer to a string union than to a TS `enum`: a closed set of named values the compiler checks. But it is also a class, so it can carry data and behaviour.',
        },
        {
          type: 'list',
          items: [
            'Every enum implicitly extends `java.lang.Enum`, so it can\'t extend anything else; it **can** implement interfaces.',
            'Its constructor is implicitly `private`: nobody can create another instance, not even with reflection.',
            'Enum constants are compile-time-checked names. A typo is a compile error, not a run-time surprise.',
          ],
        },
      ],
    },
    {
      id: 'fields-and-methods',
      title: 'Fields, constructors and methods',
      blocks: [
        {
          type: 'p',
          text: 'Because an enum is a class, its constants can carry data. Pass arguments in parentheses after each constant; they go to the constructor. The list of constants comes first and ends with a semicolon when the enum has a body.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'PriorityDemo.java',
          code: `import java.util.Arrays;

public class PriorityDemo {
    enum Priority {
        LOW(1, "Low"),
        MEDIUM(2, "Medium"),
        HIGH(3, "High"),
        URGENT(5, "Urgent");                       // semicolon ends the constants

        private final int weight;
        private final String label;

        Priority(int weight, String label) {        // implicitly private
            this.weight = weight;
            this.label = label;
        }

        int weight() {
            return weight;
        }

        String label() {
            return label;
        }

        boolean isAbove(Priority other) {
            return weight > other.weight;
        }

        static Priority fromLabel(String label) {
            return Arrays.stream(values())
                    .filter(p -> p.label.equalsIgnoreCase(label))
                    .findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Unknown priority: " + label));
        }
    }

    public static void main(String[] args) {
        System.out.println(Priority.URGENT.weight());
        System.out.println(Priority.HIGH.isAbove(Priority.MEDIUM));
        System.out.println(Priority.fromLabel("medium"));
    }
}`,
          highlight: [5, 8, 13, 30],
          output: `5
true
MEDIUM`,
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Keep the data that defines a constant in the enum, not in a `switch` scattered around the codebase. Adding a new priority then means adding one line, and the compiler makes you supply its weight and label.',
        },
      ],
    },
    {
      id: 'built-ins',
      title: 'values, valueOf, name and ordinal',
      blocks: [
        {
          type: 'p',
          text: 'The compiler gives every enum two static methods: `values()` returns all constants in declaration order (a new array each call), and `valueOf(String)` returns the constant with exactly that name, or throws `IllegalArgumentException`. From `Enum`, every constant has `name()` (the declared name), `ordinal()` (its position, from 0) and `compareTo` (by ordinal).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'BuiltIns.java',
          code: `public class BuiltIns {
    enum TaskStatus { TODO, IN_PROGRESS, DONE }

    public static void main(String[] args) {
        for (TaskStatus s : TaskStatus.values()) {
            System.out.println(s.ordinal() + " " + s.name());
        }

        System.out.println(TaskStatus.valueOf("DONE"));
        System.out.println(TaskStatus.TODO.compareTo(TaskStatus.DONE) < 0);

        try {
            TaskStatus.valueOf("done");                 // case-sensitive
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [6, 9, 13],
          output: `0 TODO
1 IN_PROGRESS
2 DONE
DONE
true
No enum constant BuiltIns.TaskStatus.done`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Never persist the ordinal',
          text: 'The ordinal is the position in the source file. Add `BLOCKED` between `TODO` and `IN_PROGRESS`, or sort the constants alphabetically, and every stored `1` silently changes meaning: in-progress tasks become blocked, with no error anywhere. Store `name()`, or an explicit code field you control. The same goes for sending ordinals in APIs or using them in calculations.',
        },
        {
          type: 'p',
          text: 'Use `name()` when you need the identifier. `toString()` returns the name too unless an enum overrides it; for display text, prefer a separate method such as `label()`, because serialisers may rely on `toString()` (see below). Parsing input from users is better done with your own lookup (like `fromLabel` above) that throws a clear domain error, rather than letting `valueOf`\'s exception leak out.',
        },
      ],
    },
    {
      id: 'switch-and-behaviour',
      title: 'Exhaustive switches and per-constant behaviour',
      blocks: [
        {
          type: 'p',
          text: 'A **switch expression** over an enum must cover every constant, or have a `default`. Cover them all and leave `default` out: when someone adds a constant, every switch that forgot it stops compiling, which is exactly where you want to find out. That is the Java equivalent of TypeScript\'s `never` exhaustiveness check, with no helper needed.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Transitions.java',
          code: `import java.util.Set;

public class Transitions {
    enum TaskStatus { TODO, IN_PROGRESS, IN_REVIEW, DONE }

    static Set<TaskStatus> allowedNext(TaskStatus current) {
        return switch (current) {                     // no default: exhaustive
            case TODO -> Set.of(TaskStatus.IN_PROGRESS);
            case IN_PROGRESS -> Set.of(TaskStatus.IN_REVIEW, TaskStatus.TODO);
            case IN_REVIEW -> Set.of(TaskStatus.DONE, TaskStatus.IN_PROGRESS);
            case DONE -> Set.of();
        };
    }

    public static void main(String[] args) {
        System.out.println(allowedNext(TaskStatus.TODO));
        System.out.println(allowedNext(TaskStatus.DONE).isEmpty());
        System.out.println(allowedNext(TaskStatus.IN_REVIEW).contains(TaskStatus.DONE));
    }
}`,
          highlight: [7, 11],
          output: `[IN_PROGRESS]
true
true`,
        },
        {
          type: 'p',
          text: 'Constants can also have their own **class body**, overriding a method the enum declares. With an `abstract` method, every constant is forced to implement it. This puts the behaviour next to each constant instead of in a switch.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Shipping.java',
          code: `public class Shipping {
    enum ShippingMethod {
        STANDARD {
            @Override
            long costCents(int weightGrams) {
                return 2_500;
            }
        },
        EXPRESS {
            @Override
            long costCents(int weightGrams) {
                return 4_000 + weightGrams / 100 * 50;
            }
        },
        PICKUP {
            @Override
            long costCents(int weightGrams) {
                return 0;
            }
        };

        abstract long costCents(int weightGrams);     // every constant must implement it
    }

    public static void main(String[] args) {
        for (ShippingMethod m : ShippingMethod.values()) {
            System.out.println(m + ": " + m.costCents(1_200));
        }
        System.out.println(ShippingMethod.EXPRESS.getClass() == ShippingMethod.class);
        System.out.println(ShippingMethod.EXPRESS.getDeclaringClass() == ShippingMethod.class);
    }
}`,
          highlight: [3, 22, 29, 30],
          output: `STANDARD: 2500
EXPRESS: 4600
PICKUP: 0
false
true`,
          caption: 'A constant with a body is an instance of an anonymous subclass, so use `getDeclaringClass()`, not `getClass()`, to get the enum type.',
        },
        {
          type: 'p',
          text: 'Which to choose? A switch keeps all cases of one operation together and is easier to read when the logic is short or belongs to another class. Constant bodies keep each constant\'s behaviour together and suit an enum that is really a small set of strategies. When the variants need different *data*, not just different behaviour, use a sealed interface with records instead: see [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
      ],
    },
    {
      id: 'enummap-enumset',
      title: 'EnumMap and EnumSet',
      blocks: [
        {
          type: 'p',
          text: 'When the keys of a map or the elements of a set are enum constants, use `EnumMap` and `EnumSet`. Internally they are an array indexed by ordinal and a bit vector, so they are faster and smaller than `HashMap` and `HashSet`, and they **iterate in declaration order**, which makes output predictable.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Board.java',
          code: `import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;

public class Board {
    enum TaskStatus { TODO, IN_PROGRESS, IN_REVIEW, DONE }

    record Task(String title, TaskStatus status) {}

    public static void main(String[] args) {
        var tasks = List.of(
                new Task("Write spec", TaskStatus.DONE),
                new Task("Login page", TaskStatus.IN_PROGRESS),
                new Task("Fix N+1", TaskStatus.TODO),
                new Task("Deploy", TaskStatus.TODO));

        Map<TaskStatus, Integer> counts = new EnumMap<>(TaskStatus.class);
        for (TaskStatus s : TaskStatus.values()) {
            counts.put(s, 0);
        }
        for (Task t : tasks) {
            counts.merge(t.status(), 1, Integer::sum);
        }
        System.out.println(counts);

        EnumSet<TaskStatus> active = EnumSet.range(TaskStatus.IN_PROGRESS, TaskStatus.IN_REVIEW);
        System.out.println(active);
        System.out.println(EnumSet.complementOf(active));
    }
}`,
          highlight: [18, 27, 29],
          output: `{TODO=2, IN_PROGRESS=1, IN_REVIEW=0, DONE=1}
[IN_PROGRESS, IN_REVIEW]
[TODO, DONE]`,
        },
        {
          type: 'p',
          text: 'With streams, `Collectors.groupingBy(Task::status, () -> new EnumMap<>(TaskStatus.class), Collectors.counting())` builds the same kind of map. See [Collections](/java/collections/) and [Streams](/java/streams/).',
        },
      ],
    },
    {
      id: 'singletons-and-spring',
      title: 'Enum singletons, JSON and JPA',
      blocks: [
        {
          type: 'p',
          text: 'Because the JVM guarantees exactly one instance per constant, an enum with a single constant is the simplest correct **singleton**: thread-safe initialisation, and safe against reflection and serialisation creating a second copy. It is a classic interview answer. In a Spring application, though, a singleton is usually a bean, which can be injected and replaced in tests; keep enum singletons for stateless things such as a comparator or a default policy.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TitleNormaliser.java',
          code: `import java.util.Locale;
import java.util.function.UnaryOperator;

public enum TitleNormaliser implements UnaryOperator<String> {
    INSTANCE;

    @Override
    public String apply(String title) {
        return title.strip().replaceAll("\\\\s+", " ").toLowerCase(Locale.ROOT);
    }
}`,
          caption: 'Use it as `TitleNormaliser.INSTANCE.apply(raw)`, or pass it wherever a `UnaryOperator<String>` is expected.',
        },
        {
          type: 'p',
          text: 'In the web layer, Jackson writes an enum as a string and reads it back the same way. Jackson 3, the version Spring Boot 4 uses, writes and reads enums with `toString()` by default (Jackson 2 used `name()`); the two are identical as long as you don\'t override `toString()`, so you get `"IN_PROGRESS"`. Spring MVC converts a request parameter like `?status=DONE` to the constant with that name. In JPA, mark the field with `@Enumerated(EnumType.STRING)`. Without it, or with `@Enumerated` alone, the default is `EnumType.ORDINAL`: the integer position goes into the column, with all the problems above. Even the Hibernate documentation says JPA picked the wrong default here.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskStatus.java',
          code: `package com.taskflow.tasks;

public enum TaskStatus {
    TODO, IN_PROGRESS, IN_REVIEW, DONE
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;

@Entity
public class Task {
    @Id
    @GeneratedValue
    private Long id;

    @Column(nullable = false)
    private String title;

    @Enumerated(EnumType.STRING)              // stores 'IN_PROGRESS', not 1
    @Column(nullable = false, length = 20)
    private TaskStatus status = TaskStatus.TODO;

    protected Task() {                        // for JPA
    }

    public Task(String title) {
        this.title = title;
    }

    public void start() {
        if (status != TaskStatus.TODO) {
            throw new IllegalStateException("Only TODO tasks can start, was " + status);
        }
        status = TaskStatus.IN_PROGRESS;
    }

    public TaskStatus getStatus() {
        return status;
    }
}`,
          highlight: [19, 20],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Renaming a constant is a migration',
          text: 'With `STRING`, the stored value is the constant\'s name, so renaming `IN_REVIEW` to `REVIEW` requires a database migration (`UPDATE task SET status = \'REVIEW\' WHERE status = \'IN_REVIEW\'`) and breaks API clients that send the old name. Jakarta Persistence 3.2 also offers `@EnumeratedValue` on a field of the enum, to store an explicit code instead of the name. See [Database migrations with Flyway](/spring/flyway-migrations/).',
        },
      ],
    },
  ],
  takeaways: [
    'An enum is a class whose instances are exactly its constants: type-safe, comparable with `==`, able to hold fields, constructors and methods.',
    '`values()` lists constants in declaration order, `valueOf` is exact and case-sensitive, and `ordinal()` is a position you must never persist.',
    'Switch expressions over enums without `default` are exhaustive: a new constant breaks the build where it must be handled.',
    'Constant-specific bodies with an abstract method give each constant its own behaviour; use `getDeclaringClass()` for the enum type.',
    'Use `EnumMap`/`EnumSet` for enum keys, and `@Enumerated(EnumType.STRING)` in JPA, because the default is `ORDINAL`.',
  ],
  interview: [
    {
      q: 'Why is it dangerous to store an enum\'s ordinal in the database?',
      a: 'The ordinal is the constant\'s position in the source code, so inserting a constant, removing one or reordering them changes the meaning of every stored number without any error. Data written yesterday is silently read as a different status today. I store the name with `@Enumerated(EnumType.STRING)`, or an explicit code field, and treat renaming a constant as a data migration. JPA defaults to `ORDINAL`, so the annotation must be explicit.',
    },
    {
      q: 'Can an enum have a constructor, fields and methods? What are the restrictions?',
      a: 'Yes, an enum is a full class. The constructor is implicitly private and can\'t be public or protected, because only the constants may create instances. An enum can\'t extend another class, since it already extends `java.lang.Enum`, but it can implement interfaces, declare abstract methods that each constant implements, and have static members. Constants are created once, when the enum class is initialised.',
    },
    {
      q: 'Why use `EnumMap` instead of `HashMap` with enum keys?',
      a: '`EnumMap` stores values in an array indexed by the ordinal, so lookups need no hashing and the map is compact. It iterates in the order the constants are declared, which gives stable, readable output, and it rejects `null` keys. `EnumSet` does the same for sets with a bit vector, and has handy factories like `range`, `allOf` and `complementOf`.',
    },
    {
      q: 'What is the best way to implement a singleton in Java?',
      a: 'Without a framework, a single-constant enum: the JVM creates the instance lazily and thread-safely when the class is initialised, and enums can\'t be instantiated by reflection or duplicated by deserialisation, which breaks classic double-checked-locking singletons. In a Spring application I let the container manage it instead: a singleton-scoped bean gives one instance per application context and can still be injected and replaced in tests.',
    },
  ],
  quiz: [
    {
      q: 'What does `TaskStatus.valueOf("done")` do when the constant is declared as `DONE`?',
      options: [
        'Returns `DONE`, because `valueOf` ignores case',
        'Returns `null`',
        'Throws `IllegalArgumentException`',
        'Doesn\'t compile',
      ],
      answer: 2,
      explain: '`valueOf` matches the declared name exactly, so lower case fails at run time with "No enum constant ...". It never returns `null`. For forgiving input, write your own lookup.',
    },
    {
      q: 'A JPA entity has `@Enumerated private TaskStatus status;`. What is stored in the column?',
      options: [
        'The constant\'s name, like `IN_PROGRESS`',
        'The constant\'s ordinal, like `1`',
        'The result of `toString()`',
        'Nothing: enums need a converter',
      ],
      answer: 1,
      explain: '`@Enumerated` without a value means `EnumType.ORDINAL`, and so does leaving the annotation out. You must write `@Enumerated(EnumType.STRING)` to store the name.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizEnum.java',
        code: `import java.util.EnumSet;

public class QuizEnum {
    enum Day { MON, TUE, WED, THU, FRI }

    public static void main(String[] args) {
        var days = EnumSet.of(Day.FRI, Day.MON, Day.WED);
        System.out.println(days + " " + Day.WED.ordinal());
    }
}`,
        output: '[MON, WED, FRI] 2',
      },
      options: ['`[FRI, MON, WED] 2`', '`[MON, WED, FRI] 2`', '`[MON, WED, FRI] 3`', 'The order is unpredictable'],
      answer: 1,
      explain: '`EnumSet` always iterates in declaration order, whatever order you added the constants in, and ordinals start at 0, so `WED` is 2. Unpredictable order is true of `HashSet`, not `EnumSet`.',
    },
    {
      q: 'A switch expression over `TaskStatus` lists every constant and has no `default`. A teammate adds `BLOCKED`. What happens?',
      options: [
        'The switch returns `null` for `BLOCKED`',
        'The code no longer compiles until the switch handles `BLOCKED`',
        'It throws `IllegalArgumentException` at run time',
        'Nothing changes, `BLOCKED` falls through to the last case',
      ],
      answer: 1,
      explain: 'Switch expressions must be exhaustive, so recompiling with a new constant turns every incomplete switch into a compile error. That is the reason to leave out `default` when you cover all constants.',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, §8.9 Enum Classes (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.9',
    },
    { title: 'Enum Types (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/enum.html' },
    { title: 'EnumMap (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/EnumMap.html' },
    {
      title: 'Jakarta Persistence 3.2: @Enumerated',
      url: 'https://jakarta.ee/specifications/persistence/3.2/apidocs/jakarta.persistence/jakarta/persistence/Enumerated.html',
    },
    {
      title: 'Hibernate ORM 7.0 Introduction: Enumerated types',
      url: 'https://docs.hibernate.org/orm/7.0/introduction/html_single/Hibernate_Introduction.html#enums',
    },
    {
      title: 'Migrating to Jackson 3 (FasterXML)',
      url: 'https://github.com/FasterXML/jackson/blob/main/jackson3/MIGRATING_TO_JACKSON_3.md',
    },
  ],
  related: ['java/control-flow', 'java/sealed-and-pattern-matching', 'java/collections', 'spring/jpa-entities', 'principles/singleton'],
  glossary: [
    {
      term: 'Enum',
      definition: 'A class whose instances are exactly the constants it declares; it can have fields, constructors and methods.',
    },
    {
      term: 'Ordinal',
      definition: 'The zero-based position of an enum constant in its declaration, returned by `ordinal()`; not stable enough to persist.',
    },
    {
      term: 'EnumMap',
      definition: 'A `Map` implementation for enum keys, backed by an array indexed by ordinal and iterated in declaration order.',
    },
  ],
};

export default lesson;

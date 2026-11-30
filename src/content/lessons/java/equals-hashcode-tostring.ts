import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'equals-hashcode-tostring',
  title: 'equals, hashCode and toString',
  summary: 'The three `Object` methods every Java developer is interviewed on: `==` versus `equals`, the equals/hashCode contract and what `HashMap` does when you break it, writing them correctly, mutable keys, and entity equality.',
  level: 'core',
  minutes: 13,
  objectives: [
    'Explain the difference between `==` and `equals`, and when each is right',
    'State the `equals` and `hashCode` contracts, and show what breaks in a `HashSet` or `HashMap` when they disagree',
    'Implement `equals`, `hashCode` and `toString` correctly with `Objects.equals` and `Objects.hash`, and choose between `instanceof` and `getClass()`',
    'Avoid the mutable-key trap, and know what records generate for you',
    'Describe a safe equality strategy for JPA entities',
  ],
  prerequisites: ['java/classes-and-objects', 'java/inheritance-and-polymorphism'],
  sections: [
    {
      id: 'identity-vs-equality',
      title: '== compares identity, equals compares meaning',
      blocks: [
        {
          type: 'p',
          text: 'On references, `==` is true only when both sides are the **same object**. `equals` asks whether two objects are **equivalent**, and each class decides what that means. `Object.equals`, which every class inherits, is plain identity, so a class without its own `equals` behaves like `==`. `String`, the wrapper types (`Integer`, `Long`, ...), `BigDecimal`, `LocalDate`, collections and records all override it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Identity.java',
          code: `public class Identity {
    static class Project {
        final String key;

        Project(String key) {
            this.key = key;
        }
    }

    public static void main(String[] args) {
        String literal = "TF-42";
        String built = new StringBuilder("TF-").append(42).toString();

        System.out.println(literal == built);          // different objects
        System.out.println(literal.equals(built));     // same characters

        var a = new Project("TF");
        var b = new Project("TF");
        System.out.println(a.equals(b));               // Object.equals: identity
    }
}`,
          highlight: [14, 15, 19],
          output: `false
true
false`,
        },
        {
          type: 'compare',
          title: 'Coming from JavaScript',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `'TF-42' === \`TF-\${42}\`;   // true: strings are values
({ key: 'TF' }) === ({ key: 'TF' });  // false: objects by reference

// No standard way to override equality:
// Set and Map compare objects by reference (SameValueZero)`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'SetEquality.java',
            code: `import java.util.HashSet;
import java.util.Set;

public class SetEquality {
    record Project(String key) {}

    public static void main(String[] args) {
        Set<Project> projects = new HashSet<>();
        projects.add(new Project("TF"));
        System.out.println(projects.contains(new Project("TF")));
    }
}`,
            output: 'true',
          },
          note: 'In JavaScript, `===` on strings compares values; in Java, `==` on strings compares references. Java collections use your class\'s `equals` and `hashCode`, which is powerful, and dangerous if you get them wrong.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '== on strings and wrappers',
          text: '`==` on two strings sometimes "works" because string literals are shared (interned), and `==` on two `Integer`s works between -128 and 127 because of a cache ([Types and variables](/java/types-and-variables/)). Both pass in tests and fail in production. Use `equals` for every object except enums, where `==` is correct.',
        },
      ],
    },
    {
      id: 'contracts',
      title: 'The contracts',
      blocks: [
        {
          type: 'p',
          text: 'The `Object` documentation defines rules that every override must follow. Collections, caches and frameworks assume them; break one and the failure shows up far away from the bug.',
        },
        {
          type: 'table',
          head: ['Rule', 'Meaning'],
          rows: [
            ['Reflexive', '`x.equals(x)` is true'],
            ['Symmetric', '`x.equals(y)` is true exactly when `y.equals(x)` is'],
            ['Transitive', 'if `x.equals(y)` and `y.equals(z)`, then `x.equals(z)`'],
            ['Consistent', 'repeated calls give the same answer while the compared state doesn\'t change'],
            ['Non-null', '`x.equals(null)` is false, and never throws'],
            ['**hashCode agrees**', 'if `x.equals(y)`, then `x.hashCode() == y.hashCode()`'],
            ['hashCode is stable', 'it returns the same value while the fields used by `equals` don\'t change'],
          ],
        },
        {
          type: 'p',
          text: 'The reverse of the hashCode rule is **not** required: two unequal objects may share a hash code (a *collision*); it only slows hash tables down. Returning a constant is legal, but puts every entry of a `HashMap` in the same bucket, so each lookup becomes a search through all of them.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Override both or neither',
          text: 'If you override `equals`, override `hashCode` with the same fields. Equal objects with different hash codes are the single most common way to corrupt a `HashSet` or `HashMap`.',
        },
      ],
    },
    {
      id: 'broken-hashcode',
      title: 'What breaks when hashCode disagrees',
      blocks: [
        {
          type: 'p',
          text: 'A `HashMap` (and `HashSet`, which is a `HashMap` underneath) uses `hashCode` to pick a bucket, and `equals` only to compare keys **inside** that bucket; it even compares the stored hash before calling `equals`. If two equal objects have different hash codes, the map never gets as far as asking `equals`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'BrokenHash.java',
          code: `import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

public class BrokenHash {
    static final class Money {
        private final long cents;
        private final String currency;

        Money(long cents, String currency) {
            this.cents = cents;
            this.currency = currency;
        }

        @Override
        public boolean equals(Object o) {
            return o instanceof Money other
                    && cents == other.cents
                    && Objects.equals(currency, other.currency);
        }
        // no hashCode(): Object's identity-based one is used
    }

    public static void main(String[] args) {
        var a = new Money(5_000, "MAD");
        var b = new Money(5_000, "MAD");
        System.out.println(a.equals(b));                 // true

        Set<Money> seen = new HashSet<>();
        seen.add(a);
        seen.add(b);
        System.out.println(seen.size());                 // a "set" with duplicates
        System.out.println(seen.contains(new Money(5_000, "MAD")));

        Map<Money, String> labels = new HashMap<>();
        labels.put(a, "deposit");
        System.out.println(labels.get(b));               // can't find it
    }
}`,
          highlight: [23, 34, 35, 39],
          output: `true
2
false
null`,
          caption: '`equals` says the two amounts are the same; the set and the map disagree, because they look in the wrong bucket first.',
        },
        {
          type: 'p',
          text: 'For how buckets work, how Java 8 turns long buckets into trees and why initial capacity matters, see [Collections](/java/collections/).',
        },
      ],
    },
    {
      id: 'implementing',
      title: 'Implementing them correctly',
      blocks: [
        {
          type: 'p',
          text: 'Decide which fields define the identity of the value, then use exactly those fields in both methods. `Objects.equals(a, b)` compares two possibly-null references, and `Objects.hash(...)` combines several fields into one hash code. Pattern matching for `instanceof` makes the type check and cast one step, and also handles `null`, since `null instanceof X` is false.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'GoodMoney.java',
          code: `import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class GoodMoney {
    static final class Money {                           // final: no subclass can break equality
        private final long cents;
        private final String currency;

        Money(long cents, String currency) {
            this.cents = cents;
            this.currency = Objects.requireNonNull(currency);
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) {
                return true;                             // cheap shortcut
            }
            return o instanceof Money other              // false for null too
                    && cents == other.cents
                    && currency.equals(other.currency);
        }

        @Override
        public int hashCode() {
            return Objects.hash(cents, currency);        // the same fields as equals
        }

        @Override
        public String toString() {
            return "%d.%02d %s".formatted(cents / 100, cents % 100, currency);
        }
    }

    public static void main(String[] args) {
        Set<Money> seen = new HashSet<>();
        seen.add(new Money(5_000, "MAD"));
        seen.add(new Money(5_000, "MAD"));
        System.out.println(seen.size());
        System.out.println(seen.contains(new Money(5_000, "MAD")));
        System.out.println(new Money(5_000, "MAD").equals(null));
        System.out.println(new Money(123_456, "MAD"));
    }
}`,
          highlight: [16, 20, 26, 27],
          output: `1
true
false
1234.56 MAD`,
        },
        {
          type: 'list',
          items: [
            'The parameter must be `Object`. `equals(Money other)` *overloads* instead of overriding, and collections never call it. `@Override` catches this.',
            'Compare primitives with `==` (`Double.compare` for `double`), and objects with `equals` or `Objects.equals` when they may be null.',
            '`Objects.hash` allocates an array and boxes primitives on every call. That is fine almost everywhere; in a hot path, combine by hand: `31 * Long.hashCode(cents) + currency.hashCode()`.',
            'Your IDE can generate both methods, and many codebases use Lombok\'s `@EqualsAndHashCode`. Records do it for you; prefer them for values.',
          ],
        },
        {
          type: 'p',
          text: '**`instanceof` or `getClass()`?** With `o instanceof Money`, a subclass instance can equal a `Money`. With `getClass() != o.getClass()`, only objects of exactly the same class can be equal. The trouble starts when a subclass adds a field to equality: `Money.equals(taxedMoney)` is true but `taxedMoney.equals(money)` is false, breaking symmetry.',
        },
        {
          type: 'table',
          head: ['', '`instanceof`', '`getClass()`'],
          rows: [
            ['Subclass instances', 'can equal the parent', 'never equal the parent'],
            ['Risk', 'symmetry breaks if a subclass adds state to `equals`', 'breaks substitutability: a subclass that adds nothing still isn\'t equal'],
            ['Proxies (Hibernate lazy loading)', 'works: the proxy is a subclass', 'fails: the proxy\'s class differs'],
            ['Best with', '`final` classes, or `equals` declared `final` in the parent', 'non-final classes whose subclasses add fields'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'The simplest way out of the debate: make value classes `final` (or records), and use `instanceof`. There is no general way to extend a class with a new value field and keep the `equals` contract; prefer composition.',
        },
      ],
    },
    {
      id: 'mutable-keys',
      title: 'The mutable key trap',
      blocks: [
        {
          type: 'p',
          text: 'A hash-based collection files each element under the hash code it had **when it was added**. If a field used in `hashCode` changes afterwards, the element is in the wrong bucket: lookups and removals miss it, though iteration still shows it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'MutableKey.java',
          code: `import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class MutableKey {
    static class Task {
        private String title;                            // mutable, and used in equals

        Task(String title) {
            this.title = title;
        }

        void rename(String title) {
            this.title = title;
        }

        @Override
        public boolean equals(Object o) {
            return o instanceof Task other && Objects.equals(title, other.title);
        }

        @Override
        public int hashCode() {
            return Objects.hashCode(title);
        }

        @Override
        public String toString() {
            return "Task[" + title + "]";
        }
    }

    public static void main(String[] args) {
        var task = new Task("Write spec");
        Set<Task> backlog = new HashSet<>();
        backlog.add(task);

        task.rename("Write tests");                      // hash code changes

        System.out.println(backlog.contains(task));      // looks in the new bucket
        System.out.println(backlog.remove(task));        // can't remove it either
        System.out.println(backlog);                     // but it's still there
    }
}`,
          highlight: [7, 38, 40, 41, 42],
          output: `false
false
[Task[Write tests]]`,
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Keys should be immutable',
          text: 'Use immutable types as map keys and set elements: `String`, `Long`, enums, records with immutable components. If an object must change, base `equals` and `hashCode` only on fields that never change, such as an id or a natural key.',
        },
      ],
    },
    {
      id: 'tostring-and-records',
      title: 'toString, and letting records do it',
      blocks: [
        {
          type: 'p',
          text: '`Object.toString()` returns the class name, `@`, and the hash code in hex, like `Money@1b6d3586`: useless in a log. Override it on any class you might log or see in a debugger. Two rules: keep it cheap, and **never include secrets** (passwords, tokens, full card numbers), because `toString` ends up in logs and exception messages.',
        },
        {
          type: 'p',
          text: 'A [record](/java/records/) generates all three methods from its components: `equals` compares every component, `hashCode` combines them, `toString` prints `Name[a=1, b=2]`. For value types that is almost always what you want. Watch two details: an **array** component is compared by reference, and a record with a sensitive component prints it unless you override `toString`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RecordEquality.java',
          code: `import java.util.List;

public class RecordEquality {
    record Labels(String[] values) {}                   // array: identity equality

    record SafeLabels(List<String> values) {}          // List: element equality

    record Credentials(String username, String password) {
        @Override
        public String toString() {
            return "Credentials[username=" + username + ", password=***]";
        }
    }

    public static void main(String[] args) {
        System.out.println(new Labels(new String[] {"bug"}).equals(new Labels(new String[] {"bug"})));
        System.out.println(new SafeLabels(List.of("bug")).equals(new SafeLabels(List.of("bug"))));
        System.out.println(new Credentials("sara", "s3cret"));
    }
}`,
          highlight: [4, 6, 10, 11],
          output: `false
true
Credentials[username=sara, password=***]`,
        },
      ],
    },
    {
      id: 'jpa-entities',
      title: 'Equality for JPA entities',
      blocks: [
        {
          type: 'p',
          text: 'Entities are the hard case. Their fields change, their database id is `null` until the entity is saved, and Hibernate may hand you a **proxy** (a generated subclass) instead of the real object. Including mutable fields breaks hash collections; including a generated id means a new entity changes hash code when it is saved. The Hibernate documentation recommends basing `equals` and `hashCode` on a **natural key**: an immutable, non-generated field (or combination) with a unique constraint in the database.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Project.java',
          code: `package com.taskflow.projects;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import org.hibernate.annotations.NaturalId;

@Entity
public class Project {
    @Id
    @GeneratedValue
    private Long id;

    @NaturalId
    @Column(nullable = false, unique = true, updatable = false)
    private String key;                                  // "TF": never changes

    private String name;                                 // mutable: not in equals

    protected Project() {
    }

    public Project(String key, String name) {
        this.key = key;
        this.name = name;
    }

    public String getKey() {
        return key;
    }

    @Override
    public boolean equals(Object o) {
        return o instanceof Project other                // instanceof: proxies are subclasses
                && key.equals(other.getKey());           // accessor, not field: works on proxies
    }

    @Override
    public int hashCode() {
        return key.hashCode();
    }

    @Override
    public String toString() {
        return "Project[id=" + id + ", key=" + key + "]"; // no lazy associations here
    }
}`,
          highlight: [15, 35, 36, 41],
        },
        {
          type: 'list',
          items: [
            'If there is no natural key, a common pattern is id-based: `equals` is true only when both ids are non-null and equal, and `hashCode` returns a constant per class (for example `getClass().hashCode()`), so it never changes when the id is assigned.',
            'Don\'t put lazy associations in `toString`, `equals` or `hashCode`: printing an entity could trigger extra queries, or fail outside a transaction.',
            'Don\'t use Lombok\'s `@Data` or `@EqualsAndHashCode` on entities: they include every field, which is exactly what breaks.',
          ],
        },
        {
          type: 'p',
          text: 'More on entities and their identity in [JPA entities](/spring/jpa-entities/).',
        },
      ],
    },
  ],
  takeaways: [
    '`==` compares references; `equals` compares meaning. Use `equals` for every object except enums.',
    'Equal objects must have equal hash codes. Override `equals` and `hashCode` together, using the same fields.',
    'If they disagree, `HashSet` keeps duplicates and `HashMap.get` misses keys, because the hash picks the bucket before `equals` runs.',
    'Implement with `instanceof` patterns, `Objects.equals` and `Objects.hash`; make value classes `final` or use records.',
    'Never mutate a field used in `hashCode` while the object is in a hash collection; for entities, use a natural key or a careful id-based scheme.',
  ],
  interview: [
    {
      q: 'What is the contract between `equals` and `hashCode`, and what happens if you break it?',
      a: 'If two objects are equal according to `equals`, they must return the same `hashCode`; unequal objects may share one. Hash-based collections first use the hash code to find a bucket and only then compare with `equals`. If equal objects have different hash codes, a `HashSet` stores duplicates, `contains` returns false for an equal object, and `HashMap.get` returns `null` for a key that is logically present. So whenever I override `equals`, I override `hashCode` from the same fields.',
    },
    {
      q: 'Should `equals` use `instanceof` or `getClass()`?',
      a: '`getClass()` only allows objects of exactly the same class to be equal, which keeps symmetry when subclasses add state, but breaks Liskov substitution and fails with Hibernate proxies, which are subclasses. `instanceof` allows subclass instances to be equal and works with proxies, but is only safe if subclasses can\'t change the meaning of equality. My default is a `final` class or a record with `instanceof`; for entities, `instanceof` plus accessors, because of proxies.',
    },
    {
      q: 'Why are mutable objects dangerous as `HashMap` keys?',
      a: 'The map stores each entry in a bucket chosen by the key\'s hash code at insertion time. If you then change a field that `hashCode` uses, the key\'s new hash points to a different bucket, so `get`, `containsKey` and `remove` can no longer find the entry, although iterating the map still shows it. Keys should be immutable, like strings, enums or records of immutable values, or at least hash only on fields that never change.',
    },
    {
      q: 'How do you implement `equals` and `hashCode` for a JPA entity?',
      a: 'Never on all fields, because they change and may be lazy associations. The best option is a natural key: an immutable business identifier with a unique constraint, such as a project key or an ISBN, used in both methods. Without one, I use the id: equal only when both ids are non-null and equal, and a constant hash code per class, so the hash doesn\'t change when the entity is persisted. In both cases I use `instanceof` and accessor methods, so Hibernate proxies compare correctly.',
    },
  ],
  quiz: [
    {
      q: 'A class overrides `equals` but not `hashCode`. You add two equal instances to a `HashSet`. What is `set.size()` most likely to be?',
      options: ['1', '2', 'It throws an exception', '0'],
      answer: 1,
      explain: 'Without `hashCode`, each object uses `Object`\'s identity-based hash, so the two equal objects almost certainly land in different buckets and `equals` is never called. The set keeps both. Expecting 1 assumes the set uses `equals` alone.',
    },
    {
      q: 'What is wrong with this method?',
      code: {
        lang: 'java',
        verify: 'compile',
        code: `public final class Sku {
    private final String code;

    public Sku(String code) {
        this.code = code;
    }

    public boolean equals(Sku other) {
        return other != null && code.equals(other.code);
    }

    @Override
    public int hashCode() {
        return code.hashCode();
    }
}`,
      },
      options: [
        'Nothing, it is a correct `equals`',
        'It overloads `equals` instead of overriding `equals(Object)`, so collections ignore it',
        '`hashCode` must use `Objects.hash`',
        'A `final` class can\'t override `equals`',
      ],
      answer: 1,
      explain: 'Collections call `equals(Object)`. A method taking `Sku` is a different overload, so `List.contains` and `HashSet` still use identity. Adding `@Override` would have turned this into a compile error.',
    },
    {
      q: 'Which pair is the correct way to compare these values?',
      options: [
        '`a == b` for two `String`s, `a.equals(b)` for two enums',
        '`a.equals(b)` for two `String`s, `a == b` for two enum constants',
        '`a == b` for two `Long` ids',
        '`a == b` for everything; `equals` is only for collections',
      ],
      answer: 1,
      explain: 'Strings and wrappers must be compared with `equals`; `==` compares references and only works by accident (interning, the -128 to 127 cache). Enum constants are singletons, so `==` is correct for them, and null-safe.',
    },
    {
      q: 'Given `record Tags(String[] values) {}`, what is `new Tags(new String[]{"a"}).equals(new Tags(new String[]{"a"}))`?',
      options: [
        '`true`: records compare all components',
        '`false`: the generated `equals` compares the array component by reference',
        'It doesn\'t compile: records can\'t have array components',
        'It throws `UnsupportedOperationException`',
      ],
      answer: 1,
      explain: 'The record\'s `equals` calls `equals` on each reference component, and arrays inherit identity equality from `Object`. Use a `List<String>` component for value equality.',
    },
  ],
  sources: [
    { title: 'Object (Java SE 21 API): equals and hashCode contracts', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html' },
    { title: 'Objects (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Objects.html' },
    { title: 'HashMap (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html' },
    {
      title: 'Hibernate ORM 7.0 Introduction: equals() and hashCode()',
      url: 'https://docs.hibernate.org/orm/7.0/introduction/html_single/Hibernate_Introduction.html#equals-and-hash',
    },
  ],
  related: ['java/records', 'java/collections', 'java/strings', 'spring/jpa-entities', 'java/immutability'],
  glossary: [
    {
      term: 'Hash code',
      definition: 'An `int` computed from an object\'s state, used by hash-based collections to choose a bucket; equal objects must have equal hash codes.',
    },
    {
      term: 'Natural key',
      definition: 'A business identifier that is unique and immutable, such as an ISBN or project key, as opposed to a database-generated id.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'comparators-and-sorting',
  title: 'Comparators and sorting',
  summary: 'Natural ordering with Comparable, composable Comparators, nulls, stable sorting, and why a comparison that disagrees with equals breaks TreeSet and TreeMap.',
  level: 'core',
  minutes: 11,
  objectives: [
    'Give a class a natural order with `Comparable`, and add other orders with `Comparator`',
    'Build multi-key comparators with `comparing`, `thenComparing`, `reversed` and `nullsLast`',
    'Sort lists, arrays and streams, and rely on **stable** sorting',
    'Explain "consistent with equals" and what happens to a `TreeSet` when it isn\'t',
  ],
  prerequisites: ['java/collections', 'java/generics'],
  sections: [
    {
      id: 'comparable',
      title: 'Natural order with Comparable',
      blocks: [
        {
          type: 'p',
          text: 'In TypeScript you sort by passing a function `(a, b) => number` to `Array.prototype.sort`. Java has the same idea in two forms. A class can define its own **natural ordering** by implementing `Comparable<T>` and its single method `compareTo(T other)`. `String`, the number wrappers, `LocalDate`, `BigDecimal` and enums all do. Any other order is a separate object, a `Comparator<T>`, with a method `compare(T a, T b)`.',
        },
        {
          type: 'p',
          text: 'Both return a negative number if the first argument comes first, zero if they are equivalent, and a positive number otherwise. Only the sign matters.',
        },
        {
          type: 'compare',
          title: 'Sorting numbers: the JavaScript default is a trap',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `const amounts = [120, 15, 9, 1000];

amounts.sort();               // compares as strings!
console.log(amounts);         // [1000, 120, 15, 9]

amounts.sort((a, b) => a - b);
console.log(amounts);         // [9, 15, 120, 1000]`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'NaturalOrder.java',
            code: `import java.util.ArrayList;
import java.util.List;

public class NaturalOrder {
    record Version(int major, int minor) implements Comparable<Version> {
        @Override
        public int compareTo(Version other) {
            int byMajor = Integer.compare(major, other.major);
            return byMajor != 0 ? byMajor : Integer.compare(minor, other.minor);
        }
    }

    public static void main(String[] args) {
        var amounts = new ArrayList<>(List.of(120, 15, 9, 1000));
        amounts.sort(null); // null = natural order: numeric for Integer
        System.out.println(amounts);

        var versions = new ArrayList<>(List.of(
                new Version(2, 1), new Version(1, 10), new Version(1, 9)));
        versions.sort(null);
        System.out.println(versions);
    }
}`,
            highlight: [5, 8, 15],
            output: `[9, 15, 120, 1000]
[Version[major=1, minor=9], Version[major=1, minor=10], Version[major=2, minor=1]]`,
          },
          note: 'Java\'s natural order for `Integer` is numeric, so the JavaScript string-sort surprise doesn\'t exist. `list.sort(null)` and `Collections.sort(list)` both use natural order.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t compare by subtraction',
          text: 'The JavaScript habit `(a, b) => a - b` is a bug in Java when values can be large or negative: `int` subtraction overflows and flips the sign. `Integer.MIN_VALUE - 1` is a large positive number. Use `Integer.compare(a, b)`, `Long.compare`, or `Comparator.comparingInt`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Overflow.java',
          code: `import java.util.Comparator;

public class Overflow {
    public static void main(String[] args) {
        Comparator<Integer> bySubtraction = (a, b) -> a - b;
        Comparator<Integer> correct = Integer::compare;

        int low = Integer.MIN_VALUE;
        int high = 1;
        System.out.println(bySubtraction.compare(low, high) > 0); // says low > high
        System.out.println(correct.compare(low, high) > 0);
    }
}`,
          output: `true
false`,
        },
      ],
    },
    {
      id: 'comparator',
      title: 'Building comparators',
      blocks: [
        {
          type: 'p',
          text: 'You rarely write `compare` by hand. `Comparator` has static factories that take a **key extractor** (a function from the object to the value to compare) and default methods that combine comparators: `thenComparing` for a tie-breaker, `reversed` to flip the order. The result reads like the sort rule you would say out loud. `Task::priority` is a **method reference**, a short lambda meaning `t -> t.priority()`; both are explained in [Lambdas and functional interfaces](/java/lambdas/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'TaskOrder.java',
          code: `import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class TaskOrder {
    record Task(String title, int priority, LocalDate due) {}

    public static void main(String[] args) {
        var tasks = new ArrayList<>(List.of(
                new Task("Write invoice email", 2, LocalDate.of(2026, 12, 3)),
                new Task("Fix login bug", 1, LocalDate.of(2026, 12, 5)),
                new Task("Migrate database", 1, LocalDate.of(2026, 12, 1)),
                new Task("Update logo", 3, LocalDate.of(2026, 12, 1))));

        // priority 1 first, then the earliest due date
        Comparator<Task> triage = Comparator.comparingInt(Task::priority)
                .thenComparing(Task::due);
        tasks.sort(triage);
        tasks.forEach(t -> System.out.println(t.priority() + " " + t.due() + " " + t.title()));

        System.out.println("--");
        // latest due date first, ties alphabetical (ignoring case)
        tasks.sort(Comparator.comparing(Task::due, Comparator.reverseOrder())
                .thenComparing(Task::title, String.CASE_INSENSITIVE_ORDER));
        tasks.forEach(t -> System.out.println(t.due() + " " + t.title()));
    }
}`,
          highlight: [17, 18, 24, 25],
          output: `1 2026-12-01 Migrate database
1 2026-12-05 Fix login bug
2 2026-12-03 Write invoice email
3 2026-12-01 Update logo
--
2026-12-05 Fix login bug
2026-12-03 Write invoice email
2026-12-01 Migrate database
2026-12-01 Update logo`,
          caption: '`comparing(key, keyComparator)` reverses only that key. `reversed()` at the end would reverse the whole chain.',
        },
        {
          type: 'table',
          head: ['Method', 'What it does'],
          rows: [
            ['`Comparator.comparing(Task::due)`', 'compare by a `Comparable` key'],
            ['`comparingInt`, `comparingLong`, `comparingDouble`', 'same for a primitive key, without boxing'],
            ['`comparing(Task::title, String.CASE_INSENSITIVE_ORDER)`', 'compare a key with its own comparator'],
            ['`.thenComparing(...)`', 'tie-breaker, used only when the previous comparison returns 0'],
            ['`.reversed()`', 'reverse **everything so far** in the chain'],
            ['`Comparator.naturalOrder()`, `reverseOrder()`', 'natural order and its reverse'],
            ['`Comparator.nullsFirst(c)`, `nullsLast(c)`', 'wrap `c` so that `null` sorts first or last'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Lambdas lose their type in a chain',
          text: '`Comparator.comparing(t -> t.priority()).reversed()` doesn\'t compile: Java infers the lambda\'s type from the target, but `.reversed()` is called on the result first, so `t` is just `Object`. Use a method reference (`Task::priority`), or give the type: `Comparator.comparing((Task t) -> t.priority()).reversed()`. On its own, without the chained call, the lambda version works.',
        },
      ],
    },
    {
      id: 'nulls',
      title: 'Nulls first or last',
      blocks: [
        {
          type: 'p',
          text: 'Natural ordering throws `NullPointerException` on a `null` value: `compareTo` is called on it, or with it. Real data has gaps (a task with no due date, a user with no last login), so decide where they go. `Comparator.nullsLast(...)` wraps a comparator and handles `null` before delegating. Wrap the **key** comparator, not the comparator of the whole object, when the field is what can be null.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'NullDates.java',
          code: `import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class NullDates {
    record Task(String title, LocalDate due) {}

    public static void main(String[] args) {
        var tasks = new ArrayList<>(List.of(
                new Task("Someday: refactor", null),
                new Task("Pay hosting", LocalDate.of(2026, 12, 10)),
                new Task("Send quote", LocalDate.of(2026, 12, 2))));

        try {
            tasks.sort(Comparator.comparing(Task::due));
        } catch (NullPointerException e) {
            System.out.println("NullPointerException");
        }

        tasks.sort(Comparator.comparing(Task::due,
                Comparator.nullsLast(Comparator.naturalOrder())));
        tasks.forEach(t -> System.out.println(t.due() + " " + t.title()));
    }
}`,
          highlight: [21, 22],
          output: `NullPointerException
2026-12-02 Send quote
2026-12-10 Pay hosting
null Someday: refactor`,
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Databases have the same question: PostgreSQL sorts nulls last in ascending order by default and accepts `NULLS FIRST` / `NULLS LAST`. Spring Data\'s `Sort.Order` has `nullsFirst()` and `nullsLast()`. See [Pagination and sorting](/spring/pagination-and-sorting/).',
        },
      ],
    },
    {
      id: 'sorting',
      title: 'Sorting lists, arrays and streams, stably',
      blocks: [
        {
          type: 'list',
          items: [
            '`list.sort(comparator)` sorts a modifiable list in place (`List.of(...)` throws `UnsupportedOperationException`). `Collections.sort(list)` does the same.',
            '`stream.sorted(comparator)` returns a new sorted stream and leaves the source alone, like `toSorted()` in modern JavaScript.',
            '`Arrays.sort(array)` sorts arrays. For objects it is a merge sort (TimSort); for primitives a dual-pivot quicksort, which is fine because equal `int`s are indistinguishable.',
          ],
        },
        {
          type: 'p',
          text: 'Sorting objects in Java is **stable**: elements that compare as equal keep their relative order. The `List.sort` contract says so explicitly, and so does `Stream.sorted` for ordered streams. That lets you sort by a secondary key first and the primary key second, or more usefully, trust that a sort by status keeps an existing order by date inside each status.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Stable.java',
          code: `import java.util.Comparator;
import java.util.List;

public class Stable {
    enum Status { TODO, DOING, DONE }

    record Ticket(String id, Status status) {}

    public static void main(String[] args) {
        var byCreation = List.of(
                new Ticket("TF-1", Status.DONE),
                new Ticket("TF-2", Status.TODO),
                new Ticket("TF-3", Status.DOING),
                new Ticket("TF-4", Status.TODO),
                new Ticket("TF-5", Status.DONE));

        var board = byCreation.stream()
                .sorted(Comparator.comparing(Ticket::status)) // enums: declaration order
                .map(t -> t.status() + ":" + t.id())
                .toList();
        System.out.println(board);
    }
}`,
          highlight: [18],
          output: '[TODO:TF-2, TODO:TF-4, DOING:TF-3, DONE:TF-1, DONE:TF-5]',
          caption: 'Inside each status the tickets are still in creation order. An enum\'s natural order is its declaration order.',
        },
      ],
    },
    {
      id: 'consistent-with-equals',
      title: 'Consistent with equals, and sorted collections',
      blocks: [
        {
          type: 'p',
          text: '`TreeSet` and `TreeMap` don\'t call `equals` or `hashCode` at all. They decide that two elements are the same when `compare` returns **0**. An ordering is **consistent with equals** when `compare(a, b) == 0` exactly when `a.equals(b)`. When it isn\'t, a sorted set and a hash set disagree about what a duplicate is.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Consistency.java',
          code: `import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.TreeMap;
import java.util.TreeSet;

public class Consistency {
    public static void main(String[] args) {
        var prices = List.of(new BigDecimal("2.0"), new BigDecimal("2.00"));

        System.out.println(prices.get(0).equals(prices.get(1)));    // scale differs
        System.out.println(prices.get(0).compareTo(prices.get(1))); // same value
        System.out.println(new HashSet<>(prices).size());
        System.out.println(new TreeSet<>(prices).size());

        var members = new TreeMap<String, String>(String.CASE_INSENSITIVE_ORDER);
        members.put("amal@example.com", "Amal");
        members.put("AMAL@example.com", "Amal B.");
        System.out.println(members);
    }
}`,
          highlight: [11, 12, 16],
          output: `false
0
2
1
{amal@example.com=Amal B.}`,
          caption: 'The case-insensitive map keeps the first key and replaces the value: exactly what you want for emails, if you meant it.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'A comparator defines identity in a sorted collection',
          text: 'Choose the comparator of a `TreeSet` or `TreeMap` knowing it decides what a duplicate is. If you sort users by last name only, a `TreeSet` keeps one user per last name. Add a tie-breaker on a unique field (`thenComparing(User::id)`) when elements must stay distinct.',
        },
        {
          type: 'p',
          text: 'The `compare` contract also requires consistency between calls: the sign must flip when you swap the arguments, and the order must be transitive (if a < b and b < c, then a < c). A comparator that breaks these rules (for example one based on a random number or a changing field) can make TimSort throw "Comparison method violates its general contract!".',
        },
      ],
    },
  ],
  takeaways: [
    '`Comparable` gives a class one natural order; `Comparator` objects give it any number of others.',
    'Build comparators with `comparing`, `comparingInt`, `thenComparing`, `reversed` and `nullsLast`, not by hand, and never by subtraction.',
    '`reversed()` reverses the whole chain so far; pass `Comparator.reverseOrder()` to `comparing` to reverse one key.',
    'Object sorting in Java (`List.sort`, `Stream.sorted`, `Arrays.sort` on objects) is stable.',
    '`TreeSet` and `TreeMap` treat `compare(a, b) == 0` as "same element", so a comparator inconsistent with `equals` merges elements.',
  ],
  interview: [
    {
      q: 'What is the difference between Comparable and Comparator?',
      a: '`Comparable` is implemented by the class itself and defines its single natural order through `compareTo`; `String`, `Integer`, `LocalDate` and enums have one. `Comparator` is a separate object with `compare(a, b)`, so you can have many orders for the same class, including for classes you don\'t own. Since Java 8, comparators are usually built from key extractors: `Comparator.comparing(Task::due).thenComparing(Task::title)`.',
    },
    {
      q: 'What does "consistent with equals" mean and why does it matter?',
      a: 'An ordering is consistent with equals when `compare(a, b) == 0` exactly when `a.equals(b)`. Sorted collections like `TreeSet` and `TreeMap` use only the comparison, so if it isn\'t consistent they treat unequal objects as duplicates, or the reverse. `BigDecimal` is the classic example: `2.0` and `2.00` are not `equals` but compare as 0, so a `HashSet` holds two and a `TreeSet` holds one.',
    },
    {
      q: 'Is Java\'s sort stable? Why would you care?',
      a: 'For objects, yes: `List.sort`, `Collections.sort`, `Arrays.sort` on object arrays and `Stream.sorted` on ordered streams keep equal elements in their original order. That means a list already ordered by creation date stays ordered by date within each group when you sort by status. Primitive arrays use a quicksort that isn\'t stable, which doesn\'t matter because equal primitives are indistinguishable.',
    },
  ],
  quiz: [
    {
      q: 'Which comparator sorts tasks by priority **descending**, and by title ascending within the same priority?',
      options: [
        '`comparing(Task::priority).thenComparing(Task::title).reversed()`',
        '`comparing(Task::priority, reverseOrder()).thenComparing(Task::title)`',
        '`comparing(Task::title).thenComparing(Task::priority).reversed()`',
        '`reverseOrder(comparing(Task::priority)).thenComparing(Task::title)`',
      ],
      answer: 1,
      explain: '`reversed()` at the end of a chain reverses every key, so option 1 also sorts titles from Z to A. Reverse only the priority key by passing `reverseOrder()` to `comparing`. Option 4 doesn\'t compile: `reverseOrder()` takes no comparator (that would be `Collections.reverseOrder(cmp)`).',
    },
    {
      q: 'Why is `(a, b) -> a - b` a risky comparator for `int` values in Java?',
      options: [
        'It sorts as strings, like JavaScript',
        'Subtraction can overflow and return the wrong sign',
        'Lambdas can\'t be comparators',
        'It is unstable',
      ],
      answer: 1,
      explain: 'For values far apart (say `Integer.MIN_VALUE` and 1), `a - b` overflows and changes sign, so the order is wrong. `Integer.compare` has no overflow. Java never sorts numbers as strings; that is the JavaScript default `sort()`.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizTreeSet.java',
        code: `import java.util.Comparator;
import java.util.TreeSet;

public class QuizTreeSet {
    record User(String name, int age) {}

    public static void main(String[] args) {
        var users = new TreeSet<>(Comparator.comparingInt(User::age));
        users.add(new User("Amal", 30));
        users.add(new User("Karim", 30));
        users.add(new User("Sara", 25));
        System.out.println(users.size());
    }
}`,
        output: '2',
      },
      options: ['`3`', '`2`', '`1`', 'It throws `ClassCastException`'],
      answer: 1,
      explain: 'Amal and Karim compare as 0 by age, so the `TreeSet` treats Karim as a duplicate and ignores him, even though the two records are not `equals`. Add `.thenComparing(User::name)` to keep both.',
    },
    {
      q: 'You sort a list of tasks with `Comparator.comparing(Task::due)` and some due dates are `null`. What happens?',
      options: [
        'Nulls go first',
        'Nulls go last',
        '`NullPointerException`',
        'The null elements are removed',
      ],
      answer: 2,
      explain: 'Natural ordering calls `compareTo` on the keys, which fails on `null`. Use `Comparator.comparing(Task::due, Comparator.nullsLast(Comparator.naturalOrder()))` to decide where they go.',
    },
  ],
  sources: [
    { title: 'Comparator (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html' },
    { title: 'Comparable (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Comparable.html' },
    { title: 'List.sort (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#sort(java.util.Comparator)' },
    { title: 'Object Ordering (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/collections/interfaces/order.html' },
  ],
  related: ['java/collections', 'java/streams', 'java/equals-hashcode-tostring', 'spring/pagination-and-sorting'],
  glossary: [
    { term: 'Natural ordering', definition: 'The order a class defines for itself by implementing `Comparable` and its `compareTo` method.' },
    { term: 'Stable sort', definition: 'A sort that keeps elements which compare as equal in their original relative order.' },
    { term: 'Consistent with equals', definition: 'An ordering where `compare(a, b) == 0` exactly when `a.equals(b)`; required for sorted sets and maps to behave like other sets and maps.' },
  ],
};

export default lesson;

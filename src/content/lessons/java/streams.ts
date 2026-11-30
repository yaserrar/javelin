import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'streams',
  title: 'Streams',
  summary: 'Lazy pipelines over collections: intermediate and terminal operations, reduce, the collectors interviews ask about, primitive streams, and when a loop or a parallel stream is the wrong choice.',
  level: 'core',
  minutes: 15,
  objectives: [
    'Describe a stream pipeline (source, intermediate operations, terminal operation) and why it is **lazy**',
    'Use `map`, `filter`, `flatMap`, `sorted`, `distinct`, `limit` and `reduce`',
    'Group and summarise with `groupingBy`, `partitioningBy`, `joining` and `toMap`, including duplicate keys',
    'Know the difference between `Stream.toList()` and `collect(Collectors.toList())`, and when not to use streams',
  ],
  prerequisites: ['java/lambdas', 'java/collections'],
  sections: [
    {
      id: 'pipeline',
      title: 'A pipeline, evaluated lazily',
      blocks: [
        {
          type: 'p',
          text: 'A **stream** is a sequence of elements that you process with a chain of operations. It is not a data structure: it stores nothing, and it doesn\'t change its source. A pipeline has three parts: a **source** (`list.stream()`, `Stream.of(...)`, `IntStream.range(...)`), zero or more **intermediate operations** that return a new stream (`filter`, `map`, `sorted`), and one **terminal operation** that produces a result or a side effect (`toList`, `count`, `forEach`).',
        },
        {
          type: 'p',
          text: 'The chain looks like JavaScript array methods, but the evaluation is the opposite. `array.filter().map()` in JavaScript is **eager**: each step builds a whole new array. A Java stream is **lazy**: intermediate operations only describe the work, nothing runs until the terminal operation, and then each element goes through the whole chain before the next one starts.',
        },
        {
          type: 'compare',
          title: 'Who runs first?',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `const first = ['Amal', 'Karim', 'Sara']
  .filter((n) => { console.log('filter ' + n); return n.length > 4; })
  .map((n) => { console.log('map ' + n); return n.toUpperCase(); })[0];

// filter Amal
// filter Karim
// filter Sara
// map Karim
console.log(first); // KARIM`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Lazy.java',
            code: `import java.util.List;

public class Lazy {
    public static void main(String[] args) {
        var first = List.of("Amal", "Karim", "Sara").stream()
                .filter(n -> { System.out.println("filter " + n); return n.length() > 4; })
                .map(n -> { System.out.println("map " + n); return n.toUpperCase(); })
                .findFirst();

        System.out.println(first.orElseThrow());
    }
}`,
            highlight: [8],
            output: `filter Amal
filter Karim
map Karim
KARIM`,
          },
          note: 'Java never looks at "Sara": `findFirst` is **short-circuiting**, and elements flow one at a time. Without a terminal operation, nothing would be printed at all.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A stream can be used only once',
          text: 'After a terminal operation the stream is consumed. Calling another operation on the same stream object throws `IllegalStateException: stream has already been operated upon or closed`. Keep the collection, and call `.stream()` again when you need a second pass.',
        },
      ],
    },
    {
      id: 'operations',
      title: 'The everyday operations',
      blocks: [
        {
          type: 'table',
          head: ['Operation', 'Kind', 'What it does'],
          rows: [
            ['`filter(Predicate)`', 'intermediate', 'keep elements that match'],
            ['`map(Function)`', 'intermediate', 'transform each element'],
            ['`flatMap(Function<T, Stream<R>>)`', 'intermediate', 'transform each element into a stream and flatten them (`flatMap` in JS too)'],
            ['`distinct()`', 'intermediate, stateful', 'remove duplicates by `equals`'],
            ['`sorted()`, `sorted(Comparator)`', 'intermediate, stateful', 'sort (must see every element first)'],
            ['`limit(n)`, `skip(n)`', 'intermediate, stateful (`limit` also short-circuits)', 'take or drop the first `n`'],
            ['`peek(Consumer)`', 'intermediate', 'look at elements, for debugging only'],
            ['`toList()`, `collect(...)`', 'terminal', 'gather the results'],
            ['`count()`, `min`, `max`, `findFirst`, `anyMatch`, `allMatch`', 'terminal', 'summarise; `find`/`match` short-circuit'],
            ['`forEach(Consumer)`, `reduce(...)`', 'terminal', 'side effect; combine into one value'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Operations.java',
          code: `import java.util.Comparator;
import java.util.List;

public class Operations {
    record Task(String title, int points, List<String> tags) {}

    record Project(String name, List<Task> tasks) {}

    public static void main(String[] args) {
        var projects = List.of(
                new Project("TaskFlow API", List.of(
                        new Task("Login endpoint", 5, List.of("auth", "backend")),
                        new Task("Rate limiting", 8, List.of("backend")))),
                new Project("TaskFlow web", List.of(
                        new Task("Login form", 3, List.of("auth", "frontend")),
                        new Task("Dark mode", 2, List.of("frontend")))));

        List<String> bigTasks = projects.stream()
                .flatMap(p -> p.tasks().stream())           // Stream<Project> -> Stream<Task>
                .filter(t -> t.points() >= 3)
                .sorted(Comparator.comparingInt(Task::points).reversed())
                .limit(2)
                .map(Task::title)
                .toList();
        System.out.println(bigTasks);

        List<String> tags = projects.stream()
                .flatMap(p -> p.tasks().stream())
                .flatMap(t -> t.tags().stream())
                .distinct()
                .sorted()
                .toList();
        System.out.println(tags);

        boolean anyAuth = projects.stream()
                .flatMap(p -> p.tasks().stream())
                .anyMatch(t -> t.tags().contains("auth"));
        System.out.println(anyAuth);
    }
}`,
          highlight: [19, 29, 30],
          output: `[Rate limiting, Login endpoint]
[auth, backend, frontend]
true`,
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Keep lambdas in a stream free of side effects: don\'t add to an outside list inside `map` or `forEach`. Return the result from the pipeline instead. Side effects are what break when someone adds `.parallel()`.',
        },
      ],
    },
    {
      id: 'reduce-and-primitives',
      title: 'reduce and primitive streams',
      blocks: [
        {
          type: 'p',
          text: '`reduce` folds the elements into one value, like JavaScript\'s `reduce`. With an **identity** (the starting value, which must be neutral: 0 for a sum, 1 for a product), it returns a plain value; without one, it returns an `Optional`, because the stream might be empty.',
        },
        {
          type: 'p',
          text: 'For numbers, prefer the **primitive streams** `IntStream`, `LongStream` and `DoubleStream`. They avoid boxing every value into an `Integer`, and they have `sum`, `average`, `max` and `summaryStatistics` built in. Convert with `mapToInt`/`mapToLong`, and back with `boxed()` or `mapToObj`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Totals.java',
          code: `import java.util.List;
import java.util.stream.IntStream;

public class Totals {
    record Line(String product, int quantity, long unitCents) {
        long totalCents() { return quantity * unitCents; }
    }

    public static void main(String[] args) {
        var lines = List.of(
                new Line("Notebook", 3, 2_500),
                new Line("Pen", 10, 300),
                new Line("Backpack", 1, 34_900));

        long total = lines.stream().map(Line::totalCents).reduce(0L, Long::sum);
        long sameTotal = lines.stream().mapToLong(Line::totalCents).sum();
        System.out.println(total + " " + sameTotal);

        var stats = lines.stream().mapToInt(Line::quantity).summaryStatistics();
        System.out.println(stats.getMin() + " " + stats.getMax() + " " + stats.getAverage());

        System.out.println(IntStream.rangeClosed(1, 5).map(n -> n * n).sum());
        System.out.println(IntStream.empty().average()); // OptionalDouble
    }
}`,
          highlight: [15, 16],
          output: `45400 45400
1 10 4.666666666666667
55
OptionalDouble.empty`,
        },
      ],
    },
    {
      id: 'collectors',
      title: 'Collectors: grouping, partitioning, joining, toMap',
      blocks: [
        {
          type: 'p',
          text: '`collect` takes a `Collector`, a recipe for building a result, and `Collectors` has the ready-made ones. `groupingBy` is the Java version of a JavaScript `reduce` into an object of arrays (or `Object.groupBy`): it returns a `Map` from key to a list, or to anything a **downstream collector** computes (`counting()`, `summingLong`, `mapping`, `toSet`).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Grouping.java',
          code: `import java.util.List;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class Grouping {
    enum Status { TODO, DOING, DONE }

    record Task(String title, String assignee, Status status, int points) {}

    public static void main(String[] args) {
        var tasks = List.of(
                new Task("Login endpoint", "Amal", Status.DONE, 5),
                new Task("Invoice PDF", "Karim", Status.DOING, 8),
                new Task("Password reset", "Amal", Status.TODO, 3),
                new Task("Audit log", "Sara", Status.DONE, 5));

        var pointsByAssignee = tasks.stream().collect(Collectors.groupingBy(
                Task::assignee, TreeMap::new, Collectors.summingInt(Task::points)));
        System.out.println(pointsByAssignee);

        var titlesByStatus = tasks.stream().collect(Collectors.groupingBy(
                Task::status, TreeMap::new,
                Collectors.mapping(Task::title, Collectors.toList())));
        System.out.println(titlesByStatus);

        var doneOrNot = tasks.stream().collect(Collectors.partitioningBy(
                t -> t.status() == Status.DONE, Collectors.counting()));
        System.out.println(doneOrNot);

        String team = tasks.stream().map(Task::assignee).distinct().sorted()
                .collect(Collectors.joining(", ", "Team: ", "."));
        System.out.println(team);
    }
}`,
          highlight: [17, 18, 26, 30],
          output: `{Amal=8, Karim=8, Sara=5}
{TODO=[Password reset], DOING=[Invoice PDF], DONE=[Login endpoint, Audit log]}
{false=2, true=2}
Team: Amal, Karim, Sara.`,
          caption: 'Plain `groupingBy(Task::assignee)` returns a `HashMap` with no defined order; passing `TreeMap::new` sorts the keys. `partitioningBy` always has exactly two keys, `false` and `true`.',
        },
        {
          type: 'p',
          text: '`toMap(keyMapper, valueMapper)` builds a map with one value per key. Its trap is a classic interview question: if two elements produce the **same key**, it throws `IllegalStateException`. Pass a third argument, a **merge function**, to say which value wins or how to combine them, and a fourth to choose the map type.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ToMap.java',
          code: `import java.util.List;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class ToMap {
    record Payment(String customer, long cents) {}

    public static void main(String[] args) {
        var payments = List.of(
                new Payment("Amal", 10_000),
                new Payment("Youssef", 4_500),
                new Payment("Amal", 2_000));

        try {
            payments.stream().collect(Collectors.toMap(Payment::customer, Payment::cents));
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }

        var totals = payments.stream().collect(Collectors.toMap(
                Payment::customer, Payment::cents, Long::sum, TreeMap::new));
        System.out.println(totals);
    }
}`,
          highlight: [15, 21],
          output: `Duplicate key Amal (attempted merging values 10000 and 2000)
{Amal=12000, Youssef=4500}`,
          caption: '`toMap` also throws `NullPointerException` if a value is `null`. For "one key, many values", use `groupingBy` instead.',
        },
      ],
    },
    {
      id: 'tolist',
      title: 'Stream.toList() versus collect(Collectors.toList())',
      blocks: [
        {
          type: 'p',
          text: 'Java 16 added `Stream.toList()`. It is shorter, but not identical to `collect(Collectors.toList())`, and the difference shows up in code reviews:',
        },
        {
          type: 'table',
          head: ['', '`stream.toList()`', '`collect(Collectors.toList())`', '`collect(Collectors.toUnmodifiableList())`'],
          rows: [
            ['Since', 'Java 16', 'Java 8', 'Java 10'],
            ['Can you modify the result?', 'No, unmodifiable', 'Not specified (an `ArrayList` today)', 'No'],
            ['`null` elements', 'allowed', 'allowed', '`NullPointerException`'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ToListDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

public class ToListDemo {
    public static void main(String[] args) {
        var names = List.of("amal", "karim");

        List<String> fixed = names.stream().map(String::toUpperCase).toList();
        try {
            fixed.add("SARA");
        } catch (UnsupportedOperationException e) {
            System.out.println("toList() is unmodifiable");
        }

        // when you need to modify the result, ask for a mutable list explicitly
        List<String> editable = names.stream().map(String::toUpperCase)
                .collect(Collectors.toCollection(ArrayList::new));
        editable.add("SARA");
        System.out.println(editable);
    }
}`,
          output: `toList() is unmodifiable
[AMAL, KARIM, SARA]`,
        },
        {
          type: 'callout',
          kind: 'principle',
          text: 'Default to `toList()`: an unmodifiable result is safer to return from a method. When code needs a mutable list, say so with `Collectors.toCollection(ArrayList::new)` rather than relying on what `Collectors.toList()` happens to return.',
        },
      ],
    },
    {
      id: 'parallel-and-loops',
      title: 'Parallel streams, and when a loop is better',
      blocks: [
        {
          type: 'p',
          text: '`.parallelStream()` or `.parallel()` splits the work across the **common ForkJoinPool**, shared by the whole JVM. It sounds like free speed, and it rarely is in a web application:',
        },
        {
          type: 'list',
          items: [
            'The pool has about one thread per CPU core and is shared: one slow parallel stream (worse, one doing blocking I/O like database calls) slows every other user of it.',
            'Splitting and merging costs something. For small collections or cheap operations, parallel is slower than sequential.',
            'Lambdas with side effects or shared mutable state become data races. Order-sensitive operations (`findFirst`, `forEachOrdered`, `limit`) lose most of the benefit.',
            'A web server already handles many requests in parallel; adding parallelism inside one request competes with the others.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          text: 'Use parallel streams only for large, CPU-bound work on data in memory, measured with a benchmark, never for I/O. For concurrent I/O, see [Executors and CompletableFuture](/java/executors-and-completablefuture/) and [Virtual threads](/java/virtual-threads/).',
        },
        {
          type: 'p',
          text: 'Streams are not always better than loops. A `for` loop is clearer when you need to break out with a complex condition, update several results at once, throw checked exceptions, or work with indexes. A stream is clearer when the code is a chain of "filter, transform, collect". Performance is close for most business code; pick the version that reads better.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'Java 24 finalised **stream gatherers** (`Stream.gather`, JEP 485), so Java 25 LTS can write custom intermediate operations such as sliding windows. On Java 21 you have the built-in operations plus `mapMulti` (Java 16) and `takeWhile`/`dropWhile` (Java 9).',
        },
      ],
    },
  ],
  takeaways: [
    'A stream is source, intermediate operations, terminal operation; nothing runs until the terminal operation, and a stream can be consumed only once.',
    'Unlike JavaScript array methods, streams are lazy and process one element at a time through the whole chain, so `findFirst` and `limit` short-circuit.',
    'Use primitive streams (`mapToInt`, `mapToLong`) for numbers: no boxing, and `sum`, `average` and statistics are built in.',
    '`groupingBy` for one-to-many, `partitioningBy` for true/false, `joining` for strings; `toMap` throws on duplicate keys unless you give a merge function.',
    '`Stream.toList()` is unmodifiable; use `Collectors.toCollection(ArrayList::new)` when you need to modify the result.',
    'Avoid parallel streams in server code unless the work is large, CPU-bound and measured.',
  ],
  interview: [
    {
      q: 'What does it mean that streams are lazy?',
      a: 'Intermediate operations like `filter` and `map` don\'t process anything; they build up a pipeline. Work starts only when a terminal operation such as `toList` or `findFirst` is called, and then elements flow through the whole chain one by one. That allows short-circuiting (`findFirst` stops at the first match, `limit` stops after `n`) and avoids building intermediate collections, which is the opposite of JavaScript array methods.',
    },
    {
      q: 'What happens with `Collectors.toMap` when two elements have the same key?',
      a: 'It throws `IllegalStateException` with a "Duplicate key" message. You fix it by passing a merge function as the third argument, for example `Long::sum` to add the values or `(a, b) -> a` to keep the first, and optionally a map supplier like `TreeMap::new` as the fourth. If you actually want all values per key, `groupingBy` is the right collector.',
    },
    {
      q: 'What is the difference between `map` and `flatMap`?',
      a: '`map` turns each element into exactly one new element, so a `Stream<Project>` mapped to tasks would give a `Stream<List<Task>>`. `flatMap` turns each element into a stream and concatenates those streams, giving a `Stream<Task>`. It is the same idea as JavaScript\'s `flatMap`, and the same as `Optional.flatMap` for a function that already returns an `Optional`.',
    },
    {
      q: 'When would you use a parallel stream?',
      a: 'Rarely, and only after measuring: for large in-memory data with CPU-heavy, independent, side-effect-free operations. Parallel streams run on the shared common ForkJoinPool, so blocking I/O in them starves the rest of the application, and for small inputs the overhead of splitting makes them slower. In a Spring service handling many requests, sequential streams plus request-level concurrency are usually the right default.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizLazy.java',
        code: `import java.util.stream.Stream;

public class QuizLazy {
    public static void main(String[] args) {
        Stream.of("a", "b", "c")
                .peek(s -> System.out.print(s))
                .map(String::toUpperCase);
        System.out.println("done");
    }
}`,
        output: 'done',
      },
      options: ['`abcdone`', '`done`', '`ABCdone`', '`a b c done`'],
      answer: 1,
      explain: 'There is no terminal operation, so the pipeline never runs and `peek` never prints. Coming from JavaScript, where `map` runs immediately, `abcdone` is the tempting answer.',
    },
    {
      q: 'You call `.toList()` on a stream and then `.add(...)` on the result. What happens?',
      options: [
        'The element is added',
        '`UnsupportedOperationException`',
        'It doesn\'t compile',
        '`IllegalStateException`',
      ],
      answer: 1,
      explain: '`Stream.toList()` returns an unmodifiable list. It compiles, because the return type is `List`, and fails at run time. `Collectors.toList()` happens to return an `ArrayList`, but that is not guaranteed.',
    },
    {
      q: 'Which collector groups invoices by customer **and** sums their amounts?',
      options: [
        '`toMap(Invoice::customer, Invoice::cents)`',
        '`groupingBy(Invoice::customer, summingLong(Invoice::cents))`',
        '`partitioningBy(Invoice::customer)`',
        '`groupingBy(Invoice::cents)`',
      ],
      answer: 1,
      explain: '`groupingBy` with a downstream `summingLong` adds the amounts per customer. `toMap` without a merge function throws on the second invoice of the same customer, and `partitioningBy` needs a predicate, not a key.',
    },
    {
      q: 'Why can\'t you call `count()` twice on the same `Stream` object?',
      options: [
        '`count()` is not a terminal operation',
        'A stream can be consumed only once; the second call throws `IllegalStateException`',
        'The second call returns 0',
        'You can; it returns the same number',
      ],
      answer: 1,
      explain: 'Streams are single-use pipelines, not collections. Create a new stream from the source for each pass.',
    },
  ],
  sources: [
    { title: 'Package java.util.stream (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html' },
    { title: 'Collectors (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html' },
    { title: 'Stream.toList() (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html#toList()' },
    { title: 'JEP 485: Stream Gatherers', url: 'https://openjdk.org/jeps/485' },
  ],
  related: ['java/lambdas', 'java/collections', 'java/optional', 'java/comparators-and-sorting'],
  glossary: [
    { term: 'Stream pipeline', definition: 'A source, zero or more lazy intermediate operations and one terminal operation that triggers the processing.' },
    { term: 'Terminal operation', definition: 'A stream operation such as `toList`, `count` or `forEach` that produces a result and consumes the stream.' },
    { term: 'Collector', definition: 'A recipe passed to `Stream.collect` that accumulates elements into a result, such as a list, a map or a string.' },
  ],
};

export default lesson;

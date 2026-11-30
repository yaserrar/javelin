import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'collections',
  title: 'Collections',
  summary: 'The Collection framework from List to SequencedMap, how HashMap really works, immutable collections, fail-fast iterators, and how to choose the right structure.',
  level: 'core',
  minutes: 15,
  objectives: [
    'Map the framework: `List`, `Set`, `Queue`, `Deque`, `Map` and their main implementations',
    'Explain how `HashMap` works: buckets, `hashCode`, `equals`, resizing and treeification',
    'Use immutable factories (`List.of`, `Map.of`) and know how they differ from unmodifiable views',
    'Use Java 21 **sequenced collections** and avoid `ConcurrentModificationException`',
    'Pick a collection from its complexity and ordering guarantees',
  ],
  prerequisites: ['java/generics', 'java/equals-hashcode-tostring'],
  sections: [
    {
      id: 'the-map',
      title: 'The map of the framework',
      blocks: [
        {
          type: 'p',
          text: 'TypeScript gives you `Array`, `Set` and `Map`, and that covers most needs. Java has a whole framework in `java.util`: **interfaces** that describe behaviour, and several **implementations** of each with different performance and ordering. You program against the interface (`List<Task> tasks = new ArrayList<>()`) and choose the implementation once.',
        },
        {
          type: 'table',
          head: ['Interface', 'What it models', 'Main implementations'],
          rows: [
            ['`List<E>`', 'Ordered, indexed, duplicates allowed', '`ArrayList`, `LinkedList`'],
            ['`Set<E>`', 'No duplicates (by `equals`)', '`HashSet`, `LinkedHashSet`, `TreeSet`'],
            ['`Queue<E>`', 'Elements waiting to be processed', '`ArrayDeque`, `PriorityQueue`, `LinkedList`'],
            ['`Deque<E>`', 'Double-ended queue: both a queue and a stack', '`ArrayDeque`, `LinkedList`'],
            ['`Map<K, V>`', 'Keys to values; **not** a `Collection`', '`HashMap`, `LinkedHashMap`, `TreeMap`'],
          ],
          caption: '`List`, `Set` and `Queue` extend `Collection`, which extends `Iterable`. `Map` is a separate hierarchy.',
        },
        {
          type: 'compare',
          title: 'Insertion order: the first trap',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `const stock = new Map<string, number>();
stock.set('pen', 40);
stock.set('book', 12);
stock.set('lamp', 3);

// JS Map always iterates in insertion order
console.log([...stock.keys()]); // ['pen', 'book', 'lamp']`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Ordering.java',
            code: `import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

public class Ordering {
    public static void main(String[] args) {
        Map<String, Integer> stock = new LinkedHashMap<>(); // insertion order
        stock.put("pen", 40);
        stock.put("book", 12);
        stock.put("lamp", 3);
        System.out.println(stock.keySet());

        Map<String, Integer> sorted = new TreeMap<>(stock); // sorted by key
        System.out.println(sorted.keySet());
    }
}`,
            output: `[pen, book, lamp]
[book, lamp, pen]`,
          },
          note: 'A plain `HashMap` or `HashSet` has **no defined order**, and the order can change when the map grows. If order matters, say so with `LinkedHashMap` or `TreeMap`.',
        },
      ],
    },
    {
      id: 'lists-and-deques',
      title: 'Lists, queues and deques',
      blocks: [
        {
          type: 'p',
          text: '`ArrayList` is a resizable array: `get(i)` is O(1), adding at the end is amortised O(1) (when the array is full it grows by about 50% and copies), and inserting or removing in the middle is O(n) because elements shift. `LinkedList` is a doubly linked list: O(1) at the ends, but `get(i)` walks the nodes, and every element costs an extra node object that is bad for CPU caches.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Default to ArrayList and ArrayDeque',
          text: 'In practice `ArrayList` beats `LinkedList` even for many insertions, because copying a contiguous array is fast and walking pointers is not. For a queue or a stack, use `ArrayDeque`. `Stack`, `Vector` and `Hashtable` are legacy classes from Java 1.0 with synchronized methods: don\'t use them in new code.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Queues.java',
          code: `import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.PriorityQueue;
import java.util.Queue;

public class Queues {
    record Job(String name, int priority) {}

    public static void main(String[] args) {
        Deque<String> undo = new ArrayDeque<>(); // as a stack (LIFO)
        undo.push("rename task");
        undo.push("move task");
        System.out.println(undo.pop());

        Queue<String> emails = new ArrayDeque<>(); // as a queue (FIFO)
        emails.offer("welcome");
        emails.offer("invoice");
        System.out.println(emails.poll());

        Queue<Job> jobs = new PriorityQueue<>(Comparator.comparingInt(Job::priority));
        jobs.offer(new Job("reindex", 5));
        jobs.offer(new Job("send-reset-email", 1));
        jobs.offer(new Job("cleanup", 9));
        System.out.println(jobs.poll().name()); // smallest priority first
    }
}`,
          output: `move task
welcome
send-reset-email`,
          caption: '`PriorityQueue` is a binary heap: `offer` and `poll` are O(log n). Its iterator is **not** in priority order; only `poll` is.',
        },
      ],
    },
    {
      id: 'sets-and-maps',
      title: 'Sets and maps',
      blocks: [
        {
          type: 'p',
          text: 'Each set is built on the map with the same prefix (`HashSet` uses a `HashMap` internally), so they share their trade-offs: **Hash** is O(1) with no order, **LinkedHash** is O(1) and remembers insertion order (a linked list runs through the entries), **Tree** is a red-black tree, O(log n), sorted by `compareTo` or a `Comparator`. Hash structures need correct `equals` and `hashCode`; tree structures need a consistent comparison (see [Comparators and sorting](/java/comparators-and-sorting/)).',
        },
        {
          type: 'p',
          text: '`Map` has grown useful methods since Java 8. They replace the "get, check for null, put" dance that is easy to get wrong:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'MapMethods.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class MapMethods {
    record Task(String title, String assignee) {}

    public static void main(String[] args) {
        var tasks = List.of(
                new Task("Write spec", "Amal"),
                new Task("Fix login", "Karim"),
                new Task("Review PR", "Amal"));

        Map<String, Integer> counts = new TreeMap<>();
        Map<String, List<String>> byAssignee = new TreeMap<>();
        for (Task t : tasks) {
            counts.merge(t.assignee(), 1, Integer::sum);
            byAssignee.computeIfAbsent(t.assignee(), k -> new ArrayList<>()).add(t.title());
        }

        System.out.println(counts);
        System.out.println(byAssignee);
        System.out.println(counts.getOrDefault("Sara", 0));
    }
}`,
          highlight: [18, 19],
          output: `{Amal=2, Karim=1}
{Amal=[Write spec, Review PR], Karim=[Fix login]}
0`,
        },
        {
          type: 'callout',
          kind: 'tip',
          text: '`TreeMap` is also a `NavigableMap`: `floorKey`, `ceilingKey`, `headMap`, `tailMap` and `subMap` answer "the price tier just below 500 MAD" or "all bookings between two dates" in O(log n).',
        },
      ],
    },
    {
      id: 'how-hashmap-works',
      title: 'How HashMap works',
      blocks: [
        {
          type: 'p',
          text: 'This is one of the most asked Java interview questions. A `HashMap` is an array of **buckets** (the *table*). Each bucket holds the entries whose keys land there. `put(key, value)` and `get(key)` do the same three steps:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Hash.** Call `key.hashCode()` and mix the high bits into the low bits (`h ^ (h >>> 16)`), because only the low bits choose the bucket.',
            '**Index.** The table length is always a power of two, so the bucket is `hash & (length - 1)`, a cheap form of `hash % length`.',
            '**Compare.** Walk the entries in that bucket and use `equals` to find the key. On `put`, replace the value if found, otherwise add a new entry. Different keys in the same bucket are a **collision**.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Buckets.java',
          code: `import java.util.List;

public class Buckets {
    static int bucket(Object key, int tableLength) {
        int h = key.hashCode();
        int spread = h ^ (h >>> 16);     // same mixing as HashMap.hash()
        return spread & (tableLength - 1);
    }

    public static void main(String[] args) {
        for (String key : List.of("Amal", "Karim", "Sara", "Aa", "BB")) {
            System.out.println(key + " -> hash " + key.hashCode() + ", bucket " + bucket(key, 16));
        }
    }
}`,
          output: `Amal -> hash 2044279, bucket 8
Karim -> hash 72266720, bucket 14
Sara -> hash 2569501, bucket 10
Aa -> hash 2112, bucket 0
BB -> hash 2112, bucket 0`,
          caption: '`"Aa"` and `"BB"` have the same `hashCode`: a real collision. `equals` tells them apart inside bucket 0.',
        },
        {
          type: 'p',
          text: '**Resizing.** The default table has 16 buckets and a **load factor** of 0.75. When the number of entries exceeds `capacity × load factor` (12 for a new map), the table doubles and every entry is moved to its new bucket. That is why one `put` can be slow while the average stays O(1), and why you can pass an expected size to the constructor when you know it.',
        },
        {
          type: 'p',
          text: '**Treeification.** Since Java 8, when one bucket holds more than 8 entries (and the table has at least 64 buckets), its linked list becomes a small red-black tree, so a bad hash function or a deliberate attack degrades lookups to O(log n) instead of O(n). It turns back into a list when it shrinks to 6. Below 64 buckets, the map resizes instead.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'MutableKey.java',
          code: `import java.util.HashMap;
import java.util.Map;
import java.util.Objects;

public class MutableKey {
    static final class Slot { // a mutable key: don't do this
        String room;

        Slot(String room) { this.room = room; }

        @Override public boolean equals(Object o) {
            return o instanceof Slot s && s.room.equals(room);
        }

        @Override public int hashCode() { return Objects.hash(room); }
    }

    public static void main(String[] args) {
        Map<Slot, String> bookings = new HashMap<>();
        Slot slot = new Slot("A-101");
        bookings.put(slot, "Youssef");

        slot.room = "B-202"; // hashCode changes, the entry stays in the old bucket

        System.out.println(bookings.get(slot));
        System.out.println(bookings.get(new Slot("A-101")));
        System.out.println(bookings.size());
    }
}`,
          highlight: [23],
          output: `null
null
1`,
          caption: 'The entry is still in the map, but no key can reach it any more. Use immutable keys: `String`, records, enums.',
        },
        {
          type: 'list',
          items: [
            'If `equals` is overridden without `hashCode`, two equal keys usually land in different buckets and `get` misses. See [equals, hashCode and toString](/java/equals-hashcode-tostring/).',
            '`HashMap` allows one `null` key (it goes to bucket 0) and `null` values. `ConcurrentHashMap`, `Map.of` and a `TreeMap` with natural ordering reject a `null` key.',
            '`HashMap` is not thread-safe. Concurrent writes can lose entries; use `ConcurrentHashMap`, not `Collections.synchronizedMap` or `Hashtable`.',
          ],
        },
      ],
    },
    {
      id: 'immutable-collections',
      title: 'Immutable collections and the Collections class',
      blocks: [
        {
          type: 'p',
          text: 'Since Java 9, `List.of`, `Set.of` and `Map.of` (up to 10 pairs; `Map.ofEntries` for more) create **unmodifiable** collections in one expression, and `List.copyOf` and friends copy an existing one. They throw `UnsupportedOperationException` on any change, reject `null` elements, and `Set.of` and `Map.of` reject duplicates.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Factories.java',
          code: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

public class Factories {
    public static void main(String[] args) {
        List<String> roles = List.of("ADMIN", "MEMBER");
        try {
            roles.add("GUEST");
        } catch (UnsupportedOperationException e) {
            System.out.println("List.of is unmodifiable");
        }

        List<String> fixed = Arrays.asList("todo", "doing", "done");
        fixed.set(0, "backlog"); // allowed: same size
        System.out.println(fixed);
        try {
            fixed.add("archived");
        } catch (UnsupportedOperationException e) {
            System.out.println("Arrays.asList has a fixed size");
        }

        List<String> source = new ArrayList<>(List.of("Amal"));
        List<String> view = Collections.unmodifiableList(source);
        List<String> copy = List.copyOf(source);
        source.add("Sara");
        System.out.println(view + " " + copy); // the view follows the source
    }
}`,
          highlight: [25, 26, 28],
          output: `List.of is unmodifiable
[backlog, doing, done]
Arrays.asList has a fixed size
[Amal, Sara] [Amal]`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Set.of and Map.of have no stable order',
          text: 'The iteration order of `Set.of` and `Map.of` is unspecified and is deliberately randomised between JVM runs. Code or tests that depend on it break later, on another machine. Also, `List.of(...).contains(null)` throws `NullPointerException` instead of returning `false`.',
        },
        {
          type: 'p',
          text: 'The `Collections` class (plural) holds static helpers: `sort`, `reverse`, `shuffle`, `max`, `min`, `frequency`, `nCopies`, `emptyList`, `unmodifiableX` and `synchronizedX` wrappers. `Arrays` does the same for arrays. Unmodifiable collections and why they matter are covered in [Immutability](/java/immutability/).',
        },
      ],
    },
    {
      id: 'sequenced-and-iteration',
      title: 'Sequenced collections and fail-fast iterators',
      blocks: [
        {
          type: 'p',
          text: 'Before Java 21, "the last element" was `list.get(list.size() - 1)` for a list, `deque.getLast()` for a deque, and a loop for a `LinkedHashSet`. Java 21 (JEP 431) added three interfaces for collections with a defined encounter order: `SequencedCollection`, `SequencedSet` and `SequencedMap`. They give every ordered collection the same methods: `getFirst`, `getLast`, `addFirst`, `addLast`, `removeFirst`, `removeLast`, and `reversed()`, a reversed **view**.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Sequenced.java',
          code: `import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.TreeSet;

public class Sequenced {
    public static void main(String[] args) {
        var steps = new ArrayList<>(List.of("plan", "build", "test"));
        steps.addFirst("spec");
        System.out.println(steps.getFirst() + " .. " + steps.getLast());
        System.out.println(steps.reversed());

        var scores = new TreeSet<>(List.of(72, 95, 88));
        System.out.println(scores.getLast()); // highest

        var recent = new LinkedHashMap<String, String>();
        recent.put("TF-1", "Login page");
        recent.put("TF-2", "Invoice PDF");
        recent.putLast("TF-1", "Login page"); // move to the end
        System.out.println(recent.firstEntry() + " " + recent.lastEntry());
    }
}`,
          output: `spec .. test
[test, build, plan, spec]
95
TF-2=Invoice PDF TF-1=Login page`,
        },
        {
          type: 'p',
          text: 'Iterators of `ArrayList`, `HashMap` and the other general-purpose collections are **fail-fast**: they keep a modification counter, and if the collection changes structurally while you iterate (other than through the iterator itself), the next step throws `ConcurrentModificationException`. It happens on a single thread too: removing inside a for-each loop is the classic case.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'FailFast.java',
          code: `import java.util.ArrayList;
import java.util.ConcurrentModificationException;
import java.util.List;

public class FailFast {
    record Task(String title, boolean done) {}

    public static void main(String[] args) {
        var tasks = new ArrayList<>(List.of(
                new Task("Deploy", true),
                new Task("Write tests", false),
                new Task("Update docs", true)));

        try {
            for (Task t : tasks) {
                if (t.done()) tasks.remove(t);
            }
        } catch (ConcurrentModificationException e) {
            System.out.println("ConcurrentModificationException");
        }

        tasks.removeIf(Task::done); // the right way
        System.out.println(tasks);
    }
}`,
          highlight: [16, 22],
          output: `ConcurrentModificationException
[Task[title=Write tests, done=false]]`,
          caption: 'Use `removeIf`, or an explicit `Iterator` and its `remove()` method.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'Fail-fast is best effort, not a guarantee: some removals (for example the second-to-last element of a list) slip through without an exception. Concurrent collections such as `ConcurrentHashMap` and `CopyOnWriteArrayList` take the other approach: their iterators are *weakly consistent* and never throw.',
        },
      ],
    },
    {
      id: 'choosing',
      title: 'Choosing a collection',
      blocks: [
        {
          type: 'table',
          head: ['Implementation', 'Access / lookup', 'Add / remove', 'Order', 'Use it for'],
          rows: [
            ['`ArrayList`', '`get(i)` O(1), `contains` O(n)', 'end O(1)*, middle O(n)', 'index', 'the default list'],
            ['`LinkedList`', '`get(i)` O(n)', 'ends O(1), via iterator O(1)', 'index', 'rarely; prefer `ArrayDeque`'],
            ['`ArrayDeque`', 'ends O(1)', 'ends O(1)*', 'insertion', 'stacks and queues'],
            ['`PriorityQueue`', 'peek O(1)', 'offer/poll O(log n)', 'heap (only `poll` is ordered)', 'jobs by priority, top-k'],
            ['`HashSet` / `HashMap`', 'O(1) average', 'O(1) average*', 'none', 'the default set and map'],
            ['`LinkedHashSet` / `LinkedHashMap`', 'O(1) average', 'O(1) average*', 'insertion (or access)', 'predictable output, LRU caches'],
            ['`TreeSet` / `TreeMap`', 'O(log n)', 'O(log n)', 'sorted', 'ranges, min/max, sorted output'],
          ],
          caption: '* amortised: an occasional resize copies everything. Hash structures are O(log n) in a treeified bucket, O(n) only with a terrible `hashCode`.',
        },
        {
          type: 'p',
          text: 'Two more rules of thumb. Declare variables and parameters with the interface (`List`, `Map`), so you can change the implementation in one place. And return unmodifiable collections (`List.copyOf`, `Stream.toList()`) from methods, so callers can\'t change your internal state. For thread-safe variants, see [Threads and synchronization](/java/threads-and-synchronization/).',
        },
      ],
    },
  ],
  takeaways: [
    'Program against `List`, `Set`, `Queue`, `Deque` and `Map`; default to `ArrayList`, `ArrayDeque`, `HashMap` and `HashSet`.',
    '`HashMap` and `HashSet` have no order: use `LinkedHashMap` for insertion order and `TreeMap` for sorted keys.',
    '`HashMap` hashes the key, picks a bucket with `hash & (n - 1)`, compares with `equals`, doubles at 75% load and treeifies crowded buckets; keys must have stable, consistent `equals` and `hashCode`.',
    '`List.of` and friends are unmodifiable and reject `null`; `Collections.unmodifiableList` is only a read-only view of a list that can still change.',
    'Java 21 sequenced collections add `getFirst`, `getLast` and `reversed()` to every ordered collection.',
    'Don\'t modify a collection while iterating over it: use `removeIf` or `Iterator.remove`.',
  ],
  interview: [
    {
      q: 'How does a HashMap work internally?',
      a: 'It is an array of buckets whose length is a power of two. On `put` and `get` it takes the key\'s `hashCode`, spreads the high bits into the low bits, and uses `hash & (length - 1)` as the bucket index; inside the bucket it finds the key with `equals`. When the size exceeds capacity times the load factor (0.75 by default, so 12 for 16 buckets) the table doubles and the entries are redistributed. Since Java 8 a bucket with more than 8 entries becomes a red-black tree once the table has 64 buckets, so worst-case lookups are O(log n). This is why keys need consistent `equals` and `hashCode` and must not change while they are in the map.',
    },
    {
      q: 'What is the difference between `List.of`, `Arrays.asList` and `Collections.unmodifiableList`?',
      a: '`List.of` creates a new unmodifiable list: no add, remove or set, and no `null` elements. `Arrays.asList` wraps an array in a fixed-size list: `set` works and writes through to the array, but `add` and `remove` throw. `Collections.unmodifiableList` returns a read-only *view* of another list: you can\'t change it through the view, but changes to the original list show through. For a safe snapshot, use `List.copyOf`.',
    },
    {
      q: 'When would you use a LinkedList over an ArrayList?',
      a: 'Almost never. `ArrayList` has O(1) random access and good cache locality, and even insertions in the middle are usually faster in practice because shifting a contiguous array is cheap. `LinkedList` only wins when you insert or remove through an iterator in the middle of a very large list. For queue and stack behaviour, `ArrayDeque` is the better choice.',
    },
    {
      q: 'Why do you get ConcurrentModificationException in a single-threaded program?',
      a: 'Because the iterators of the standard collections are fail-fast: they record the collection\'s modification count when created and check it on each step. Removing or adding through the collection inside a for-each loop changes that count, so the next `next()` throws. The fix is `removeIf`, `Iterator.remove`, or collecting changes and applying them after the loop.',
    },
  ],
  quiz: [
    {
      q: 'You need a map that iterates in the order the keys were inserted. Which do you use?',
      options: ['`HashMap`', '`TreeMap`', '`LinkedHashMap`', '`Map.of`'],
      answer: 2,
      explain: '`LinkedHashMap` keeps a linked list of entries in insertion order. `HashMap` has no defined order, `TreeMap` sorts by key, and `Map.of` has an unspecified order that changes between runs. Coming from JavaScript, where every `Map` keeps insertion order, `HashMap` is the tempting wrong answer.',
    },
    {
      q: 'A class overrides `equals` but not `hashCode`. What happens when you use it as a `HashMap` key?',
      options: [
        'It works, because `HashMap` only uses `equals`',
        'It doesn\'t compile',
        'Equal keys usually go to different buckets, so `get` returns `null` for a key that "is" in the map',
        '`HashMap` throws `IllegalStateException`',
      ],
      answer: 2,
      explain: 'The bucket is chosen from `hashCode` before `equals` is ever called. With the default identity-based `hashCode`, two equal keys almost always land in different buckets.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizRemove.java',
        code: `import java.util.ArrayList;
import java.util.List;

public class QuizRemove {
    public static void main(String[] args) {
        var list = new ArrayList<>(List.of("a", "b", "c"));
        for (String s : list) {
            if (s.equals("b")) list.remove(s);
        }
        System.out.println(list);
    }
}`,
        output: '[a, c]',
      },
      options: ['`[a, c]`', '`ConcurrentModificationException`', '`[a, b, c]`', '`[a]`'],
      answer: 0,
      explain: 'Removing the second-to-last element makes the size equal the cursor, so `hasNext()` returns `false` and the loop ends before the check that would throw. Remove `"a"` instead and you get the exception. Fail-fast is best effort: don\'t rely on it, use `removeIf`.',
    },
    {
      q: 'When does a default `new HashMap<>()` first resize?',
      options: ['When it has 16 entries', 'When it has more than 12 entries', 'When a bucket has more than 8 entries', 'Never; it grows one bucket at a time'],
      answer: 1,
      explain: 'The default capacity is 16 and the load factor 0.75, so the threshold is 12: the 13th entry doubles the table to 32 buckets. The "more than 8" rule is about treeifying a single bucket, not resizing.',
    },
  ],
  sources: [
    { title: 'HashMap (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html' },
    { title: 'JEP 431: Sequenced Collections', url: 'https://openjdk.org/jeps/431' },
    { title: 'JEP 269: Convenience Factory Methods for Collections', url: 'https://openjdk.org/jeps/269' },
    { title: 'JEP 180: Handle Frequent HashMap Collisions with Balanced Trees', url: 'https://openjdk.org/jeps/180' },
    { title: 'List: Unmodifiable Lists (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html#unmodifiable' },
  ],
  related: ['java/equals-hashcode-tostring', 'java/comparators-and-sorting', 'java/streams', 'java/immutability'],
  glossary: [
    { term: 'Load factor', definition: 'How full a hash table may get before it resizes; `HashMap` defaults to 0.75 of its bucket count.' },
    { term: 'Treeification', definition: 'Since Java 8, a `HashMap` bucket with many colliding entries is turned from a linked list into a red-black tree.' },
    { term: 'Fail-fast iterator', definition: 'An iterator that throws `ConcurrentModificationException` when its collection is structurally modified during iteration.' },
    { term: 'Sequenced collection', definition: 'A Java 21 interface for collections with a defined encounter order, adding `getFirst`, `getLast`, `addFirst`, `addLast` and `reversed()`.' },
  ],
};

export default lesson;

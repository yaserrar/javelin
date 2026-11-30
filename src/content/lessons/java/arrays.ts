import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'arrays',
  title: 'Arrays',
  summary: 'Fixed-size Java arrays: declaring and initialising them, default values, multi-dimensional arrays, the `Arrays` utilities and the `asList` trap, arrays versus `List`, and covariance with `ArrayStoreException`.',
  level: 'core',
  minutes: 11,
  objectives: [
    'Declare, initialise and iterate arrays, and know their default values',
    'Print, copy, sort, search and compare arrays with `java.util.Arrays`',
    'Explain what `Arrays.asList` returns and why `add` on it throws',
    'Choose between an array and a `List`, and convert between them',
    'Explain array covariance, `ArrayStoreException`, and why generics are invariant instead',
  ],
  prerequisites: ['java/types-and-variables', 'java/methods'],
  sections: [
    {
      id: 'basics',
      title: 'Fixed size, typed, zero-initialised',
      blocks: [
        {
          type: 'p',
          text: 'A JavaScript array is a growable list. A Java **array** is a fixed-length block of elements of one type, created once with its size. It has a `length` **field** (no parentheses), and every element starts at the type\'s default value: `0`, `false`, `\\u0000` or `null`. Reading past the end throws `ArrayIndexOutOfBoundsException` instead of returning `undefined`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ArrayBasics.java',
          code: `import java.util.Arrays;

public class ArrayBasics {
    public static void main(String[] args) {
        int[] hoursPerDay = new int[5];               // five zeros
        String[] assignees = new String[2];           // two nulls
        String[] team = {"Amal", "Karim", "Sara"};    // initialiser: size 3
        int[] estimates = new int[] {3, 5, 8};        // same, usable anywhere

        hoursPerDay[0] = 6;
        hoursPerDay[4] = 2;
        System.out.println(Arrays.toString(hoursPerDay));
        System.out.println(Arrays.toString(assignees));
        System.out.println(team.length + " people, last is " + team[team.length - 1]);

        int total = 0;
        for (int estimate : estimates) {
            total += estimate;
        }
        System.out.println("total estimate: " + total);

        try {
            team[3] = "Youssef";                      // no room: arrays don't grow
        } catch (ArrayIndexOutOfBoundsException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [5, 7, 8, 23],
          output: `[6, 0, 0, 0, 2]
[null, null]
3 people, last is Sara
total estimate: 16
Index 3 out of bounds for length 3`,
        },
        {
          type: 'list',
          items: [
            'The type is written `int[]` and belongs with the type: `int[] scores`. The C-style `int scores[]` also compiles; don\'t use it.',
            'The `{...}` initialiser works only in a declaration. Elsewhere, write `new int[] {...}`, for example as a method argument.',
            'The length is fixed at creation but can be any run-time value: `new Task[count]`. A length of 0 is valid and common (return an empty array, never `null`).',
            'Arrays are objects: an `int[]` variable holds a reference, so assigning it to another variable shares the same array.',
          ],
        },
      ],
    },
    {
      id: 'arrays-utilities',
      title: 'The Arrays utility class',
      blocks: [
        {
          type: 'p',
          text: 'Arrays have almost no methods of their own: they inherit `equals`, `hashCode` and `toString` from `Object`, which compare and print the **reference**. `System.out.println(estimates)` prints something like `[I@4e25154f` (type code and hash), not the contents. The static methods of `java.util.Arrays` do the useful work.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ArraysUtilities.java',
          code: `import java.util.Arrays;

public class ArraysUtilities {
    public static void main(String[] args) {
        int[] estimates = {8, 3, 5, 13, 1};

        int[] sorted = Arrays.copyOf(estimates, estimates.length);
        Arrays.sort(sorted);                                  // sorts in place
        System.out.println(Arrays.toString(estimates));       // original untouched
        System.out.println(Arrays.toString(sorted));

        System.out.println(Arrays.binarySearch(sorted, 8));   // index when found
        System.out.println(Arrays.binarySearch(sorted, 4));   // -(insertion point) - 1
        System.out.println(Arrays.toString(Arrays.copyOf(sorted, 7)));      // pads with 0
        System.out.println(Arrays.toString(Arrays.copyOfRange(sorted, 1, 3)));

        int[] slots = new int[4];
        Arrays.fill(slots, -1);
        System.out.println(Arrays.toString(slots));

        int[] a = {1, 2};
        int[] b = {1, 2};
        System.out.println(a == b);              // two objects
        System.out.println(a.equals(b));         // Object.equals: same as ==
        System.out.println(Arrays.equals(a, b)); // element by element

        String[] names = {"sara", "Karim", "amal"};
        Arrays.sort(names);                      // natural order: uppercase first
        System.out.println(Arrays.toString(names));
        Arrays.sort(names, String.CASE_INSENSITIVE_ORDER);
        System.out.println(Arrays.toString(names));

        System.out.println(Arrays.stream(estimates).sum());
    }
}`,
          highlight: [23, 24, 25],
          output: `[8, 3, 5, 13, 1]
[1, 3, 5, 8, 13]
3
-3
[1, 3, 5, 8, 13, 0, 0]
[3, 5]
[-1, -1, -1, -1]
false
false
true
[Karim, amal, sara]
[amal, Karim, sara]
30`,
        },
        {
          type: 'table',
          head: ['Method', 'Notes'],
          rows: [
            ['`Arrays.toString(a)` / `deepToString(a)`', 'Readable contents; `deep` for nested arrays.'],
            ['`Arrays.equals(a, b)` / `deepEquals`', 'Element-wise comparison. `a.equals(b)` is reference equality.'],
            ['`Arrays.sort(a)` / `sort(a, comparator)`', 'In place. Primitives use a dual-pivot quicksort; objects use a **stable** merge sort (TimSort), so equal elements keep their order.'],
            ['`Arrays.binarySearch(a, key)`', 'Only on a sorted array; negative result means "not found".'],
            ['`Arrays.copyOf(a, n)` / `copyOfRange`', 'New array, truncated or padded with defaults. The way to "grow" an array.'],
            ['`Arrays.fill(a, value)`', 'Sets every element. With an object, every slot gets the *same* object.'],
            ['`Arrays.stream(a)`', '`IntStream` for `int[]`, `Stream<T>` for `T[]`. See [Streams](/java/streams/).'],
            ['`Arrays.asList(...)`', 'A fixed-size `List` view of an array. Read the next section.'],
          ],
        },
      ],
    },
    {
      id: 'as-list',
      title: 'The Arrays.asList trap',
      blocks: [
        {
          type: 'p',
          text: '`Arrays.asList` looks like a converter, but it returns a **view**: a fixed-size `List` backed by the array. `set` works and writes through to the array, changes to the array show up in the list, and `add` or `remove` throw `UnsupportedOperationException`. `List.of` is different again: fully unmodifiable, and it rejects `null` elements.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'AsListTrap.java',
          code: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class AsListTrap {
    public static void main(String[] args) {
        String[] titles = {"Write spec", "Review PR"};
        List<String> view = Arrays.asList(titles);

        view.set(0, "Edit spec");                 // allowed: writes into the array
        System.out.println(titles[0]);
        titles[1] = "Merge PR";                   // and the other way round
        System.out.println(view);

        try {
            view.add("Deploy");
        } catch (UnsupportedOperationException e) {
            System.out.println("add on asList: UnsupportedOperationException");
        }

        List<String> growable = new ArrayList<>(Arrays.asList(titles)); // a real copy
        growable.add("Deploy");
        System.out.println(growable);

        int[] ids = {1, 2, 3};
        System.out.println(Arrays.asList(ids).size());  // a List<int[]> with ONE element
        Integer[] boxedIds = {1, 2, 3};
        System.out.println(Arrays.asList(boxedIds).size());
    }
}`,
          highlight: [10, 16, 26],
          output: `Edit spec
[Edit spec, Merge PR]
add on asList: UnsupportedOperationException
[Edit spec, Merge PR, Deploy]
1
3`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Three kinds of list',
          text: '`new ArrayList<>(...)` is growable and modifiable. `Arrays.asList(...)` is fixed-size, modifiable, and shares the array. `List.of(...)` is unmodifiable and null-hostile. A method that receives a `List` and calls `add` will work in your test with an `ArrayList` and fail in production when someone passes `List.of`. Also, `Arrays.asList(intArray)` gives a list containing the array itself, because generics need objects: use `Arrays.stream(ids).boxed().toList()`.',
        },
      ],
    },
    {
      id: 'multi-dimensional',
      title: 'Multi-dimensional arrays',
      blocks: [
        {
          type: 'p',
          text: 'Java has no true matrix type: a two-dimensional array is an **array of arrays**. `new boolean[3][4]` creates three rows of four elements each. Because each row is a separate array, rows may have different lengths (a *jagged* array).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Seats.java',
          code: `import java.util.Arrays;

public class Seats {
    public static void main(String[] args) {
        boolean[][] booked = new boolean[3][4];   // 3 rows x 4 seats, all false
        booked[0][1] = true;
        booked[2][3] = true;

        int free = 0;
        for (boolean[] row : booked) {
            var line = new StringBuilder();
            for (boolean seat : row) {
                line.append(seat ? 'X' : '.');
                if (!seat) {
                    free++;
                }
            }
            System.out.println(line);
        }
        System.out.println(free + " free of " + booked.length * booked[0].length);

        int[][] triangle = {{1}, {1, 1}, {1, 2, 1}};   // jagged: rows of 1, 2, 3
        int[][] same = {{1}, {1, 1}, {1, 2, 1}};
        System.out.println(Arrays.deepToString(triangle));
        System.out.println(Arrays.equals(triangle, same));     // compares rows with equals: references
        System.out.println(Arrays.deepEquals(triangle, same));
    }
}`,
          output: `.X..
....
...X
10 free of 12
[[1], [1, 1], [1, 2, 1]]
false
true`,
          caption: '`Arrays.equals` on a 2D array compares the inner arrays by reference; use `deepEquals` and `deepToString` for nested arrays.',
        },
      ],
    },
    {
      id: 'arrays-vs-lists',
      title: 'Arrays or List?',
      blocks: [
        {
          type: 'compare',
          title: 'What a TypeScript array becomes',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `const tasks: string[] = [];
tasks.push('Write spec');
tasks.push('Deploy');
console.log(tasks.length, tasks.includes('Deploy'));`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'TaskList.java',
            code: `import java.util.ArrayList;
import java.util.List;

public class TaskList {
    public static void main(String[] args) {
        List<String> tasks = new ArrayList<>();
        tasks.add("Write spec");
        tasks.add("Deploy");
        System.out.println(tasks.size() + " " + tasks.contains("Deploy"));
    }
}`,
            output: '2 true',
          },
          note: 'In application code, a TypeScript array almost always becomes a `List` (usually an `ArrayList`), not a Java array. See [Collections](/java/collections/).',
        },
        {
          type: 'table',
          head: ['', 'Array `T[]`', '`List<T>`'],
          rows: [
            ['Size', 'Fixed at creation', 'Grows and shrinks (`ArrayList`)'],
            ['Primitives', '`int[]` stores values directly: compact and fast', 'Only objects: `List<Integer>` boxes every element'],
            ['Useful methods', 'None; use `Arrays.*`', '`add`, `remove`, `contains`, `indexOf`, `sort`, streams, ...'],
            ['`equals` / `toString`', 'Reference / `[I@4e25154f`', 'Content-based / `[a, b]`'],
            ['Generics', 'Don\'t mix: `new T[n]` and `new List<String>[n]` don\'t compile', 'Built for them'],
            ['Type safety', 'Covariant, checked at run time (see below)', 'Invariant, checked at compile time'],
            ['Where you see it', '`main(String[] args)`, varargs, low-level and numeric code, byte buffers', 'Everything else: domain code, DTOs, Spring APIs'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'Conversions.java',
          code: `import java.util.Arrays;
import java.util.List;

public class Conversions {
    static String[] toArray(List<String> titles) {
        return titles.toArray(String[]::new);       // Java 11+: typed array
    }

    static List<String> toList(String[] titles) {
        return List.of(titles);                     // unmodifiable copy
    }

    static List<Integer> boxed(int[] ids) {
        return Arrays.stream(ids).boxed().toList(); // primitives need boxing
    }

    static int[] unboxed(List<Integer> ids) {
        return ids.stream().mapToInt(Integer::intValue).toArray();
    }
}`,
        },
      ],
    },
    {
      id: 'covariance',
      title: 'Covariance and ArrayStoreException',
      blocks: [
        {
          type: 'p',
          text: 'Arrays are **covariant**: because `String` is a subtype of `Object`, `String[]` is a subtype of `Object[]`, and you can assign one to the other. That is unsound: through the `Object[]` variable, the compiler lets you store an `Integer`. So the JVM remembers each array\'s real element type and checks every store at run time, throwing `ArrayStoreException`. Generics were designed later and are **invariant** instead: `List<String>` is not a `List<Object>`, and the mistake is caught at compile time.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Covariance.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class Covariance {
    public static void main(String[] args) {
        String[] titles = {"Deploy", "Review PR"};
        Object[] objects = titles;            // compiles: arrays are covariant

        try {
            objects[0] = 42;                  // compiles, fails at run time
        } catch (ArrayStoreException e) {
            System.out.println("ArrayStoreException: " + e.getMessage());
        }

        List<String> names = new ArrayList<>(List.of("Amal"));
        // List<Object> things = names;       // compile error: generics are invariant
        List<? extends Object> readOnly = names; // a wildcard allows reading as Object
        System.out.println(readOnly.get(0));
    }
}`,
          highlight: [7, 10, 16],
          output: `ArrayStoreException: java.lang.Integer
Amal`,
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Fail at compile time, not in production',
          text: 'Array covariance was a pragmatic choice in Java 1.0, before generics, so that methods like `Arrays.sort(Object[])` could accept any array. Its cost is a run-time check on every store and a class of bugs the compiler can\'t see. Generics trade that flexibility for compile-time safety, and wildcards (`? extends T`, `? super T`) give the flexibility back explicitly. It is a favourite interview question about type-system design. See [Generics](/java/generics/).',
        },
      ],
    },
  ],
  takeaways: [
    'Arrays have a fixed length (`arr.length`, a field), typed elements, default values, and bounds checks that throw.',
    'Use `Arrays.toString`, `Arrays.equals` and `Arrays.sort`; an array\'s own `toString` and `equals` work on the reference.',
    '`Arrays.asList` is a fixed-size view backed by the array; copy it into `new ArrayList<>(...)` to add or remove.',
    'Two-dimensional arrays are arrays of arrays: use `deepToString` and `deepEquals`.',
    'In application code prefer `List`; arrays are for primitives in bulk, varargs and low-level code.',
    'Arrays are covariant and checked at run time (`ArrayStoreException`); generics are invariant and checked at compile time.',
  ],
  interview: [
    {
      q: 'What is the difference between an array and an `ArrayList`?',
      a: 'An array has a fixed length set at creation, can hold primitives directly, and has no methods beyond `length` and what it inherits from `Object`. An `ArrayList` is a resizable list backed by an internal array that it reallocates as it grows; it holds only objects, so primitives are boxed, and it offers the full `List` API with content-based `equals` and `toString`. I use `List` in application code and arrays for performance-sensitive primitive data, varargs and APIs that require them.',
    },
    {
      q: 'Why does `Arrays.asList(...).add(x)` throw `UnsupportedOperationException`?',
      a: '`Arrays.asList` doesn\'t copy: it returns a fixed-size list that wraps the original array, and an array can\'t grow. So structural changes such as `add` and `remove` are unsupported, while `set` works and writes through to the array. If I need a modifiable list I copy it with `new ArrayList<>(Arrays.asList(array))`, and if I need an unmodifiable one I use `List.of`.',
    },
    {
      q: 'What is array covariance, and what is `ArrayStoreException`?',
      a: 'Covariance means that if `String` is a subtype of `Object`, then `String[]` is a subtype of `Object[]`, so a `String[]` can be passed where an `Object[]` is expected. That allows code to store, say, an `Integer` into what is really a `String[]`, which the compiler can\'t detect, so the JVM checks the real element type on every store and throws `ArrayStoreException`. Generics are invariant precisely to avoid this: `List<String>` is not assignable to `List<Object>`, and the error is caught at compile time.',
    },
    {
      q: 'How do you compare two arrays for equality?',
      a: 'With `Arrays.equals(a, b)` for one-dimensional arrays and `Arrays.deepEquals(a, b)` for nested ones. `a == b` and `a.equals(b)` both compare references, because arrays don\'t override `equals`. The same goes for printing: use `Arrays.toString` or `deepToString`.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizArrayEquals.java',
        code: `import java.util.Arrays;

public class QuizArrayEquals {
    public static void main(String[] args) {
        int[] a = {1, 2, 3};
        int[] b = {1, 2, 3};
        System.out.println(a.equals(b) + " " + Arrays.equals(a, b));
    }
}`,
        output: 'false true',
      },
      options: ['`true true`', '`false true`', '`false false`', '`true false`'],
      answer: 1,
      explain: 'Arrays inherit `equals` from `Object`, which compares references, and `a` and `b` are two different arrays. `Arrays.equals` compares the elements.',
    },
    {
      q: 'What is in `new String[3]` right after it is created?',
      options: ['Three empty strings `""`', 'Three `null` references', 'Nothing: its length is 0 until you add elements', 'It doesn\'t compile without an initialiser'],
      answer: 1,
      explain: 'Array elements get default values: `null` for object types. The length is fixed at 3 from the start; arrays don\'t grow as you add.',
    },
    {
      q: 'What happens when this runs: `Object[] items = new String[1]; items[0] = 7;`?',
      options: [
        'It doesn\'t compile',
        'It stores `7` as an `Object`',
        'It throws `ArrayStoreException`',
        'It stores the string `"7"`',
      ],
      answer: 2,
      explain: 'It compiles because arrays are covariant and an `Integer` is an `Object`. At run time the JVM knows the array is a `String[]` and rejects the store. The equivalent with `List<Object> = List<String>` wouldn\'t compile at all.',
    },
    {
      q: 'Given `int[] ids = {4, 5, 6};`, what is `Arrays.asList(ids).size()`?',
      options: ['`3`', '`1`', '`0`', 'Compile error'],
      answer: 1,
      explain: 'Generics can\'t hold `int`, so the varargs parameter `T...` binds `T` to `int[]`, and the list holds one element: the array. With an `Integer[]` the size would be 3.',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, Chapter 10: Arrays (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-10.html',
    },
    { title: 'Arrays (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html' },
    { title: 'Arrays (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/nutsandbolts/arrays.html' },
  ],
  related: ['java/collections', 'java/generics', 'java/methods', 'java/streams'],
  glossary: [
    {
      term: 'Array',
      definition: 'A fixed-length object holding elements of one type, indexed from 0, with a `length` field.',
    },
    {
      term: 'Array covariance',
      definition: 'The rule that `S[]` is a subtype of `T[]` when `S` is a subtype of `T`, enforced by run-time store checks.',
    },
    {
      term: 'ArrayStoreException',
      definition: 'Thrown when code stores an element of the wrong run-time type into an array, such as an `Integer` into a `String[]`.',
    },
  ],
};

export default lesson;

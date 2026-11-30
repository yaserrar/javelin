import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'generics',
  title: 'Generics',
  summary: 'Type parameters on classes and methods, bounds, wildcards and PECS, and type erasure: what Java generics share with TypeScript and where they surprise you.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Write generic classes and generic methods, with bounded type parameters',
    'Explain why `List<String>` is not a `List<Object>`, and use wildcards to fix it',
    'Apply **PECS** (producer `extends`, consumer `super`) to an API signature',
    'Explain **type erasure** and the restrictions it causes: no `new T()`, no `instanceof List<String>`',
  ],
  prerequisites: ['java/classes-and-objects', 'java/abstract-classes-and-interfaces'],
  sections: [
    {
      id: 'type-parameters',
      title: 'Type parameters on classes and methods',
      blocks: [
        {
          type: 'p',
          text: 'Generics look familiar: a type parameter in angle brackets, filled in by the caller. A generic class declares its parameters after the name; a **generic method** declares them before the return type, and the compiler usually infers them from the arguments. The diamond `<>` on `new` lets the compiler infer the arguments of a constructor call.',
        },
        {
          type: 'compare',
          title: 'A small result wrapper in both languages',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `class Page<T> {
  constructor(readonly items: T[], readonly total: number) {}

  first(): T | undefined {
    return this.items[0];
  }
}

function pair<A, B>(a: A, b: B): [A, B] {
  return [a, b];
}

const page = new Page(['Amal', 'Karim'], 2);`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Generic.java',
            code: `import java.util.List;
import java.util.Map;

public class Generic {
    record Page<T>(List<T> items, long total) {
        T first() {
            return items.getFirst();
        }
    }

    static <A, B> Map.Entry<A, B> pair(A a, B b) {
        return Map.entry(a, b);
    }

    public static void main(String[] args) {
        Page<String> page = new Page<>(List.of("Amal", "Karim"), 2);
        String first = page.first(); // no cast needed

        var entry = pair("TF-12", 3); // A = String, B = Integer
        System.out.println(first + " " + entry);
    }
}`,
            highlight: [5, 11],
            output: 'Amal TF-12=3',
          },
          note: 'In Java the method\'s type parameters go before the return type: `static <A, B> Map.Entry<A, B> pair(...)`.',
        },
        {
          type: 'p',
          text: 'Two differences show up immediately. Type arguments must be **reference types**: `List<int>` doesn\'t compile, you write `List<Integer>` and Java boxes the values (see [Types and variables](/java/types-and-variables/)). And the names are conventionally single capital letters: `T` for a type, `E` for an element, `K` and `V` for keys and values, `R` for a result.',
        },
      ],
    },
    {
      id: 'bounds',
      title: 'Bounded type parameters',
      blocks: [
        {
          type: 'p',
          text: 'A bound restricts what `T` can be, so you can call methods on it. `<T extends Comparable<T>>` means "any `T` that can compare itself to another `T`". The keyword is `extends` for both classes and interfaces, and `&` adds more bounds: `<T extends Number & Comparable<T>>` (a class bound must come first). It is the same idea as TypeScript\'s `<T extends { id: string }>`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Bounds.java',
          code: `import java.math.BigDecimal;
import java.util.List;

public class Bounds {
    static <T extends Comparable<? super T>> T max(List<? extends T> values) {
        T best = values.getFirst();
        for (T v : values) {
            if (v.compareTo(best) > 0) {
                best = v;
            }
        }
        return best;
    }

    static <N extends Number> double sum(List<N> amounts) {
        double total = 0;
        for (N n : amounts) {
            total += n.doubleValue(); // allowed: N is a Number
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(max(List.of(3, 9, 4)));
        System.out.println(max(List.of("Sara", "Youssef", "Amal")));
        System.out.println(sum(List.of(new BigDecimal("19.99"), new BigDecimal("5.01"))));
    }
}`,
          highlight: [5, 15, 18],
          output: `9
Youssef
25.0`,
          caption: '`<T extends Comparable<? super T>>` is the signature of `Collections.max`. The wildcards are explained below.',
        },
      ],
    },
    {
      id: 'variance-and-pecs',
      title: 'Invariance, wildcards and PECS',
      blocks: [
        {
          type: 'p',
          text: 'Here is the first real surprise for a TypeScript developer. An `Integer` is a `Number`, but a `List<Integer>` is **not** a `List<Number>`. Generic types are **invariant**. If it were allowed, you could add a `Double` to a list of integers through the `List<Number>` reference. TypeScript accepts this assignment (arrays are covariant there), which is unsound; Java arrays are covariant too, and pay for it with a runtime `ArrayStoreException`.',
        },
        {
          type: 'compare',
          title: 'The same unsound assignment',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `const ints: number[] = [1, 2];
const values: (number | string)[] = ints; // allowed
values.push('three');                     // compiles

console.log(ints); // [1, 2, 'three']: a number[] holds a string`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Variance.java',
            code: `import java.util.ArrayList;
import java.util.List;

public class Variance {
    public static void main(String[] args) {
        List<Integer> ints = new ArrayList<>(List.of(1, 2));
        // List<Number> numbers = ints;  // does not compile
        List<? extends Number> numbers = ints; // read-only view of "some Number"
        System.out.println(numbers.get(0).intValue());
        // numbers.add(3.5);             // does not compile either

        Object[] array = new Integer[1]; // arrays are covariant...
        try {
            array[0] = "three";
        } catch (ArrayStoreException e) { // ...and checked at runtime
            System.out.println("ArrayStoreException: " + e.getMessage());
        }
    }
}`,
            highlight: [7, 8, 10],
            output: `1
ArrayStoreException: java.lang.String`,
          },
          note: 'Generics catch the mistake at compile time; arrays catch it at run time; TypeScript doesn\'t catch it.',
        },
        {
          type: 'p',
          text: 'A **wildcard** `?` relaxes invariance in a controlled way. `List<? extends Number>` is "a list of some subtype of `Number`": you can read `Number`s out of it, but you can\'t add (except `null`), because the compiler doesn\'t know the exact element type. `List<? super Integer>` is "a list of `Integer` or a supertype": you can add `Integer`s, but what you read back is only an `Object`.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'PECS: Producer Extends, Consumer Super',
          text: 'If a parameter **produces** values your method reads, use `? extends T`. If it **consumes** values your method writes, use `? super T`. If it does both, use plain `T`. The phrase comes from Joshua Bloch\'s *Effective Java*, and interviewers expect it by name.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Pecs.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class Pecs {
    // src produces Ts (extends), dest consumes Ts (super)
    static <T> void copyAll(List<? extends T> src, List<? super T> dest) {
        for (T item : src) {
            dest.add(item);
        }
    }

    public static void main(String[] args) {
        List<Integer> hours = List.of(2, 3, 5);
        List<Double> extra = List.of(1.5);
        List<Number> timesheet = new ArrayList<>();
        List<Object> audit = new ArrayList<>();

        copyAll(hours, timesheet); // T = Integer: Integer -> Number
        copyAll(extra, timesheet); // T = Double
        copyAll(timesheet, audit); // T = Number: Number -> Object

        System.out.println(timesheet);
        System.out.println(audit.size());
    }
}`,
          highlight: [6],
          output: `[2, 3, 5, 1.5]
4`,
          caption: 'With `copyAll(List<T> src, List<T> dest)` none of the three calls would compile.',
        },
        {
          type: 'p',
          text: 'The JDK is full of PECS: `Collections.copy(List<? super T> dest, List<? extends T> src)`, `addAll(Collection<? extends E> c)` on every collection, and `Comparator<? super T>` everywhere a comparator is accepted (a comparator of `Object` can sort strings). Use wildcards in **parameters**; don\'t return a wildcard type, because it forces every caller to deal with it.',
        },
      ],
    },
    {
      id: 'erasure',
      title: 'Type erasure',
      blocks: [
        {
          type: 'p',
          text: 'Java added generics in Java 5 without breaking existing bytecode. The compiler checks the type arguments, then **erases** them: `List<String>` becomes a plain `List` in the bytecode, `T` becomes its bound (`Object` if it has none), and the compiler inserts casts where you read values. At run time, a `List<String>` and a `List<Integer>` are the same class.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Erasure.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class Erasure {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        List<Integer> counts = new ArrayList<>();

        System.out.println(names.getClass() == counts.getClass());
        System.out.println(names.getClass().getName());

        Object unknown = names;
        // if (unknown instanceof List<String>) {}  // does not compile
        if (unknown instanceof List<?> list) {      // fine: no type argument to check
            System.out.println("a list of size " + list.size());
        }
    }
}`,
          highlight: [9, 13, 14],
          output: `true
java.util.ArrayList
a list of size 0`,
        },
        {
          type: 'p',
          text: 'TypeScript erases *all* types, so nobody expects `T` to exist at run time there. Java is in between, which is what causes the surprises: classes are real at run time (`instanceof Task`, casts and reflection work), but type arguments are not. The consequences:',
        },
        {
          type: 'table',
          head: ['You can\'t…', 'Because…', 'Instead…'],
          rows: [
            ['`new T()` or `new T[10]`', 'there is no `T` at run time to instantiate', 'pass a `Supplier<T>` (`Task::new`) or a `Class<T>`'],
            ['`x instanceof List<String>` when `x` is an `Object`', 'the element type is not recorded on the object (it compiles only when the static type already guarantees it, e.g. `List<String>` to `ArrayList<String>`)', '`instanceof List<?>`, then check the elements'],
            ['overload `save(List<Task>)` and `save(List<User>)`', 'both erase to `save(List)`: a name clash', 'use different names, `saveTasks` and `saveUsers`'],
            ['use `T` in a `static` field', 'one static field is shared by every `Box<String>`, `Box<Integer>`, ...', 'make the method generic instead'],
            ['`catch (T e)` or a generic `Exception` subclass', 'the JVM matches catch clauses by runtime class', 'catch a concrete type'],
            ['`List<int>`', 'erasure needs a reference type (`Object`)', '`List<Integer>`, or `int[]`, or `IntStream`'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

public class Repository<T> {
    private final Supplier<T> factory;
    private final List<T> rows = new ArrayList<>();

    public Repository(Supplier<T> factory) {
        this.factory = factory; // e.g. new Repository<>(Task::new)
    }

    public T create() {
        T row = factory.get(); // instead of new T()
        rows.add(row);
        return row;
    }

    public List<T> findAll() {
        return List.copyOf(rows);
    }
}`,
          highlight: [6, 14],
          caption: 'Spring uses the `Class<T>` version of this trick: `restClient.get().uri("/tasks/{id}", id).retrieve().body(Task.class)`.',
        },
      ],
    },
    {
      id: 'raw-types',
      title: 'Raw types and heap pollution',
      blocks: [
        {
          type: 'p',
          text: 'A **raw type** is a generic type used without type arguments: `List` instead of `List<String>`. It exists only for compatibility with pre-Java 5 code. With a raw type the compiler stops checking and only prints an "unchecked" warning, so a wrong value can get into a collection and blow up much later, far from the bug. This is called **heap pollution**.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RawTypes.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class RawTypes {
    @SuppressWarnings({"rawtypes", "unchecked"})
    static void legacyImport(List rows) {
        rows.add(42); // no error: raw List accepts anything
    }

    public static void main(String[] args) {
        List<String> emails = new ArrayList<>();
        emails.add("sara@example.com");
        legacyImport(emails);

        System.out.println(emails.size());
        try {
            for (String email : emails) {
                System.out.println(email.toUpperCase());
            }
        } catch (ClassCastException e) {
            System.out.println("ClassCastException, far from the real bug");
        }
    }
}`,
          highlight: [6, 7, 17],
          output: `2
SARA@EXAMPLE.COM
ClassCastException, far from the real bug`,
          caption: 'The cast the compiler inserted in the loop fails on the second element.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'List, List<Object> and List<?> are three different things',
          text: '`List<Object>` holds any object and you can add anything to it, but a `List<String>` is not one. `List<?>` accepts any list, and you can only read `Object`s from it. Raw `List` turns checking off. In new code, never use the raw form, and treat an "unchecked" warning as a bug report.',
        },
      ],
    },
  ],
  takeaways: [
    'Generic methods declare their type parameters before the return type; the compiler infers them, and `<>` infers constructor arguments.',
    'Generic types are invariant: `List<Integer>` is not a `List<Number>`. Arrays are covariant and fail at run time instead.',
    'PECS: `? extends T` for a parameter you read from, `? super T` for one you write to, plain `T` for both.',
    'Type arguments are erased: no `new T()`, no `instanceof List<String>`, no overloads that differ only by type argument.',
    'Pass a `Supplier<T>` or `Class<T>` when you need the type at run time; never use raw types in new code.',
  ],
  interview: [
    {
      q: 'What is type erasure, and what can\'t you do because of it?',
      a: 'The compiler uses type arguments for checking, then removes them: in bytecode `List<String>` is just `List`, type variables become their bound, and casts are inserted where values are read. So at run time you can\'t ask for the type argument: no `new T()`, no `new T[]`, no `instanceof List<String>`, and two overloads that differ only by type argument clash. It was chosen so generic code stayed compatible with existing libraries and bytecode. The usual workaround is to pass a `Class<T>` or a `Supplier<T>`.',
    },
    {
      q: 'Explain PECS with an example.',
      a: 'Producer extends, consumer super. If a parameter only gives you values, declare it `? extends T` so callers can pass a list of any subtype; if it only receives values, declare it `? super T` so they can pass a list of any supertype. `Collections.copy(List<? super T> dest, List<? extends T> src)` is the textbook case: you can copy a `List<Integer>` into a `List<Number>`. With plain `List<T>` on both, that call wouldn\'t compile.',
    },
    {
      q: 'Why can\'t I assign a `List<String>` to a `List<Object>`?',
      a: 'Because generics are invariant. If the assignment were allowed, you could add an `Integer` through the `List<Object>` reference and corrupt the list of strings. Arrays allow it (`Object[] o = new String[1]`) and pay with an `ArrayStoreException` at run time. If a method only needs to read, declare the parameter `List<?>` or `List<? extends Object>`.',
    },
  ],
  quiz: [
    {
      q: 'Which line does **not** compile?',
      code: {
        lang: 'java',
        verify: 'fragment',
        code: `List<Integer> ints = new ArrayList<>();
List<? extends Number> a = ints;   // 1
List<? super Integer> b = ints;    // 2
List<Number> c = ints;             // 3
List<?> d = ints;                  // 4`,
      },
      options: ['Line 1', 'Line 2', 'Line 3', 'Line 4'],
      answer: 2,
      explain: 'Generics are invariant, so `List<Integer>` is not a `List<Number>`. The three wildcard types accept it: `Integer` is a subtype of `Number`, `Integer` is (trivially) a supertype of itself, and `?` accepts any list.',
    },
    {
      q: 'A method copies items from `source` into `target`. Which signature is the most flexible?',
      options: [
        '`<T> void copy(List<T> source, List<T> target)`',
        '`<T> void copy(List<? super T> source, List<? extends T> target)`',
        '`<T> void copy(List<? extends T> source, List<? super T> target)`',
        '`void copy(List<Object> source, List<Object> target)`',
      ],
      answer: 2,
      explain: 'The source produces values (extends) and the target consumes them (super). Option 2 has PECS backwards: you couldn\'t add to a `? extends` list. Option 1 works but rejects copying integers into a list of numbers.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizErasure.java',
        code: `import java.util.ArrayList;
import java.util.List;

public class QuizErasure {
    public static void main(String[] args) {
        List<String> a = new ArrayList<>();
        List<Long> b = new ArrayList<>();
        System.out.println(a.getClass().equals(b.getClass()));
    }
}`,
        output: 'true',
      },
      options: ['`true`', '`false`', 'It doesn\'t compile', 'It throws `ClassCastException`'],
      answer: 0,
      explain: 'Type arguments are erased, so both objects are plain `ArrayList` instances at run time. Only the compiler knew about `String` and `Long`.',
    },
    {
      q: 'How do you create a new instance of `T` inside a generic class?',
      options: ['`new T()`', '`T.class.newInstance()`', 'Accept a `Supplier<T>` (or `Class<T>`) from the caller', '`(T) new Object()`'],
      answer: 2,
      explain: '`T` doesn\'t exist at run time, so `new T()` and `T.class` don\'t compile. Casting an `Object` to `T` compiles with a warning but creates an `Object`, not a `T`. The caller, who knows the real type, passes a factory such as `Task::new`.',
    },
  ],
  sources: [
    { title: 'Generics (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/generics/index.html' },
    { title: 'Guidelines for Wildcard Use (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/generics/wildcardGuidelines.html' },
    { title: 'Restrictions on Generics (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/generics/restrictions.html' },
    { title: 'Java Language Specification, §4.6 Type Erasure and §4.7 Reifiable Types (Java SE 21)', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.6' },
  ],
  related: ['java/collections', 'java/lambdas', 'java/types-and-variables'],
  glossary: [
    { term: 'Type erasure', definition: 'The compiler removes generic type arguments after checking them, so at run time `List<String>` is a plain `List`.' },
    { term: 'Wildcard', definition: 'The `?` in a type argument (`List<? extends Number>`), meaning "some unknown type", optionally bounded above or below.' },
    { term: 'PECS', definition: 'Producer Extends, Consumer Super: use `? extends T` for parameters you read from and `? super T` for parameters you write to.' },
    { term: 'Raw type', definition: 'A generic type used without type arguments, such as `List`; it disables generic type checking and exists only for legacy code.' },
  ],
};

export default lesson;

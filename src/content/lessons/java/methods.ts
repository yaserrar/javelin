import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'methods',
  title: 'Methods',
  summary: 'Method signatures, static versus instance methods, overloading and how the compiler picks an overload, varargs, why Java is always pass-by-value, and recursion.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Read a method signature and know which parts make two methods different',
    'Decide between a static and an instance method',
    'Predict which overload the compiler chooses, including the boxing and `List.remove` traps',
    'Explain precisely why Java is **pass-by-value**, even for objects',
    'Use varargs and recursion, and know their limits',
  ],
  prerequisites: ['java/types-and-variables', 'java/control-flow'],
  sections: [
    {
      id: 'signature',
      title: 'Anatomy of a method',
      blocks: [
        {
          type: 'p',
          text: 'Java has no free-standing functions: every method belongs to a class (or interface, enum, record). A declaration lists, in order, the modifiers, the return type (`void` for none), the name, the typed parameters, and optionally the checked exceptions it may throw.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `export function applyDiscount(
  totalCents: number,
  percent: number,
): number {
  if (percent < 0 || percent > 100) {
    throw new RangeError('percent must be 0-100');
  }
  return Math.round(totalCents * (100 - percent) / 100);
}`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Pricing.java',
            code: `public class Pricing {
    public static long applyDiscount(long totalCents, int percent) {
        if (percent < 0 || percent > 100) {
            throw new IllegalArgumentException("percent must be 0-100");
        }
        return Math.round(totalCents * (100 - percent) / 100.0);
    }

    public static void main(String[] args) {
        System.out.println(applyDiscount(19_999, 15));
    }
}`,
            output: '16999',
          },
          note: 'Parameter types come before the names, the return type before the method name. `Math.round(double)` returns a `long`, which matches the declared return type.',
        },
        {
          type: 'p',
          text: 'The **signature** of a method, in the language\'s sense, is its name plus its parameter types: `applyDiscount(long, int)`. The return type, parameter names, modifiers and `throws` clause are not part of it. Two methods in a class can\'t have the same signature, so you can\'t overload on the return type alone. Every path through a non-`void` method must `return` a value or throw; the compiler checks it.',
        },
      ],
    },
    {
      id: 'static-vs-instance',
      title: 'Static or instance?',
      blocks: [
        {
          type: 'p',
          text: 'An **instance method** runs on an object and can use its fields through `this`. A **static method** belongs to the class itself: no object, no `this`, called as `ClassName.method()`. A static method can\'t call an instance method or read an instance field without an object to call it on.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InvoiceDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class InvoiceDemo {
    static class Invoice {
        private final String customer;
        private final List<Long> lineCents = new ArrayList<>();

        Invoice(String customer) {
            this.customer = customer;
        }

        void addLine(long cents) {                 // instance: changes this invoice
            lineCents.add(cents);
        }

        long totalCents() {                        // instance: reads this invoice
            long total = 0;
            for (long cents : lineCents) {
                total += cents;
            }
            return total;
        }

        static String formatMad(long cents) {      // static: needs no invoice
            return "%d.%02d MAD".formatted(cents / 100, cents % 100);
        }
    }

    public static void main(String[] args) {
        var invoice = new Invoice("Youssef");
        invoice.addLine(12_500);
        invoice.addLine(4_999);
        System.out.println(invoice.customer + ": " + Invoice.formatMad(invoice.totalCents()));
    }
}`,
          highlight: [13, 17, 25],
          output: 'Youssef: 174.99 MAD',
        },
        {
          type: 'list',
          items: [
            'Make a method **static** when it depends only on its parameters: conversions, formatting, factories such as `List.of` or `Invoice.fromCsv(line)`.',
            'Make it an **instance** method when it uses or changes the object\'s state, or when callers should be able to swap the implementation (interfaces, mocks in tests, Spring beans).',
            'In a Spring application, almost all business logic lives in instance methods of beans. A service made of static methods can\'t be injected or proxied (no `@Transactional`), and is awkward to mock in tests.',
          ],
        },
      ],
    },
    {
      id: 'overloading',
      title: 'Overloading, and how the compiler chooses',
      blocks: [
        {
          type: 'p',
          text: 'Java lets a class declare several methods with the same name and different parameter lists: **overloading**. It replaces what TypeScript does with optional parameters, default values and union-typed parameters. Java has none of those: no default arguments and no named arguments.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `function createTask(
  title: string,
  priority: Priority = 'MEDIUM',
  assignee?: string,
): Task { /* ... */ }

createTask('Deploy');
createTask('Deploy', 'HIGH', 'Karim');`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'compile',
            file: 'TaskFactory.java',
            code: `public class TaskFactory {
    enum Priority { LOW, MEDIUM, HIGH }

    record Task(String title, Priority priority, String assignee) {}

    static Task createTask(String title) {
        return createTask(title, Priority.MEDIUM);
    }

    static Task createTask(String title, Priority priority) {
        return createTask(title, priority, null);
    }

    static Task createTask(String title, Priority priority, String assignee) {
        return new Task(title, priority, assignee);
    }
}`,
          },
          note: 'Shorter overloads delegate to the full one, so the logic exists once. With more than three or four optional values this "telescoping" gets unreadable; use a builder or a parameter record instead. See [Builder](/principles/builder/).',
        },
        {
          type: 'p',
          text: 'The compiler picks the overload at **compile time**, from the **static types** of the arguments, never from their run-time class. It works in three phases and stops at the first phase that finds a match: (1) exact types and widening (`int` to `long`), without boxing or varargs; (2) with boxing and unboxing; (3) with varargs. Among the matches in a phase, it picks the most specific one, or reports an ambiguity.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Overloads.java',
          code: `public class Overloads {
    static String describe(Object o)    { return "Object"; }
    static String describe(String s)    { return "String"; }
    static String describe(Integer i)   { return "Integer"; }
    static String describe(long l)      { return "long"; }
    static String describe(int... many) { return "varargs"; }

    public static void main(String[] args) {
        System.out.println(describe("Deploy"));           // exact match
        System.out.println(describe(42));                 // phase 1: widening beats boxing
        System.out.println(describe(Integer.valueOf(42))); // exact match
        System.out.println(describe());                   // only varargs fits

        Object task = "Deploy";
        System.out.println(describe(task));               // static type is Object
        // describe(null);  -> compile error: ambiguous (String and Integer both fit)
    }
}`,
          highlight: [10, 14, 15],
          output: `String
long
Integer
varargs
Object`,
          caption: 'Overloading is decided by the compiler; **overriding** (a subclass redefining a method) is decided at run time by the object\'s class. Don\'t confuse them.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'List.remove(int) or remove(Object)?',
          text: '`List<Integer>` has two `remove` methods: `remove(int index)` and `remove(Object value)`. `ids.remove(1)` matches `remove(int)` in phase 1, without boxing, so it removes **the element at index 1**, not the value 1. To remove the value, pass an object: `ids.remove(Integer.valueOf(1))`. This shows up in real bugs and in interviews.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RemoveTrap.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class RemoveTrap {
    public static void main(String[] args) {
        List<Integer> ids = new ArrayList<>(List.of(10, 20, 30, 1));
        ids.remove(1);                   // index 1: removes 20
        System.out.println(ids);
        ids.remove(Integer.valueOf(1));  // value 1
        System.out.println(ids);
    }
}`,
          output: `[10, 30, 1]
[10, 30]`,
        },
      ],
    },
    {
      id: 'varargs',
      title: 'Varargs',
      blocks: [
        {
          type: 'p',
          text: 'A **varargs** parameter, written `Type... name`, accepts zero or more arguments, like a TypeScript rest parameter `...tags: string[]`. Inside the method it is an ordinary array. It must be the last parameter, and a method has at most one. `String.format`, `List.of` and `Arrays.asList` all use it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Varargs.java',
          code: `import java.util.Arrays;

public class Varargs {
    static long total(long... amounts) {
        long sum = 0;
        for (long amount : amounts) {
            sum += amount;
        }
        return sum;
    }

    static String tagLine(String title, String... tags) {
        return title + " " + Arrays.toString(tags) + " (" + tags.length + " tags)";
    }

    public static void main(String[] args) {
        System.out.println(total());
        System.out.println(total(100, 250));
        System.out.println(total(new long[] {1, 2, 3}));  // an array is accepted as is
        System.out.println(tagLine("Deploy"));
        System.out.println(tagLine("Deploy", "ops", "urgent"));
    }
}`,
          highlight: [4, 12],
          output: `0
350
6
Deploy [] (0 tags)
Deploy [ops, urgent] (2 tags)`,
          caption: 'With no arguments the array is empty, never `null`. Each call allocates an array, which is why `List.of` also has fixed-arity overloads for up to ten elements.',
        },
      ],
    },
    {
      id: 'pass-by-value',
      title: 'Java is always pass-by-value',
      blocks: [
        {
          type: 'p',
          text: 'When you call a method, Java **copies the value of each argument** into the parameter. For a primitive, the value is the number itself. For an object, the value is a **reference** (a pointer to the object), and that reference is copied. So the method can change the object the reference points to, and the caller sees it; but if the method assigns a new object to its parameter, it only changes its own copy, and the caller\'s variable is untouched. JavaScript works exactly the same way, which is good news: your intuition is right, only the vocabulary is the trap.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'PassByValue.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class PassByValue {
    static class Task {
        String title;

        Task(String title) {
            this.title = title;
        }
    }

    static void increment(int count) {
        count++;                               // changes the copy only
    }

    static void addTag(List<String> tags) {
        tags.add("urgent");                    // changes the shared object
    }

    static void replaceTags(List<String> tags) {
        tags = new ArrayList<>(List.of("x"));  // re-points the local copy only
    }

    static void rename(Task task) {
        task.title = "Renamed";                // visible to the caller
        task = new Task("Brand new");          // not visible
    }

    static void swap(Task a, Task b) {
        Task tmp = a;
        a = b;
        b = tmp;                               // swaps the copies, nothing else
    }

    public static void main(String[] args) {
        int count = 1;
        increment(count);
        System.out.println(count);

        List<String> tags = new ArrayList<>();
        addTag(tags);
        replaceTags(tags);
        System.out.println(tags);

        Task first = new Task("Write spec");
        Task second = new Task("Deploy");
        rename(first);
        swap(first, second);
        System.out.println(first.title + ", " + second.title);
    }
}`,
          highlight: [18, 22, 26, 27],
          output: `1
[urgent]
Renamed, Deploy`,
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'References are passed by value',
          text: 'Say it this way in an interview: "Java is always pass-by-value. For objects, the value passed is a copy of the reference. The method can mutate the object through it, but it can\'t make the caller\'s variable point to a different object." A true pass-by-reference language (C++ with `&`, C# with `ref`) could implement `swap`; Java can\'t.',
        },
        {
          type: 'p',
          text: 'The practical lesson: a method that mutates its arguments surprises its callers. Prefer returning a new value (`Task renamed = task.withTitle("...")`), especially with records, and copy collections you receive if you need to keep them. Marking a parameter `final` only stops the method from re-pointing it; it doesn\'t make the object immutable.',
        },
      ],
    },
    {
      id: 'recursion',
      title: 'Return and recursion',
      blocks: [
        {
          type: 'p',
          text: 'A method can call itself. Recursion fits naturally recursive data such as folder trees, comment threads or category hierarchies. Each call uses a frame on the thread\'s **stack**, and the JVM does **not** eliminate tail calls, so very deep recursion ends with a `StackOverflowError`. For deep or unbounded depth, use a loop with an explicit `Deque` as a stack.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Recursion.java',
          code: `import java.util.List;

public class Recursion {
    record Folder(String name, List<Folder> children) {}

    static int countFolders(Folder folder) {
        int count = 1;                            // this folder
        for (Folder child : folder.children()) {
            count += countFolders(child);         // plus each subtree
        }
        return count;
    }

    static long forever(long depth) {
        return forever(depth + 1) + 1;            // no base case
    }

    public static void main(String[] args) {
        var root = new Folder("projects", List.of(
                new Folder("taskflow", List.of(new Folder("specs", List.of()))),
                new Folder("archive", List.of())));
        System.out.println(countFolders(root));

        try {
            forever(0);
        } catch (StackOverflowError e) {
            System.out.println("StackOverflowError");
        }
    }
}`,
          output: `4
StackOverflowError`,
          caption: '`StackOverflowError` is an `Error`, not an `Exception`: catch it in a demo, never in application code.',
        },
      ],
    },
  ],
  takeaways: [
    'A method\'s signature is its name and parameter types; the return type is not part of it.',
    'Static methods belong to the class and have no `this`; Spring business logic lives in instance methods of beans.',
    'Java has no default or named parameters; overloads (delegating to one full version) or builders replace them.',
    'Overloads are chosen at compile time from static types: widening first, then boxing, then varargs. Watch `List<Integer>.remove(1)`.',
    'Java is always pass-by-value; for objects the value is a reference, so mutations are visible but reassignments are not.',
    'There is no tail-call elimination: deep recursion throws `StackOverflowError`.',
  ],
  interview: [
    {
      q: 'Is Java pass-by-value or pass-by-reference?',
      a: 'Always pass-by-value. For primitives the value is copied; for objects, the reference is copied, so both the caller and the method point to the same object. That is why a method can add to a list it receives and the caller sees the change, but assigning a new list to the parameter has no effect outside. A `swap(a, b)` method can\'t work in Java, which is the usual proof.',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'SwapProof.java',
        code: `public class SwapProof {
    static void swap(StringBuilder a, StringBuilder b) {
        StringBuilder tmp = a;
        a = b;
        b = tmp;
        a.append("!");        // mutates the object a now points to
    }

    public static void main(String[] args) {
        var x = new StringBuilder("x");
        var y = new StringBuilder("y");
        swap(x, y);
        System.out.println(x + " " + y);
    }
}`,
        output: 'x y!',
      },
    },
    {
      q: 'What is the difference between overloading and overriding?',
      a: 'Overloading means several methods in the same class with the same name and different parameter lists; the compiler chooses one at compile time from the static types of the arguments. Overriding means a subclass provides a new implementation of an inherited method with the same signature; the JVM chooses at run time from the actual class of the object, which is dynamic dispatch. Overloading is resolved early and ignores the run-time type, overriding is resolved late and depends on it.',
    },
    {
      q: 'Can you overload a method by changing only its return type?',
      a: 'No. The signature that must be unique within a class is the method name plus its parameter types; the return type is not part of it, so `int count()` and `long count()` conflict. The compiler needs to choose an overload from the call expression alone, and a call\'s return value can be ignored, so the return type can\'t drive the choice.',
    },
    {
      q: 'Why does `list.remove(1)` on a `List<Integer>` not remove the number 1?',
      a: 'Because `List` has both `remove(int index)` and `remove(Object o)`, and overload resolution first looks for a match without boxing. The `int` literal matches `remove(int)` exactly, so it removes the element at index 1. To remove by value you pass an `Integer`, for example `list.remove(Integer.valueOf(1))`.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizRename.java',
        code: `import java.util.ArrayList;
import java.util.List;

public class QuizRename {
    static void reset(List<String> items) {
        items.clear();
        items = new ArrayList<>(List.of("fresh"));
        items.add("more");
    }

    public static void main(String[] args) {
        List<String> items = new ArrayList<>(List.of("a", "b"));
        reset(items);
        System.out.println(items);
    }
}`,
        output: '[]',
      },
      options: ['`[a, b]`', '`[]`', '`[fresh, more]`', '`[fresh]`'],
      answer: 1,
      explain: '`clear()` empties the caller\'s list through the copied reference. Then the parameter is re-pointed to a new list, which the caller never sees. The "pass-by-reference" intuition would predict `[fresh, more]`.',
    },
    {
      q: 'Given `void log(long x)` and `void log(Integer x)`, which one does `log(5)` call?',
      options: ['`log(long)`', '`log(Integer)`', 'Neither: compile error', 'It depends on the JVM'],
      answer: 0,
      explain: 'Overload resolution tries widening (`int` to `long`) before boxing (`int` to `Integer`), so `log(long)` wins in the first phase. Boxing is only considered if no method matches without it.',
    },
    {
      q: 'Which of these is a valid varargs declaration?',
      options: [
        '`void tag(String... tags, String title)`',
        '`void tag(String title, String... tags)`',
        '`void tag(String... a, int... b)`',
        '`void tag(...String tags)`',
      ],
      answer: 1,
      explain: 'The varargs parameter must be the last one, and there can be only one. The syntax is `Type... name`; `...name` is the TypeScript form.',
    },
    {
      q: 'A static method `formatAll()` needs to call the instance method `format()` of the same class. What is required?',
      options: [
        'Nothing; it can call `format()` directly',
        'An instance of the class to call it on, such as `invoice.format()`',
        'Marking `format()` as `final`',
        'Calling `this.format()`',
      ],
      answer: 1,
      explain: 'A static method has no `this`, so it can only call an instance method on some object. `this.format()` doesn\'t compile in a static context.',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, §8.4 Method Declarations (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.4',
    },
    {
      title: 'Java Language Specification, §15.12 Method Invocation Expressions (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.12',
    },
    {
      title: 'Passing Information to a Method or a Constructor (The Java Tutorials)',
      url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/arguments.html',
    },
    { title: 'Defining Methods (The Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/methods.html' },
  ],
  related: ['java/classes-and-objects', 'java/static-and-final', 'java/inheritance-and-polymorphism', 'java/arrays', 'principles/builder'],
  glossary: [
    {
      term: 'Method signature',
      definition: 'A method\'s name together with its parameter types; it must be unique within a class and excludes the return type.',
    },
    {
      term: 'Overloading',
      definition: 'Declaring several methods with the same name and different parameter lists; the compiler picks one from the argument types.',
    },
    {
      term: 'Pass-by-value',
      definition: 'Calling convention where each argument\'s value is copied into the parameter; in Java, object arguments copy the reference.',
    },
    {
      term: 'Varargs',
      definition: 'A last parameter declared `Type...` that accepts zero or more arguments and is an array inside the method.',
    },
  ],
};

export default lesson;

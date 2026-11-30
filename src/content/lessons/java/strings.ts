import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'strings',
  title: 'Strings',
  summary: 'Immutable `String` objects, `==` versus `equals`, the string pool, building strings with `StringBuilder`, text blocks and formatting, the everyday methods and their traps, and Unicode.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Compare strings correctly and explain the string pool and interning',
    'Build strings efficiently with `StringBuilder`, `String.join` and `Collectors.joining`',
    'Write multi-line text with **text blocks** and format values with `formatted`',
    'Use the common `String` methods and avoid the `split`, `replaceAll` and `trim` traps',
    'Explain why `length()` counts UTF-16 code units, not characters',
  ],
  prerequisites: ['java/types-and-variables'],
  sections: [
    {
      id: 'immutable',
      title: 'Strings are immutable objects',
      blocks: [
        {
          type: 'p',
          text: 'A Java `String` is an object of class `java.lang.String`, not a primitive. Like JavaScript strings, it is **immutable**: every method that seems to change it, such as `toUpperCase`, `replace` or `strip`, returns a new string and leaves the original untouched. Literals use double quotes only; single quotes are for a `char` (`\'A\'`), and there are no backtick template literals.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Immutable.java',
          code: `import java.util.Locale;

public class Immutable {
    public static void main(String[] args) {
        String status = "in progress";
        status.toUpperCase(Locale.ROOT);           // result thrown away
        System.out.println(status);

        status = status.toUpperCase(Locale.ROOT);  // keep the new string
        System.out.println(status);

        String label = "Task " + 42 + ": " + true; // + converts anything to text
        System.out.println(label);
    }
}`,
          highlight: [6, 9],
          output: `in progress
IN PROGRESS
Task 42: true`,
        },
        {
          type: 'p',
          text: 'Immutability is why strings are safe to share between threads, to cache, and to use as `HashMap` keys (their hash code is computed once and remembered). It is also why the JVM can share one copy of identical literals, which leads to the most famous Java trap.',
        },
      ],
    },
    {
      id: 'equality',
      title: '== versus equals, and the string pool',
      blocks: [
        {
          type: 'p',
          text: 'For objects, `==` compares **references**: are these the same object? `equals` compares **contents**. With strings, `==` sometimes appears to work, because the JVM keeps a **string pool**: all string literals and compile-time constant expressions with the same value are the same object. Strings built at run time (concatenation of variables, `new String`, input from a request or a database) are new objects.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'StringEquality.java',
          code: `public class StringEquality {
    public static void main(String[] args) {
        String a = "Amal";
        String b = "Amal";               // same literal: same pooled object
        String c = new String("Amal");   // forced new object
        String first = "Am";
        String d = first + "al";         // computed at run time: new object
        String e = "Am" + "al";          // constant expression: folded and pooled

        System.out.println(a == b);
        System.out.println(a == c);
        System.out.println(a == d);
        System.out.println(a == e);
        System.out.println(a == d.intern());   // intern() returns the pooled copy
        System.out.println(a.equals(c) && a.equals(d));

        String role = null;                     // e.g. a missing request header
        System.out.println("ADMIN".equals(role)); // literal first: no NPE
        System.out.println("amal".equalsIgnoreCase(a));
    }
}`,
          highlight: [12, 15],
          output: `true
false
false
true
true
true
false
true`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Always compare strings with equals',
          text: 'Code like `if (status == "DONE")` passes a unit test that uses literals and fails when `status` comes from JSON or a database, because then it is a different object. Use `equals`, `"DONE".equals(status)` when `status` may be `null`, or `Objects.equals(a, b)` when both may be. A `switch` on a `String` uses `equals` for you.',
        },
        {
          type: 'p',
          text: '`intern()` puts a string in the pool (or returns the copy already there). You almost never call it yourself: the pool is managed by the JVM and lives on the heap since Java 7. Mention it in interviews to show you know *why* `==` sometimes works, not as something to use.',
        },
      ],
    },
    {
      id: 'building',
      title: 'Building strings: StringBuilder and join',
      blocks: [
        {
          type: 'p',
          text: 'Since strings are immutable, `result += piece` in a loop creates a new string on every iteration and copies everything so far: quadratic time for long outputs. `StringBuilder` is a mutable buffer made for this. Outside loops, plain `+` is fine and readable; the compiler optimises a single concatenation expression.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Building.java',
          code: `import java.util.List;
import java.util.stream.Collectors;

public class Building {
    public static void main(String[] args) {
        List<String> titles = List.of("Write spec", "Review PR", "Deploy");

        var sb = new StringBuilder();
        for (int i = 0; i < titles.size(); i++) {
            if (i > 0) {
                sb.append(", ");
            }
            sb.append(i + 1).append(". ").append(titles.get(i)); // append returns the builder
        }
        System.out.println(sb);
        System.out.println(sb.length());

        System.out.println(String.join(" | ", titles));
        System.out.println(titles.stream()
                .map(String::toUpperCase)
                .collect(Collectors.joining(", ", "[", "]")));
        System.out.println(new StringBuilder("Rabat").reverse());
    }
}`,
          output: `1. Write spec, 2. Review PR, 3. Deploy
38
Write spec | Review PR | Deploy
[WRITE SPEC, REVIEW PR, DEPLOY]
tabaR`,
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'StringBuilder or StringBuffer?',
          text: '`StringBuffer` is the original, synchronised version from Java 1.0. `StringBuilder` (Java 5) has the same API without locking and is what you use; a builder is almost always a local variable owned by one thread. If an interviewer asks the difference, that is the whole answer.',
        },
      ],
    },
    {
      id: 'text-blocks',
      title: 'Text blocks and formatting',
      blocks: [
        {
          type: 'p',
          text: 'Java has no string interpolation. A **text block** (Java 15) is a multi-line literal between `"""` delimiters; the compiler removes the common indentation, so you can indent it with your code. To insert values, call `formatted(...)` (or `String.format`) with `printf`-style placeholders.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `const email = \`Hello \${name},

You have \${count} open tasks.
Total due: \${total.toFixed(2)} MAD
\`;`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Reminder.java',
            code: `public class Reminder {
    public static void main(String[] args) {
        String name = "Sara";
        int count = 3;
        double total = 1499.5;

        String email = """
                Hello %s,

                You have %d open tasks.
                Total due: %,.2f MAD
                """.formatted(name, count, total);
        System.out.print(email);

        String json = """
            {"title": "Deploy", "done": false}""";
        System.out.println(json);
    }
}`,
            output: `Hello Sara,

You have 3 open tasks.
Total due: 1,499.50 MAD
{"title": "Deploy", "done": false}`,
          },
          note: 'The closing `"""` on its own line adds a final newline; placed right after the text, it doesn\'t. Quotes inside a text block need no escaping, which makes them good for JSON, SQL and HTML in tests.',
        },
        {
          type: 'table',
          head: ['Placeholder', 'Meaning', 'Example → result'],
          rows: [
            ['`%s`', 'any value, via `toString`', '`"%s".formatted(task)`'],
            ['`%d`', 'integer', '`"%d".formatted(42)` → `42`'],
            ['`%.2f`', 'decimal with 2 digits', '`"%.2f".formatted(2.5)` → `2.50`'],
            ['`%,d`', 'with grouping separators', '`"%,d".formatted(1500000)` → `1,500,000`'],
            ['`%-10s` / `%5d`', 'left-align / right-align in a width', '`"%-6s|".formatted("Amal")` → `Amal  |`'],
            ['`%n`', 'platform line separator', ''],
          ],
          caption: 'Formatting uses the default locale (separators and decimal point); pass a `Locale` to `String.format(Locale.ROOT, ...)` for machine-readable output.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'String templates',
          text: 'Java 21 and 22 had **string templates** (`STR."Hello \\{name}"`) as a preview feature. They were withdrawn in Java 23 for a redesign, so don\'t rely on them; `formatted` and `+` are the standard tools.',
        },
      ],
    },
    {
      id: 'methods',
      title: 'Everyday methods and their traps',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'StringMethods.java',
          code: `import java.util.Arrays;

public class StringMethods {
    public static void main(String[] args) {
        String raw = "  TaskFlow: review pull request  ";
        String t = raw.strip();

        System.out.println(t.length());
        System.out.println(t.charAt(0));
        System.out.println(t.substring(0, 8));     // end index is exclusive
        System.out.println(t.substring(10));
        System.out.println(t.indexOf("pull"));      // -1 when absent
        System.out.println(t.contains("review") + " " + t.startsWith("Task"));
        System.out.println(t.replace("pull request", "PR"));

        System.out.println("a.b.c".split(".").length);   // split takes a REGEX
        System.out.println("a.b.c".split("\\\\.").length);
        System.out.println(Arrays.toString("x,y,,".split(",")));  // trailing empties dropped
        System.out.println("v1.2.3".replaceAll("[^0-9]", ""));    // replaceAll: regex too

        System.out.println("   ".isEmpty() + " " + "   ".isBlank());
        System.out.println("=".repeat(12));
    }
}`,
          output: `29
T
TaskFlow
review pull request
17
true true
TaskFlow: review PR
0
3
[x, y]
123
false true
============`,
          caption: '`"a.b.c".split(".")` is 0 elements: `.` is a regex matching every character, so every piece is empty and trailing empty strings are removed.',
        },
        {
          type: 'table',
          head: ['Method', 'What to know'],
          rows: [
            ['`length()`, `charAt(i)`', 'A method, not a property: `s.length()`, while arrays use `arr.length`.'],
            ['`substring(begin, end)`', '`end` is exclusive, like `slice` in JS. Out-of-range indexes throw `StringIndexOutOfBoundsException`.'],
            ['`replace(a, b)`', 'Replaces **all** occurrences, literally (no regex). Unlike JS `replace`, which replaces the first one.'],
            ['`replaceAll`, `replaceFirst`, `split`, `matches`', 'Take a **regular expression**. Escape `.`, `|`, `$` and friends.'],
            ['`strip()` vs `trim()`', '`strip` (Java 11) removes Unicode whitespace; `trim` only removes characters up to `\\u0020`. Prefer `strip`.'],
            ['`isEmpty()` vs `isBlank()`', '`isEmpty`: length is 0. `isBlank` (Java 11): empty or only whitespace. Use `isBlank` for user input.'],
            ['`lines()`, `repeat(n)`, `chars()`', '`lines` streams the lines; `repeat` duplicates; `chars` returns an `IntStream` of UTF-16 code units.'],
            ['`compareTo`', 'Lexicographic order by UTF-16 value (`"Z"` sorts before `"a"`). For human sorting use a `Collator`.'],
          ],
        },
      ],
    },
    {
      id: 'unicode',
      title: 'Characters, code points and Unicode',
      blocks: [
        {
          type: 'p',
          text: 'Like JavaScript, Java strings are sequences of **UTF-16 code units**. A `char` is one code unit, and `length()` counts code units. Characters outside the Basic Multilingual Plane, such as many emoji or the musical G clef U+1D11E, take two code units (a *surrogate pair*). An accented letter may also be one code point (`é`) or two (`e` plus a combining accent), and those two strings are not `equals` until you normalise them.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Unicode.java',
          code: `import java.text.Normalizer;
import java.util.Locale;

public class Unicode {
    public static void main(String[] args) {
        String clef = "\\uD834\\uDD1E";                  // one symbol, U+1D11E
        System.out.println(clef.length());
        System.out.println(clef.codePointCount(0, clef.length()));

        String composed = "caf\\u00e9";                   // é as one code point
        String decomposed = "cafe\\u0301";                // e + combining accent
        System.out.println(composed.length() + " " + decomposed.length());
        System.out.println(composed.equals(decomposed));
        System.out.println(composed.equals(Normalizer.normalize(decomposed, Normalizer.Form.NFC)));

        System.out.println("Hello".chars().filter(ch -> ch == 'l').count());
        System.out.println("title".toUpperCase(Locale.forLanguageTag("tr")).equals("TITLE"));
        System.out.println("title".toUpperCase(Locale.ROOT).equals("TITLE"));
    }
}`,
          output: `2
1
4 5
false
true
2
false
true`,
          caption: 'In Turkish, uppercase `i` is `İ` (with a dot), so locale-sensitive case conversion breaks comparisons. Use `Locale.ROOT` for identifiers, keys and protocol values.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Use `codePoints()` instead of `chars()` when you process user text character by character, and `toLowerCase(Locale.ROOT)` for anything that isn\'t displayed to a person. Internally, since Java 9, the JVM stores strings that contain only Latin-1 characters with one byte per character (*compact strings*), which halves the memory of most strings; it doesn\'t change the API.',
        },
      ],
    },
  ],
  takeaways: [
    'Strings are immutable objects: methods return new strings, so keep the result.',
    '`==` compares references; compare text with `equals`, `"literal".equals(x)` or `Objects.equals`. The string pool is why `==` sometimes seems to work.',
    'Use `StringBuilder` to build strings in loops, and `String.join` or `Collectors.joining` for lists.',
    'Text blocks (`"""`) handle multi-line text; `formatted` fills in values. There is no interpolation.',
    '`split`, `replaceAll` and `matches` take regexes; `replace` replaces every literal occurrence.',
    '`length()` counts UTF-16 code units; use code points and `Locale.ROOT` where it matters.',
  ],
  interview: [
    {
      q: 'What is the difference between `==` and `equals` for strings?',
      a: '`==` checks whether two references point to the same object; `equals` compares the character sequences. String literals and compile-time constants are interned in the string pool, so two identical literals are the same object and `==` returns true, which hides the bug in tests. Strings created at run time, from concatenation of variables, input or the database, are distinct objects, so `==` fails. I always use `equals`, putting the literal first or using `Objects.equals` when a value may be `null`.',
    },
    {
      q: 'Why is `String` immutable in Java?',
      a: 'Immutability makes strings safe to share: the pool can hand the same instance to every user of a literal, strings can be passed between threads without synchronisation, and their hash code can be cached, which makes them fast and reliable `HashMap` keys. It is also a security property, because a string checked for a file path or a class name can\'t be changed after the check. The cost is that repeated modification allocates new strings, which is what `StringBuilder` is for.',
    },
    {
      q: 'When do you use `StringBuilder` instead of `+`?',
      a: 'When I build a string across many steps, typically in a loop, because each `+=` creates a new string and copies the old content, which is quadratic. For a single expression like `"Task " + id + " done"` I use `+`: the compiler generates efficient code for it, and it is more readable. `StringBuffer` is the legacy synchronised variant and isn\'t needed for local builders.',
    },
    {
      q: 'What does `"1.2.3".split(".")` return, and why?',
      a: 'An empty array. `split` takes a regular expression, and `.` matches any character, so every character is a separator and all the pieces between them are empty strings; `split` then drops trailing empty strings, leaving nothing. The fix is to escape it, `split("\\\\.")`, or use `Pattern.quote(".")`.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizPool.java',
        code: `public class QuizPool {
    public static void main(String[] args) {
        String prefix = "INV-";
        String id = prefix + "001";
        System.out.println(id == "INV-001");
        System.out.println(id.equals("INV-001"));
    }
}`,
        output: `false
true`,
      },
      options: ['`true` then `true`', '`false` then `true`', '`true` then `false`', '`false` then `false`'],
      answer: 1,
      explain: '`prefix` is not a constant (it isn\'t `final`), so `prefix + "001"` is computed at run time and creates a new object, distinct from the pooled literal. `equals` compares contents, so it is `true`.',
    },
    {
      q: 'What is the value of `s` after `String s = "draft"; s.toUpperCase();`?',
      options: ['`"DRAFT"`', '`"draft"`', '`null`', 'Compile error'],
      answer: 1,
      explain: 'Strings are immutable. `toUpperCase` returns a new string, which is discarded here. You need `s = s.toUpperCase();`.',
    },
    {
      q: 'Which method replaces **every** occurrence of a literal substring, without regex?',
      options: ['`replaceFirst`', '`replaceAll`', '`replace`', '`split` then `join`'],
      answer: 2,
      explain: '`replace(CharSequence, CharSequence)` replaces all occurrences literally. `replaceAll` also replaces all, but its first argument is a regex, so `replaceAll(".", "-")` replaces every character.',
    },
    {
      q: 'Which check rejects a title made only of spaces?',
      options: ['`title.isEmpty()`', '`title.length() == 0`', '`title.isBlank()`', '`title == ""`'],
      answer: 2,
      explain: '`isBlank` is true for empty strings and strings of whitespace. `isEmpty` and `length() == 0` only catch the empty string, and `==` compares references.',
    },
  ],
  sources: [
    { title: 'String (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html' },
    { title: 'StringBuilder (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/StringBuilder.html' },
    { title: 'Programmer\'s Guide to Text Blocks (Java SE 21)', url: 'https://docs.oracle.com/en/java/javase/21/text-blocks/index.html' },
    {
      title: 'Java Language Specification, §3.10.5 String Literals (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-3.html#jls-3.10.5',
    },
    { title: 'JEP 254: Compact Strings', url: 'https://openjdk.org/jeps/254' },
  ],
  related: ['java/types-and-variables', 'java/equals-hashcode-tostring', 'java/immutability', 'java/streams'],
  glossary: [
    {
      term: 'String pool',
      definition: 'The JVM\'s table of shared `String` instances: every string literal and constant expression with the same value is the same object.',
    },
    {
      term: 'Text block',
      definition: 'A multi-line string literal between `"""` delimiters, with incidental indentation removed (Java 15).',
    },
    {
      term: 'Code point',
      definition: 'A Unicode character number; characters above U+FFFF take two UTF-16 `char` values in a Java string.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'control-flow',
  title: 'Control flow and switch expressions',
  summary: '`if` without truthiness, the four loops, labelled `break`, the old fall-through `switch` statement, and modern **switch expressions** with arrow labels, `yield`, `case null` and exhaustiveness.',
  level: 'core',
  minutes: 11,
  objectives: [
    'Write conditions without relying on JavaScript truthiness',
    'Choose between `for`, enhanced `for`, `while` and `do`, and leave nested loops with a labelled `break`',
    'Explain fall-through in the classic `switch` statement and why arrow labels avoid it',
    'Use **switch expressions** with multiple labels, `yield`, `case null` and exhaustive enums',
  ],
  prerequisites: ['java/types-and-variables', 'java/strings'],
  sections: [
    {
      id: 'if-and-ternary',
      title: 'if, else and the ternary: booleans only',
      blocks: [
        {
          type: 'p',
          text: '`if`, `else if`, `else` and the ternary `cond ? a : b` look exactly like TypeScript. The difference is the condition: it must be a `boolean`. Java has **no truthiness**. `0`, an empty string, an empty list and `null` are not "falsy"; using them as a condition is a compile error. You always write the comparison you mean.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `if (tasks.length) { /* ... */ }
if (user) { /* ... */ }
if (!title) { /* empty, null or undefined */ }

const label = count ? \`\${count} open\` : 'none';`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Conditions.java',
            code: `import java.util.List;

public class Conditions {
    public static void main(String[] args) {
        List<String> tasks = List.of("Write spec");
        String user = null;
        String title = "  ";
        int count = tasks.size();

        if (!tasks.isEmpty()) {
            System.out.println("has tasks");
        }
        if (user != null) {
            System.out.println("logged in");
        } else if (title == null || title.isBlank()) {
            System.out.println("anonymous, no title");
        } else {
            System.out.println("anonymous");
        }

        String label = count > 0 ? count + " open" : "none";
        System.out.println(label);
    }
}`,
            output: `has tasks
anonymous, no title
1 open`,
          },
          note: '`if (tasks.size())` gives "incompatible types: int cannot be converted to boolean". `||` and `&&` short-circuit, so `title == null || title.isBlank()` never calls a method on `null`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Assignment in a condition',
          text: 'Because conditions must be `boolean`, the C classic `if (x = 5)` doesn\'t compile in Java. But `if (done = true)` with a `boolean` variable *does*: it assigns and is always true. Compare booleans by using them directly: `if (done)`, `if (!done)`.',
        },
      ],
    },
    {
      id: 'loops',
      title: 'Four loops',
      blocks: [
        {
          type: 'list',
          items: [
            '**`for (init; condition; update)`**: when you need the index, or a step other than one.',
            '**Enhanced `for`**: `for (String t : tasks)`, the equivalent of `for...of`. Works on arrays and on anything `Iterable` (every collection). There is no `for...in` over object keys; iterate `map.entrySet()` instead.',
            '**`while (condition)`**: when you don\'t know the number of iterations in advance.',
            '**`do { } while (condition);`**: like `while`, but the body runs at least once. Handy for retries and "read until".',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Loops.java',
          code: `import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class Loops {
    public static void main(String[] args) {
        List<String> tasks = List.of("Write spec", "Review PR", "Deploy");

        for (int i = 0; i < tasks.size(); i++) {
            System.out.println((i + 1) + ". " + tasks.get(i));
        }

        for (String task : tasks) {
            if (task.startsWith("Review")) {
                continue;                       // skip this one
            }
            System.out.println("todo: " + task);
        }

        Map<String, Integer> hoursByPerson = new TreeMap<>(Map.of("Sara", 6, "Amal", 4));
        for (var entry : hoursByPerson.entrySet()) {
            System.out.println(entry.getKey() + "=" + entry.getValue());
        }

        int attempt = 0;
        boolean sent;
        do {
            attempt++;
            sent = attempt == 3;                // pretend the third attempt works
            System.out.println("attempt " + attempt + (sent ? " ok" : " failed"));
        } while (!sent);
    }
}`,
          output: `1. Write spec
2. Review PR
3. Deploy
todo: Write spec
todo: Deploy
Amal=4
Sara=6
attempt 1 failed
attempt 2 failed
attempt 3 ok`,
          caption: 'A `TreeMap` iterates in key order; a `HashMap` would give an unspecified order.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Removing while iterating',
          text: 'Removing elements from a list inside an enhanced `for` over that same list throws `ConcurrentModificationException` on the next iteration (it is not about threads: the iterator detects that the list changed under it). Use `tasks.removeIf(t -> t.isDone())`, an explicit `Iterator` with `iterator.remove()`, or build a new filtered list with a stream.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RemoveWhileLooping.java',
          code: `import java.util.ArrayList;
import java.util.ConcurrentModificationException;
import java.util.List;

public class RemoveWhileLooping {
    public static void main(String[] args) {
        var tasks = new ArrayList<>(List.of("DONE: spec", "Review PR", "DONE: deploy"));
        try {
            for (String task : tasks) {
                if (task.startsWith("DONE")) {
                    tasks.remove(task);
                }
            }
        } catch (ConcurrentModificationException e) {
            System.out.println("ConcurrentModificationException");
        }

        var safe = new ArrayList<>(List.of("DONE: spec", "Review PR", "DONE: deploy"));
        safe.removeIf(task -> task.startsWith("DONE"));
        System.out.println(safe);
    }
}`,
          output: `ConcurrentModificationException
[Review PR]`,
        },
      ],
    },
    {
      id: 'labelled-break',
      title: 'break, continue and labels',
      blocks: [
        {
          type: 'p',
          text: '`break` leaves the innermost loop (or `switch`); `continue` skips to its next iteration. To leave an **outer** loop from inside a nested one, put a **label** before the outer loop and write `break label;`. JavaScript has the same feature, but almost nobody uses it there; in Java interview code it shows up in grid and matrix searches.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'FindLate.java',
          code: `import java.util.List;

public class FindLate {
    public static void main(String[] args) {
        List<List<String>> boards = List.of(
                List.of("ok", "ok"),
                List.of("ok", "LATE", "LATE"),
                List.of("LATE"));

        int board = -1;
        int task = -1;
        search:
        for (int b = 0; b < boards.size(); b++) {
            for (int t = 0; t < boards.get(b).size(); t++) {
                if (boards.get(b).get(t).equals("LATE")) {
                    board = b;
                    task = t;
                    break search;          // leaves both loops
                }
            }
        }
        System.out.println("first late task: board " + board + ", task " + task);
    }
}`,
          highlight: [12, 18],
          output: 'first late task: board 1, task 1',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'A labelled `break` is often a sign that the loop wants to be its own method: extract it and `return` the result as soon as you find it. Labels are legal and clear in small searches; in business code, prefer the method.',
        },
      ],
    },
    {
      id: 'switch-statement',
      title: 'The classic switch statement',
      blocks: [
        {
          type: 'p',
          text: 'The original `switch` comes from C. It works on `int`-like types, `char`, `String` (since Java 7, compared with `equals`) and enums. Each `case X:` label is just an entry point: once a label matches, execution **falls through** every following statement until a `break`. Forgetting a `break` is a classic bug, and a classic interview question.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'FallThrough.java',
          code: `public class FallThrough {
    static void channelsFor(String plan) {
        switch (plan) {
            case "FREE":
                System.out.println("  email");
                // no break: falls through to the next case
            case "PRO":
                System.out.println("  email + sms");
                break;
            case "ENTERPRISE":
                System.out.println("  email + sms + phone");
                break;
            default:
                System.out.println("  none");
        }
    }

    public static void main(String[] args) {
        System.out.println("FREE:");
        channelsFor("FREE");
        System.out.println("TRIAL:");
        channelsFor("TRIAL");
    }
}`,
          highlight: [6],
          output: `FREE:
  email
  email + sms
TRIAL:
  none`,
        },
        {
          type: 'p',
          text: 'Two more things about the old form: all cases share one scope (a variable declared in one case is visible, though unassigned, in the next), and a `null` selector throws `NullPointerException` before any case is tested. Java 14 made a better form standard, and on Java 21 it is what you should write.',
        },
      ],
    },
    {
      id: 'switch-expressions',
      title: 'Switch expressions',
      blocks: [
        {
          type: 'p',
          text: 'A **switch expression** produces a value, so you can assign it, return it or pass it. It uses **arrow labels** `case X ->`: no fall-through, no `break`, and each case has its own scope. Several constants can share a case (`case HIGH, CRITICAL ->`). When a case needs several statements, use a block and `yield` the value.',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

function slaHours(p: Priority): number {
  switch (p) {
    case 'LOW': return 72;
    case 'MEDIUM': return 24;
    case 'HIGH':
    case 'CRITICAL': return 4;
  }
}`,
          },
          right: {
            label: 'Java 21',
            lang: 'java',
            verify: 'run',
            file: 'Sla.java',
            code: `public class Sla {
    enum Priority { LOW, MEDIUM, HIGH, CRITICAL }

    static int slaHours(Priority p) {
        return switch (p) {
            case LOW -> 72;
            case MEDIUM -> 24;
            case HIGH, CRITICAL -> 4;
        };                                // no default: all constants covered
    }

    static String escalation(Priority p) {
        return switch (p) {
            case CRITICAL -> {
                String who = "on-call engineer";
                yield "page the " + who;   // yield gives the block's value
            }
            case HIGH -> "notify the team lead";
            default -> "add to the queue";
        };
    }

    public static void main(String[] args) {
        for (Priority p : Priority.values()) {
            System.out.println(p + ": " + slaHours(p) + "h, " + escalation(p));
        }
    }
}`,
            highlight: [5, 8, 9, 16],
            output: `LOW: 72h, add to the queue
MEDIUM: 24h, add to the queue
HIGH: 4h, notify the team lead
CRITICAL: 4h, page the on-call engineer`,
          },
          note: 'A switch expression must be **exhaustive**: every possible value must be handled. For an enum, covering every constant is enough; remove `case LOW` and `slaHours` no longer compiles. Like TypeScript\'s exhaustiveness checking, but enforced by the compiler without a `never` trick.',
        },
        {
          type: 'list',
          items: [
            '`yield` returns a value from a block inside a switch expression; `return` there would try to return from the enclosing method and doesn\'t compile.',
            'Arrow labels also work in a switch **statement**: `switch (p) { case LOW -> log(); case HIGH -> page(); }` has no fall-through either. Use them everywhere.',
            'If someone adds an enum constant and the switch is not recompiled, an exhaustive switch without `default` throws `MatchException` at run time (Java 21), instead of silently doing nothing.',
            'With a `default`, the compiler can no longer tell you about new enum constants. Leave `default` out of enum switches when every case deserves a decision.',
          ],
        },
      ],
    },
    {
      id: 'null-and-patterns',
      title: 'case null and pattern labels',
      blocks: [
        {
          type: 'p',
          text: 'Java 21 finalised **pattern matching for switch**. A `switch` can test the *type* of its selector, bind a variable, add a `when` guard, and handle `null` explicitly with `case null` instead of throwing. Cases are tried top to bottom, and the compiler rejects a case that an earlier one makes unreachable (a *dominated* label).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Patterns.java',
          code: `public class Patterns {
    static String status(String code) {
        return switch (code) {
            case null -> "unknown";
            case "OPEN", "IN_PROGRESS" -> "active";
            case "DONE" -> "closed";
            default -> "other: " + code;
        };
    }

    static String describe(Object value) {
        return switch (value) {
            case Integer i when i > 1_000 -> "large amount " + i;
            case Integer i -> "amount " + i;
            case String s -> "text of length " + s.length();
            case null -> "nothing";
            default -> "a " + value.getClass().getSimpleName();
        };
    }

    public static void main(String[] args) {
        System.out.println(status("IN_PROGRESS"));
        System.out.println(status(null));
        System.out.println(status("ARCHIVED"));
        System.out.println(describe(5_000));
        System.out.println(describe(12));
        System.out.println(describe("Deploy"));
        System.out.println(describe(null));
        System.out.println(describe(2.5));
    }
}`,
          highlight: [4, 13, 14],
          output: `active
unknown
other: ARCHIVED
large amount 5000
amount 12
text of length 6
nothing
a Double`,
          caption: 'Swap the two `Integer` cases and it doesn\'t compile: `case Integer i` would dominate the guarded one.',
        },
        {
          type: 'p',
          text: 'Type patterns become really useful with sealed interfaces and records, where the compiler knows every subtype and checks exhaustiveness the same way it does for enums. That is the subject of [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
        {
          type: 'table',
          head: ['Need', 'Use'],
          rows: [
            ['Two or three branches on a condition', '`if` / `else if` / `else`'],
            ['Pick a value from two options', 'ternary `?:`'],
            ['Map an enum, string or type to a value', 'switch **expression** with arrow labels'],
            ['Run different statements per case', 'switch **statement** with arrow labels'],
            ['Old code with `case X:` and `break`', 'Leave it, or convert it to arrows when you touch it'],
          ],
        },
      ],
    },
  ],
  takeaways: [
    'Conditions must be `boolean`: no truthiness, so compare explicitly (`!list.isEmpty()`, `x != null`).',
    'Enhanced `for` iterates arrays and collections; don\'t remove from a list while iterating it, use `removeIf`.',
    'A labelled `break` leaves an outer loop; extracting a method with `return` is often cleaner.',
    'Classic `case X:` labels fall through until `break`; arrow labels `case X ->` never do.',
    'Switch expressions return a value, must be exhaustive, use `yield` in blocks, and on Java 21 handle `case null` and type patterns.',
  ],
  interview: [
    {
      q: 'What is the difference between a switch statement and a switch expression?',
      a: 'A switch statement executes code and produces no value; with classic `case X:` labels it falls through to the next case unless you `break`. A switch expression evaluates to a value, so it can be assigned or returned, and it must be exhaustive: every possible selector value must be covered, either by listing all enum constants or with `default`. With arrow labels there is no fall-through and each case has its own scope, and a block case returns its value with `yield`.',
    },
    {
      q: 'What happens when you switch on a `null` string?',
      a: 'With a classic switch, or any switch without a `case null`, it throws `NullPointerException` before any case is tested, because the selector is dereferenced to compute the match. Since Java 21 you can add `case null` (or `case null, default`) to handle it explicitly. Without that, I check for `null` before the switch.',
    },
    {
      q: 'Why might you leave out `default` in a switch expression over an enum?',
      a: 'Because then the compiler checks exhaustiveness for you: if someone adds a constant to the enum, every switch that doesn\'t handle it stops compiling, and you are forced to decide what the new value means. A `default` would silently absorb the new constant. If the enum changes in a separately compiled library, Java 21 throws a `MatchException` at run time rather than doing nothing.',
    },
    {
      q: 'How do you break out of two nested loops?',
      a: 'With a labelled break: put a label such as `search:` before the outer loop and write `break search;` inside the inner one. `break` alone only exits the innermost loop. In production code I often prefer to extract the nested loops into a method and `return` as soon as the result is found, which reads better and is easier to test.',
    },
  ],
  quiz: [
    {
      q: 'What does `if (tasks.size()) { ... }` do in Java?',
      options: [
        'Runs the block when the list is not empty',
        'Runs the block when the list is empty',
        'Doesn\'t compile: an `int` is not a `boolean`',
        'Throws at run time if the list is empty',
      ],
      answer: 2,
      explain: 'Java has no truthiness; a condition must be a `boolean`. The TypeScript habit `if (arr.length)` has to become `if (!tasks.isEmpty())`.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizSwitch.java',
        code: `public class QuizSwitch {
    public static void main(String[] args) {
        int level = 1;
        switch (level) {
            case 1:
                System.out.print("A");
            case 2:
                System.out.print("B");
                break;
            case 3:
                System.out.print("C");
        }
        System.out.println();
    }
}`,
        output: 'AB',
      },
      options: ['`A`', '`AB`', '`ABC`', '`B`'],
      answer: 1,
      explain: 'Case `1` matches and, with no `break`, execution falls through into case `2`, which prints `B` and then breaks. It never reaches `C`.',
    },
    {
      q: 'Inside a block of a switch **expression**, how do you produce the case\'s value?',
      options: ['`return value;`', '`break value;`', '`yield value;`', 'The last expression of the block is the value'],
      answer: 2,
      explain: '`yield` gives a value to the enclosing switch expression. `return` would try to leave the whole method and isn\'t allowed there; Java blocks have no implicit last-expression value.',
    },
    {
      q: 'A switch expression over `enum Status { OPEN, DONE }` has `case OPEN -> ...` only. What happens?',
      options: [
        'It compiles; `DONE` returns `null`',
        'It compiles; `DONE` throws at run time',
        'It doesn\'t compile: the switch expression is not exhaustive',
        'It compiles with a warning',
      ],
      answer: 2,
      explain: 'A switch expression must cover every value. Add `case DONE` or a `default`. A switch **statement** with old-style labels would compile and simply do nothing for `DONE`.',
    },
  ],
  sources: [
    {
      title: 'Switch Expressions and Statements (Java SE 21 guide)',
      url: 'https://docs.oracle.com/en/java/javase/21/language/switch-expressions-and-statements.html',
    },
    { title: 'JEP 361: Switch Expressions (Java 14)', url: 'https://openjdk.org/jeps/361' },
    { title: 'JEP 441: Pattern Matching for switch (Java 21)', url: 'https://openjdk.org/jeps/441' },
    {
      title: 'Java Language Specification, Chapter 14: Blocks, Statements, and Patterns (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html',
    },
    {
      title: 'Java Language Specification, §15.28 switch Expressions (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.28',
    },
  ],
  related: ['java/enums', 'java/sealed-and-pattern-matching', 'java/collections', 'java/methods'],
  glossary: [
    {
      term: 'Switch expression',
      definition: 'A `switch` that evaluates to a value, with arrow labels, no fall-through and a compiler check that all cases are covered.',
    },
    {
      term: 'Fall-through',
      definition: 'In a classic `switch` statement, execution continuing into the next `case` because no `break` ended the current one.',
    },
    {
      term: 'yield',
      definition: 'The statement that gives the value of a block inside a switch expression.',
    },
  ],
};

export default lesson;

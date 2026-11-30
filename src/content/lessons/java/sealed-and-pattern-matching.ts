import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'sealed-and-pattern-matching',
  title: 'Sealed types and pattern matching',
  summary: 'Closed hierarchies with `sealed` and `permits`, pattern matching for `instanceof` and `switch`, record deconstruction, guards and compiler-checked exhaustiveness: Java 21\'s answer to TypeScript\'s discriminated unions.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Declare a sealed interface or class with `permits`, and choose `final`, `sealed` or `non-sealed` for each subtype',
    'Use pattern matching for `instanceof`, including flow scoping',
    'Write `switch` expressions with type patterns, record deconstruction patterns, `when` guards and `case null`',
    'Rely on exhaustiveness without `default`, and know what happens when the hierarchy changes',
    'Model results and events the way you would with a TypeScript discriminated union, and know which Java release delivered each feature',
  ],
  prerequisites: ['java/records', 'java/control-flow', 'java/abstract-classes-and-interfaces'],
  sections: [
    {
      id: 'discriminated-unions',
      title: 'From discriminated unions to sealed types',
      blocks: [
        {
          type: 'p',
          text: 'In TypeScript you model "a payment result is one of these three shapes" with a **discriminated union**: a union of object types that share a `kind` field, narrowed by a `switch`, with a `never` check to catch a forgotten case. Java has no union types, but since Java 21 it has every piece needed for the same design: **records** for the shapes, a **sealed interface** to say "these and no others", and **pattern matching** in `switch` to take them apart, with exhaustiveness checked by the compiler.',
        },
        {
          type: 'compare',
          title: 'A payment result, in both languages',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type PaymentResult =
  | { kind: 'approved'; transactionId: string; amountCents: number }
  | { kind: 'declined'; reason: string }
  | { kind: 'pending'; retryAfterSeconds: number };

function assertNever(x: never): never {
  throw new Error('Unexpected: ' + JSON.stringify(x));
}

function describe(result: PaymentResult): string {
  switch (result.kind) {
    case 'approved':
      return \`approved \${result.transactionId} (\${result.amountCents})\`;
    case 'declined':
      return \`declined: \${result.reason}\`;
    case 'pending':
      return \`retry in \${result.retryAfterSeconds}s\`;
    default:
      return assertNever(result); // compile error if a kind is missing
  }
}`,
          },
          right: {
            label: 'Java 21',
            lang: 'java',
            verify: 'run',
            file: 'Payments.java',
            code: `import java.util.List;

public class Payments {
    sealed interface PaymentResult permits Approved, Declined, Pending {}

    record Approved(String transactionId, long amountCents) implements PaymentResult {}

    record Declined(String reason) implements PaymentResult {}

    record Pending(int retryAfterSeconds) implements PaymentResult {}

    static String describe(PaymentResult result) {
        return switch (result) {                 // no default: checked exhaustive
            case Approved(var id, var cents) -> "approved " + id + " (" + cents + ")";
            case Declined(var reason) -> "declined: " + reason;
            case Pending(var seconds) -> "retry in " + seconds + "s";
        };
    }

    public static void main(String[] args) {
        List<PaymentResult> results = List.of(
                new Approved("tx-81", 25_000),
                new Declined("insufficient funds"),
                new Pending(30));
        results.forEach(r -> System.out.println(describe(r)));
    }
}`,
            output: `approved tx-81 (25000)
declined: insufficient funds
retry in 30s`,
          },
          note: 'The `kind` tag becomes the type itself: there is no string to misspell. The `assertNever` trick becomes a compiler rule. And each case gets its fields already extracted, by **record deconstruction**.',
        },
        {
          type: 'p',
          text: 'The rest of this lesson takes the right-hand side apart: sealing, the patterns, and the exhaustiveness rules.',
        },
      ],
    },
    {
      id: 'sealed',
      title: 'sealed, permits, final and non-sealed',
      blocks: [
        {
          type: 'p',
          text: 'A **sealed** class or interface lists the only types allowed to extend or implement it, in a `permits` clause. Any other class that tries is a compile error. Each permitted subtype must say how it continues the hierarchy, with exactly one of three modifiers:',
        },
        {
          type: 'table',
          head: ['Modifier on the subtype', 'Meaning', 'Typical use'],
          rows: [
            ['`final`', 'no further subtypes', 'leaf types; records and enums are implicitly final'],
            ['`sealed`', 'its own closed list, with its own `permits`', 'a sub-family: `Card` permits `Visa` and `Mastercard`'],
            ['`non-sealed`', 'open again: anyone can extend it', 'an extension point, at the cost of exhaustiveness for that branch'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Sealed.java',
          code: `public class Sealed {
    sealed interface PaymentMethod permits Card, BankTransfer, Wallet {}

    sealed interface Card extends PaymentMethod permits Visa, Mastercard {}

    record Visa(String last4) implements Card {}          // records are final

    record Mastercard(String last4) implements Card {}

    record BankTransfer(String iban) implements PaymentMethod {}

    non-sealed interface Wallet extends PaymentMethod {}  // open for extension

    record CmiWallet(String phone) implements Wallet {}   // allowed: Wallet is non-sealed

    static String label(PaymentMethod method) {
        return switch (method) {
            case Visa v -> "Visa ending " + v.last4();
            case Mastercard m -> "Mastercard ending " + m.last4();
            case BankTransfer t -> "transfer from " + t.iban();
            case Wallet w -> "wallet " + w.getClass().getSimpleName();
        };
    }

    public static void main(String[] args) {
        System.out.println(label(new Visa("4242")));
        System.out.println(label(new BankTransfer("MA64011519000001205000534921")));
        System.out.println(label(new CmiWallet("0600000000")));
    }
}`,
          highlight: [2, 4, 12, 21],
          output: `Visa ending 4242
transfer from MA64011519000001205000534921
wallet CmiWallet`,
        },
        {
          type: 'list',
          items: [
            'The permitted subtypes must be in the **same module**, or, in an application without `module-info.java` (the usual Spring Boot case), in the **same package**.',
            'If all subtypes are declared in the same source file, you may leave out `permits` and the compiler infers it.',
            'A sealed *class* can be abstract and hold shared state, like any class; a sealed *interface* plus records is the most common shape, because records give you data and deconstruction for free.',
          ],
        },
        {
          type: 'code',
          lang: 'text',
          file: 'javac',
          code: `error: class is not allowed to extend sealed class: PaymentMethod (as it is not listed in its 'permits' clause)
error: sealed, non-sealed or final modifiers expected`,
          caption: 'The two errors you will meet: an unlisted subtype, and a permitted class that forgot to choose a modifier.',
        },
      ],
    },
    {
      id: 'instanceof-patterns',
      title: 'Pattern matching for instanceof',
      blocks: [
        {
          type: 'p',
          text: 'Before Java 16 you tested a type and then cast: `if (o instanceof Visa) { Visa v = (Visa) o; ... }`. A **type pattern** does both: `o instanceof Visa v` declares `v` only where the test is known to be true. The compiler follows the logic (*flow scoping*), so the variable is also usable after an early return, and in the right-hand side of `&&`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InstanceofPatterns.java',
          code: `public class InstanceofPatterns {
    record Refund(String orderId, long amountCents) {}

    static String check(Object message) {
        if (!(message instanceof Refund refund)) {
            return "ignored";                           // refund not in scope here
        }
        // refund is in scope from here on: the test must have succeeded
        if (refund.amountCents() > 100_000) {
            return "needs approval: " + refund.orderId();
        }
        return "auto-approved: " + refund.orderId();
    }

    public static void main(String[] args) {
        System.out.println(check(new Refund("ORD-7", 25_000)));
        System.out.println(check(new Refund("ORD-8", 250_000)));
        System.out.println(check("hello"));

        Object o = new Refund("ORD-9", 500);
        if (o instanceof Refund(var id, var cents) && cents < 1_000) {   // record pattern
            System.out.println("small refund on " + id);
        }
    }
}`,
          highlight: [5, 9, 21],
          output: `auto-approved: ORD-7
needs approval: ORD-8
ignored
small refund on ORD-9`,
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'In equals methods',
          text: 'Type patterns are the modern way to write `equals`: `return o instanceof Money other && cents == other.cents && ...`. See [equals, hashCode and toString](/java/equals-hashcode-tostring/).',
        },
      ],
    },
    {
      id: 'switch-patterns',
      title: 'Switch patterns: deconstruction, guards and null',
      blocks: [
        {
          type: 'p',
          text: 'In Java 21 a `switch` can match on types, not just constants. A **record pattern** like `TaskMoved(var id, var from, var to)` tests the type and binds the components in one go, and patterns nest: `TaskAssigned(var id, Assignee(var name, var team))`. A **guard**, `when` plus a boolean expression, refines a case. `case null` handles `null` explicitly; without it, a `null` selector throws `NullPointerException` as switches always did.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'TaskEvents.java',
          code: `import java.util.Arrays;

public class TaskEvents {
    enum Status { TODO, IN_PROGRESS, DONE }

    record Assignee(String name, String team) {}

    sealed interface TaskEvent permits TaskCreated, TaskAssigned, TaskMoved {}

    record TaskCreated(long taskId, String title) implements TaskEvent {}

    record TaskAssigned(long taskId, Assignee assignee) implements TaskEvent {}

    record TaskMoved(long taskId, Status from, Status to) implements TaskEvent {}

    static String message(TaskEvent event) {
        return switch (event) {
            case null -> "no event";
            case TaskCreated(var id, var title) -> "#" + id + " created: " + title;
            case TaskAssigned(var id, Assignee(var name, var team)) when team.equals("platform") ->
                    "#" + id + " assigned to " + name + ", page the platform channel";
            case TaskAssigned(var id, Assignee(var name, var team)) ->
                    "#" + id + " assigned to " + name;
            case TaskMoved(var id, var from, var to) when to == Status.DONE ->
                    "#" + id + " done (was " + from + ")";
            case TaskMoved m -> "#" + m.taskId() + " moved to " + m.to();
        };
    }

    public static void main(String[] args) {
        Arrays.asList(
                new TaskCreated(1, "Write spec"),
                new TaskAssigned(1, new Assignee("Youssef", "platform")),
                new TaskAssigned(2, new Assignee("Sara", "mobile")),
                new TaskMoved(1, Status.TODO, Status.IN_PROGRESS),
                new TaskMoved(1, Status.IN_PROGRESS, Status.DONE),
                null)
            .forEach(e -> System.out.println(message(e)));
    }
}`,
          highlight: [18, 20, 22, 24, 26],
          output: `#1 created: Write spec
#1 assigned to Youssef, page the platform channel
#2 assigned to Sara
#1 moved to IN_PROGRESS
#1 done (was IN_PROGRESS)
no event`,
        },
        {
          type: 'list',
          items: [
            'Cases are tried **top to bottom**, so put guarded and more specific cases first. The compiler rejects a case that an earlier one makes unreachable ("this case label is *dominated* by a preceding case label"), for example `case CharSequence cs` before `case String s`.',
            'You can mix styles: `case TaskMoved m` binds the whole record, `case TaskMoved(var id, var from, var to)` takes it apart. Use whichever reads better.',
            '`var` in a record pattern infers the component type; you can also write it: `TaskMoved(long id, Status from, Status to)`.',
            'An enum can implement a sealed interface too. Since Java 21, enum constants may be written qualified as case labels (`case Status.DONE`), so one switch over the interface can handle constants of several enums.',
          ],
        },
      ],
    },
    {
      id: 'exhaustiveness',
      title: 'Exhaustiveness without default',
      blocks: [
        {
          type: 'p',
          text: 'A `switch` *expression* must always produce a value, so it must cover every possible input. A pattern `switch` *statement* must be exhaustive too (only old-style switches on constants are exempt). Over a sealed type, the compiler knows the complete list of subtypes, so covering each one is enough: no `default` needed.',
        },
        {
          type: 'p',
          text: '**Leave `default` out on purpose.** When a teammate adds `record TaskDeleted(long taskId) implements TaskEvent` to the `permits` list, every switch that doesn\'t handle it stops compiling, and the compiler gives you the to-do list. A `default` branch would silently swallow the new event instead. This is the main reason to prefer a sealed hierarchy over an open one.',
        },
        {
          type: 'code',
          lang: 'text',
          file: 'javac',
          code: `TaskEvents.java:17: error: the switch expression does not cover all possible input values
        return switch (event) {
               ^`,
          caption: 'What you get after adding `TaskDeleted` to `permits` without handling it.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Separate compilation',
          text: 'If the sealed hierarchy lives in a library and gains a subtype *after* your code was compiled, your exhaustive switch meets a value it doesn\'t know at run time and throws `MatchException`. Java 21 switch expressions over enums do the same for an unknown constant. Recompiling turns it back into a compile error.',
        },
        {
          type: 'p',
          text: 'This also changes how you add behaviour. With a classic class hierarchy, adding an *operation* means touching every class, and adding a *type* is easy. With a sealed hierarchy and switches, adding an operation is one new method with a switch, and adding a type is checked everywhere by the compiler. Choose the second when the set of types is stable and the operations keep growing: events, commands, results, AST nodes.',
        },
      ],
    },
    {
      id: 'modelling-results',
      title: 'Modelling results in a Spring service',
      blocks: [
        {
          type: 'p',
          text: 'Sealed results are a good fit for **expected** outcomes that callers must handle: "created", "validation failed", "project not found". They make the outcomes visible in the method signature, which an unchecked exception does not. Keep exceptions for unexpected failures (database down, bugs); see [Exceptions](/java/exceptions/) and [Error handling](/spring/error-handling/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateTaskResult.java',
          code: `package com.taskflow.tasks;

import java.util.List;

public sealed interface CreateTaskResult {
    record Created(long id, String title) implements CreateTaskResult {}

    record Invalid(List<String> errors) implements CreateTaskResult {}

    record ProjectNotFound(String projectKey) implements CreateTaskResult {}
}`,
          caption: 'Subtypes nested in the interface: `permits` is inferred, and callers write `CreateTaskResult.Created`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCommands.java',
          code: `package com.taskflow.tasks;

import java.util.ArrayList;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
class TaskCommands {
    private final Set<String> projects = Set.of("TF", "OPS");

    CreateTaskResult create(String projectKey, String title) {
        if (!projects.contains(projectKey)) {
            return new CreateTaskResult.ProjectNotFound(projectKey);
        }
        var errors = new ArrayList<String>();
        if (title == null || title.isBlank()) {
            errors.add("title must not be blank");
        }
        if (!errors.isEmpty()) {
            return new CreateTaskResult.Invalid(errors);
        }
        return new CreateTaskResult.Created(42, title.strip());
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.taskflow.tasks;

import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TaskController {
    record CreateTaskRequest(String title) {}

    private final TaskCommands commands;

    TaskController(TaskCommands commands) {
        this.commands = commands;
    }

    @PostMapping("/projects/{key}/tasks")
    ResponseEntity<?> create(@PathVariable String key, @RequestBody CreateTaskRequest body) {
        return switch (commands.create(key, body.title())) {
            case CreateTaskResult.Created created ->
                    ResponseEntity.created(URI.create("/tasks/" + created.id())).body(created);
            case CreateTaskResult.Invalid(var errors) -> {
                var problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Invalid task");
                problem.setProperty("errors", errors);
                yield ResponseEntity.badRequest().body(problem);
            }
            case CreateTaskResult.ProjectNotFound(var projectKey) ->
                    ResponseEntity.of(ProblemDetail.forStatusAndDetail(
                            HttpStatus.NOT_FOUND, "No project " + projectKey)).build();
        };
    }
}`,
          highlight: [24, 25, 27, 32],
          caption: 'Every outcome maps to a status code, and a new outcome won\'t compile until the controller handles it.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t turn every method into a result type',
          text: 'A sealed result for a simple "found or not" is overkill: return `Optional`. And don\'t use results to avoid exceptions for real failures; callers would have to check for them everywhere. Use them where a caller genuinely branches on the outcome.',
        },
      ],
    },
    {
      id: 'java-versions',
      title: 'Which Java version gave you what',
      blocks: [
        {
          type: 'p',
          text: 'These features arrived as previews over several releases. On Java 21, everything in this lesson is final (no `--enable-preview` needed). Interviewers sometimes ask, and job descriptions still list Java 17 projects, so know the line.',
        },
        {
          type: 'table',
          head: ['Feature', 'JEP', 'Final in', 'Notes'],
          rows: [
            ['Pattern matching for `instanceof`', '[JEP 394](https://openjdk.org/jeps/394)', 'Java 16', 'type patterns: `o instanceof Visa v`'],
            ['Records', '[JEP 395](https://openjdk.org/jeps/395)', 'Java 16', 'the data shapes used above'],
            ['Sealed classes and interfaces', '[JEP 409](https://openjdk.org/jeps/409)', 'Java 17', '`sealed`, `permits`, `non-sealed`'],
            ['Record patterns', '[JEP 440](https://openjdk.org/jeps/440)', 'Java 21', 'deconstruction, nesting, `var` components'],
            ['Pattern matching for `switch`', '[JEP 441](https://openjdk.org/jeps/441)', 'Java 21', 'type patterns in `case`, `when` guards, `case null`, exhaustiveness'],
            ['Unnamed variables and patterns `_`', '[JEP 456](https://openjdk.org/jeps/456)', 'Java 22', 'preview in Java 21 (JEP 443): don\'t use `_` on 21 without `--enable-preview`'],
          ],
          caption: 'On Java 17 you have sealed types and `instanceof` patterns, but not record patterns or pattern `switch`.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Newer releases',
          text: 'On Java 22 and later, including Java 25 (the LTS after 21), the unnamed pattern is final, so you can write `case TaskMoved(var id, _, var to)`. Primitive types in patterns (`case int i`) are still a preview in Java 25 (JEP 507). On a Java 21 codebase, write `case TaskMoved(var id, var from, var to)` and simply ignore the components you don\'t need.',
        },
      ],
    },
  ],
  takeaways: [
    'A sealed interface or class lists its permitted subtypes; each must be `final`, `sealed` or `non-sealed`, and live in the same package (or module).',
    'Sealed interface + records + pattern `switch` is Java\'s discriminated union: the type is the tag, and the compiler checks every case.',
    'Type patterns (`o instanceof Visa v`) and record patterns (`case Moved(var id, var from, var to)`) test and extract in one step; `when` adds guards, `case null` handles null.',
    'Leave out `default` when switching over a sealed type, so a new subtype breaks the build where it must be handled.',
    'On Java 21 all of it is final: instanceof patterns (16), sealed (17), record patterns and switch patterns (21).',
  ],
  interview: [
    {
      q: 'What are sealed classes and why would you use them?',
      a: 'A sealed class or interface restricts which types may extend it, listed in `permits`, and each permitted subtype must be `final`, `sealed` or `non-sealed`. It lets you model a closed set of alternatives, such as payment results or domain events, where the author knows every case. The big payoff is with pattern matching: a `switch` over a sealed type can be exhaustive without `default`, so adding a subtype turns every unhandled switch into a compile error. It also documents the design and stops other code from adding unexpected implementations.',
    },
    {
      q: 'How would you model a TypeScript discriminated union in Java?',
      a: 'With a sealed interface whose permitted implementations are records, one record per variant carrying that variant\'s data. Instead of switching on a `kind` string, I switch on the type with record patterns, which also extract the fields, for example `case Declined(var reason) -> ...`. The compiler checks exhaustiveness like a `never` check in TypeScript, without a helper. On Java 21 all the pieces are final features.',
      code: {
        lang: 'java',
        verify: 'compile',
        code: `public sealed interface Shape {
    record Circle(double radius) implements Shape {}

    record Rectangle(double width, double height) implements Shape {}

    static double area(Shape shape) {
        return switch (shape) {
            case Circle(var r) -> Math.PI * r * r;
            case Rectangle(var w, var h) -> w * h;
        };
    }
}`,
      },
    },
    {
      q: 'Why avoid a `default` branch in a switch over a sealed type?',
      a: 'Because the compiler already knows the full set of subtypes and can prove the switch is exhaustive. A `default` makes any future subtype fall into a generic branch silently, instead of failing compilation at each place that needs a decision. Without `default`, if a subtype appears at run time that didn\'t exist at compile time, for example from a newer library jar, the switch throws `MatchException` rather than doing something wrong.',
    },
    {
      q: 'What is a guard in a switch pattern, and how does case order matter?',
      a: 'A guard is a `when` clause after a pattern, like `case TaskMoved(var id, var from, var to) when to == DONE`, and the case only matches if the pattern matches and the condition is true. Cases are evaluated top to bottom, so guarded or more specific cases must come before general ones. The compiler rejects a case that is dominated by an earlier one, such as `case String s` after `case CharSequence cs`, but it can\'t see through guards, so ordering guarded cases is your job.',
    },
  ],
  quiz: [
    {
      q: 'Given `sealed interface Event permits Created, Deleted {}`, how must the class `Created` be declared?',
      options: [
        'As `final`, `sealed` or `non-sealed` (a record is implicitly final)',
        'As `abstract`',
        'With `permits Event`',
        'Any way: `permits` only documents intent',
      ],
      answer: 0,
      explain: 'Each permitted subclass must state how the hierarchy continues, and a record is implicitly `final`, which is why records fit so well. `permits` is enforced by the compiler, not just documentation.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizGuard.java',
        code: `public class QuizGuard {
    sealed interface Order permits Small, Large {}
    record Small(int items) implements Order {}
    record Large(int items) implements Order {}

    static String route(Order order) {
        return switch (order) {
            case Small(var n) when n > 3 -> "small, many items";
            case Small s -> "small";
            case Large l -> "large";
        };
    }

    public static void main(String[] args) {
        System.out.println(route(new Small(5)) + " / " + route(new Small(1)));
    }
}`,
        output: 'small, many items / small',
      },
      options: [
        '`small / small`',
        '`small, many items / small`',
        '`small, many items / small, many items`',
        'It doesn\'t compile without `default`',
      ],
      answer: 1,
      explain: 'Cases are tried top to bottom: `Small(5)` satisfies the guard, `Small(1)` doesn\'t and falls to `case Small s`. No `default` is needed, because `Small` and `Large` cover the sealed interface.',
    },
    {
      q: 'Which of these is **not** a final (non-preview) feature in Java 21?',
      options: [
        'Record patterns such as `case Point(var x, var y)`',
        '`when` guards in switch cases',
        'The unnamed pattern `_`, as in `case Point(var x, _)`',
        'Sealed interfaces',
      ],
      answer: 2,
      explain: 'Unnamed patterns and variables were a preview in Java 21 (JEP 443) and became final in Java 22 (JEP 456). Record patterns and switch patterns with guards are final in 21, sealed types since 17.',
    },
    {
      q: 'A library adds a new permitted subtype to a sealed interface. Your code, compiled against the old version, has an exhaustive switch over it with no `default`. What happens when it meets the new subtype at run time?',
      options: [
        'The switch silently returns `null`',
        'The first case matches',
        'It throws `MatchException`',
        'The JVM refuses to load your class',
      ],
      answer: 2,
      explain: 'The compiler inserts a check for the "impossible" case, and at run time an unmatched value throws `MatchException`. Recompiling against the new version turns it into a compile error that tells you which switch to fix.',
    },
  ],
  sources: [
    { title: 'JEP 409: Sealed Classes (Java 17)', url: 'https://openjdk.org/jeps/409' },
    { title: 'JEP 441: Pattern Matching for switch (Java 21)', url: 'https://openjdk.org/jeps/441' },
    { title: 'JEP 440: Record Patterns (Java 21)', url: 'https://openjdk.org/jeps/440' },
    { title: 'JEP 394: Pattern Matching for instanceof (Java 16)', url: 'https://openjdk.org/jeps/394' },
    {
      title: 'Sealed Classes and Interfaces (Java SE 21 guide)',
      url: 'https://docs.oracle.com/en/java/javase/21/language/sealed-classes-and-interfaces.html',
    },
  ],
  related: ['java/records', 'java/control-flow', 'java/enums', 'java/exceptions', 'spring/error-handling'],
  glossary: [
    {
      term: 'Sealed type',
      definition: 'A class or interface that lists, with `permits`, the only types allowed to extend or implement it.',
    },
    {
      term: 'Record pattern',
      definition: 'A pattern such as `Point(var x, var y)` that matches a record type and binds its components to variables (Java 21).',
    },
    {
      term: 'Guard',
      definition: 'A `when` condition after a case pattern; the case matches only if the pattern matches and the condition is true.',
    },
    {
      term: 'Exhaustive switch',
      definition: 'A switch that covers every possible value of its selector, which the compiler can prove for enums and sealed types without `default`.',
    },
  ],
};

export default lesson;

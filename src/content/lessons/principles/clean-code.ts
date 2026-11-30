import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'clean-code',
  title: 'Clean code',
  summary: 'The habits that make Java code easy to read and change: intention-revealing names, guard clauses and small functions, no hidden side effects, comments that explain why, honest error handling, and the Java-specific traps around `final`, immutability and `Optional`.',
  level: 'core',
  minutes: 14,
  objectives: [
    'Refactor a nested, magic-number method into guard clauses and named rules without changing behaviour',
    'Apply command-query separation and spot hidden side effects',
    'Write comments that explain *why*, and handle errors with context instead of swallowing them',
    'Use `final`, immutability and `Optional` the way experienced Java developers expect',
  ],
  prerequisites: ['java/exceptions', 'java/optional', 'principles/single-responsibility'],
  sections: [
    {
      id: 'naming',
      title: 'Names that reveal intent',
      blocks: [
        {
          type: 'p',
          text: 'Robert C. Martin\'s *Clean Code* (2008) made the phrase popular, but the idea is older and simple: code is read far more often than it is written, so optimise for the reader. Names do most of the work. A good name tells you why something exists, what it does and how it is used, so you don\'t need a comment.',
        },
        {
          type: 'table',
          head: ['Instead of', 'Write', 'Why'],
          rows: [
            ['`int d; // days since delivery`', '`int daysSinceDelivery`', 'the comment was the real name'],
            ['`List<Task> lst`, `tskMgr`', '`openTasks`, `taskAssigner`', 'no abbreviations or type noise'],
            ['`boolean flag`, `check()`', '`isOverdue`, `hasAccessTo(project)`', 'booleans read as yes/no questions'],
            ['`InvoiceData`, `InvoiceInfo`, `InvoiceManager`', '`Invoice`, `InvoiceIssuer`', 'words like Data, Info, Manager add nothing'],
            ['`IUserService` / `UserServiceImpl`', '`UserDirectory` / `LdapUserDirectory`', 'no `I` prefix in Java; name implementations by what differs'],
            ['`process(order)`', '`decideRefund(order)`', 'a method name is a verb phrase that says what it decides or does'],
          ],
        },
        {
          type: 'p',
          text: 'Use the words the business uses: if finance says "credit note", the class is `CreditNote`, not `NegativeInvoice`. Domain-Driven Design calls this the *ubiquitous language*. Follow Java conventions too: `camelCase` for methods and variables, `PascalCase` for types, `UPPER_SNAKE_CASE` for constants, and record accessors without `get` (`invoice.number()`).',
        },
      ],
    },
    {
      id: 'functions',
      title: 'Guard clauses, small functions, no magic numbers',
      blocks: [
        {
          type: 'p',
          text: 'Here is a refund rule as it often looks after a few years: nested `if`s, a one-letter variable, numbers with no names. Below it, the same rule refactored. The program runs both on the same orders to prove the refactoring changed nothing, which is exactly what you would do with a test before touching real code.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RefundRefactoring.java',
          code: `import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

public class RefundRefactoring {
    enum Status { SHIPPED, DELIVERED }

    record Order(String id, Status status, long totalCentimes, LocalDate deliveredOn, boolean premium) {}

    // Before
    static String process(Order o, LocalDate d) {
        String r = "";
        if (o != null) {
            if (o.status() == Status.DELIVERED) {
                long days = ChronoUnit.DAYS.between(o.deliveredOn(), d);
                if (days <= 14 || (o.premium() && days <= 30)) {
                    if (o.totalCentimes() > 200000) {
                        r = "MANUAL_REVIEW";
                    } else {
                        r = "REFUND " + o.totalCentimes();
                    }
                } else {
                    r = "REJECTED: too late";
                }
            } else {
                r = "REJECTED: not delivered";
            }
        } else {
            r = "REJECTED: no order";
        }
        return r;
    }

    // After
    static final int RETURN_WINDOW_DAYS = 14;
    static final int PREMIUM_RETURN_WINDOW_DAYS = 30;
    static final long MANUAL_REVIEW_ABOVE_CENTIMES = 200_000;      // 2,000.00 MAD

    static String decideRefund(Order order, LocalDate today) {
        if (order == null) return "REJECTED: no order";
        if (order.status() != Status.DELIVERED) return "REJECTED: not delivered";
        if (!withinReturnWindow(order, today)) return "REJECTED: too late";
        if (order.totalCentimes() > MANUAL_REVIEW_ABOVE_CENTIMES) return "MANUAL_REVIEW";
        return "REFUND " + order.totalCentimes();
    }

    static boolean withinReturnWindow(Order order, LocalDate today) {
        long days = ChronoUnit.DAYS.between(order.deliveredOn(), today);
        int window = order.premium() ? PREMIUM_RETURN_WINDOW_DAYS : RETURN_WINDOW_DAYS;
        return days <= window;
    }

    public static void main(String[] args) {
        var today = LocalDate.of(2026, 11, 28);
        Order[] orders = {
                new Order("ORD-1", Status.DELIVERED, 95640, LocalDate.of(2026, 11, 20), false),
                new Order("ORD-2", Status.DELIVERED, 95640, LocalDate.of(2026, 11, 4), true),
                new Order("ORD-3", Status.DELIVERED, 95640, LocalDate.of(2026, 11, 4), false),
                new Order("ORD-4", Status.SHIPPED, 95640, null, false),
                new Order("ORD-5", Status.DELIVERED, 350000, LocalDate.of(2026, 11, 25), false),
                null,
        };
        for (var order : orders) {
            var before = process(order, today);
            var after = decideRefund(order, today);
            System.out.println((before.equals(after) ? "same: " : "DIFFERENT: ") + after);
        }
    }
}`,
          highlight: [38, 39, 40, 41, 42, 43, 44],
          output: `same: REFUND 95640
same: REFUND 95640
same: REJECTED: too late
same: REJECTED: not delivered
same: MANUAL_REVIEW
same: REJECTED: no order`,
        },
        {
          type: 'list',
          items: [
            '**Guard clauses**: handle the exceptional cases first and return. The happy path ends up at the bottom, unindented, and each rule is one line.',
            '**Named constants** for every number with a business meaning. `14` could be anything; `RETURN_WINDOW_DAYS` can be searched, discussed and changed in one place.',
            '**One level of abstraction per function**: `decideRefund` reads like the policy; the date arithmetic hides in `withinReturnWindow`.',
            '**Small, but for a reason.** Fowler\'s view is the useful one: extract a function when it separates *intention* from *implementation*, when you can name what the code does. A one-line method with a good name is fine; ten methods of two lines that you must read in sequence are not.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Next step: a type instead of a string',
          text: 'Returning `"REJECTED: too late"` as a `String` is still a smell: callers parse text. A sealed interface of records (`Refund`, `ManualReview`, `Rejected(reason)`) makes every outcome a type the compiler checks. See [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
      ],
    },
    {
      id: 'side-effects',
      title: 'Side effects and command-query separation',
      blocks: [
        {
          type: 'p',
          text: '**Command-query separation** (CQS), from Bertrand Meyer: a method is either a **query** that returns a value and changes nothing, or a **command** that changes state and returns nothing. Then you can call a query anywhere (in a log line, a debugger, a test) without changing the program. A hidden side effect in something that looks like a query is one of the most expensive bugs to find:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InvoiceNumbers.java',
          code: `public class InvoiceNumbers {
    // Before: a "getter" that changes state
    static class InvoiceNumberGenerator {
        private int last = 41;

        String getNextNumber() {
            last++;
            return "INV-2026-%04d".formatted(last);
        }
    }

    // After: a query and a command, named for what they do
    static class InvoiceSequence {
        private int last = 41;

        String peekNext() {                     // query: no side effects
            return "INV-2026-%04d".formatted(last + 1);
        }

        String issueNext() {                    // command that reports what it issued
            last++;
            return "INV-2026-%04d".formatted(last);
        }
    }

    public static void main(String[] args) {
        var generator = new InvoiceNumberGenerator();
        System.out.println("debug: next is " + generator.getNextNumber());   // a harmless log line?
        System.out.println("issued " + generator.getNextNumber());           // 0042 was skipped

        var sequence = new InvoiceSequence();
        System.out.println("debug: next is " + sequence.peekNext());
        System.out.println("issued " + sequence.issueNext());
    }
}`,
          highlight: [6, 7, 28, 29],
          output: `debug: next is INV-2026-0042
issued INV-2026-0043
debug: next is INV-2026-0042
issued INV-2026-0042`,
          caption: 'Invoice numbers are usually required to be sequential, so the "harmless" debug line created a gap an auditor will ask about.',
        },
        {
          type: 'p',
          text: '`issueNext()` still returns a value, which strict CQS forbids. Fowler notes the pragmatic exceptions, like popping a stack: `Iterator.next()`, `Queue.poll()` and `AtomicInteger.incrementAndGet()` all change state and return a result. The rule to keep is the spirit: **the name must make the side effect obvious**. `getX()`, `isX()`, `validate()` and `check()` must never write. (In production, gap-free numbers need a counter row locked and updated in the same transaction as the invoice; a database sequence can skip values when a transaction rolls back.)',
        },
      ],
    },
    {
      id: 'comments',
      title: 'Comments that explain why',
      blocks: [
        {
          type: 'p',
          text: 'Code says *what* and *how*. A comment earns its place when it says **why**: a business reason, a constraint from outside the code, a trap the next person would fall into. Comments that repeat the code rot, because nobody updates them. Commented-out code belongs in git history.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'RetryPolicy.java',
          code: `public class RetryPolicy {
    // the max
    private static final int MAX = 3;
    // wait time
    private static final long WAIT = 1500;

    // returns delay
    public long delayFor(int attempt) {
        // check attempt
        if (attempt > MAX) {
            return -1;
        }
        // multiply
        return WAIT * attempt;
        // return WAIT * attempt * attempt;
    }
}`,
          caption: 'Before: every comment repeats the line below it; the one fact a reader needs (why 1.5 seconds?) is missing; `-1` is a magic error code.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'RetryPolicy.java',
          code: `import java.time.Duration;

/** Backoff between retries of calls to the payment provider. */
public class RetryPolicy {
    private static final int MAX_ATTEMPTS = 3;

    // The provider allows one request per second per merchant (ticket TF-482);
    // 1.5 s keeps us under the limit when two pods retry at the same time.
    private static final Duration BASE_DELAY = Duration.ofMillis(1500);

    /**
     * Delay before the given retry attempt, growing linearly.
     *
     * @param attempt 1-based retry number
     * @throws IllegalArgumentException if {@code attempt} is outside 1..3
     */
    public Duration delayBefore(int attempt) {
        if (attempt < 1 || attempt > MAX_ATTEMPTS) {
            throw new IllegalArgumentException("attempt must be 1.." + MAX_ATTEMPTS + ": " + attempt);
        }
        return BASE_DELAY.multipliedBy(attempt);
    }
}`,
          caption: 'After: names and a `Duration` replace the obvious comments, one comment keeps the *why*, and Javadoc states the contract of the public method.',
        },
      ],
    },
    {
      id: 'errors',
      title: 'Error handling that tells the truth',
      blocks: [
        {
          type: 'p',
          text: 'Clean error handling means a failure is reported **where it happens, with enough context to fix it**, and handled once. The worst version is the swallowed exception: the method returns `null` or a default, and the program fails later, somewhere unrelated.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ErrorContext.java',
          code: `public class ErrorContext {
    static class InvoiceExportException extends RuntimeException {
        InvoiceExportException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    static String renderPdf(String number) {
        throw new IllegalStateException("font 'Amiri' not found");
    }

    // Before: swallowed; the caller gets null and fails somewhere else
    static String exportBefore(String number) {
        try {
            return renderPdf(number);
        } catch (Exception e) {
            return null;
        }
    }

    // After: wrapped with context, cause kept
    static String exportAfter(String number) {
        try {
            return renderPdf(number);
        } catch (IllegalStateException e) {
            throw new InvoiceExportException("Export failed for invoice " + number, e);
        }
    }

    public static void main(String[] args) {
        var pdf = exportBefore("INV-0042");
        try {
            System.out.println(pdf.length());
        } catch (NullPointerException e) {
            System.out.println("NullPointerException, far from the cause");
        }

        try {
            exportAfter("INV-0042");
        } catch (InvoiceExportException e) {
            System.out.println(e.getMessage());
            System.out.println("caused by: " + e.getCause().getMessage());
        }
    }
}`,
          highlight: [16, 17, 26],
          output: `NullPointerException, far from the cause
Export failed for invoice INV-0042
caused by: font 'Amiri' not found`,
        },
        {
          type: 'list',
          items: [
            '**Never swallow.** If you really can ignore an exception, say why in a comment and log it.',
            '**Keep the cause** when wrapping (`new XException(message, e)`), so the stack trace shows the root problem.',
            '**Don\'t log and rethrow.** The same error gets logged at every layer. Log once, where it is handled.',
            '**Catch the narrowest type** you can handle, not `Exception`.',
            '**Fail fast on bad input**: `Objects.requireNonNull(customerId, "customerId")` or a guard clause at the top of the method.',
            '**Exceptions over error codes and `null`**: no `-1`, no `"ERROR"` strings. See [Exceptions](/java/exceptions/).',
          ],
        },
        {
          type: 'p',
          text: 'In Spring, this means domain exceptions thrown from services and translated **once** at the edge, in a `@RestControllerAdvice`, into an HTTP response. Controllers and services stay free of `try`/`catch`. See [Error handling](/spring/error-handling/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskErrors.java',
          code: `package com.taskflow.tasks;

import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

class TaskNotFoundException extends RuntimeException {
    TaskNotFoundException(long id) {
        super("Task " + id + " not found");
    }
}

interface TaskLookup {
    Optional<String> findTitle(long id);
}

@Service
class TaskTitles {
    private final TaskLookup lookup;

    TaskTitles(TaskLookup lookup) {
        this.lookup = lookup;
    }

    String titleOf(long id) {
        return lookup.findTitle(id).orElseThrow(() -> new TaskNotFoundException(id));
    }
}

@RestControllerAdvice
class TaskErrors {
    @ExceptionHandler(TaskNotFoundException.class)
    ProblemDetail notFound(TaskNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
}`,
          caption: 'The service states the failure in domain terms; the advice maps it to a 404 `application/problem+json` response.',
        },
      ],
    },
    {
      id: 'java-specifics',
      title: 'Java specifics: final, immutability, Optional',
      blocks: [
        {
          type: 'list',
          items: [
            '**`final` fields, always** when they don\'t change: injected dependencies, record-like values. It documents intent and, through the memory model\'s final-field guarantee, makes the object safely visible to other threads once constructed.',
            '**`final` on local variables and parameters: usually noise.** Java 8 made lambdas accept *effectively final* variables, and short methods make reassignment visible anyway. Pick one team rule and let the formatter enforce it.',
            '**`final` classes** unless designed for extension, with the Spring caveat: `@Transactional` and other proxied beans must not be `final` (see [Composition over inheritance](/principles/composition-over-inheritance/#when-inheritance)).',
            '**Immutable by default**: records for values, `List.copyOf` for collections you store or return, no setters on things that shouldn\'t change. See [Immutability](/java/immutability/).',
            '**Return empty collections, never `null`.** `List.of()` costs nothing and removes a null check from every caller.',
          ],
        },
        {
          type: 'p',
          text: '`Optional` deserves its own rules, because it is the most misused type in modern Java. Its Javadoc says it is "primarily intended for use as a method return type" where there may be no result. The common misuse is to treat it as a null check with extra steps:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'OptionalUse.java',
          code: `import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;

public class OptionalUse {
    record User(String email, String displayName) {}

    static final Map<String, User> USERS = Map.of("amal@taskflow.ma", new User("amal@taskflow.ma", "Amal"));

    static Optional<User> findByEmail(String email) {
        return Optional.ofNullable(USERS.get(email));
    }

    // Before: isPresent() + get(), a null check in disguise
    static String greetingBefore(String email) {
        Optional<User> user = findByEmail(email);
        if (user.isPresent()) {
            return "Hello " + user.get().displayName();
        } else {
            return "Hello guest";
        }
    }

    // After: say what you want
    static String greeting(String email) {
        return findByEmail(email).map(u -> "Hello " + u.displayName()).orElse("Hello guest");
    }

    public static void main(String[] args) {
        System.out.println(greetingBefore("amal@taskflow.ma") + " / " + greeting("amal@taskflow.ma"));
        System.out.println(greetingBefore("karim@atlas.ma") + " / " + greeting("karim@atlas.ma"));

        try {
            findByEmail("karim@atlas.ma").get();               // the bare get()
        } catch (NoSuchElementException e) {
            System.out.println("get(): " + e.getMessage());
        }
    }
}`,
          output: `Hello Amal / Hello Amal
Hello guest / Hello guest
get(): No value present`,
        },
        {
          type: 'table',
          head: ['Misuse', 'Instead'],
          rows: [
            ['`Optional` field or method parameter', 'a nullable field with a clear accessor; overloads or a default for parameters'],
            ['`opt.get()` without a check', '`orElseThrow(() -> new TaskNotFoundException(id))`, `map`, `orElse`'],
            ['`Optional<List<Task>>`', 'an empty `List`'],
            ['a method returning `Optional` that returns `null`', 'return `Optional.empty()`; an `Optional` reference must never be null'],
            ['`orElse(expensiveCall())`', '`orElseGet(() -> expensiveCall())`: `orElse` evaluates its argument every time'],
          ],
          caption: 'More in [Optional](/java/optional/#anti-patterns).',
        },
      ],
    },
    {
      id: 'in-a-team',
      title: 'Clean code in a team',
      blocks: [
        {
          type: 'p',
          text: 'Clean code is a team habit more than a personal style. The things that work in practice:',
        },
        {
          type: 'list',
          items: [
            '**The boy scout rule**: leave every file a little cleaner than you found it. Rename one variable, extract one guard clause, in the same pull request as the feature.',
            '**Automate the arguments away**: a formatter (Spotless with google-java-format or Palantir) in the build, and static analysis (SonarQube, Error Prone, Checkstyle) in CI. Reviews can then discuss design, not braces.',
            '**Refactor under tests**: characterise the current behaviour first (as the refund example did), then change the structure.',
            '**Treat the book as advice, not law.** Some *Clean Code* examples are dated, and very short functions taken to the extreme scatter logic. The goal is code a colleague understands quickly, not a line count.',
          ],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'The manager\'s angle',
          text: 'Interviewers for lead roles often ask how you raise code quality in a team. A strong answer combines tooling (formatter and static analysis in CI), a short shared guideline, pairing and review on design rather than style, and time for refactoring planned with the feature, not as a separate project that never gets prioritised.',
        },
      ],
    },
  ],
  takeaways: [
    'Names carry intent: domain words, no abbreviations, booleans as questions, methods as verb phrases.',
    'Guard clauses, named constants and one level of abstraction per function turn nested logic into readable policy; prove refactorings with tests first.',
    'Command-query separation: queries don\'t change state; when a method must do both, its name must say so.',
    'Comments explain why, Javadoc states public contracts, and commented-out code is deleted.',
    'Handle errors once, with context and the cause kept; never swallow; let a `@RestControllerAdvice` translate domain exceptions.',
    '`final` fields, immutable values, empty collections instead of `null`, and `Optional` only as a return type, used with `map` and `orElseThrow`.',
  ],
  interview: [
    {
      q: 'What does clean code mean to you?',
      a: 'Code that a colleague can read, understand and change safely without asking me. Concretely: names from the domain, small functions at one level of abstraction, guard clauses instead of nesting, no hidden side effects, errors reported with context, and tests that pin the behaviour. I also see it as a team practice: formatter and static analysis in CI, and refactoring done in small steps with the features, following the boy scout rule.',
    },
    {
      q: 'What is command-query separation? Give an example of breaking it.',
      a: 'A method should either answer a question without changing state, or change state without returning a value. A classic violation is a `getNextInvoiceNumber()` that also increments the counter: a debug log line that calls it skips a number. Pragmatic exceptions exist, like `Iterator.next()` or `Queue.poll()`, but then the name must make the side effect obvious, such as `issueNext()`.',
    },
    {
      q: 'How should `Optional` be used, and what are the common misuses?',
      a: 'As a return type for queries that may have no result, like `findByEmail`, consumed with `map`, `filter`, `orElse`, `orElseGet` or `orElseThrow`. Misuses are using it for fields or parameters, calling `get()` without a check, `isPresent()` followed by `get()` instead of `map`, wrapping collections instead of returning an empty one, and returning `null` from a method declared to return `Optional`. Also `orElse` evaluates its argument eagerly, so expensive defaults go in `orElseGet`.',
    },
    {
      q: 'What is wrong with `catch (Exception e) { log.error("failed", e); throw e; }` in every layer?',
      a: 'The same failure is logged several times, which floods the logs and hides the real count of errors, and catching `Exception` is broader than any layer can meaningfully handle. Log once, at the place that handles the error, usually the edge of the application; elsewhere either let it propagate or wrap it with added context and the original cause.',
    },
  ],
  quiz: [
    {
      q: 'Which refactoring most improves this method\'s readability without changing behaviour: four nested `if`/`else` blocks ending in one happy-path line?',
      options: [
        'Add a comment above each `if`',
        'Replace the nesting with guard clauses that return early, leaving the happy path last',
        'Convert it to a single ternary expression',
        'Move it into a `Utils` class',
      ],
      answer: 1,
      explain: 'Guard clauses flatten the structure: each exceptional case is one line and the main path is unindented. Comments don\'t fix structure, a giant ternary is harder to read, and moving it changes nothing.',
    },
    {
      q: 'A method named `isValid()` also saves the entity when it is valid. What principle does this break?',
      options: [
        'Liskov substitution',
        'Command-query separation: a query with a hidden side effect',
        'The Law of Demeter',
        'DRY',
      ],
      answer: 1,
      explain: 'Anything named like a question (`is`, `has`, `get`) is expected to be free of side effects. Calling it in a log line or a test would silently write to the database.',
    },
    {
      q: 'Which comment is most worth keeping?',
      options: [
        '`// increment i`',
        '`// return the total`',
        '`// The bank rejects amounts with more than 2 decimals, so round before sending`',
        '`// old version: return total * 1.2;`',
      ],
      answer: 2,
      explain: 'It explains a constraint from outside the code: the *why*. The first two repeat the code, and commented-out code belongs in version control.',
    },
    {
      q: 'Which use of `Optional` is idiomatic?',
      options: [
        'A field `private Optional<String> nickname;` on an entity',
        '`Optional<List<Task>> findTasks()`',
        '`return repository.findById(id).orElseThrow(() -> new TaskNotFoundException(id));`',
        '`if (opt.isPresent()) return opt.get(); else return null;`',
      ],
      answer: 2,
      explain: '`Optional` is meant as a return type, unwrapped with methods like `orElseThrow`. Fields, wrapped collections and `isPresent`/`get` back to `null` are the classic misuses.',
    },
  ],
  sources: [
    {
      title: 'Robert C. Martin: Clean Code (Pearson)',
      url: 'https://www.informit.com/store/clean-code-a-handbook-of-agile-software-craftsmanship-9780132350884',
    },
    { title: 'Martin Fowler: CommandQuerySeparation', url: 'https://martinfowler.com/bliki/CommandQuerySeparation.html' },
    { title: 'Martin Fowler: FunctionLength', url: 'https://martinfowler.com/bliki/FunctionLength.html' },
    { title: 'Java SE 21 API: Optional', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html' },
  ],
  related: ['principles/dry-kiss-yagni', 'java/optional', 'java/exceptions', 'spring/error-handling'],
  glossary: [
    {
      term: 'Guard clause',
      definition: 'An early `return` or `throw` at the top of a method that handles an exceptional case, so the main path needs no nesting.',
    },
    {
      term: 'Command-query separation',
      definition: 'A method should either return a value without side effects (query) or change state without returning a value (command).',
    },
    {
      term: 'Magic number',
      definition: 'A literal with business meaning (14, 200000) written inline instead of as a named constant.',
    },
  ],
};

export default lesson;

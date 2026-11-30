import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'exceptions',
  title: 'Exceptions',
  summary: 'The exception hierarchy, checked versus unchecked, try-with-resources, custom exceptions with causes, and why Spring code throws runtime exceptions.',
  level: 'core',
  minutes: 13,
  objectives: [
    'Place any exception in the hierarchy: `Throwable`, `Error`, `Exception`, `RuntimeException`',
    'Explain checked versus unchecked exceptions, and why Java has both',
    'Close resources safely with **try-with-resources** and read suppressed exceptions',
    'Write custom exceptions that keep their **cause**, and handle them the way Spring expects',
  ],
  prerequisites: ['java/classes-and-objects', 'java/inheritance-and-polymorphism'],
  sections: [
    {
      id: 'hierarchy',
      title: 'The hierarchy',
      blocks: [
        {
          type: 'p',
          text: 'In TypeScript you can `throw` anything: a string, a number, an object. In a `catch` the value is `unknown` and you narrow it yourself. In Java you can only throw objects whose class extends `java.lang.Throwable`, and a `catch` clause names the type it handles. The type system knows what can be thrown.',
        },
        {
          type: 'compare',
          title: 'Parsing a number that isn\'t one',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `function parseQuantity(raw: string): number {
  const n = Number(raw);
  if (Number.isNaN(n)) throw new Error(\`Not a number: \${raw}\`);
  return n;
}

try {
  parseQuantity('twelve');
} catch (e: unknown) {
  if (e instanceof Error) console.log(e.message);
}`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Hierarchy.java',
            code: `public class Hierarchy {
    public static void main(String[] args) {
        try {
            Integer.parseInt("twelve");
        } catch (NumberFormatException e) {
            System.out.println(e.getMessage());

            Class<?> type = e.getClass();
            while (type != null) {
                System.out.println("  " + type.getName());
                type = type.getSuperclass();
            }
        }
    }
}`,
            output: `For input string: "twelve"
  java.lang.NumberFormatException
  java.lang.IllegalArgumentException
  java.lang.RuntimeException
  java.lang.Exception
  java.lang.Throwable
  java.lang.Object`,
          },
          note: 'The catch clause matches by type, including subclasses. `catch (IllegalArgumentException e)` would also catch this exception.',
        },
        {
          type: 'table',
          head: ['Type', 'Meaning', 'Examples', 'Catch it?'],
          rows: [
            ['`Throwable`', 'The root. Has a message, a cause, a stack trace and suppressed exceptions.', '', 'Almost never directly'],
            ['`Error`', 'The JVM itself is in trouble. Not something the application can fix.', '`OutOfMemoryError`, `StackOverflowError`', 'No'],
            ['`Exception`', 'Something the application might want to handle. **Checked** unless it is a `RuntimeException`.', '`IOException`, `SQLException`, `InterruptedException`', 'Yes, where you can act on it'],
            ['`RuntimeException`', 'Usually a programming error or a broken rule. **Unchecked**.', '`NullPointerException`, `IllegalArgumentException`, `IllegalStateException`', 'At boundaries (a web handler, a job runner)'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Reuse the standard ones',
          text: 'Before inventing a type, check the JDK: `IllegalArgumentException` for a bad argument, `IllegalStateException` for a call at the wrong time (an order already shipped), `UnsupportedOperationException` for an operation an object refuses, `NoSuchElementException` for a missing element. Interviewers like candidates who know these.',
        },
      ],
    },
    {
      id: 'checked-vs-unchecked',
      title: 'Checked versus unchecked',
      blocks: [
        {
          type: 'p',
          text: 'A **checked exception** is any `Exception` that is not a `RuntimeException`. The compiler enforces the *catch or declare* rule: a method that can throw one must either catch it or list it in its `throws` clause, and so must every caller, up the chain. An **unchecked exception** (`RuntimeException`, `Error` and their subclasses) needs no declaration.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class ConfigLoader {
    // Checked: every caller must deal with IOException.
    public String read(Path file) throws IOException {
        return Files.readString(file);
    }

    // Unchecked: the caller can't fix a missing config file, so wrap it.
    public String readOrFail(Path file) {
        try {
            return Files.readString(file);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read config " + file, e);
        }
    }
}`,
          highlight: [8, 17],
          caption: 'Remove `throws IOException` from `read` and the class no longer compiles.',
        },
        {
          type: 'p',
          text: 'Why both? The original idea was sound: some failures are part of a method\'s contract and the caller can do something about them (the file is missing, so ask the user for another one). Make those checked, and the compiler stops you from forgetting them. Failures caused by bugs (a `null` where it shouldn\'t be, an index out of range) can happen anywhere, so declaring them everywhere would be noise; make those unchecked.',
        },
        {
          type: 'p',
          text: 'In practice checked exceptions leak implementation details (`SQLException` in a service interface), push developers to catch and ignore them just to compile, and don\'t work with lambdas: `Function.apply` declares no checked exceptions, so a lambda inside `stream().map(...)` can\'t throw `IOException`. Newer JVM languages (Kotlin, Scala) and most frameworks dropped them. The common modern rule: **checked for a recoverable condition the direct caller is expected to handle, unchecked for everything else**.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Coming from TypeScript',
          text: 'TypeScript has no checked exceptions at all: nothing in a function\'s type says it can throw. Unchecked exceptions in Java behave exactly like that. Checked exceptions are closer to returning a `Result` type that the caller is forced to look at.',
        },
      ],
    },
    {
      id: 'try-catch-finally',
      title: 'try, catch, finally and multi-catch',
      blocks: [
        {
          type: 'p',
          text: 'A `try` can have several `catch` clauses. Java tries them **top to bottom** and runs the first that matches, so put the most specific type first. A `catch` for a subclass placed after its superclass is a compile error, because it could never run. When two unrelated exceptions get the same handling, a **multi-catch** (`catch (A | B e)`) avoids the copy-paste.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Checkout.java',
          code: `import java.util.List;

public class Checkout {
    static int priceOf(String item) {
        return switch (item) {
            case "book" -> 120;
            case "pen" -> 15;
            default -> throw new IllegalArgumentException("Unknown item: " + item);
        };
    }

    static String charge(List<String> cart, int index) {
        try {
            int price = priceOf(cart.get(index));
            return "charged " + price + " MAD";
        } catch (IndexOutOfBoundsException | IllegalArgumentException e) {
            return "rejected (" + e.getClass().getSimpleName() + ")";
        } finally {
            System.out.println("audit: index " + index);
        }
    }

    public static void main(String[] args) {
        var cart = List.of("book", "laptop");
        System.out.println(charge(cart, 0));
        System.out.println(charge(cart, 1));
        System.out.println(charge(cart, 5));
    }
}`,
          highlight: [16, 18, 19],
          output: `audit: index 0
charged 120 MAD
audit: index 1
rejected (IllegalArgumentException)
audit: index 5
rejected (IndexOutOfBoundsException)`,
          caption: 'The `finally` block runs before the method returns, which is why "audit" is printed before each result.',
        },
        {
          type: 'list',
          items: [
            '`finally` runs whether the `try` completes, returns or throws. It does not run if the JVM stops (`System.exit`, a crash).',
            'Never `return` from a `finally` block: it silently replaces the exception or the return value of the `try`.',
            'In a multi-catch the alternatives can\'t be subclasses of each other (`catch (IOException | Exception e)` doesn\'t compile), and `e` is implicitly final.',
          ],
        },
      ],
    },
    {
      id: 'try-with-resources',
      title: 'try-with-resources',
      blocks: [
        {
          type: 'p',
          text: 'Files, database connections, sockets and locks must be closed even when something fails. Before Java 7 that meant a `finally` with a nested `try` around `close()`. **try-with-resources** does it for you: any object that implements `AutoCloseable` (one method, `close()`) declared in the parentheses is closed when the block ends, in **reverse order** of declaration.',
        },
        {
          type: 'compare',
          title: 'TypeScript 5.2 added the same idea with `using`',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `class Connection implements Disposable {
  [Symbol.dispose]() {
    console.log('closed');
  }
}

{
  using conn = new Connection();
  // ... work with conn
} // closed here, even if the block threw`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'Resources.java',
            code: `public class Resources {
    record Resource(String name) implements AutoCloseable {
        Resource {
            System.out.println("open " + name);
        }

        @Override
        public void close() {
            System.out.println("close " + name);
        }
    }

    public static void main(String[] args) {
        try (var db = new Resource("db");
             var file = new Resource("report.csv")) {
            System.out.println("exporting");
        }
    }
}`,
            output: `open db
open report.csv
exporting
close report.csv
close db`,
          },
          note: 'Resources close in reverse order, so the file is closed before the connection it may depend on.',
        },
        {
          type: 'p',
          text: 'The subtle part is what happens when both the body and `close()` throw. With a hand-written `finally`, the exception from `close()` replaces the original one and you lose the real cause. try-with-resources keeps the **primary** exception and attaches the other as a **suppressed** exception.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Suppressed.java',
          code: `public class Suppressed {
    static class Upload implements AutoCloseable {
        void send() {
            throw new IllegalStateException("network down");
        }

        @Override
        public void close() {
            throw new IllegalStateException("could not release socket");
        }
    }

    public static void main(String[] args) {
        try (var upload = new Upload()) {
            upload.send();
        } catch (IllegalStateException e) {
            System.out.println("primary: " + e.getMessage());
            for (Throwable s : e.getSuppressed()) {
                System.out.println("suppressed: " + s.getMessage());
            }
        }
    }
}`,
          highlight: [18],
          output: `primary: network down
suppressed: could not release socket`,
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Since Java 9 you can put an existing, effectively final variable in the parentheses: `try (connection) { ... }`. The `catch` and `finally` of a try-with-resources run *after* the resources are closed.',
        },
      ],
    },
    {
      id: 'custom-exceptions',
      title: 'Custom exceptions and causes',
      blocks: [
        {
          type: 'p',
          text: 'Create your own exception when callers need to tell it apart from others: to map it to an HTTP status, to retry, or to show a specific message. Extend `RuntimeException` (or `Exception` if you really want it checked), give it a clear message, and add fields for data the handler needs.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `public class InsufficientBalanceException extends RuntimeException {
    private final long missingCents;

    public InsufficientBalanceException(String accountId, long missingCents) {
        super("Account " + accountId + " is short of " + missingCents + " cents");
        this.missingCents = missingCents;
    }

    public long missingCents() {
        return missingCents;
    }
}`,
        },
        {
          type: 'p',
          text: 'When you catch a low-level exception and throw a higher-level one, pass the original as the **cause**. This is called exception chaining or wrapping. The stack trace then shows both, with a `Caused by:` line, and nothing is lost. Throwing a new exception without the cause is one of the most common ways teams lose a day of debugging.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Wrapping.java',
          code: `import java.io.IOException;

public class Wrapping {
    static class InvoiceExportException extends RuntimeException {
        InvoiceExportException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    static void writePdf(String invoiceId) throws IOException {
        throw new IOException("disk full");
    }

    static void export(String invoiceId) {
        try {
            writePdf(invoiceId);
        } catch (IOException e) {
            throw new InvoiceExportException("Export failed for " + invoiceId, e);
        }
    }

    public static void main(String[] args) {
        try {
            export("INV-2026-042");
        } catch (InvoiceExportException e) {
            System.out.println(e.getMessage());
            System.out.println("caused by: " + e.getCause());
        }
    }
}`,
          highlight: [6, 18],
          output: `Export failed for INV-2026-042
caused by: java.io.IOException: disk full`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Catching InterruptedException',
          text: 'If you catch `InterruptedException` and don\'t rethrow it, restore the flag with `Thread.currentThread().interrupt()` before wrapping. Swallowing it hides a shutdown request from the code that runs your thread. See [Threads and synchronization](/java/threads-and-synchronization/).',
        },
      ],
    },
    {
      id: 'practices-and-spring',
      title: 'Good habits, and how Spring uses exceptions',
      blocks: [
        {
          type: 'list',
          items: [
            '**Don\'t swallow.** An empty `catch` block, or one that only prints, turns a failure into silent wrong behaviour.',
            '**Log or rethrow, not both.** Logging and rethrowing prints the same stack trace several times. Let one place (the boundary) log it.',
            '**Don\'t use exceptions for flow control.** Creating an exception captures a stack trace, which is slow, and a `try/catch` used as an `if` hides the intent. Check with `if`, or return an `Optional`.',
            '**Catch the narrowest type** you can handle. `catch (Exception e)` also catches the bugs you wanted to see.',
            '**Fail fast** on bad input with `IllegalArgumentException` or `Objects.requireNonNull`, at the start of the method.',
          ],
        },
        {
          type: 'p',
          text: 'Spring is built on unchecked exceptions. `JdbcTemplate` and Spring Data translate `SQLException` and JPA exceptions into the unchecked `DataAccessException` hierarchy, so a repository interface doesn\'t carry `throws SQLException`. Your own business exceptions should be unchecked too, and one `@RestControllerAdvice` turns them into HTTP responses. See [Error handling](/spring/error-handling/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskNotFoundException.java',
          code: `package com.example.tasks;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.NOT_FOUND)
public class TaskNotFoundException extends RuntimeException {
    public TaskNotFoundException(long taskId) {
        super("Task " + taskId + " not found");
    }
}`,
          caption: 'Thrown from a controller or service, Spring MVC answers 404 without any `try/catch`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '@Transactional and checked exceptions',
          text: 'By default, a `@Transactional` method rolls back on `RuntimeException` and `Error`, and **commits** on a checked exception. If a method throws a checked `PaymentDeclinedException`, the rows it wrote are kept unless you say `@Transactional(rollbackFor = PaymentDeclinedException.class)`. A classic interview question. See [Transactions](/spring/transactions/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentService.java',
          code: `package com.example.billing;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentService {

    public static class PaymentDeclinedException extends Exception {
        public PaymentDeclinedException(String reason) {
            super(reason);
        }
    }

    @Transactional(rollbackFor = PaymentDeclinedException.class)
    public void charge(String bookingId, long amountCents) throws PaymentDeclinedException {
        // save the payment attempt, call the provider...
        if (amountCents <= 0) {
            throw new PaymentDeclinedException("Invalid amount for " + bookingId);
        }
    }
}`,
          highlight: [15],
        },
      ],
    },
  ],
  takeaways: [
    'Everything thrown extends `Throwable`; `Error` is for the JVM, `Exception` for the application, `RuntimeException` for bugs and broken rules.',
    'Checked exceptions must be caught or declared; use them only for recoverable conditions the direct caller should handle.',
    'Use try-with-resources for anything `AutoCloseable`: resources close in reverse order and secondary failures become suppressed exceptions.',
    'When you wrap an exception, always pass the original as the cause.',
    'Spring prefers unchecked exceptions, and `@Transactional` rolls back only on unchecked ones unless you configure `rollbackFor`.',
  ],
  interview: [
    {
      q: 'What is the difference between checked and unchecked exceptions? Which do you use?',
      a: 'Checked exceptions extend `Exception` but not `RuntimeException`, and the compiler forces callers to catch or declare them. Unchecked ones, `RuntimeException` and `Error` subclasses, have no such rule. I use unchecked exceptions for almost everything, including business errors, because checked ones leak implementation details through signatures and don\'t compose with lambdas. I keep checked exceptions for the rare case where the direct caller can and must recover, and when I call an API that throws one I either handle it or wrap it in an unchecked exception with the cause.',
    },
    {
      q: 'What happens if both the body of a try-with-resources and `close()` throw?',
      a: 'The exception from the body is the one that propagates, and the exception from `close()` is added to it as a suppressed exception, readable with `getSuppressed()`. With a manual `finally`, the exception from `close()` would replace the original one and hide the real problem. Resources are also closed in reverse order of declaration, before any `catch` or `finally` of the same statement runs.',
    },
    {
      q: 'Does a `@Transactional` method roll back when it throws an exception?',
      a: 'Only for unchecked exceptions (`RuntimeException` and `Error`) by default. A checked exception leaves the transaction to commit, which surprises people. You change that per method with `rollbackFor` or `noRollbackFor`, or keep business exceptions unchecked, which is what most Spring code does.',
    },
    {
      q: 'Is `finally` always executed?',
      a: 'It runs when the `try` block completes normally, returns, or throws, including after a `catch`. It doesn\'t run if the JVM stops first, for example on `System.exit` or a crash, or if the thread is killed. A `return` inside `finally` overrides the `try`\'s return value and discards any exception in flight, so it should never be used.',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'FinallyReturn.java',
        code: `public class FinallyReturn {
    @SuppressWarnings("finally")
    static String status() {
        try {
            throw new IllegalStateException("boom");
        } finally {
            return "ok"; // the exception is lost
        }
    }

    public static void main(String[] args) {
        System.out.println(status());
    }
}`,
        output: 'ok',
      },
    },
  ],
  quiz: [
    {
      q: 'Which of these is a **checked** exception?',
      options: ['`IllegalArgumentException`', '`NullPointerException`', '`IOException`', '`OutOfMemoryError`'],
      answer: 2,
      explain: '`IOException` extends `Exception` directly, so it is checked. `IllegalArgumentException` and `NullPointerException` extend `RuntimeException`, and `OutOfMemoryError` is an `Error`: all three are unchecked.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizOrder.java',
        code: `public class QuizOrder {
    record Res(String name) implements AutoCloseable {
        public void close() {
            System.out.print(name + " ");
        }
    }

    public static void main(String[] args) {
        try (var a = new Res("A"); var b = new Res("B")) {
            System.out.print("body ");
        } finally {
            System.out.print("finally");
        }
    }
}`,
        output: 'body B A finally',
      },
      options: ['`body A B finally`', '`body B A finally`', '`body finally B A`', '`body finally A B`'],
      answer: 1,
      explain: 'Resources are closed in reverse order (B, then A), and they are closed before the `finally` block of the same statement runs.',
    },
    {
      q: 'A service catches `SQLException` and throws `new OrderException("Could not save order")`. What is wrong?',
      options: [
        'Nothing, that is the recommended pattern',
        'It should catch `Exception` instead',
        'The original exception is lost: pass it as the cause',
        '`OrderException` must be checked',
      ],
      answer: 2,
      explain: 'Wrapping is good, but without the cause (`new OrderException("...", e)`) the stack trace and the real database error disappear. Catching `Exception` would make it worse, and the new exception doesn\'t need to be checked.',
    },
    {
      q: 'Why does `catch (Exception e) {} catch (IOException e) {}` not compile?',
      options: [
        'Multi-catch syntax is required',
        'The second catch can never run, because the first already catches every `IOException`',
        '`IOException` must be caught first because it is checked',
        'You can\'t have two catch clauses',
      ],
      answer: 1,
      explain: 'Catch clauses are tried in order, and `IOException` is a subclass of `Exception`. The compiler rejects the unreachable clause. Put the more specific type first.',
    },
  ],
  sources: [
    { title: 'Java Language Specification, Chapter 11: Exceptions (Java SE 21)', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-11.html' },
    { title: 'The try-with-resources Statement (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html' },
    { title: 'Unchecked Exceptions: The Controversy (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/runtime.html' },
    { title: 'Spring Framework: Rolling Back a Declarative Transaction', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html' },
    { title: 'Spring Framework: DAO Support and exception translation', url: 'https://docs.spring.io/spring-framework/reference/data-access/dao.html' },
  ],
  related: ['spring/error-handling', 'spring/transactions', 'java/lambdas', 'build/error-handling'],
  glossary: [
    { term: 'Checked exception', definition: 'An exception the compiler forces you to catch or declare with `throws`: any `Exception` that is not a `RuntimeException`.' },
    { term: 'try-with-resources', definition: 'A `try` statement that declares `AutoCloseable` resources and closes them automatically, in reverse order, when the block ends.' },
    { term: 'Suppressed exception', definition: 'A secondary exception, usually from `close()`, attached to the primary one instead of replacing it; read it with `getSuppressed()`.' },
    { term: 'Exception chaining', definition: 'Wrapping a low-level exception in a higher-level one by passing it as the cause, so both appear in the stack trace.' },
  ],
};

export default lesson;

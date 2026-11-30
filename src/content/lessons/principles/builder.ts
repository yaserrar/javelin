import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'builder',
  title: 'Builder',
  summary: 'Build complex objects step by step without telescoping constructors: the classic builder, validation in `build()`, when a record and a static factory are enough, and the builders you already use in the JDK and Spring.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Recognise the **telescoping constructor** and JavaBeans-setter problems a builder solves',
    'Write a classic builder for an immutable object, with required fields and validation in `build()`',
    'Choose between a builder, a record with static factories and plain constructors',
    'Name the builders in the JDK and Spring (`StringBuilder`, `HttpRequest.newBuilder()`, `RestClient.builder()`, `UriComponentsBuilder`) and say what Lombok\'s `@Builder` generates',
  ],
  prerequisites: ['java/records', 'java/classes-and-objects'],
  sections: [
    {
      id: 'the-problem',
      title: 'The problem: constructors that keep growing',
      blocks: [
        {
          type: 'p',
          text: 'An invoice has a number and a customer (required), and then a due date, a currency, a discount, a note, a purchase-order reference and a flag for "send by email" (all optional). In TypeScript you would pass one options object and name every field at the call site. Java has no named arguments, so teams reach for one of two bad answers.',
        },
        {
          type: 'p',
          text: 'The first is the **telescoping constructor**: one constructor per combination, each calling the next with a default. It compiles, and nobody can read the call sites.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'Invoice.java',
          code: `import java.time.LocalDate;

public class Invoice {
    private final String number;
    private final String customer;
    private final LocalDate dueDate;
    private final String currency;
    private final int discountPercent;
    private final String note;
    private final boolean emailCopy;

    public Invoice(String number, String customer) {
        this(number, customer, null);
    }

    public Invoice(String number, String customer, LocalDate dueDate) {
        this(number, customer, dueDate, "MAD", 0);
    }

    public Invoice(String number, String customer, LocalDate dueDate,
                   String currency, int discountPercent) {
        this(number, customer, dueDate, currency, discountPercent, null, false);
    }

    public Invoice(String number, String customer, LocalDate dueDate, String currency,
                   int discountPercent, String note, boolean emailCopy) {
        this.number = number;
        this.customer = customer;
        this.dueDate = dueDate;
        this.currency = currency;
        this.discountPercent = discountPercent;
        this.note = note;
        this.emailCopy = emailCopy;
    }
}

// new Invoice("INV-7", "Amal", null, "MAD", 10, null, true);
// Is 10 the discount or the payment term? What does true mean?`,
          caption: 'Four constructors and the call site still needs a comment. Swap two `String` arguments and it compiles anyway.',
        },
        {
          type: 'p',
          text: 'The second is the **JavaBeans style**: a no-argument constructor and a setter per field. The call site is readable, but the object exists in a half-built state between `new` and the last setter, it can\'t be immutable, and nothing checks that the required fields were set.',
        },
        {
          type: 'compare',
          title: 'Named optional values: free in TypeScript, a pattern in Java',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type InvoiceOptions = {
  number: string;
  customer: string;
  dueDate?: Date;
  currency?: string;
  discountPercent?: number;
};

const invoice = createInvoice({
  number: 'INV-7',
  customer: 'Amal',
  discountPercent: 10,
});`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'fragment',
            code: `Invoice invoice = Invoice.builder("INV-7", "Amal")
        .discountPercent(10)
        .emailCopy(true)
        .build();`,
          },
          note: 'A builder is how Java gets named, optional, any-order arguments. That is why TypeScript developers rarely write builders and Java developers write them all the time.',
        },
      ],
    },
    {
      id: 'classic-builder',
      title: 'The classic builder',
      blocks: [
        {
          type: 'p',
          text: 'The structure, as popularised by *Effective Java* (item 2): the product has a **private** constructor that takes the builder; a `static` nested `Builder` class holds mutable copies of the fields with their defaults; each setter-like method returns `this` so calls chain (a **fluent interface**); `build()` creates the immutable product.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InvoiceDemo.java',
          code: `import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public class InvoiceDemo {
    record Line(String label, long cents) {}

    static final class Invoice {
        private final String number;
        private final String customer;
        private final LocalDate dueDate;
        private final String currency;
        private final int discountPercent;
        private final List<Line> lines;

        private Invoice(Builder b) {
            this.number = b.number;
            this.customer = b.customer;
            this.dueDate = b.dueDate;
            this.currency = b.currency;
            this.discountPercent = b.discountPercent;
            this.lines = List.copyOf(b.lines);
        }

        static Builder builder(String number, String customer) {
            return new Builder(number, customer);
        }

        long totalCents() {
            long sum = lines.stream().mapToLong(Line::cents).sum();
            return sum * (100 - discountPercent) / 100;
        }

        @Override
        public String toString() {
            return number + " for " + customer + ", due " + dueDate + ", "
                    + lines.size() + " lines, " + totalCents() + " " + currency;
        }

        static final class Builder {
            private final String number;
            private final String customer;
            private LocalDate dueDate;
            private String currency = "MAD";
            private int discountPercent;
            private final List<Line> lines = new ArrayList<>();

            private Builder(String number, String customer) {
                this.number = number;
                this.customer = customer;
            }

            Builder dueDate(LocalDate dueDate) { this.dueDate = dueDate; return this; }
            Builder currency(String currency) { this.currency = currency; return this; }
            Builder discountPercent(int p) { this.discountPercent = p; return this; }
            Builder line(String label, long cents) { lines.add(new Line(label, cents)); return this; }

            Invoice build() {
                return new Invoice(this);
            }
        }
    }

    public static void main(String[] args) {
        Invoice invoice = Invoice.builder("INV-7", "Amal")
                .dueDate(LocalDate.of(2026, 12, 31))
                .line("Design review", 150_000)
                .line("Hosting, December", 50_000)
                .discountPercent(10)
                .build();
        System.out.println(invoice);
    }
}`,
          output: 'INV-7 for Amal, due 2026-12-31, 2 lines, 180000 MAD',
        },
        {
          type: 'list',
          items: [
            '**Required values go in the builder\'s entry point** (`builder(number, customer)`), so you can\'t forget them. Optional ones get a method each, with defaults set on the builder\'s fields.',
            'The builder can do more than set fields: `line(...)` **accumulates** values, which a constructor can\'t express nicely.',
            'The product is immutable: its fields are `final` and the list is copied with `List.copyOf`, so reusing or changing the builder later doesn\'t change an invoice already built.',
            'The builder is mutable and **not thread-safe**. Create it, chain it, build, throw it away.',
          ],
        },
      ],
    },
    {
      id: 'validation-in-build',
      title: 'Validation belongs in build()',
      blocks: [
        {
          type: 'p',
          text: 'A builder lets the caller set values in any order, so individual setters can\'t check rules that involve several fields ("a discount above 50% needs a note"). Check everything once, in `build()` or in the product\'s constructor, and throw before an invalid object exists. Same rule as a record\'s compact constructor: [make invalid states unrepresentable](/java/records/#compact-constructor).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'BookingBuilderDemo.java',
          code: `import java.time.LocalDate;

public class BookingBuilderDemo {
    record Booking(String guest, LocalDate checkIn, LocalDate checkOut, int guests) {}

    static final class BookingBuilder {
        private String guest;
        private LocalDate checkIn;
        private LocalDate checkOut;
        private int guests = 1;

        BookingBuilder guest(String guest) { this.guest = guest; return this; }
        BookingBuilder checkIn(LocalDate d) { this.checkIn = d; return this; }
        BookingBuilder checkOut(LocalDate d) { this.checkOut = d; return this; }
        BookingBuilder guests(int n) { this.guests = n; return this; }

        Booking build() {
            if (guest == null || checkIn == null || checkOut == null) {
                throw new IllegalStateException("guest, checkIn and checkOut are required");
            }
            if (!checkOut.isAfter(checkIn)) {
                throw new IllegalStateException("checkOut must be after checkIn");
            }
            return new Booking(guest, checkIn, checkOut, guests);
        }
    }

    public static void main(String[] args) {
        var ok = new BookingBuilder()
                .guest("Youssef")
                .checkIn(LocalDate.of(2026, 7, 1))
                .checkOut(LocalDate.of(2026, 7, 4))
                .guests(2)
                .build();
        System.out.println(ok);

        try {
            new BookingBuilder()
                    .guest("Sara")
                    .checkIn(LocalDate.of(2026, 7, 4))
                    .checkOut(LocalDate.of(2026, 7, 1))
                    .build();
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [17, 18, 19, 20, 21, 22, 23, 24],
          output: `Booking[guest=Youssef, checkIn=2026-07-01, checkOut=2026-07-04, guests=2]
checkOut must be after checkIn`,
          caption: 'A builder can produce a record. The record stays a plain value; the builder adds the readable, step-by-step construction.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A builder moves some errors from compile time to run time',
          text: 'With a constructor, forgetting an argument doesn\'t compile. With a builder, forgetting `.checkOut(...)` compiles fine and fails in `build()`. Put truly required values in the entry point (`builder(number, customer)`) and keep `build()` checks for cross-field rules. A **step builder** (each step returns a different interface, so the next required call is forced by the types) fixes this fully, at the cost of many small interfaces; it is rarely worth it.',
        },
      ],
    },
    {
      id: 'records-and-factories',
      title: 'Builder, record or static factory?',
      blocks: [
        {
          type: 'p',
          text: 'Most objects don\'t need a builder. A record with three required components is clearest with its constructor. A few named variants read best as **static factory methods** (see [Factory](/principles/factory/)), and small changes to an existing value read best as **withers**, methods that return a copy with one component changed.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'TaskValueDemo.java',
          code: `import java.time.LocalDate;

public class TaskValueDemo {
    enum Priority { LOW, NORMAL, HIGH }

    record TaskDraft(String title, Priority priority, LocalDate dueDate) {
        TaskDraft {
            if (title == null || title.isBlank()) {
                throw new IllegalArgumentException("title is required");
            }
        }

        static TaskDraft of(String title) {
            return new TaskDraft(title, Priority.NORMAL, null);
        }

        static TaskDraft urgent(String title, LocalDate dueDate) {
            return new TaskDraft(title, Priority.HIGH, dueDate);
        }

        TaskDraft withDueDate(LocalDate dueDate) {
            return new TaskDraft(title, priority, dueDate);
        }
    }

    public static void main(String[] args) {
        var draft = TaskDraft.of("Write the release notes");
        var dated = draft.withDueDate(LocalDate.of(2026, 12, 15));
        var hotfix = TaskDraft.urgent("Fix login redirect", LocalDate.of(2026, 11, 30));

        System.out.println(draft);
        System.out.println(dated);
        System.out.println(hotfix);
    }
}`,
          output: `TaskDraft[title=Write the release notes, priority=NORMAL, dueDate=null]
TaskDraft[title=Write the release notes, priority=NORMAL, dueDate=2026-12-15]
TaskDraft[title=Fix login redirect, priority=HIGH, dueDate=2026-11-30]`,
        },
        {
          type: 'table',
          head: ['Situation', 'Prefer'],
          rows: [
            ['2–4 values, all required', 'a constructor or a record'],
            ['a few well-known variants', 'static factories with names (`TaskDraft.urgent(...)`)'],
            ['change one field of an existing value', 'a wither (`withDueDate(...)`) on a record'],
            ['many optional values, or values added step by step (lines, headers)', 'a builder'],
            ['an object that is configured once and then used (a client, a request)', 'a builder; this is what libraries do'],
          ],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Lombok @Builder',
          text: 'Many codebases annotate a class (or a record) with Lombok\'s `@Builder`, which generates at compile time the nested builder, one method per field, `build()` and a static `builder()` method. It saves typing but hides the parts that matter: there is no validation unless you write the constructor yourself, every field becomes optional, and `@Builder.Default` is needed for defaults. Know what it generates; this course writes builders by hand.',
        },
      ],
    },
    {
      id: 'builders-in-jdk-and-spring',
      title: 'Builders you already use',
      blocks: [
        {
          type: 'p',
          text: 'Interviewers like "where have you seen this pattern?". The JDK and Spring are full of builders, mostly for objects configured once and then used.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'JdkBuilders.java',
          code: `import java.net.URI;
import java.net.http.HttpRequest;
import java.time.Duration;
import java.util.List;

public class JdkBuilders {
    public static void main(String[] args) {
        // StringBuilder: a mutable buffer you append to, then turn into a String
        var csv = new StringBuilder("id,title\\n");
        var titles = List.of("Plan sprint", "Review PR");
        for (int i = 0; i < titles.size(); i++) {
            csv.append(i + 1).append(',').append(titles.get(i)).append('\\n');
        }
        System.out.print(csv.toString());

        // java.net.http: an immutable request built step by step
        HttpRequest request = HttpRequest.newBuilder(URI.create("https://api.taskflow.ma/tasks"))
                .timeout(Duration.ofSeconds(5))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\\"title\\":\\"Plan sprint\\"}"))
                .build();
        System.out.println(request.method() + " " + request.uri());
        System.out.println(request.headers().firstValue("Content-Type").orElseThrow());
    }
}`,
          output: `id,title
1,Plan sprint
2,Review PR
POST https://api.taskflow.ma/tasks
application/json`,
          caption: '`StringBuilder` is a builder in the loose sense (append, then `toString()`); `HttpRequest.Builder` is the textbook one. `Stream.builder()` and `Locale.Builder` are others.',
        },
        {
          type: 'p',
          text: 'In Spring, `RestClient.builder()` configures an HTTP client once (base URL, default headers, interceptors) and `build()` gives you an immutable, thread-safe client. In a Boot app, inject the auto-configured `RestClient.Builder` instead of calling `RestClient.builder()`: Boot pre-configures it with Jackson, timeouts and observability (see [Calling other APIs](/spring/http-clients/)). `UriComponentsBuilder` builds URLs with correct encoding.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ExchangeRateClient.java',
          code: `package com.example.billing;

import java.math.BigDecimal;
import java.net.URI;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

@Component
class ExchangeRateClient {

    record Rate(String from, String to, BigDecimal value) {}

    private final RestClient restClient;

    ExchangeRateClient(RestClient.Builder builder) {
        this.restClient = builder
                .baseUrl("https://rates.example.com")
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
    }

    Rate rate(String from, String to) {
        return restClient.get()
                .uri("/rates/{from}/{to}", from, to)
                .retrieve()
                .body(Rate.class);
    }

    static URI tasksLink(long projectId, String search) {
        return UriComponentsBuilder.fromUriString("https://api.taskflow.ma")
                .path("/projects/{id}/tasks")
                .queryParam("status", "OPEN")
                .queryParam("q", search)
                .encode()
                .buildAndExpand(projectId)
                .toUri();
    }
}`,
          highlight: [17, 18, 19, 20, 21, 32, 33, 34, 35, 36, 37, 38],
          output: 'https://api.taskflow.ma/projects/42/tasks?status=OPEN&q=Amal%20%26%20Karim',
          caption: 'The output is `tasksLink(42, "Amal & Karim")`: the builder encodes the space and the `&`. The request itself is a builder chain too (`get().uri(...).retrieve()`).',
        },
        {
          type: 'list',
          items: [
            '`ResponseEntity.created(uri).header(...).body(dto)` in controllers.',
            '`MockMvcRequestBuilders.post("/tasks").contentType(...).content(...)` in web tests.',
            'Spring Security\'s `http.authorizeHttpRequests(...)` configuration DSL and `User.withUsername("amal").password(...).roles("ADMIN").build()`.',
            'Jackson 3\'s `JsonMapper.builder()...build()`: in Jackson 3 mappers are immutable and configured only through the builder.',
          ],
        },
      ],
    },
    {
      id: 'when-not',
      title: 'When not to use a builder',
      blocks: [
        {
          type: 'list',
          items: [
            '**Few values, all required.** A constructor or record is shorter and the compiler checks completeness.',
            '**Entities.** JPA wants a no-argument constructor and mutable state; a builder on an entity tends to bypass the domain methods that keep it consistent. Build DTOs and values, not entities.',
            '**As a substitute for design.** A builder with 25 optional fields often hides several concepts. Group them into smaller records (`Address`, `PaymentTerms`) first.',
            '**Reused builders.** Building twice from the same builder is fine only if `build()` copies mutable state (like `List.copyOf` above). Never share a builder between threads.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'What the pattern really buys',
          text: 'The Gang of Four describe Builder as separating the construction of a complex object from its representation. In everyday Java the value is narrower and very concrete: readable call sites for many optional values, immutability of the result, and one place to validate.',
        },
      ],
    },
  ],
  takeaways: [
    'A builder replaces telescoping constructors and half-built JavaBeans with readable, named, any-order construction of an immutable object.',
    'Required values go in the builder\'s entry point; cross-field rules are checked once, in `build()`, before the object exists.',
    'For few or all-required values, prefer a constructor or a record, plus static factories and withers for variants.',
    'The JDK (`StringBuilder`, `HttpRequest.newBuilder()`) and Spring (`RestClient.Builder`, `UriComponentsBuilder`, `ResponseEntity`, `MockMvcRequestBuilders`) use builders for objects configured once and then used.',
    'Lombok\'s `@Builder` generates the boilerplate but no validation; know what it writes.',
  ],
  interview: [
    {
      q: 'What problem does the builder pattern solve, and how do you implement it?',
      a: 'It solves construction of objects with many optional parameters, where telescoping constructors become unreadable and error-prone (same-typed arguments in the wrong order still compile) and setters leave the object mutable and half-built. I write a private constructor that takes a static nested `Builder`, required values in the `builder(...)` entry point, one fluent method per optional value returning `this`, and a `build()` that validates and returns an immutable object, copying mutable collections.',
    },
    {
      q: 'Would you use a builder or a record?',
      a: 'They solve different things and combine well. For a value with a few required components, a record alone is best: the compiler checks every argument and the compact constructor validates. When a value has many optional parts, or is assembled step by step, I add a builder that produces the record. For a couple of variants, static factories like `TaskDraft.urgent(...)` and withers are lighter than a builder.',
    },
    {
      q: 'Where do Spring and the JDK use builders?',
      a: 'JDK: `StringBuilder`, `HttpRequest.newBuilder()`, `Stream.builder()`, `Locale.Builder`. Spring: `RestClient.builder()` (and Boot\'s pre-configured `RestClient.Builder` bean, which you inject), `UriComponentsBuilder`, `ResponseEntity.created(...).body(...)`, `MockMvcRequestBuilders` in tests and Spring Security\'s `User.withUsername(...)`. They\'re all objects you configure once and then use, which is where a builder shines.',
    },
    {
      q: 'What does Lombok\'s `@Builder` generate, and what is the catch?',
      a: 'A static `builder()` method, a nested builder class with a field and a fluent method for each field, and a `build()` that calls an all-arguments constructor. The catch: it validates nothing, every field becomes optional, and default values need `@Builder.Default`. If invariants matter, I write the constructor with the checks and let the builder call it, or write the builder by hand.',
    },
  ],
  quiz: [
    {
      q: 'Why is `new Invoice("INV-7", "Amal", null, "MAD", 10, null, true)` a problem?',
      options: [
        'It is slower than a builder',
        'The call site doesn\'t say what each value means, and swapped arguments of the same type still compile',
        'Java doesn\'t allow `null` arguments',
        'Constructors can\'t have more than five parameters',
      ],
      answer: 1,
      explain: 'The issue is readability and safety, not speed: positional arguments carry no names, and two `String`s in the wrong order compile. A builder names each value at the call site.',
    },
    {
      q: 'Where should a rule like "checkOut must be after checkIn" be checked in a builder?',
      options: [
        'In `checkOut(...)`, when the value is set',
        'In `build()` (or the product\'s constructor), once all values are known',
        'In the caller, before calling the builder',
        'Nowhere: builders shouldn\'t validate',
      ],
      answer: 1,
      explain: 'Setters can be called in any order, so `checkOut(...)` may run before `checkIn(...)`. Only `build()` sees all values, and it runs before the object exists.',
    },
    {
      q: 'A value has three required components and no optional ones. What do you write?',
      options: [
        'A builder, for consistency',
        'A record (or a constructor), validated in the compact constructor',
        'A JavaBean with setters',
        'A Lombok `@Builder` class',
      ],
      answer: 1,
      explain: 'With all values required, a constructor is already readable enough and the compiler enforces completeness. A builder would move "forgot a value" from a compile error to a run-time exception.',
    },
    {
      q: 'In a Spring Boot app, how should you create a `RestClient` for a remote service?',
      options: [
        'Call `RestClient.create()` in every method',
        'Inject Boot\'s `RestClient.Builder`, set the base URL and headers, call `build()` once and keep the client',
        'Use `new RestTemplate()`',
        'Create a new builder for each request',
      ],
      answer: 1,
      explain: 'Boot\'s builder comes pre-configured (Jackson, timeouts, observability), and the built `RestClient` is thread-safe and meant to be reused. `RestTemplate` is deprecated for removal in Framework 7.1.',
    },
  ],
  sources: [
    { title: 'Builder (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/builder' },
    {
      title: 'HttpRequest.Builder (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpRequest.Builder.html',
    },
    {
      title: 'Spring Framework reference: REST clients (RestClient)',
      url: 'https://docs.spring.io/spring-framework/reference/integration/rest-clients.html',
    },
    {
      title: 'Spring Framework reference: URI links (UriComponentsBuilder)',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-uri-building.html',
    },
    { title: 'Effective Java, 3rd edition (Joshua Bloch, publisher page)', url: 'https://www.informit.com/store/effective-java-9780134685991' },
  ],
  related: ['principles/factory', 'java/records', 'java/immutability', 'spring/http-clients'],
  glossary: [
    {
      term: 'Builder',
      definition: 'A helper object that collects the values of a complex object step by step and creates the (usually immutable) object in a final `build()` call.',
    },
    {
      term: 'Telescoping constructor',
      definition: 'A chain of overloaded constructors, each adding one more parameter and delegating to the next, used to simulate optional arguments.',
    },
    {
      term: 'Fluent interface',
      definition: 'An API whose methods return an object (often `this`) so calls can be chained into a readable sentence.',
    },
  ],
};

export default lesson;

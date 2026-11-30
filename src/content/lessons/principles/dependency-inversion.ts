import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'dependency-inversion',
  title: 'Dependency inversion',
  summary: 'Make business rules own the interfaces that infrastructure implements, and be able to explain, crisply, the difference between dependency inversion, dependency injection and inversion of control.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'State both rules of the dependency inversion principle and what is actually "inverted"',
    'Refactor a service that creates its own JDBC and SMTP classes into one that depends on **ports** it owns',
    'Explain DIP vs DI vs IoC vs an IoC container, with an example of each',
    'Wire ports and adapters in Spring (profiles, `@Primary`, `@Qualifier`) and compare with NestJS injection tokens',
  ],
  prerequisites: ['principles/interface-segregation', 'java/abstract-classes-and-interfaces'],
  sections: [
    {
      id: 'the-principle',
      title: 'Two rules, and what gets inverted',
      blocks: [
        {
          type: 'p',
          text: 'Robert C. Martin\'s **dependency inversion principle** (DIP), the D in SOLID, has two parts:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**High-level modules should not depend on low-level modules. Both should depend on abstractions.**',
            '**Abstractions should not depend on details. Details should depend on abstractions.**',
          ],
        },
        {
          type: 'p',
          text: '"High-level" means policy: the business rules that make the application worth having (send a reminder when an invoice is 7 days overdue). "Low-level" means detail: the database driver, the SMTP client, the payment SDK. In a naive design the policy calls the detail, so the policy\'s source code imports the detail and depends on it. **The flow of control and the source-code dependency point the same way.**',
        },
        {
          type: 'p',
          text: 'DIP inverts the second arrow. The policy declares an interface in its own package ("I need something that can send a reminder"), and the detail implements it. At runtime the policy still calls the SMTP code, but at compile time the SMTP code depends on the policy, not the other way around.',
        },
        {
          type: 'table',
          head: ['', 'Without DIP', 'With DIP'],
          rows: [
            ['Runtime call', '`OverdueReminders` → `SmtpMailer`', '`OverdueReminders` → `SmtpReminderSender`'],
            ['Source dependency', '`billing` imports `smtp`', '`smtp` imports `billing` (implements `ReminderSender`)'],
            ['Who owns the interface', 'nobody, or the infrastructure', 'the business code (`billing`)'],
            ['Changing the mail vendor', 'edit and retest the business code', 'write a new adapter; business code untouched'],
          ],
        },
      ],
    },
    {
      id: 'before-after',
      title: 'Before and after: an overdue-invoice reminder',
      blocks: [
        {
          type: 'p',
          text: 'Here is the version most codebases start with. The business rule creates its own infrastructure:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'OverdueReminders.java',
          code: `import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

class SmtpMailer {
    SmtpMailer(String host, int port) { /* open an SMTP session */ }
    void sendMail(String to, String subject, String body) { /* ... */ }
}

class JdbcInvoiceDao {
    private final String url;

    JdbcInvoiceDao(String url) { this.url = url; }

    List<String[]> findOverdue(LocalDate date) throws SQLException {
        try (var connection = DriverManager.getConnection(url);
             var statement = connection.prepareStatement(
                     "select number, email from invoice where due_on < ? and paid = false")) {
            statement.setObject(1, date);
            var rs = statement.executeQuery();
            var rows = new ArrayList<String[]>();
            while (rs.next()) rows.add(new String[] {rs.getString(1), rs.getString(2)});
            return rows;
        }
    }
}

public class OverdueReminders {
    private final JdbcInvoiceDao dao = new JdbcInvoiceDao("jdbc:postgresql://db/billing");
    private final SmtpMailer mailer = new SmtpMailer("smtp.taskflow.ma", 587);

    public int sendAll(LocalDate today) throws SQLException {          // SQL leaks into the policy
        var rows = dao.findOverdue(today);
        for (var row : rows) {
            mailer.sendMail(row[1], "Invoice " + row[0] + " is overdue", "Please pay.");
        }
        return rows.size();
    }
}`,
          highlight: [31, 32, 34],
          caption: 'You can\'t test the rule without a database and a mail server, can\'t switch to SMS, and `SQLException` and `String[]` rows have leaked into business code.',
        },
        {
          type: 'p',
          text: 'Now invert it. The billing code declares two small interfaces, often called **ports**, in its own vocabulary: `OverdueInvoices` and `ReminderSender`. Infrastructure provides **adapters** that implement them. The wiring below is done by hand in `main`: no framework involved.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ReminderPorts.java',
          code: `import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

public class ReminderPorts {
    // ---- billing: the policy and the interfaces it owns
    record OverdueInvoice(String number, String customerEmail, long amountCentimes, LocalDate dueOn) {}

    interface OverdueInvoices {
        List<OverdueInvoice> dueBefore(LocalDate date);
    }

    interface ReminderSender {
        void send(String to, String subject, String body);
    }

    static class OverdueReminders {
        private final OverdueInvoices invoices;
        private final ReminderSender sender;

        OverdueReminders(OverdueInvoices invoices, ReminderSender sender) {
            this.invoices = invoices;
            this.sender = sender;
        }

        int sendAll(LocalDate today) {
            var overdue = invoices.dueBefore(today);
            for (var invoice : overdue) {
                long days = ChronoUnit.DAYS.between(invoice.dueOn(), today);
                sender.send(invoice.customerEmail(),
                        "Invoice " + invoice.number() + " is " + days + " days overdue",
                        String.format("Amount due: %.2f MAD", invoice.amountCentimes() / 100.0));
            }
            return overdue.size();
        }
    }

    // ---- infrastructure: details that implement the ports (stand-ins here)
    record InMemoryInvoices(List<OverdueInvoice> rows) implements OverdueInvoices {
        public List<OverdueInvoice> dueBefore(LocalDate date) {
            return rows.stream().filter(i -> i.dueOn().isBefore(date)).toList();
        }
    }

    static class ConsoleSender implements ReminderSender {
        public void send(String to, String subject, String body) {
            System.out.println("to " + to + " | " + subject + " | " + body);
        }
    }

    public static void main(String[] args) {
        var invoices = new InMemoryInvoices(List.of(
                new OverdueInvoice("INV-0040", "karim@atlas.ma", 95640, LocalDate.of(2026, 11, 14)),
                new OverdueInvoice("INV-0041", "sara@souk.ma", 12000, LocalDate.of(2026, 12, 10))));

        // Dependency injection by hand: the caller chooses the implementations
        var reminders = new OverdueReminders(invoices, new ConsoleSender());
        System.out.println(reminders.sendAll(LocalDate.of(2026, 11, 28)) + " reminder(s) sent");
    }
}`,
          highlight: [9, 13, 21],
          output: `to karim@atlas.ma | Invoice INV-0040 is 14 days overdue | Amount due: 956.40 MAD
1 reminder(s) sent`,
          caption: 'The rule is now testable with in-memory stand-ins, and a JDBC or SMS adapter is a new class that implements a port.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Rule 2: abstractions must not depend on details',
          text: 'A port that returns a `ResultSet`, takes a `MimeMessage` or exposes a JPA entity with lazy collections is an abstraction shaped by one detail. Every other adapter now has to fake that detail. Name ports in business terms (`OverdueInvoice`, `send(to, subject, body)`) and keep vendor types inside the adapter.',
        },
      ],
    },
    {
      id: 'dip-di-ioc',
      title: 'DIP vs DI vs IoC: the interview classic',
      blocks: [
        {
          type: 'p',
          text: 'Interviewers love this question because most candidates blur the three terms. They are related but sit at different levels: a design principle, a technique, and a broad style of control.',
        },
        {
          type: 'table',
          head: ['Term', 'What it is', 'Example'],
          rows: [
            ['**Inversion of control (IoC)**', 'A broad idea: a framework calls *your* code, instead of your code calling a library. "Don\'t call us, we\'ll call you."', 'Spring MVC calls your controller method; JUnit calls your `@Test` methods; a servlet container calls `doGet`.'],
            ['**Dependency injection (DI)**', 'A technique, and one specific form of IoC: an object receives its collaborators from outside (constructor, setter) instead of creating or looking them up.', '`new OverdueReminders(invoices, sender)`, by hand or by a container.'],
            ['**IoC container**', 'A tool that does DI (and manages lifecycle) for you, from configuration.', 'Spring\'s `ApplicationContext`; NestJS\'s module system; Guice.'],
            ['**Dependency inversion (DIP)**', 'A design principle about the *direction* of source-code dependencies and who owns abstractions.', '`billing` owns `ReminderSender`; the SMTP adapter implements it.'],
          ],
        },
        {
          type: 'p',
          text: 'The clearest way to show they are different is that each can exist without the others:',
        },
        {
          type: 'list',
          items: [
            '**DI without DIP**: `OverdueReminders(SmtpMailer mailer)` receives a concrete class through its constructor. It is injected, but the policy still depends on the detail.',
            '**DIP without a container**: the `ReminderPorts` example above. Interfaces owned by the policy, wired by hand in `main` (sometimes called *pure DI*). A container only saves the wiring code at scale.',
            '**IoC without DI**: a template method or an event listener. The framework calls you, but nothing is injected.',
          ],
        },
        {
          type: 'p',
          text: 'Martin Fowler coined "dependency injection" in 2004 precisely because people were using "inversion of control" for containers, and he found it too generic a term. A good one-line answer: *IoC is the general idea, DI is one way to achieve it for dependencies, a container automates DI, and DIP tells you which way the dependencies should point.*',
        },
      ],
    },
    {
      id: 'spring-wiring',
      title: 'How Spring wires ports and adapters',
      blocks: [
        {
          type: 'p',
          text: 'In Spring, the policy is a `@Service` whose constructor takes the port interfaces. Component scanning finds the adapters, and Spring injects whichever bean implements each interface. The service never names an implementation.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ReminderSender.java',
          code: `package com.taskflow.billing;

/** A port owned by billing. Adapters live in com.taskflow.billing.infra. */
public interface ReminderSender {
    void send(String to, String subject, String body);
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'OverdueReminders.java',
          code: `package com.taskflow.billing;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class OverdueReminders {

    public interface OverdueInvoices {                       // a second port, nested for brevity
        List<Overdue> dueBefore(LocalDate date);

        record Overdue(String number, String customerEmail) {}
    }

    private final OverdueInvoices invoices;
    private final ReminderSender sender;
    private final Clock clock;

    public OverdueReminders(OverdueInvoices invoices, ReminderSender sender, Clock clock) {
        this.invoices = invoices;
        this.sender = sender;
        this.clock = clock;
    }

    public int sendAll() {
        var overdue = invoices.dueBefore(LocalDate.now(clock));
        overdue.forEach(i -> sender.send(i.customerEmail(), "Invoice " + i.number() + " is overdue", "Please pay."));
        return overdue.size();
    }
}`,
          caption: 'Even the current time is a dependency. Boot doesn\'t define a `Clock` bean: declare `@Bean Clock clock() { return Clock.systemUTC(); }` once, and tests pass `Clock.fixed(...)`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'HttpReminderSender.java',
          code: `package com.taskflow.billing.infra;

import com.taskflow.billing.ReminderSender;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
@Profile("!dev")
class HttpReminderSender implements ReminderSender {          // the detail depends on the port
    private final RestClient client;

    HttpReminderSender(RestClient.Builder builder, @Value("\${taskflow.messaging.base-url}") String baseUrl) {
        this.client = builder.baseUrl(baseUrl).build();
    }

    @Override
    public void send(String to, String subject, String body) {
        client.post()
                .uri("/messages")
                .body(new MessageRequest(to, subject, body))
                .retrieve()
                .toBodilessEntity();
    }

    record MessageRequest(String to, String subject, String body) {}
}`,
          highlight: [3, 11],
          caption: 'The `import` arrow points from `infra` to `billing`: that is the inversion. With the `dev` profile, a logging adapter would replace this one.',
        },
        {
          type: 'list',
          items: [
            '**One implementation**: injected automatically by type.',
            '**Several, one default**: mark the default `@Primary`; a specific injection point can ask for another with `@Qualifier("sms")`.',
            '**Chosen by environment**: `@Profile("dev")`, or `@ConditionalOnProperty` in a `@Configuration` class.',
            '**All of them**: inject `List<ReminderSender>` (see [Open/closed](/principles/open-closed/#spring-plugins)).',
            '**Third-party classes** you can\'t annotate: declare them with a `@Bean` method in a `@Configuration` class.',
          ],
        },
      ],
    },
    {
      id: 'nestjs',
      title: 'Coming from NestJS: tokens vs types',
      blocks: [
        {
          type: 'compare',
          title: 'Injecting an interface',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `export interface ReminderSender {
  send(to: string, subject: string, body: string): Promise<void>;
}
export const REMINDER_SENDER = Symbol('REMINDER_SENDER');

@Module({
  providers: [
    OverdueReminders,
    { provide: REMINDER_SENDER, useClass: HttpReminderSender },
  ],
})
export class BillingModule {}

@Injectable()
export class OverdueReminders {
  constructor(
    @Inject(REMINDER_SENDER) private readonly sender: ReminderSender,
  ) {}
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `public interface ReminderSender {
    void send(String to, String subject, String body);
}

@Component
class HttpReminderSender implements ReminderSender { ... }

@Service
public class OverdueReminders {
    public OverdueReminders(ReminderSender sender) { ... }
}`,
          },
          note: 'TypeScript interfaces are erased at runtime, so Nest needs a token (or an abstract class) to know what to inject. Java interfaces exist at runtime, so Spring injects by type: the interface itself is the token.',
        },
        {
          type: 'p',
          text: 'The trap for Nest developers is the opposite one: there is no module `providers` array to edit in Spring. Any `@Component` under the application\'s base package is found by scanning. If two classes implement the same port, neither is `@Primary` and no `@Qualifier` (or matching parameter name) picks one, startup fails with "expected single matching bean but found 2". That error is the Spring equivalent of a missing token.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'What to invert, and what not to',
      blocks: [
        {
          type: 'p',
          text: 'DIP adds a type and a level of indirection. Spend it on dependencies that are **volatile** (likely to change) or **slow and external** (they make tests slow or flaky): databases, message brokers, email and SMS vendors, payment providers, other teams\' services, the clock.',
        },
        {
          type: 'list',
          items: [
            '**Don\'t invert stable dependencies.** Nobody writes a port for `String`, `java.time.LocalDate` or `List`. They won\'t change under you.',
            '**Don\'t invert pure domain code.** `InvoiceCalculator` has no I/O; depend on the class directly.',
            '**Testability alone is a weak reason.** Mockito can mock concrete classes. The strong reason is protecting business rules from changes in details, and being able to swap them.',
            '**Watch for leaky ports.** If the interface mirrors one vendor\'s API, you have indirection without inversion.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'From DIP to architecture',
          text: 'Apply DIP at the boundary of the whole application and you get hexagonal architecture (ports and adapters) and Clean Architecture: the domain at the centre owns its ports, and everything else plugs in from outside. See [Hexagonal architecture](/principles/hexagonal-architecture/).',
        },
        {
          type: 'p',
          text: 'For the "example from your own code" question, a vendor switch is the best story: "Our notification code called the SendGrid SDK directly from three services. We introduced a `NotificationSender` port owned by the domain, wrapped SendGrid in an adapter, and when we moved vendors we wrote one new adapter and deleted the old one. No business code changed, and the domain tests never needed network access."',
        },
      ],
    },
  ],
  takeaways: [
    'DIP: high-level policy and low-level details both depend on abstractions, and the abstractions are owned by the policy.',
    'What is inverted is the source-code dependency: the adapter imports the business package, not the reverse.',
    'IoC is the general idea (the framework calls you), DI is a technique for supplying dependencies, a container automates DI, DIP is about dependency direction.',
    'Spring injects by interface type; resolve several implementations with `@Primary`, `@Qualifier`, profiles or `List<T>`.',
    'Invert volatile and external dependencies (DB, vendors, clock), not stable ones, and keep vendor types out of ports.',
  ],
  interview: [
    {
      q: 'What is the difference between dependency inversion, dependency injection and inversion of control?',
      a: 'Inversion of control is the broad idea that a framework calls your code instead of you calling it, as with controllers or JUnit tests. Dependency injection is one form of it: an object receives its collaborators through its constructor instead of creating them, and an IoC container like Spring automates that wiring. Dependency inversion is a design principle: business code should depend on abstractions it owns, and infrastructure should implement them. You can inject a concrete class (DI without DIP) or apply DIP and wire by hand in `main` (DIP without a container).',
    },
    {
      q: 'What exactly is "inverted" in the dependency inversion principle?',
      a: 'The direction of the source-code dependency relative to the flow of control. At runtime the business service still calls the database or mail adapter, but at compile time the adapter depends on an interface declared by the business module. So changing the adapter, or the vendor behind it, doesn\'t require recompiling or retesting the business rules.',
    },
    {
      q: 'How does Spring support DIP, and how is that different from NestJS?',
      a: 'The service declares constructor parameters of interface types, component scanning finds the classes that implement them, and Spring injects by type; `@Primary`, `@Qualifier`, profiles and conditions choose between several adapters. In NestJS interfaces vanish at runtime, so you register a provider under a token and use `@Inject(TOKEN)`. In Spring the interface type itself is the key, and there is no providers array to keep in sync.',
    },
    {
      q: 'Give an example of applying DIP in your own code.',
      a: 'A good shape: "Our reminder job called the SMTP client and JDBC directly, so its tests needed a database and a mail server. I introduced `OverdueInvoices` and `ReminderSender` ports in the billing package, moved JDBC and SMTP into adapters, and injected a `Clock`. The rule got fast unit tests, and when we added WhatsApp reminders it was a new adapter, not a change to billing."',
    },
  ],
  quiz: [
    {
      q: 'In a DIP design, where should the `ReminderSender` interface live?',
      options: [
        'Next to the SMTP implementation, in the infrastructure package',
        'In the business (billing) package that uses it',
        'In a shared `common` module used by every service',
        'It doesn\'t matter, as long as there is an interface',
      ],
      answer: 1,
      explain: 'The abstraction is owned by the high-level policy, so the adapter depends on the business package. An interface that lives with the implementation keeps the business code depending on the infrastructure package: indirection without inversion.',
    },
    {
      q: '`OverdueReminders(SmtpMailer mailer)` receives a concrete `SmtpMailer` through its constructor, wired by Spring. Which is true?',
      options: [
        'It follows DIP because Spring injects the dependency',
        'It uses dependency injection but does not follow DIP',
        'It follows neither DI nor DIP',
        'It is inversion of control, so it follows DIP',
      ],
      answer: 1,
      explain: 'Receiving dependencies from outside is DI. DIP is about depending on an abstraction the policy owns; a concrete `SmtpMailer` parameter still ties the policy to the detail.',
    },
    {
      q: 'Why does NestJS need injection tokens for interfaces while Spring doesn\'t?',
      options: [
        'Spring uses XML configuration under the hood',
        'TypeScript interfaces are erased at runtime; Java interfaces are real runtime types',
        'NestJS doesn\'t support constructor injection',
        'Spring only injects concrete classes',
      ],
      answer: 1,
      explain: 'After compilation a TypeScript interface no longer exists, so Nest needs a runtime value (a string, symbol or abstract class) as the key. Spring can look up beans by the interface type itself.',
    },
    {
      q: 'Which dependency is the weakest candidate for a port?',
      options: ['The payment provider', 'The system clock', '`java.time.LocalDate`', 'The email vendor'],
      answer: 2,
      explain: '`LocalDate` is a stable value type: it will not change under you and has no I/O. The clock looks similar but is a source of non-determinism, so injecting a `Clock` is worthwhile.',
    },
  ],
  sources: [
    {
      title: 'Martin Fowler: Inversion of Control Containers and the Dependency Injection pattern (2004)',
      url: 'https://martinfowler.com/articles/injection.html',
    },
    { title: 'Martin Fowler: InversionOfControl', url: 'https://martinfowler.com/bliki/InversionOfControl.html' },
    { title: 'Brett L. Schuchert: DIP in the Wild (martinfowler.com)', url: 'https://martinfowler.com/articles/dipInTheWild.html' },
    {
      title: 'Spring Framework reference: Introduction to the IoC container and beans',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/introduction.html',
    },
    { title: 'NestJS documentation: Custom providers (injection tokens)', url: 'https://docs.nestjs.com/fundamentals/custom-providers' },
  ],
  related: ['spring/ioc-and-dependency-injection', 'principles/hexagonal-architecture', 'principles/interface-segregation', 'spring/http-clients'],
  glossary: [
    {
      term: 'Dependency inversion principle',
      definition: 'High-level policy and low-level details should both depend on abstractions owned by the policy, not the policy on the details.',
    },
    {
      term: 'Inversion of control',
      definition: 'The general style where a framework calls your code (the Hollywood principle), rather than your code calling a library.',
    },
    {
      term: 'Port and adapter',
      definition: 'A port is an interface the application owns in its own terms; an adapter implements it with a specific technology (JDBC, SMTP, an HTTP API).',
    },
  ],
};

export default lesson;

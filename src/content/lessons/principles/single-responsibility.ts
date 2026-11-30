import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'single-responsibility',
  title: 'Single responsibility',
  summary: 'What "one reason to change" really means (people, not functions), how to spot a god service, and how to split one without scattering it into dust.',
  level: 'core',
  minutes: 12,
  objectives: [
    'State the single responsibility principle the way Robert C. Martin means it: one **actor**, one reason to change',
    'Recognise a god service from its smells: long constructors, unrelated methods, merge conflicts, mock-heavy tests',
    'Split a Spring service by responsibility, keeping a thin orchestrator on top',
    'Explain the link between SRP and cohesion, and when splitting is the wrong move',
  ],
  prerequisites: ['java/classes-and-objects', 'java/abstract-classes-and-interfaces'],
  sections: [
    {
      id: 'one-reason-to-change',
      title: 'One reason to change, and who that reason is',
      blocks: [
        {
          type: 'p',
          text: 'The **single responsibility principle** (SRP) is the S in SOLID. Robert C. Martin\'s original wording is "a class should have one, and only one, reason to change". Most people read it as "a class should do one thing". That reading is wrong, and interviewers who know the topic will notice. "Do one thing" is advice for **functions**. SRP is about something else.',
        },
        {
          type: 'p',
          text: 'In a 2014 article Martin made the meaning explicit: the reasons for change are **people**. A module should answer to one group of people who own one business function. In *Clean Architecture* (2017) he rewrote it as: "A module should be responsible to one, and only one, **actor**." An actor is a role that asks for changes: finance, operations, the support team, the platform team.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'The rule behind the rule',
          text: 'Gather together the things that change for the same reasons. Separate the things that change for different reasons. If two pieces of code are changed by different people for different reasons, they don\'t belong in the same class.',
        },
        {
          type: 'p',
          text: 'Martin\'s own example is an `Employee` class with three methods: `calculatePay()` (specified by the CFO\'s team), `reportHours()` (the COO\'s team) and `save()` (the CTO\'s team). It looks tidy: everything about an employee in one place. The danger appears when two of those methods share a helper. Here pay and the timesheet report both use `regularHours()`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'SharedHelper.java',
          code: `import java.util.List;

public class SharedHelper {
    static class Employee {
        static int regularDay = 8;      // stands in for a constant someone edits

        private final String name;
        private final List<Integer> dailyHours;

        Employee(String name, List<Integer> dailyHours) {
            this.name = name;
            this.dailyHours = List.copyOf(dailyHours);
        }

        // Asked for by finance (payroll)
        long calculatePayMad(long hourlyRate) {
            int regular = regularHours();
            int overtime = totalHours() - regular;
            return regular * hourlyRate + overtime * hourlyRate * 3 / 2;
        }

        // Asked for by operations (timesheets)
        String reportHours() {
            return name + ": " + regularHours() + "h regular, " + (totalHours() - regularHours()) + "h extra";
        }

        private int regularHours() {    // shared by two actors
            return dailyHours.stream().mapToInt(h -> Math.min(h, regularDay)).sum();
        }

        private int totalHours() {
            return dailyHours.stream().mapToInt(Integer::intValue).sum();
        }
    }

    public static void main(String[] args) {
        var amal = new Employee("Amal", List.of(8, 9, 8, 10, 8));
        System.out.println(amal.reportHours());
        System.out.println(amal.calculatePayMad(100));

        Employee.regularDay = 7;        // finance: "overtime now starts after 7 hours"
        System.out.println(amal.calculatePayMad(100));
        System.out.println(amal.reportHours());   // operations never asked for this
    }
}`,
          highlight: [27, 28, 41, 43],
          output: `Amal: 40h regular, 3h extra
4450
4700
Amal: 35h regular, 8h extra`,
          caption: 'A payroll change silently changes the operations report. Nobody broke a test about pay; they broke a report owned by someone else.',
        },
        {
          type: 'p',
          text: 'This is the real cost SRP protects you from: a change requested by one actor breaks a feature owned by another. The fix is not "never share code". The fix is to give each actor its own module, so a payroll rule lives in payroll code and the timesheet report has its own definition of regular hours, even if today the two look the same.',
        },
      ],
    },
    {
      id: 'god-service',
      title: 'The god service',
      blocks: [
        {
          type: 'p',
          text: 'In Spring applications SRP is usually broken by one service that grew for two years: `InvoiceService`, `OrderManager`, `UserService`. Each feature added "just one more method" because the service already had the right dependencies. Here is a small version of it, with the actor behind each method:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'InvoiceService.java',
          code: `import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class InvoiceService {
    public record Line(String label, int quantity, BigDecimal unitPrice) {}
    public record Invoice(String number, String customerEmail, List<Line> lines) {}

    private final Map<String, Invoice> table = new HashMap<>();   // stands in for JDBC
    private final List<String> outbox = new ArrayList<>();        // stands in for SMTP

    // Finance: VAT, rounding, discounts
    public BigDecimal total(Invoice invoice) {
        var subtotal = invoice.lines().stream()
                .map(l -> l.unitPrice().multiply(BigDecimal.valueOf(l.quantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        var vat = subtotal.multiply(new BigDecimal("0.20")).setScale(2, RoundingMode.HALF_UP);
        return subtotal.add(vat);
    }

    // Marketing / customers: what the document looks like
    public String render(Invoice invoice) {
        var text = new StringBuilder("Invoice " + invoice.number() + "\\n");
        for (var l : invoice.lines()) {
            text.append(l.quantity()).append(" x ").append(l.label()).append('\\n');
        }
        return text.append("Total: ").append(total(invoice)).append(" MAD").toString();
    }

    // Platform team: storage
    public void save(Invoice invoice) {
        table.put(invoice.number(), invoice);
    }

    // Support: when and how customers are told
    public void send(Invoice invoice) {
        outbox.add(invoice.customerEmail() + " <- " + render(invoice));
    }

    public void issue(Invoice invoice) {
        save(invoice);
        send(invoice);
    }
}`,
          caption: 'Four actors, one class. In a real app the fields would be a `JdbcClient`, a `JavaMailSender`, a template engine and an audit logger.',
        },
        {
          type: 'p',
          text: 'You rarely find SRP violations by reading the principle. You find them by their **smells**:',
        },
        {
          type: 'list',
          items: [
            '**A long constructor.** Six, eight, twelve injected dependencies. Each one is a reason to change that came in with it.',
            '**Methods that use disjoint fields.** `total()` touches no infrastructure, `save()` touches only the table. Two groups of methods that share nothing are two classes sharing a file.',
            '**Merge conflicts on the same file** from teams working on unrelated features.',
            '**Tests that need many mocks** to check one rule, because constructing the class requires all of its collaborators.',
            '**A vague name**: `Manager`, `Helper`, `Processor`, `Util`, or a `Service` named after an entity rather than a job.',
            '**"And" in the description.** "It calculates totals *and* renders PDFs *and* emails customers."',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Constructor injection makes the smell visible',
          text: 'With field `@Autowired` a class can collect fifteen dependencies and still look short. With constructor injection, the recommended style in Spring, the constructor grows with every dependency and the problem is in plain sight. That is one of the reasons Spring\'s documentation recommends constructor injection.',
        },
      ],
    },
    {
      id: 'splitting',
      title: 'Splitting a service by responsibility',
      blocks: [
        {
          type: 'p',
          text: 'Split along the actors. Each new class owns one kind of decision: the calculator owns finance rules, the renderer owns the document, the repository owns storage, the notifier owns how customers are told. The old service survives as a thin **orchestrator** that describes the use case ("issue an invoice") and delegates every detail.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InvoiceSplit.java',
          code: `import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class InvoiceSplit {
    record Line(String label, int quantity, BigDecimal unitPrice) {}
    record Invoice(String number, String customerEmail, List<Line> lines) {}

    static class InvoiceCalculator {                       // finance
        static final BigDecimal VAT_RATE = new BigDecimal("0.20");

        BigDecimal total(Invoice invoice) {
            var subtotal = invoice.lines().stream()
                    .map(l -> l.unitPrice().multiply(BigDecimal.valueOf(l.quantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            return subtotal.add(subtotal.multiply(VAT_RATE).setScale(2, RoundingMode.HALF_UP));
        }
    }

    static class InvoiceRenderer {                         // the document
        String render(Invoice invoice, BigDecimal total) {
            var text = new StringBuilder("Invoice " + invoice.number() + "\\n");
            invoice.lines().forEach(l -> text.append("  ").append(l.quantity()).append(" x ").append(l.label()).append('\\n'));
            return text.append("  Total incl. VAT: ").append(total).append(" MAD").toString();
        }
    }

    interface InvoiceRepository {                          // storage
        void save(Invoice invoice);
    }

    static class InMemoryInvoices implements InvoiceRepository {
        final Map<String, Invoice> rows = new LinkedHashMap<>();
        public void save(Invoice invoice) { rows.put(invoice.number(), invoice); }
    }

    static class InvoiceNotifier {                         // customer communication
        final List<String> outbox = new ArrayList<>();
        void send(String to, String body) { outbox.add("to " + to + ":\\n" + body); }
    }

    static class InvoiceService {                          // the use case, nothing else
        private final InvoiceCalculator calculator;
        private final InvoiceRenderer renderer;
        private final InvoiceRepository invoices;
        private final InvoiceNotifier notifier;

        InvoiceService(InvoiceCalculator c, InvoiceRenderer r, InvoiceRepository i, InvoiceNotifier n) {
            this.calculator = c;
            this.renderer = r;
            this.invoices = i;
            this.notifier = n;
        }

        void issue(Invoice invoice) {
            invoices.save(invoice);
            var total = calculator.total(invoice);
            notifier.send(invoice.customerEmail(), renderer.render(invoice, total));
        }
    }

    public static void main(String[] args) {
        var notifier = new InvoiceNotifier();
        var service = new InvoiceService(new InvoiceCalculator(), new InvoiceRenderer(), new InMemoryInvoices(), notifier);

        service.issue(new Invoice("INV-2026-0042", "karim@atlas.ma", List.of(
                new Line("TaskFlow Pro seat", 3, new BigDecimal("99.00")),
                new Line("Onboarding session", 1, new BigDecimal("500.00")))));

        notifier.outbox.forEach(System.out::println);
    }
}`,
          highlight: [58, 59, 60, 61, 62],
          output: `to karim@atlas.ma:
Invoice INV-2026-0042
  3 x TaskFlow Pro seat
  1 x Onboarding session
  Total incl. VAT: 956.40 MAD`,
          caption: 'Same behaviour. Now a VAT change touches only `InvoiceCalculator`, and a new email layout touches only `InvoiceRenderer`.',
        },
        {
          type: 'table',
          head: ['Change request', 'Before: files touched', 'After: files touched'],
          rows: [
            ['VAT goes from 20% to 10% for training', '`InvoiceService`', '`InvoiceCalculator`'],
            ['New invoice layout with a logo', '`InvoiceService`', '`InvoiceRenderer`'],
            ['Move invoices to a new table', '`InvoiceService`', '`JdbcInvoiceRepository`'],
            ['Send a WhatsApp message as well', '`InvoiceService`', '`InvoiceNotifier` (or a new listener)'],
          ],
          caption: 'The test of a good split: one change request, one place to change.',
        },
        {
          type: 'p',
          text: 'Testing gets easier too. `InvoiceCalculator` is a pure class with no dependencies: a plain JUnit test with three lines per case. Only the orchestrator needs fakes or mocks, and it has so little logic that a couple of tests cover it.',
        },
      ],
    },
    {
      id: 'cohesion-and-limits',
      title: 'Cohesion, and when not to split',
      blocks: [
        {
          type: 'p',
          text: 'SRP is the class-level form of **cohesion**: how strongly the parts of a module belong together. A highly cohesive class has methods that use the same fields and change for the same reason. Martin says it himself: SRP is "just another way to define cohesion and coupling". More on that in [Coupling and cohesion](/principles/coupling-and-cohesion/).',
        },
        {
          type: 'p',
          text: 'The principle also works at every scale. A function should do one thing. A class should answer to one actor. A package or module should hold one feature. A microservice should belong to one team. The question is always the same: who asks for changes here?',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Over-splitting is a violation too',
          text: 'Ten one-method classes (`InvoiceTotalCalculator`, `InvoiceVatCalculator`, `InvoiceRoundingStrategy`...) that always change together have *low* cohesion across files: one VAT change now touches five of them. SRP says separate what changes for **different** reasons, and keep together what changes for the **same** reason. Both halves matter.',
        },
        {
          type: 'list',
          items: [
            '**Don\'t split on speculation.** If only one actor exists today (an internal tool owned by one team), a single service is fine. Split when the second reason to change shows up.',
            '**Don\'t split by verb.** `InvoiceCreator`, `InvoiceUpdater`, `InvoiceDeleter` usually share all their rules. Split by *who owns the rule*, not by CRUD operation.',
            '**Duplication across actors can be correct.** Payroll\'s "regular hours" and operations\' "regular hours" may be equal today and different next quarter. Merging them couples two teams. See [DRY, KISS and YAGNI](/principles/dry-kiss-yagni/).',
          ],
        },
        {
          type: 'compare',
          title: 'The same refactoring in NestJS and Spring',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class InvoicesService {
  constructor(
    private readonly calculator: InvoiceCalculator,
    private readonly renderer: InvoiceRenderer,
    private readonly invoices: InvoiceRepository,
    private readonly notifier: InvoiceNotifier,
  ) {}

  async issue(invoice: Invoice) {
    await this.invoices.save(invoice);
    const total = this.calculator.total(invoice);
    await this.notifier.send(invoice.customerEmail,
      this.renderer.render(invoice, total));
  }
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `@Service
public class InvoiceService {
    private final InvoiceCalculator calculator;
    private final InvoiceRenderer renderer;
    private final InvoiceRepository invoices;
    private final InvoiceNotifier notifier;

    public InvoiceService(InvoiceCalculator calculator, InvoiceRenderer renderer,
                          InvoiceRepository invoices, InvoiceNotifier notifier) {
        this.calculator = calculator;
        this.renderer = renderer;
        this.invoices = invoices;
        this.notifier = notifier;
    }

    public void issue(Invoice invoice) {
        invoices.save(invoice);
        notifier.send(invoice.customerEmail(), renderer.render(invoice, calculator.total(invoice)));
    }
}`,
          },
          note: 'The principle is identical. Each collaborator becomes its own provider in Nest or its own bean in Spring, and the container wires them in.',
        },
      ],
    },
    {
      id: 'spring-events',
      title: 'How Spring helps: beans and application events',
      blocks: [
        {
          type: 'p',
          text: 'Spring doesn\'t enforce SRP, but it makes small classes cheap. Every collaborator is a bean, injected through the constructor, so splitting a service costs one new class and zero wiring code. The stereotypes `@Controller`, `@Service` and `@Repository` also nudge you to separate HTTP, business rules and storage, which is SRP at the layer level (see [Layered architecture](/principles/layered-architecture/)).',
        },
        {
          type: 'p',
          text: 'For side effects owned by other actors (emails, audit logs, analytics), **application events** go one step further. The service states what happened; listeners owned by other parts of the code decide what to do about it. The service no longer depends on the notifier at all.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvoiceIssuer.java',
          code: `package com.taskflow.billing;

import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

record Invoice(String number, String customerEmail, List<String> lines) {}

record InvoiceIssued(String number, String customerEmail) {}

interface InvoiceRepository {
    void save(Invoice invoice);
}

@Service
public class InvoiceIssuer {
    private final InvoiceRepository invoices;
    private final ApplicationEventPublisher events;

    public InvoiceIssuer(InvoiceRepository invoices, ApplicationEventPublisher events) {
        this.invoices = invoices;
        this.events = events;
    }

    @Transactional
    public void issue(Invoice invoice) {
        invoices.save(invoice);
        events.publishEvent(new InvoiceIssued(invoice.number(), invoice.customerEmail()));
    }
}`,
          highlight: [29],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvoiceEmailListener.java',
          code: `package com.taskflow.billing;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
class InvoiceEmailListener {
    private static final Logger log = LoggerFactory.getLogger(InvoiceEmailListener.class);

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void on(InvoiceIssued event) {
        log.info("Emailing invoice {} to {}", event.number(), event.customerEmail());
        // the support team owns this class: template, channel, retries
    }
}`,
          caption: '`@TransactionalEventListener(phase = AFTER_COMMIT)` runs only if the transaction commits, so no customer gets an email for an invoice that was rolled back.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'Events trade explicit calls for indirection: you can no longer read `issue()` and see everything that happens. Use them for side effects owned by someone else, not to hide the main flow of a use case.',
        },
      ],
    },
    {
      id: 'interview-answer',
      title: 'Answering "give me an example from your code"',
      blocks: [
        {
          type: 'p',
          text: 'SRP is the SOLID principle you will be asked about most, and the follow-up is almost always "show me where you applied it". A definition alone sounds memorised. A short story with actors and a measurable outcome sounds like experience. Prepare one in this shape:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**The class and the symptom.** "Our `BookingService` had 11 dependencies and three teams changed it every sprint."',
            '**The actors.** "Pricing rules came from the commercial team, confirmations from support, and calendar sync from the integrations team."',
            '**The split.** "We kept `BookingService` as the use case and moved pricing, notifications and sync into their own beans; notifications became event listeners."',
            '**The outcome.** "Pricing changes stopped breaking emails, tests went from twelve mocks to two, and merge conflicts on that file disappeared."',
            '**The limit.** "We didn\'t split the pricing rules further, because they always changed together."',
          ],
        },
        {
          type: 'p',
          text: 'As an engineering manager you have an extra angle: SRP maps code to **team ownership** (Conway\'s law). Saying "we split it so each team owned its piece" shows you see the principle at the organisation level, which is exactly what Martin\'s actor definition is about.',
        },
      ],
    },
  ],
  takeaways: [
    'SRP is not "do one thing" (that is for functions). It is "one reason to change", and reasons to change are **actors**: the people who ask for changes.',
    'The danger SRP prevents: a change for one actor breaks a feature owned by another, often through a shared helper.',
    'Spot violations by smell: long constructors, methods that use disjoint fields, merge conflicts, mock-heavy tests, vague names.',
    'Split by owner of the rule, keep a thin orchestrator, and use application events for side effects owned by others.',
    'Over-splitting is also a violation: keep together what changes for the same reason.',
  ],
  interview: [
    {
      q: 'What is the single responsibility principle?',
      a: 'A module should have one reason to change, and Martin clarified that reasons to change are people: a module should be responsible to one actor, one group that owns one business function. It is not "a class does one thing"; that is function-level advice. The practical goal is that a change requested by finance can\'t break a report owned by operations, so you keep together what changes for the same reason and separate what changes for different reasons.',
    },
    {
      q: 'How do you recognise that a class violates SRP?',
      a: 'From smells: a constructor with many dependencies, groups of methods that use disjoint fields, a vague name like `Manager` or a service named after an entity, frequent merge conflicts from unrelated features, and unit tests that need many mocks to test one rule. The strongest signal is the change history: if the file is touched for unrelated reasons by different people, it has several responsibilities.',
    },
    {
      q: 'Give an example of applying SRP in your own code.',
      a: 'Name the class, the actors and the outcome. For example: an `InvoiceService` computed VAT, rendered the PDF, stored invoices and emailed customers, so finance, marketing and support changes all landed in one file. I split it into a calculator, a renderer, a repository and a notifier, kept `InvoiceService` as the orchestrator of the "issue invoice" use case, and moved emails to an after-commit event listener. VAT changes then touched one class with plain unit tests, and email changes no longer risked the totals.',
    },
    {
      q: 'Can you apply SRP too much?',
      a: 'Yes. Splitting code that always changes together into many tiny classes lowers cohesion: one change now touches five files and nobody can find the rule. Splitting by CRUD verb (`Creator`, `Updater`) is a common example. I split when a second, independent reason to change actually exists, and I keep each rule\'s owner in one place.',
    },
  ],
  quiz: [
    {
      q: 'According to Robert C. Martin\'s later definition, what is a "reason to change"?',
      options: [
        'Each public method of the class',
        'An actor: a person or group who requests changes to that code',
        'A bug fix or a refactoring',
        'Each dependency injected into the class',
      ],
      answer: 1,
      explain: 'Martin\'s 2014 article and *Clean Architecture* say the reasons for change are people, so a module should be responsible to one actor. Methods, bug fixes and refactorings are not responsibilities; dependencies are only a symptom.',
    },
    {
      q: 'In the `Employee` example, why is the shared `regularHours()` helper dangerous?',
      options: [
        'Private methods can\'t be tested',
        'It is slow because it streams the list twice',
        'A change for payroll (one actor) silently changes the timesheet report (another actor)',
        'It breaks encapsulation by being static',
      ],
      answer: 2,
      explain: 'The problem is coupling two actors through one piece of code. The method works fine; it is just shared by people with different reasons to change it.',
    },
    {
      q: 'Which split of an `OrderService` best follows SRP?',
      options: [
        '`OrderCreator`, `OrderUpdater`, `OrderDeleter`, `OrderReader`',
        'One class per method, so each class does exactly one thing',
        '`PricingPolicy` (commercial rules), `OrderRepository` (storage), `OrderNotifier` (customer messages), with `OrderService` orchestrating',
        'Keep one class but move the private helpers into a `OrderUtils` class',
      ],
      answer: 2,
      explain: 'Split by who owns the rule. CRUD-verb classes usually share every rule and change together; one class per method over-splits; a `Utils` class just moves the tangle elsewhere.',
    },
    {
      q: 'Why does constructor injection help with SRP?',
      options: [
        'It makes Spring start faster',
        'It makes the number of dependencies visible, so a god service is obvious',
        'It prevents circular dependencies entirely',
        'It is required for `@Service` to work',
      ],
      answer: 1,
      explain: 'Field injection lets a class collect many dependencies without looking big. A ten-argument constructor is a visible smell. Constructor injection does surface circular dependencies at startup, but that is not what makes it relevant to SRP, and `@Service` works with any injection style.',
    },
  ],
  sources: [
    {
      title: 'Robert C. Martin: The Single Responsibility Principle (Clean Coder Blog, 2014)',
      url: 'https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html',
    },
    {
      title: 'Robert C. Martin: Solid Relevance (Clean Coder Blog, 2020)',
      url: 'https://blog.cleancoder.com/uncle-bob/2020/10/18/Solid-Relevance.html',
    },
    {
      title: 'Robert C. Martin: Clean Architecture (Pearson)',
      url: 'https://www.informit.com/store/clean-architecture-a-craftsmans-guide-to-software-structure-9780134494166',
    },
    {
      title: 'Spring Framework reference: Dependency Injection (constructor vs setter)',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html',
    },
  ],
  related: ['principles/coupling-and-cohesion', 'principles/open-closed', 'principles/dependency-inversion', 'spring/ioc-and-dependency-injection'],
  glossary: [
    {
      term: 'Single responsibility principle',
      definition: 'A module should be responsible to one actor (one group that requests changes), so it has only one reason to change.',
    },
    {
      term: 'Actor',
      definition: 'In Robert C. Martin\'s SRP, a person or group with one business function who asks for changes to a piece of code.',
    },
    {
      term: 'God class',
      definition: 'A class that has collected many unrelated responsibilities, usually recognisable by many dependencies and frequent unrelated changes.',
    },
  ],
};

export default lesson;

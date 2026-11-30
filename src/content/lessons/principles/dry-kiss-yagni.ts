import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'dry-kiss-yagni',
  title: 'DRY, KISS and YAGNI',
  summary: 'Three short rules that pull against each other: one owner for each piece of knowledge, the simplest design that works, and no code for features you only imagine. With the misuses that hurt more than the problems they solve.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Define DRY as "one representation of each piece of **knowledge**", not "no repeated lines"',
    'Recognise the wrong abstraction (flag arguments, generic base classes) and apply the rule of three',
    'Apply KISS to real code, and tell simple from easy',
    'Explain YAGNI\'s four costs, and why it never excuses skipping tests, refactoring or clean design',
  ],
  prerequisites: ['principles/single-responsibility'],
  sections: [
    {
      id: 'dry',
      title: 'DRY: one owner for each piece of knowledge',
      blocks: [
        {
          type: 'p',
          text: '**DRY** ("don\'t repeat yourself") comes from *The Pragmatic Programmer* by Andy Hunt and Dave Thomas: "Every piece of knowledge must have a single, unambiguous, authoritative representation within a system." The key word is **knowledge**. DRY is about a business fact living in one place, not about never typing the same characters twice.',
        },
        {
          type: 'p',
          text: 'TaskFlow\'s payment terms say an invoice is overdue 30 days after it is issued. The reminder job and the dashboard each encoded that fact on their own, a little differently:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'OverdueKnowledge.java',
          code: `import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

public class OverdueKnowledge {
    // The same fact, written twice
    static boolean reminderJobSaysOverdue(LocalDate issuedOn, LocalDate today) {
        return ChronoUnit.DAYS.between(issuedOn, today) > 30;
    }

    static boolean dashboardSaysOverdue(LocalDate issuedOn, LocalDate today) {
        return !today.isBefore(issuedOn.plusDays(30));
    }

    // One authoritative representation
    record PaymentTerms(int days) {
        static final PaymentTerms STANDARD = new PaymentTerms(30);

        LocalDate dueDate(LocalDate issuedOn) { return issuedOn.plusDays(days); }

        boolean isOverdue(LocalDate issuedOn, LocalDate today) { return today.isAfter(dueDate(issuedOn)); }
    }

    public static void main(String[] args) {
        var issued = LocalDate.of(2026, 10, 29);
        var today = LocalDate.of(2026, 11, 28);               // exactly 30 days later

        System.out.println("reminder job: " + reminderJobSaysOverdue(issued, today));
        System.out.println("dashboard:    " + dashboardSaysOverdue(issued, today));
        System.out.println("terms:        due " + PaymentTerms.STANDARD.dueDate(issued)
                + ", overdue " + PaymentTerms.STANDARD.isOverdue(issued, today));
    }
}`,
          highlight: [7, 11],
          output: `reminder job: false
dashboard:    true
terms:        due 2026-11-28, overdue false`,
          caption: 'On day 30 the dashboard shows the invoice red while no reminder is sent. When terms change to 45 days, someone will update only one of them.',
        },
        {
          type: 'p',
          text: 'Knowledge duplication hides in more places than code: a validation rule in the Java DTO, again in the React form and again as a database `CHECK`; an enum in Java and a hand-written copy in TypeScript; a SQL report that recomputes VAT. Some of these copies are unavoidable (the browser can\'t call your Java), so make one the source and **generate or test** the others: an OpenAPI schema for the front end, a test that compares the enum values.',
        },
      ],
    },
    {
      id: 'wrong-abstraction',
      title: 'DRY misused: the wrong abstraction',
      blocks: [
        {
          type: 'p',
          text: 'The opposite mistake is merging code that only **looks** alike. Two snippets that happen to be equal today but represent different knowledge will diverge, and a shared helper then grows a parameter for each difference. Sandi Metz\'s summary is the most quoted line in this area: "duplication is far cheaper than the wrong abstraction".',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'WrongAbstraction.java',
          code: `import java.util.Locale;

public class WrongAbstraction {
    // Started as one shared helper. Each new caller added a flag.
    static String format(long centimes, boolean withCurrency, boolean forSms, boolean forPdf) {
        var amount = String.format(Locale.ROOT, "%.2f", centimes / 100.0);
        if (forSms && centimes % 100 == 0) amount = String.valueOf(centimes / 100);
        if (forPdf) amount = amount.replace('.', ',');
        if (!withCurrency) return amount;
        return forSms ? amount + "DH" : amount + " MAD";
    }

    // After: inline it back, one small function per real need
    static String forInvoicePdf(long centimes) {           // French layout on the PDF
        return String.format(Locale.FRANCE, "%.2f MAD", centimes / 100.0);
    }

    static String forSms(long centimes) {                  // short, no decimals when round
        return centimes % 100 == 0
                ? centimes / 100 + "DH"
                : String.format(Locale.ROOT, "%.2fDH", centimes / 100.0);
    }

    public static void main(String[] args) {
        System.out.println(format(95640, true, false, true));   // what do these flags mean?
        System.out.println(format(10000, true, true, false));
        System.out.println(forInvoicePdf(95640));
        System.out.println(forSms(10000));
    }
}`,
          highlight: [5, 25, 26],
          output: `956,40 MAD
100DH
956,40 MAD
100DH`,
          caption: 'A boolean parameter is a sign that one function is two. The small functions duplicate a little arithmetic and are far easier to change.',
        },
        {
          type: 'list',
          items: [
            '**Rule of three.** Popularised by Fowler\'s *Refactoring* (he credits Don Roberts): the first time, just write it; the second time, wince and duplicate; the third time, extract. By then you know which parts really vary.',
            '**Ask "would these change together?"** If the SMS team and the PDF team change their formats for different reasons, the code isn\'t duplicated knowledge, it is two pieces of knowledge that look alike. That is the [single responsibility](/principles/single-responsibility/) test.',
            '**Undo a wrong abstraction.** Metz\'s recipe: inline the shared code back into every caller, delete what each caller doesn\'t use, then look for the real abstraction.',
          ],
        },
        {
          type: 'p',
          text: 'In Spring codebases the classic wrong abstraction is the generic base controller or service, written once "so we never repeat CRUD again":',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CrudController.java',
          code: `package com.taskflow.common;

import java.util.List;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

public abstract class CrudController<T, ID> {
    protected final ListCrudRepository<T, ID> repository;

    protected CrudController(ListCrudRepository<T, ID> repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<T> list() { return repository.findAll(); }

    @GetMapping("/{id}")
    public ResponseEntity<T> get(@PathVariable ID id) { return ResponseEntity.of(repository.findById(id)); }

    @PostMapping
    public T create(@RequestBody T body) {
        beforeSave(body);
        return repository.save(body);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable ID id) {
        if (allowDelete(id)) repository.deleteById(id);
    }

    // The hooks that appear by the third subclass
    protected void beforeSave(T body) {}

    protected boolean allowDelete(ID id) { return true; }
}`,
          caption: 'Every subclass now exposes delete whether it should or not, entities leak into the API with no DTO or validation, and each special case becomes a new hook.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          text: 'Controllers that look alike usually aren\'t the same knowledge: tasks, invoices and users have different rules, permissions and response shapes. Repeating a dozen lines of controller code per resource is cheap. A base class that every resource must fight is not. See [DTOs and mapping](/spring/dtos-and-mapping/) and [Composition over inheritance](/principles/composition-over-inheritance/).',
        },
      ],
    },
    {
      id: 'kiss',
      title: 'KISS: the simplest design that works',
      blocks: [
        {
          type: 'p',
          text: '**KISS** ("keep it simple, stupid") is usually traced to Kelly Johnson, an engineer at Lockheed: a design should be repairable by an average mechanic with basic tools. In code: prefer the solution that the next developer understands quickly and that has the fewest moving parts. Clever code is a cost paid by everyone who reads it later.',
        },
        {
          type: 'p',
          text: 'Here are two ways to check whether two bookings of the same room overlap (check-out day excluded):',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'BookingOverlap.java',
          code: `import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

public class BookingOverlap {
    record Booking(String guest, LocalDate checkIn, LocalDate checkOut) {}

    // Complicated: build every night of both stays and intersect the sets
    static boolean overlapsByNights(Booking a, Booking b) {
        Set<LocalDate> nightsA = new HashSet<>();
        for (var d = a.checkIn(); d.isBefore(a.checkOut()); d = d.plusDays(1)) nightsA.add(d);
        Set<LocalDate> nightsB = new HashSet<>();
        for (var d = b.checkIn(); d.isBefore(b.checkOut()); d = d.plusDays(1)) nightsB.add(d);
        nightsA.retainAll(nightsB);
        return !nightsA.isEmpty();
    }

    // Simple: two ranges overlap when each one starts before the other ends
    static boolean overlaps(Booking a, Booking b) {
        return a.checkIn().isBefore(b.checkOut()) && b.checkIn().isBefore(a.checkOut());
    }

    public static void main(String[] args) {
        var amal = new Booking("Amal", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 4));
        var karim = new Booking("Karim", LocalDate.of(2026, 12, 4), LocalDate.of(2026, 12, 6));
        var sara = new Booking("Sara", LocalDate.of(2026, 12, 3), LocalDate.of(2027, 12, 3));

        System.out.println("Amal/Karim: " + overlapsByNights(amal, karim) + " " + overlaps(amal, karim));
        System.out.println("Amal/Sara:  " + overlapsByNights(amal, sara) + " " + overlaps(amal, sara));
    }
}`,
          highlight: [19, 20],
          output: `Amal/Karim: false false
Amal/Sara:  true true`,
          caption: 'Same answers. The simple version is one line, needs no memory, and is the same condition you would write in SQL: `a.check_in < b.check_out and b.check_in < a.check_out`.',
        },
        {
          type: 'list',
          items: [
            '**Simple is not the same as easy.** Rich Hickey\'s distinction: *easy* is familiar, *simple* is not tangled with other things. A reflection-based "auto-mapper" is easy to call and hard to debug; explicit mapping methods are simple.',
            '**Prefer the boring tool.** A `for` loop over a stream pipeline with three nested collectors; a `@Scheduled` method over a home-made job framework; Spring\'s defaults over custom configuration.',
            '**Kent Beck\'s four rules of simple design**, in priority order: passes the tests, reveals intention, no duplication, fewest elements. Notice that "fewest classes" comes last.',
          ],
        },
      ],
    },
    {
      id: 'yagni',
      title: 'YAGNI: you aren\'t gonna need it',
      blocks: [
        {
          type: 'p',
          text: '**YAGNI** comes from Extreme Programming: don\'t build a capability until you actually need it. Martin Fowler describes a **presumptive feature** (built now because "we will need it") and its four costs: the **cost of build** (the effort spent), the **cost of delay** (the feature that really mattered shipped later), the **cost of carry** (the extra code makes everything else slower to change) and, when the guess was wrong, the **cost of repair**.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'SpeculativeBilling.java',
          code: `import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Currency;
import java.util.Map;

// "We'll go international one day." Every customer today pays in MAD.
public class SpeculativeBilling {
    public interface ExchangeRateProvider {
        BigDecimal rate(Currency from, Currency to, LocalDate on);
    }

    public interface TaxStrategy {
        BigDecimal tax(BigDecimal amount, String countryCode);
    }

    public enum RoundingPolicy { HALF_UP, HALF_EVEN, PER_COUNTRY }

    public record MultiCurrencyAmount(BigDecimal value, Currency currency,
                                      Map<Currency, BigDecimal> cachedConversions) {}
}`,
          caption: 'Four abstractions, each needing tests and reviews, for a requirement nobody has. When the real one arrives (EUR for one French client, VAT rules from a tax adviser), it will not fit this guess.',
        },
        {
          type: 'p',
          text: 'Here is the important part, and the one interviewers probe: in the same article Fowler says YAGNI only applies to capabilities built for presumptive features, **not to effort that makes the software easier to modify**. Skipping the exchange-rate provider is YAGNI. Skipping a `Money` type, tests or refactoring is not YAGNI, it is just making the future change harder.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'MoneyToday.java',
          code: `public class MoneyToday {
    // What the business needs today, in a shape that is easy to change later
    record Money(long centimes) {
        Money {
            if (centimes < 0) throw new IllegalArgumentException("Negative amount");
        }

        Money plus(Money other) { return new Money(centimes + other.centimes); }

        @Override public String toString() { return String.format("%.2f MAD", centimes / 100.0); }
    }

    public static void main(String[] args) {
        var seats = new Money(29700);
        var onboarding = new Money(50000);
        System.out.println(seats.plus(onboarding));
    }
}`,
          output: '797.00 MAD',
          caption: 'Every amount goes through one type, so adding a currency field later is one change with compiler help. That is good design, not speculation.',
        },
        {
          type: 'table',
          head: ['YAGNI says skip it', 'Still do it (it keeps change cheap)'],
          rows: [
            ['multi-currency conversion nobody asked for', 'a `Money` value type instead of raw `long`s'],
            ['a plug-in system for one payment provider', 'the provider code isolated in one class'],
            ['configurable rules in the database for two rules', 'clear names and a test per rule'],
            ['microservices for a three-person team', 'packages by feature with clean boundaries'],
          ],
        },
      ],
    },
    {
      id: 'tension',
      title: 'When the three pull against each other',
      blocks: [
        {
          type: 'p',
          text: 'DRY pushes you to extract and abstract. KISS and YAGNI push you to wait and keep things plain. Neither side wins by default; the deciding question is what you know right now.',
        },
        {
          type: 'table',
          head: ['Situation', 'Lean towards'],
          rows: [
            ['The same business rule is coded in two places', '**DRY** now: a rule that disagrees with itself is a bug'],
            ['Two pieces of code look alike, second occurrence', '**Duplicate** and wait for a third, or for evidence they change together'],
            ['An abstraction needs a new flag for each caller', 'Inline it back (**wrong abstraction**)'],
            ['"We might need X later"', '**YAGNI**, but keep the code easy to change'],
            ['A clever solution saves ten lines', '**KISS**, unless it is also measurably faster where it matters'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'The manager\'s angle',
          text: 'YAGNI is also a planning tool. As a lead you will hear "let\'s make it generic while we\'re in there". Ask what requirement it serves and what it delays. Being able to say "we shipped the MAD-only version in two weeks and added EUR in two days when the client signed" is a strong interview story about judgement.',
        },
      ],
    },
  ],
  takeaways: [
    'DRY is about knowledge: each business fact should have one authoritative representation. Similar-looking code is not necessarily duplicated knowledge.',
    'Duplication is far cheaper than the wrong abstraction. Flag parameters and generic base classes with hooks are the usual signs; apply the rule of three.',
    'KISS: prefer the solution with the fewest moving parts that the next developer understands. Simple (not tangled) beats easy (familiar).',
    'YAGNI: don\'t build presumptive features (costs of build, delay, carry, repair). It never excuses skipping tests, refactoring or value types.',
    'When they conflict, decide with what you know now: fix duplicated rules at once, wait on look-alike code.',
  ],
  interview: [
    {
      q: 'What does DRY mean? Is all duplication bad?',
      a: 'DRY says every piece of knowledge should have one authoritative representation, so it is about business facts, not repeated lines. Two copies of the "overdue after 30 days" rule are a real problem because they will disagree. But two pieces of code that look the same and represent different knowledge should stay separate; merging them creates the wrong abstraction, which grows flags as the cases diverge. I use the rule of three and ask whether the copies would change together.',
    },
    {
      q: 'What is YAGNI, and how do you reconcile it with good design?',
      a: 'YAGNI means not building capabilities for features you only presume you will need, because they cost build time, delay the features that matter, make every other change slower, and are often wrong. Fowler is explicit that it does not apply to work that makes software easier to change. So I won\'t build multi-currency support nobody asked for, but I will use a `Money` type, keep vendor code behind one class, and refactor, because those make the future change cheap whatever it turns out to be.',
    },
    {
      q: 'Tell me about a time you removed an abstraction.',
      a: 'A strong answer names the abstraction, the symptom and the result. For example: "We had a generic `CrudController<T, ID>` with hooks. Every resource needed exceptions, so the hooks multiplied and some endpoints, like delete on invoices, existed only because the base class had them. We inlined it into plain controllers with DTOs, deleted the unused endpoints, and the code got longer by a few hundred lines but each controller became readable on its own and the security review got simpler."',
    },
  ],
  quiz: [
    {
      q: 'Which is the best example of a DRY violation?',
      options: [
        'Two controllers that both call `ResponseEntity.ok(...)`',
        'The rule "invoices are overdue 30 days after issue" coded separately in the reminder job and the dashboard',
        'Two test methods that build similar fixtures',
        'Two DTOs that both have a `title` field',
      ],
      answer: 1,
      explain: 'DRY is about knowledge. The payment rule is one business fact with two representations, and they can disagree. The others are similar-looking code that doesn\'t encode a shared rule.',
    },
    {
      q: 'A shared helper now takes four boolean parameters, one per caller. What do you do?',
      options: [
        'Replace the booleans with an enum of modes and keep one function',
        'Inline it back into the callers and extract only what is truly shared',
        'Add a fifth flag for the new caller',
        'Move it to a `Utils` class',
      ],
      answer: 1,
      explain: 'Flags mean one function is really several. An enum just renames the problem. Metz\'s advice is to inline the wrong abstraction, remove what each caller doesn\'t need, then look again.',
    },
    {
      q: 'According to Fowler, which of these is **not** covered by YAGNI?',
      options: [
        'Building an exchange-rate integration before any non-MAD customer exists',
        'Refactoring code to make it easier to change',
        'Adding a plug-in system for a second payment provider nobody has asked for',
        'Building an admin screen "in case support needs it"',
      ],
      answer: 1,
      explain: 'YAGNI applies to capabilities for presumptive features. Work that makes the software easier to modify, such as refactoring and tests, is explicitly outside it.',
    },
    {
      q: 'What does KISS favour for checking whether two bookings overlap?',
      options: [
        'Generating every night of both stays and intersecting the sets',
        'A rules engine configured in the database',
        '`a.checkIn().isBefore(b.checkOut()) && b.checkIn().isBefore(a.checkOut())`',
        'Calling an external calendar API',
      ],
      answer: 2,
      explain: 'The one-line comparison is correct, needs no allocation and reads like the rule itself. The set version also works but has more moving parts and costs grow with the length of the stay.',
    },
  ],
  sources: [
    {
      title: 'Andy Hunt and Dave Thomas: The Pragmatic Programmer, 20th anniversary edition (Pragmatic Bookshelf)',
      url: 'https://pragprog.com/titles/tpp20/the-pragmatic-programmer-20th-anniversary-edition/',
    },
    { title: 'Sandi Metz: The Wrong Abstraction (2016)', url: 'https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction' },
    { title: 'Martin Fowler: Yagni', url: 'https://martinfowler.com/bliki/Yagni.html' },
    { title: 'Martin Fowler: Beck Design Rules', url: 'https://martinfowler.com/bliki/BeckDesignRules.html' },
    { title: 'Rich Hickey: Simple Made Easy (InfoQ, 2011)', url: 'https://www.infoq.com/presentations/Simple-Made-Easy/' },
  ],
  related: ['principles/single-responsibility', 'principles/clean-code', 'principles/composition-over-inheritance', 'principles/open-closed'],
  glossary: [
    {
      term: 'DRY',
      definition: '"Don\'t repeat yourself": every piece of knowledge should have a single, unambiguous, authoritative representation in the system.',
    },
    {
      term: 'YAGNI',
      definition: '"You aren\'t gonna need it": don\'t build capabilities for features you only presume will be needed.',
    },
    {
      term: 'Rule of three',
      definition: 'Tolerate duplication once; extract an abstraction when the same thing appears a third time and the varying parts are clear.',
    },
  ],
};

export default lesson;

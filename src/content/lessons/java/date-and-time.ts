import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'date-and-time',
  title: 'Dates and times',
  summary: 'The java.time types and when to use each, time zones (Africa/Casablanca included), Duration versus Period, formatting, what to store in the database and send in JSON, and Clock for tests.',
  level: 'core',
  minutes: 14,
  objectives: [
    'Choose between `Instant`, `LocalDate`, `LocalDateTime`, `ZonedDateTime` and `OffsetDateTime`',
    'Convert between instants and local times with a `ZoneId`, and explain why offsets change',
    'Tell `Duration` from `Period`, and format and parse dates without the `YYYY` bug',
    'Pick the right type for a database column and a JSON field, and inject a `Clock` for testable code',
  ],
  prerequisites: ['java/classes-and-objects'],
  sections: [
    {
      id: 'why-java-time',
      title: 'Why java.time, and not Date',
      blocks: [
        {
          type: 'p',
          text: 'JavaScript has one `Date` type for everything, and every TypeScript developer has been bitten by it: months start at 0, it is mutable, and it silently mixes a moment in time with the machine\'s local zone. Java\'s original `java.util.Date` and `Calendar` had exactly the same problems, plus `SimpleDateFormat`, which is not thread-safe.',
        },
        {
          type: 'p',
          text: 'Java 8 replaced them with `java.time` (JSR 310, designed by the author of Joda-Time). Every type is **immutable** and thread-safe, months go from 1 to 12, and there is a separate type for each concept: a moment on the timeline, a calendar date, a wall-clock time, a zone. If you know the TC39 *Temporal* proposal for JavaScript, the model is very similar.',
        },
        {
          type: 'compare',
          title: 'Adding a month',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `const invoiceDate = new Date(2026, 0, 31); // 0 = January
const due = invoiceDate;                     // same object!
due.setMonth(due.getMonth() + 1);            // mutates both

console.log(invoiceDate.toDateString());     // Tue Mar 03 2026
// Feb 31 doesn't exist, so it overflowed into March`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'AddMonth.java',
            code: `import java.time.LocalDate;
import java.time.Month;

public class AddMonth {
    public static void main(String[] args) {
        LocalDate invoiceDate = LocalDate.of(2026, Month.JANUARY, 31);
        LocalDate due = invoiceDate.plusMonths(1); // a new object

        System.out.println(invoiceDate); // unchanged
        System.out.println(due);         // clamped to the last valid day
        System.out.println(due.getDayOfWeek());
    }
}`,
            highlight: [7],
            output: `2026-01-31
2026-02-28
SATURDAY`,
          },
          note: '`plusMonths` returns a new date and clamps to the end of the month. You never need a defensive copy of a `java.time` value.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'You will still meet `Date` in old libraries. Convert at the edge with `date.toInstant()` and `Date.from(instant)`, and use `java.time` everywhere else. JDBC drivers, JPA, Jackson and Spring all support `java.time` directly.',
        },
      ],
    },
    {
      id: 'the-types',
      title: 'The main types',
      blocks: [
        {
          type: 'table',
          head: ['Type', 'What it is', 'Example', 'Use it for'],
          rows: [
            ['`Instant`', 'a point on the UTC timeline (seconds + nanos since 1970)', '`2026-11-28T09:30:00Z`', 'timestamps: `createdAt`, `paidAt`, logs, events'],
            ['`LocalDate`', 'a calendar date, no time, no zone', '`2026-12-24`', 'birthdays, due dates, check-in dates'],
            ['`LocalTime`', 'a wall-clock time, no date, no zone', '`09:00`', 'opening hours'],
            ['`LocalDateTime`', 'date + time, **no zone**: not a moment', '`2026-12-24T19:30`', 'a time as people write it, stored with a separate zone'],
            ['`ZonedDateTime`', 'date + time + zone rules (`ZoneId`)', '`2026-11-28T10:30+01:00[Africa/Casablanca]`', 'calculations in a user\'s zone: "every day at 9:00 in Casablanca"'],
            ['`OffsetDateTime`', 'date + time + fixed offset from UTC', '`2026-11-28T10:30+01:00`', 'interchange: APIs, JSON, SQL `timestamptz`'],
          ],
        },
        {
          type: 'p',
          text: 'The key distinction is between **moments** (`Instant`, `OffsetDateTime`, `ZonedDateTime`: one exact point in time) and **local values** (`LocalDate`, `LocalTime`, `LocalDateTime`: what a calendar or a clock on the wall shows, which is a different moment in Rabat and in Paris). To go from one to the other you need a zone.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Conversions.java',
          code: `import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public class Conversions {
    public static void main(String[] args) {
        Instant paidAt = Instant.parse("2026-11-28T09:30:00Z");

        ZonedDateTime inCasablanca = paidAt.atZone(ZoneId.of("Africa/Casablanca"));
        ZonedDateTime inTokyo = paidAt.atZone(ZoneId.of("Asia/Tokyo"));
        System.out.println(inCasablanca);
        System.out.println(inTokyo.toLocalDate()); // 18:30 in Tokyo: still the 28th
        System.out.println(inCasablanca.toOffsetDateTime());

        // local -> moment: you must say where
        LocalDateTime meeting = LocalDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(10, 0));
        Instant start = meeting.atZone(ZoneId.of("Europe/Paris")).toInstant();
        System.out.println(start);
    }
}`,
          highlight: [12, 20],
          output: `2026-11-28T10:30+01:00[Africa/Casablanca]
2026-11-28
2026-11-28T10:30+01:00
2026-12-03T09:00:00Z`,
          caption: '18:30 in Tokyo is still the 28th. The same instant can be a different *date* in another zone, which matters for "today\'s orders".',
        },
      ],
    },
    {
      id: 'time-zones',
      title: 'Time zones and offsets',
      blocks: [
        {
          type: 'p',
          text: 'An **offset** is a fixed difference from UTC, like `+01:00`. A **time zone** (`ZoneId`, an IANA name such as `Africa/Casablanca` or `Europe/Paris`) is a set of rules saying which offset applies at which moment, including daylight saving time and political changes. Always store and pass zone *names*, never just offsets, when you need to compute future times.',
        },
        {
          type: 'p',
          text: 'Morocco is a good example. Since 2018 it uses UTC+1 most of the year, but switches to UTC+0 during Ramadan, whose dates move every year. Hard-coding "+01:00" would be wrong for about a month a year. The JDK ships the IANA time-zone database and knows these rules.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Casablanca.java',
          code: `import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public class Casablanca {
    public static void main(String[] args) {
        ZoneId casablanca = ZoneId.of("Africa/Casablanca");
        System.out.println(Instant.parse("2025-03-10T12:00:00Z").atZone(casablanca)); // Ramadan
        System.out.println(Instant.parse("2025-06-15T12:00:00Z").atZone(casablanca));

        // Europe/Paris moves to summer time on 29 March 2026
        ZonedDateTime standup = ZonedDateTime.of(2026, 3, 28, 9, 0, 0, 0, ZoneId.of("Europe/Paris"));
        System.out.println(standup.plusDays(1));             // same wall-clock time
        System.out.println(standup.plus(Duration.ofDays(1))); // exactly 24 hours later
        System.out.println(Duration.between(standup, standup.plusDays(1)));
    }
}`,
          highlight: [14, 15],
          output: `2025-03-10T12:00Z[Africa/Casablanca]
2025-06-15T13:00+01:00[Africa/Casablanca]
2026-03-29T09:00+02:00[Europe/Paris]
2026-03-29T10:00+02:00[Europe/Paris]
PT23H`,
          caption: 'A "day" on the calendar was only 23 hours long that weekend. `plusDays` keeps the meeting at 9:00; adding 24 hours moves it to 10:00.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The default zone',
          text: '`LocalDate.now()`, `ZoneId.systemDefault()` and friends use the JVM\'s default zone, which is the server\'s setting: UTC in a container, `Africa/Casablanca` on your laptop. Code that works locally breaks in production. Pass a `ZoneId` (the user\'s zone) or a `Clock` explicitly.',
        },
      ],
    },
    {
      id: 'duration-period',
      title: 'Duration versus Period',
      blocks: [
        {
          type: 'p',
          text: 'Both are amounts of time, and they answer different questions. A **`Duration`** is an exact amount of seconds and nanoseconds: "the request took 250 ms", "a session lasts 30 minutes". A **`Period`** is in calendar units, years, months and days: "the subscription renews in 1 month", "the warranty lasts 2 years". A month is not a fixed number of seconds, so the two can\'t be mixed. Their ISO-8601 forms are `PT30M` and `P1M`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Amounts.java',
          code: `import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;

public class Amounts {
    public static void main(String[] args) {
        Instant started = Instant.parse("2026-11-28T09:00:00Z");
        Instant finished = Instant.parse("2026-11-28T10:45:30Z");
        Duration build = Duration.between(started, finished);
        System.out.println(build + " = " + build.toMinutes() + " min");

        LocalDate signed = LocalDate.of(2026, 1, 31);
        LocalDate today = LocalDate.of(2026, 11, 28);
        System.out.println(Period.between(signed, today));      // calendar units
        System.out.println(ChronoUnit.DAYS.between(signed, today)); // a single unit

        LocalDate renewal = signed.plus(Period.ofMonths(1));
        System.out.println(renewal);
        System.out.println(Duration.ofMinutes(90).plusSeconds(15));
    }
}`,
          output: `PT1H45M30S = 105 min
P9M28D
301
2026-02-28
PT1H30M15S`,
        },
        {
          type: 'p',
          text: '`ChronoUnit.X.between` is the usual answer to "how many days until the due date?" `Period.getDays()` is a common bug: for `P9M28D` it returns 28, not the total number of days.',
        },
      ],
    },
    {
      id: 'formatting',
      title: 'Formatting and parsing',
      blocks: [
        {
          type: 'p',
          text: 'Every type\'s `toString()` and `parse()` use **ISO-8601** (`2026-11-28`, `2026-11-28T09:30:00Z`), which is also what APIs should exchange. For human display use a `DateTimeFormatter`. Unlike `SimpleDateFormat`, it is immutable and thread-safe, so a formatter can be a `static final` constant. Pass a `Locale` for month and day names.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Formatting.java',
          code: `import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.Locale;

public class Formatting {
    static final DateTimeFormatter RECEIPT =
            DateTimeFormatter.ofPattern("EEEE d MMMM yyyy, HH:mm", Locale.FRANCE);
    static final DateTimeFormatter FORM = DateTimeFormatter.ofPattern("dd/MM/uuuu");
    static final DateTimeFormatter STRICT_FORM = FORM.withResolverStyle(ResolverStyle.STRICT);

    public static void main(String[] args) {
        var paidAt = Instant.parse("2026-11-28T09:30:00Z").atZone(ZoneId.of("Africa/Casablanca"));
        System.out.println(paidAt.format(RECEIPT));

        LocalDate birthday = LocalDate.parse("14/02/1995", FORM);
        System.out.println(birthday);

        System.out.println(LocalDate.parse("31/02/2026", FORM)); // default: adjusted!
        try {
            LocalDate.parse("31/02/2026", STRICT_FORM);
        } catch (DateTimeParseException e) {
            System.out.println("rejected: 31/02/2026");
        }

        // the classic bug: Y is the week-based year, not the year
        var dec28 = LocalDate.of(2025, 12, 28);
        System.out.println(dec28.format(DateTimeFormatter.ofPattern("YYYY-MM-dd", Locale.US)));
        System.out.println(dec28.format(DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.US)));
    }
}`,
          highlight: [13, 22, 31, 32],
          output: `samedi 28 novembre 2026, 10:30
1995-02-14
2026-02-28
rejected: 31/02/2026
2026-12-28
2025-12-28`,
        },
        {
          type: 'p',
          text: 'Note the third line: by default a formatter uses the `SMART` resolver style, which quietly turns 31 February into 28 February. For user input, use `ResolverStyle.STRICT` to reject impossible dates. Strict mode needs `uuuu` (the proleptic year) instead of `yyyy` (the year of an era), which is why the pattern above uses it.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'YYYY, mm and hh',
          text: '`YYYY` is the week-based year: in the last days of December it can already be next year, and that bug has broken real apps on 28 December. Use `yyyy` (or `uuuu`). `mm` is minutes and `MM` is months; `hh` is the 12-hour clock and `HH` the 24-hour one.',
        },
      ],
    },
    {
      id: 'storage-and-json',
      title: 'What to store and what to send',
      blocks: [
        {
          type: 'table',
          head: ['You are modelling…', 'Java type', 'PostgreSQL column', 'JSON'],
          rows: [
            ['when something happened', '`Instant` (or `OffsetDateTime`)', '`timestamptz`', '`"2026-11-28T09:30:00Z"`'],
            ['a calendar date', '`LocalDate`', '`date`', '`"2026-12-24"`'],
            ['a future local event ("19:30 in Marrakech")', '`LocalDateTime` + a `ZoneId` field', '`timestamp` + `text` zone', '`"2026-12-24T19:30"` + `"Africa/Casablanca"`'],
            ['how long', '`Duration` / `Period`', '`interval` or a number of seconds', '`"PT30M"`, `"P1M"`'],
          ],
        },
        {
          type: 'list',
          items: [
            'PostgreSQL\'s `timestamptz` does not store a zone: it converts to UTC on write. Use it for every moment, with an `Instant` in Java. A plain `timestamp` column with a `LocalDateTime` loses the information of which moment it was.',
            'The future-event row is the exception: if Morocco changes its rules next year, "19:30 local" must stay 19:30. Store the local time and the zone name, and compute the instant when needed.',
            'In JSON, send ISO-8601 strings with an offset (`Z` for UTC) for moments, and let the frontend display them in the user\'s zone. Jackson 3 (used by Spring Boot 4) writes `java.time` values as ISO-8601 strings by default.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Booking.java',
          code: `package com.example.taskflow.bookings;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.time.LocalDate;

@Entity
public class Booking {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private LocalDate checkIn;   // date

    @Column(nullable = false)
    private Instant createdAt;   // timestamptz

    protected Booking() {
    }

    public Booking(LocalDate checkIn, Instant createdAt) {
        this.checkIn = checkIn;
        this.createdAt = createdAt;
    }

    public LocalDate getCheckIn() { return checkIn; }
    public Instant getCreatedAt() { return createdAt; }
}`,
          highlight: [18, 21],
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'V3__create_booking.sql',
          code: `create table booking (
    id         bigint generated by default as identity primary key,
    check_in   date        not null,
    created_at timestamptz not null
);`,
          caption: 'A Flyway migration for the entity above. See [Database migrations with Flyway](/spring/flyway-migrations/).',
        },
      ],
    },
    {
      id: 'clock',
      title: 'Clock: making "now" testable',
      blocks: [
        {
          type: 'p',
          text: 'Code that calls `Instant.now()` or `LocalDate.now()` directly can\'t be tested reliably: "is this invoice overdue?" depends on the day the test runs. Every `now()` method has an overload that takes a `java.time.Clock`. Inject a `Clock` into the class, use `Clock.systemUTC()` in production and `Clock.fixed(...)` in tests. It is the same idea as faking timers in Jest, without global patching.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Overdue.java',
          code: `import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;

public class Overdue {
    static class InvoicePolicy {
        private final Clock clock;

        InvoicePolicy(Clock clock) {
            this.clock = clock;
        }

        boolean isOverdue(LocalDate dueDate, ZoneId customerZone) {
            LocalDate today = LocalDate.now(clock.withZone(customerZone));
            return today.isAfter(dueDate);
        }
    }

    public static void main(String[] args) {
        // 23:30 UTC on 30 November = 00:30 on 1 December in Casablanca
        Clock fixed = Clock.fixed(Instant.parse("2026-11-30T23:30:00Z"), ZoneOffset.UTC);
        var policy = new InvoicePolicy(fixed);
        LocalDate due = LocalDate.of(2026, 11, 30);

        System.out.println(policy.isOverdue(due, ZoneOffset.UTC));
        System.out.println(policy.isOverdue(due, ZoneId.of("Africa/Casablanca")));
    }
}`,
          highlight: [16, 23],
          output: `false
true`,
          caption: 'A fixed clock makes the test exact, including the edge case where the answer depends on the customer\'s zone.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ClockConfig.java',
          code: `package com.example.taskflow.bookings;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class ClockConfig {
    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}`,
          caption: 'One `Clock` bean; services receive it by constructor injection, and tests pass `Clock.fixed(...)` instead.',
        },
      ],
    },
  ],
  takeaways: [
    'Use `java.time`, never `Date`, `Calendar` or `SimpleDateFormat`: its types are immutable, thread-safe and say what they mean.',
    '`Instant` for moments, `LocalDate` for calendar dates, `ZonedDateTime` for calculations in a zone, `OffsetDateTime` for interchange.',
    'A zone (`Africa/Casablanca`) is a set of changing rules; an offset (`+01:00`) is a single value. Don\'t rely on the JVM default zone.',
    '`Duration` is exact time (`PT30M`), `Period` is calendar time (`P1M`); use `ChronoUnit.DAYS.between` for "how many days".',
    'Store moments as `timestamptz` with `Instant`, dates as `date` with `LocalDate`; send ISO-8601 strings in JSON. Format with `yyyy`, not `YYYY`.',
    'Inject a `Clock` and call `now(clock)` so time-dependent code can be tested.',
  ],
  interview: [
    {
      q: 'What is the difference between `Instant`, `LocalDateTime` and `ZonedDateTime`?',
      a: '`Instant` is a point on the UTC timeline, with no notion of calendar or zone; it is what you use for timestamps. `LocalDateTime` is a date and a time as written on a calendar and a clock, without a zone, so it is not a moment: 10:00 in Rabat and 10:00 in Paris are different instants. `ZonedDateTime` combines a local date-time with a `ZoneId`, so it is a moment and knows the zone\'s rules, which you need for calculations such as "tomorrow at the same time" across a daylight saving change.',
    },
    {
      q: 'How would you store timestamps in a database for a multi-country application?',
      a: 'As UTC moments: an `Instant` in Java mapped to a `timestamptz` column in PostgreSQL, and ISO-8601 strings with `Z` in the API. The display zone is a presentation concern, so the frontend or a formatter converts to the user\'s zone. The exception is a future event defined in local time, like a meeting at 19:30 in Casablanca: there I store the `LocalDateTime` and the zone name, because offset rules can change before the event.',
    },
    {
      q: 'What is the difference between `Duration` and `Period`?',
      a: '`Duration` is an exact amount of time in seconds and nanoseconds, good for timeouts and elapsed time. `Period` is an amount in years, months and days, which depends on the calendar: one month from 31 January is 28 February, and one day can be 23 or 25 hours around a daylight saving change. You add a `Duration` to an `Instant` and a `Period` to a `LocalDate` or `ZonedDateTime`.',
    },
    {
      q: 'How do you unit-test code that depends on the current time?',
      a: 'I inject a `java.time.Clock` instead of calling `Instant.now()` directly, and call `Instant.now(clock)` or `LocalDate.now(clock)`. In Spring there is one `Clock` bean, usually `Clock.systemUTC()`, and tests construct the class with `Clock.fixed(...)` or `Clock.offset(...)`. That makes tests deterministic and lets me test edge cases like midnight in another zone.',
    },
  ],
  quiz: [
    {
      q: 'Which type should a `createdAt` field of an order use?',
      options: ['`LocalDateTime`', '`Instant`', '`LocalDate`', '`java.util.Date`'],
      answer: 1,
      explain: '`createdAt` is a moment, and `Instant` is a moment on the UTC timeline. `LocalDateTime` has no zone, so after storing it nobody knows which moment it was. `Date` is the legacy type.',
    },
    {
      q: 'What does `LocalDate.of(2026, 1, 31).plusMonths(1)` return?',
      options: ['`2026-03-03`', '`2026-02-28`', '`2026-03-02`', 'It throws `DateTimeException`'],
      answer: 1,
      explain: '`plusMonths` clamps to the last valid day of the month. JavaScript\'s `setMonth` overflows into March instead, which is why `2026-03-03` is the tempting answer.',
    },
    {
      q: 'A receipt formatted with `ofPattern("dd/MM/YYYY")` shows the wrong year on 29 December. Why?',
      options: [
        '`dd` should be `DD`',
        '`YYYY` is the week-based year; use `yyyy`',
        'The JVM\'s default zone is wrong',
        '`MM` means minutes',
      ],
      answer: 1,
      explain: '`Y` is the year of the week, which can already be the next year in late December. `DD` would be the day of the year, and `MM` is months (`mm` is minutes).',
    },
    {
      q: 'Why inject a `Clock` instead of calling `Instant.now()`?',
      options: [
        '`Instant.now()` is deprecated',
        'A `Clock` is faster',
        'Tests can pass a fixed clock, so time-dependent logic becomes deterministic',
        'Spring requires it',
      ],
      answer: 2,
      explain: '`Instant.now()` is fine and not deprecated, but it can\'t be controlled in a test. `Clock.fixed(...)` lets you test "overdue", "expired" or "midnight in Casablanca" exactly.',
    },
  ],
  sources: [
    { title: 'Package java.time (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/package-summary.html' },
    { title: 'Date Time (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/datetime/index.html' },
    { title: 'DateTimeFormatter: patterns for formatting and parsing (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/format/DateTimeFormatter.html' },
    { title: 'Clock (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/Clock.html' },
    { title: 'Introducing Jackson 3 support in Spring (spring.io)', url: 'https://spring.io/blog/2025/10/07/introducing-jackson-3-support-in-spring/' },
  ],
  related: ['java/immutability', 'spring/jpa-entities', 'spring/dtos-and-mapping', 'java/testing-junit'],
  glossary: [
    { term: 'Instant', definition: 'A point on the UTC timeline in `java.time`, used for timestamps.' },
    { term: 'ZoneId', definition: 'An IANA time-zone identifier such as `Africa/Casablanca`, with the rules that decide its offset at any moment.' },
    { term: 'ISO-8601', definition: 'The international text format for dates, times and durations (`2026-11-28T09:30:00Z`, `P1M`) used by `java.time` and JSON APIs.' },
  ],
};

export default lesson;

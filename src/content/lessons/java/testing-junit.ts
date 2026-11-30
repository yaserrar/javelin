import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'testing-junit',
  title: 'Testing with JUnit',
  summary: 'JUnit Jupiter from a Jest background: test classes, assertions, the lifecycle, nested and parameterized tests, exceptions, naming, and what changed in JUnit 6.',
  level: 'core',
  minutes: 13,
  objectives: [
    'Translate a Jest `describe`/`it` suite into a JUnit test class',
    'Use the core assertions, `assertAll` and `assertThrows`, with the arguments in the right order',
    'Explain the JUnit lifecycle: a new instance per test, `@BeforeEach`, `@AfterEach`, static `@BeforeAll`',
    'Organise tests with `@DisplayName`, `@Nested` and the Arrange-Act-Assert structure',
    'Replace copy-pasted tests with `@ParameterizedTest` and its sources',
  ],
  prerequisites: ['java/build-tools-maven-gradle', 'java/exceptions'],
  sections: [
    {
      id: 'from-jest-to-junit',
      title: 'From Jest to JUnit',
      blocks: [
        {
          type: 'p',
          text: '**JUnit** is the standard test framework for Java; Spring Boot\'s test starters include it, along with AssertJ and Mockito (the next lesson). Modern JUnit has two parts: the **JUnit Platform**, which discovers and runs tests for IDEs and build tools, and **JUnit Jupiter**, the API you write tests with (`org.junit.jupiter.api`). Spring Boot 4.2 ships **JUnit 6.1**.',
        },
        {
          type: 'p',
          text: 'The code under test in this lesson is a small invoice calculator: lines with a quantity and a unit price in centimes, 20% VAT, and discount codes.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvoiceCalculator.java',
          code: `package com.example.billing;

import java.util.List;

public class InvoiceCalculator {
    public static final int VAT_PERCENT = 20;

    public record Line(String description, int quantity, long unitPriceCents) {
        public Line {
            if (quantity <= 0) {
                throw new IllegalArgumentException("Quantity must be positive: " + quantity);
            }
        }

        long totalCents() {
            return quantity * unitPriceCents;
        }
    }

    public long subtotalCents(List<Line> lines) {
        return lines.stream().mapToLong(Line::totalCents).sum();
    }

    public int discountPercent(String code) {
        if (code == null || code.isBlank()) return 0;
        return switch (code) {
            case "WELCOME10" -> 10;
            case "LOYAL25" -> 25;
            default -> throw new IllegalArgumentException("Unknown discount code: " + code);
        };
    }

    public long totalCents(List<Line> lines, String discountCode) {
        long discounted = subtotalCents(lines) * (100 - discountPercent(discountCode)) / 100;
        return discounted + discounted * VAT_PERCENT / 100;
    }
}`,
        },
        {
          type: 'compare',
          title: 'The same tests, in Jest and in JUnit',
          left: {
            label: 'Jest',
            lang: 'ts',
            code: `describe('InvoiceCalculator', () => {
  const calculator = new InvoiceCalculator();

  it('adds up the lines', () => {
    const lines = [line('Hosting', 2, 15_000), line('Domain', 1, 9_900)];

    const subtotal = calculator.subtotalCents(lines);

    expect(subtotal).toBe(39_900);
  });

  it('applies the discount before VAT', () => {
    const lines = [line('Audit', 1, 100_000)];

    expect(calculator.totalCents(lines, 'WELCOME10')).toBe(108_000);
  });
});`,
          },
          right: {
            label: 'JUnit',
            lang: 'java',
            verify: 'spring',
            file: 'InvoiceCalculatorTest.java',
            code: `package com.example.billing;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.example.billing.InvoiceCalculator.Line;
import java.util.List;
import org.junit.jupiter.api.Test;

class InvoiceCalculatorTest {
    private final InvoiceCalculator calculator = new InvoiceCalculator();

    @Test
    void addsUpTheLines() {
        // Arrange
        var lines = List.of(new Line("Hosting", 2, 15_000), new Line("Domain", 1, 9_900));

        // Act
        long subtotal = calculator.subtotalCents(lines);

        // Assert
        assertEquals(39_900, subtotal);
    }

    @Test
    void appliesTheDiscountBeforeVat() {
        var lines = List.of(new Line("Audit", 1, 100_000));

        assertEquals(108_000, calculator.totalCents(lines, "WELCOME10"));
    }
}`,
          },
          note: 'A test is a method annotated with `@Test` in a test class. No `public` needed. Assertions are static methods you import from `Assertions`. Both tests pass: 2 × 150 MAD + 99 MAD is 399 MAD, and 1,000 MAD minus 10% plus 20% VAT is 1,080 MAD.',
        },
        {
          type: 'table',
          head: ['Jest', 'JUnit Jupiter'],
          rows: [
            ['`describe(\'...\', () => {})`', 'a test class, or a `@Nested` inner class'],
            ['`it` / `test`', '`@Test` method'],
            ['`beforeEach` / `afterEach`', '`@BeforeEach` / `@AfterEach`'],
            ['`beforeAll` / `afterAll`', '`static` `@BeforeAll` / `@AfterAll`'],
            ['`it.each`', '`@ParameterizedTest` + a source'],
            ['`it.skip`, `it.only`', '`@Disabled`; run one test from the IDE or with `--tests` / `-Dtest`'],
            ['`expect(x).toBe(y)`', '`assertEquals(y, x)`, or AssertJ\'s `assertThat(x).isEqualTo(y)`'],
            ['`expect(fn).toThrow()`', '`assertThrows(Type.class, () -> ...)`'],
          ],
        },
      ],
    },
    {
      id: 'assertions',
      title: 'Assertions and exceptions',
      blocks: [
        {
          type: 'p',
          text: '`org.junit.jupiter.api.Assertions` has the basics: `assertEquals(expected, actual)`, `assertNotEquals`, `assertTrue`, `assertFalse`, `assertNull`, `assertNotNull`, `assertSame` (same reference), `assertIterableEquals`. Each takes an optional last argument, a message or a `Supplier<String>` that builds the message only on failure.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Expected first, actual second',
          text: '`assertEquals(subtotal, 39_900)` still passes or fails correctly, but the failure message says "expected: <41000> but was: <39900>" the wrong way round, which sends you debugging the wrong side. JUnit\'s order is **expected, actual**, the opposite of `expect(actual).toBe(expected)`. AssertJ (`assertThat(actual).isEqualTo(expected)`) avoids the confusion, which is one reason teams prefer it.',
        },
        {
          type: 'p',
          text: '`assertThrows` runs a lambda, fails if it doesn\'t throw the given type (or a subtype), and **returns the exception** so you can check its message. `assertAll` runs every assertion and reports all failures together, instead of stopping at the first one.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvoiceValidationTest.java',
          code: `package com.example.billing;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.example.billing.InvoiceCalculator.Line;
import org.junit.jupiter.api.Test;

class InvoiceValidationTest {
    private final InvoiceCalculator calculator = new InvoiceCalculator();

    @Test
    void rejectsAZeroQuantity() {
        var error = assertThrows(IllegalArgumentException.class,
                () -> new Line("Hosting", 0, 15_000));

        assertEquals("Quantity must be positive: 0", error.getMessage());
    }

    @Test
    void knowsEveryDiscountCode() {
        assertAll(
                () -> assertEquals(0, calculator.discountPercent(null)),
                () -> assertEquals(10, calculator.discountPercent("WELCOME10")),
                () -> assertEquals(25, calculator.discountPercent("LOYAL25")));
    }
}`,
          highlight: [15, 16, 18, 23],
          caption: 'Both tests pass. If two `discountPercent` cases were wrong, `assertAll` would report both in one run.',
        },
      ],
    },
    {
      id: 'lifecycle',
      title: 'The test lifecycle',
      blocks: [
        {
          type: 'p',
          text: 'This is the biggest mental-model difference from Jest. JUnit creates a **new instance of the test class for every test method**. Instance fields are therefore fresh for each test, and one test can never see another test\'s changes to them. In Jest, variables declared in a `describe` are shared by all its tests unless you reset them in `beforeEach`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvoiceLifecycleTest.java',
          code: `package com.example.billing;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.example.billing.InvoiceCalculator.Line;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class InvoiceLifecycleTest {
    static InvoiceCalculator calculator; // shared: stateless, so that's fine
    List<Line> lines;                    // fresh for every test

    @BeforeAll
    static void createCalculator() { // once for the class: must be static
        calculator = new InvoiceCalculator();
    }

    @BeforeEach
    void startWithOneLine() { // before every test
        lines = new ArrayList<>(List.of(new Line("Hosting", 1, 15_000)));
    }

    @AfterEach
    void cleanUp() {
        // close files, reset clocks, delete temp data...
    }

    @Test
    void oneLine() {
        assertEquals(15_000, calculator.subtotalCents(lines));
    }

    @Test
    void addingALineDoesNotLeakIntoOtherTests() {
        lines.add(new Line("Support", 2, 5_000));
        assertEquals(25_000, calculator.subtotalCents(lines));
    }
}`,
          highlight: [17, 18, 22, 23, 27],
          caption: 'Both tests pass in any order: each gets its own `lines` list from `@BeforeEach`.',
        },
        {
          type: 'list',
          items: [
            '`@BeforeAll` and `@AfterAll` must be `static`, because they run before any instance exists. Annotating the class with `@TestInstance(Lifecycle.PER_CLASS)` makes JUnit reuse one instance and lifts that rule.',
            'Test methods run in a deterministic but deliberately unspecified order. Tests must not depend on each other; `@TestMethodOrder` exists for rare cases.',
            'Other useful annotations: `@Disabled("reason")`, `@Tag("slow")` to filter in the build, `@Timeout(2)`, `@TempDir` for a temporary folder that is deleted afterwards.',
          ],
        },
      ],
    },
    {
      id: 'naming-and-nested',
      title: 'Naming, @DisplayName and @Nested',
      blocks: [
        {
          type: 'p',
          text: 'A test name should say the behaviour and the condition, so a failure explains itself: `rejectsUnknownDiscountCodes`, or the `should_when` style `shouldRejectCode_whenUnknown`. Avoid `test1` and names that repeat the method name only (`testTotalCents`). `@DisplayName` gives a free-text name for reports and IDEs, and `@Nested` inner classes group tests by situation, like nested `describe` blocks.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DiscountCodesTest.java',
          code: `package com.example.billing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.example.billing.InvoiceCalculator.Line;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("Discount codes")
class DiscountCodesTest {
    final InvoiceCalculator calculator = new InvoiceCalculator();
    final List<Line> audit = List.of(new Line("Audit", 1, 100_000));

    @Nested
    @DisplayName("when the code is valid")
    class ValidCode {
        @Test
        @DisplayName("LOYAL25 takes 25% off before VAT")
        void loyal25() {
            assertEquals(90_000, calculator.totalCents(audit, "LOYAL25"));
        }
    }

    @Nested
    @DisplayName("when the code is unknown")
    class UnknownCode {
        @Test
        @DisplayName("the total is rejected, not silently undiscounted")
        void rejected() {
            assertThrows(IllegalArgumentException.class,
                    () -> calculator.totalCents(audit, "FREE100"));
        }
    }
}`,
          highlight: [12, 17, 18, 19, 27, 28, 29],
          caption: 'An IDE shows: Discount codes › when the code is valid › LOYAL25 takes 25% off before VAT. A `@Nested` class is a non-static inner class, so it sees the outer fields.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Maven only runs classes it recognises',
          text: 'Maven\'s Surefire plugin, by default, only runs classes named `Test*`, `*Test`, `*Tests` or `*TestCase`. A class called `InvoiceCalculatorSpec` compiles and is silently skipped by `./mvnw test`. Stick to the `*Test` suffix.',
        },
      ],
    },
    {
      id: 'parameterized-tests',
      title: 'Parameterized tests',
      blocks: [
        {
          type: 'p',
          text: 'When several tests differ only by their data, use `@ParameterizedTest` (from the `junit-jupiter-params` artifact, included in the Spring Boot test starters) and a **source** that supplies the arguments. Each row runs and is reported as its own test, like Jest\'s `it.each`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DiscountTableTest.java',
          code: `package com.example.billing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.example.billing.InvoiceCalculator.Line;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class DiscountTableTest {
    final InvoiceCalculator calculator = new InvoiceCalculator();

    @ParameterizedTest(name = "{0} gives {1}%")
    @CsvSource({
        "WELCOME10, 10",
        "LOYAL25,   25",
    })
    void knownCodes(String code, int expectedPercent) {
        assertEquals(expectedPercent, calculator.discountPercent(code));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   "})
    void noCodeMeansNoDiscount(String code) {
        assertEquals(0, calculator.discountPercent(code));
    }

    @ParameterizedTest
    @ValueSource(ints = {0, -1, -100})
    void rejectsNonPositiveQuantities(int quantity) {
        assertThrows(IllegalArgumentException.class, () -> new Line("Hosting", quantity, 15_000));
    }

    static Stream<Arguments> invoices() {
        return Stream.of(
                Arguments.of(List.of(new Line("Domain", 1, 9_900)), 9_900L),
                Arguments.of(List.of(new Line("Hosting", 3, 15_000), new Line("Domain", 1, 9_900)), 54_900L));
    }

    @ParameterizedTest
    @MethodSource("invoices")
    void subtotals(List<Line> lines, long expected) {
        assertEquals(expected, calculator.subtotalCents(lines));
    }
}`,
          highlight: [19, 20, 29, 30, 36, 48, 49],
          caption: 'Ten test runs from four methods, all passing. The first method is reported as `"WELCOME10" gives "10"%` and `"LOYAL25" gives "25"%`: JUnit quotes text arguments in display names, and CSV values are text until converted.',
        },
        {
          type: 'table',
          head: ['Source', 'Supplies'],
          rows: [
            ['`@ValueSource`', 'One literal per run: `strings`, `ints`, `longs`, ...'],
            ['`@CsvSource` / `@CsvFileSource`', 'Rows of several columns, converted to the parameter types'],
            ['`@EnumSource`', 'Every constant (or a selection) of an enum'],
            ['`@NullSource`, `@EmptySource`, `@NullAndEmptySource`', '`null` and/or an empty string or collection'],
            ['`@MethodSource`', 'A static factory method returning a `Stream` of `Arguments`: any objects'],
          ],
        },
      ],
    },
    {
      id: 'junit-6',
      title: 'What changed in JUnit 6',
      blocks: [
        {
          type: 'p',
          text: 'JUnit 6.0 (September 2025) is an evolution, not a rewrite. Tests written for JUnit 5 Jupiter keep compiling: same package, same annotations. Most tutorials and Stack Overflow answers about "JUnit 5" still apply word for word.',
        },
        {
          type: 'table',
          head: ['Change', 'What it means for you'],
          rows: [
            ['**Java 17** baseline', 'JUnit 6 needs Java 17 or later (JUnit 5 ran on Java 8).'],
            ['**One version number**', 'Platform, Jupiter and Vintage are all 6.x (in JUnit 5 the Platform was 1.x). The BOM manages it for you.'],
            ['**JSpecify** nullability annotations', 'Better null checking from IDEs and Kotlin.'],
            ['**FastCSV** behind `@CsvSource`', 'Stricter CSV parsing: for example, extra characters after a closing quote are now an error.'],
            ['**Deterministic `@Nested` order**', 'Nested classes run in a stable order between runs.'],
            ['**JUnit Vintage deprecated**, `junit-platform-runner` removed', 'JUnit 4 tests still run for migration, with a deprecation notice.'],
            ['Removed long-deprecated APIs', 'For example `MethodOrderer.Alphanumeric`.'],
            ['JUnit **6.1**: `@DefaultLocale`, `@DefaultTimeZone`', 'Pin the locale or time zone for one test class, in `org.junit.jupiter.api.util`.'],
          ],
        },
        {
          type: 'p',
          text: 'Run the tests with `./mvnw test` or `./gradlew test` (see [Build tools](/java/build-tools-maven-gradle/#everyday-commands)). Spring\'s own test support, `@SpringBootTest`, `@WebMvcTest` and friends, builds on these same annotations; see [A testing strategy for Spring apps](/spring/testing-strategy/).',
        },
      ],
    },
  ],
  takeaways: [
    'A JUnit test is an `@Test` method in a test class; JUnit Jupiter\'s API lives in `org.junit.jupiter.api`, in JUnit 5 and 6 alike.',
    '`assertEquals(expected, actual)`: expected first. `assertThrows` returns the exception, `assertAll` reports every failure.',
    'JUnit creates a new test instance per test method; `@BeforeAll`/`@AfterAll` are static.',
    'Name tests after behaviour, structure them Arrange-Act-Assert, and group with `@Nested` and `@DisplayName`.',
    'Use `@ParameterizedTest` with `@CsvSource`, `@ValueSource`, `@MethodSource` instead of copy-pasted tests.',
    'JUnit 6 (in Spring Boot 4) raises the baseline to Java 17 and unifies versions; Jupiter code is unchanged.',
  ],
  interview: [
    {
      q: 'How does the JUnit Jupiter test lifecycle work?',
      a: 'By default JUnit creates a new instance of the test class for each test method, so instance fields are fresh for every test and tests are isolated. `@BeforeEach` and `@AfterEach` run around every test; `@BeforeAll` and `@AfterAll` run once per class and must be static, because no instance exists yet. With `@TestInstance(PER_CLASS)` JUnit reuses one instance, which allows non-static `@BeforeAll` but brings back shared state, so I use it sparingly.',
    },
    {
      q: 'How do you test that a method throws an exception?',
      a: 'With `assertThrows(ExpectedType.class, () -> code())`, which fails if nothing is thrown or the type is wrong, and returns the exception so I can assert on its message or fields. `assertThrows` also accepts subclasses; `assertThrowsExactly` requires the exact type. With AssertJ I would write `assertThatThrownBy(() -> code()).isInstanceOf(...).hasMessage(...)`. I avoid the old `try`/`fail`/`catch` pattern.',
      code: {
        lang: 'java',
        verify: 'spring',
        file: 'UnknownCodeTest.java',
        code: `package com.example.billing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class UnknownCodeTest {
    @Test
    void rejectsUnknownCodes() {
        var error = assertThrows(IllegalArgumentException.class,
                () -> new InvoiceCalculator().discountPercent("FREE100"));
        assertEquals("Unknown discount code: FREE100", error.getMessage());
    }
}`,
      },
    },
    {
      q: 'What is a parameterized test, and when do you use one?',
      a: 'A `@ParameterizedTest` runs the same test method once per set of arguments supplied by a source such as `@ValueSource`, `@CsvSource`, `@EnumSource` or `@MethodSource`, and reports each run separately. I use it when cases differ only in data, such as validation rules or a pricing table, so adding a case is one line and the test logic exists once. When cases need different setup or assertions, separate tests are clearer.',
    },
    {
      q: 'What changed between JUnit 5 and JUnit 6?',
      a: 'JUnit 6 requires Java 17, uses one version number for Platform, Jupiter and Vintage, adds JSpecify nullability annotations, switches `@CsvSource` parsing to FastCSV, makes `@Nested` class order deterministic, deprecates the Vintage engine for JUnit 4 tests, and removes APIs that were deprecated in 5. The Jupiter programming model and package are the same, so JUnit 5 tests generally run unchanged. Spring Boot 4 ships JUnit 6.',
    },
  ],
  quiz: [
    {
      q: 'A test class has an instance field `List<String> items = new ArrayList<>()`. Test A adds an item. What does test B see?',
      options: [
        'The item added by test A, if A ran first',
        'An empty list: JUnit creates a new test instance for each test method',
        'A `ConcurrentModificationException`',
        'It depends on `@Order`',
      ],
      answer: 1,
      explain: 'The default lifecycle is per method, so field initialisers run again for every test. Coming from Jest, where `describe`-level variables are shared, the first option is the natural but wrong guess.',
    },
    {
      q: 'Why must a `@BeforeAll` method normally be `static`?',
      options: [
        'For performance',
        'Because it runs before any instance of the test class exists',
        'Because JUnit 6 requires all lifecycle methods to be static',
        'It doesn\'t: static is optional',
      ],
      answer: 1,
      explain: 'It runs once for the class, before the per-test instances are created. Only with `@TestInstance(Lifecycle.PER_CLASS)` can it be an instance method. `@BeforeEach` is never static.',
    },
    {
      q: 'Which call is correct for checking that `subtotal` equals 39,900?',
      options: [
        '`assertEquals(subtotal, 39_900)`',
        '`assertEquals(39_900, subtotal)`',
        '`assertTrue(subtotal == 39_900, 39_900)`',
        '`assertSame(39_900, subtotal)`',
      ],
      answer: 1,
      explain: 'JUnit\'s order is expected, then actual. The first option passes and fails at the same times but prints a misleading message. `assertSame` checks reference identity, which is wrong for values.',
    },
    {
      q: 'You have five copies of a test that differ only in the input string and the expected result. What is the idiomatic JUnit fix?',
      options: [
        'A `for` loop inside one `@Test`',
        'A `@ParameterizedTest` with `@CsvSource`',
        'Five `@Nested` classes',
        '`@RepeatedTest(5)`',
      ],
      answer: 1,
      explain: 'A parameterized test reports each row separately and keeps the logic in one place. A loop stops at the first failure and hides which case broke; `@RepeatedTest` repeats the *same* input.',
    },
  ],
  sources: [
    { title: 'JUnit User Guide', url: 'https://docs.junit.org/current/user-guide/' },
    { title: 'JUnit 6.0.0 Release Notes', url: 'https://docs.junit.org/6.0.0/release-notes.html' },
    { title: 'JUnit 6.1 Release Notes', url: 'https://docs.junit.org/6.1.0/release-notes.html' },
    {
      title: 'Spring Boot reference: Testing',
      url: 'https://docs.spring.io/spring-boot/reference/testing/index.html',
    },
  ],
  related: ['java/mockito-and-assertj', 'java/build-tools-maven-gradle', 'spring/testing-strategy', 'spring/web-layer-tests'],
  glossary: [
    {
      term: 'JUnit Jupiter',
      definition: 'The programming model and engine of modern JUnit (5 and 6): `@Test`, assertions, extensions, in `org.junit.jupiter.api`.',
    },
    {
      term: 'Parameterized test',
      definition: 'A test method run once per set of arguments supplied by a source such as `@CsvSource`.',
    },
    {
      term: 'Arrange-Act-Assert',
      definition: 'Structuring a test in three steps: set up the inputs, call the code under test once, check the result.',
    },
  ],
};

export default lesson;

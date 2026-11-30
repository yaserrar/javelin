import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'testing-strategy',
  title: 'A testing strategy for Spring apps',
  summary: 'The test pyramid for a Spring Boot 4 API: plain unit tests without Spring, slice tests such as @WebMvcTest and @DataJpaTest, and full @SpringBootTest integration tests; what to test where, how context caching makes or breaks suite speed, and how to name and organise tests.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Place each kind of test on the pyramid: unit, slice, full integration, and know their cost',
    'Write a fast unit test for a Spring service with plain constructors, mocks and a fixed `Clock`',
    'Choose the right slice (`@WebMvcTest`, `@DataJpaTest`, `@JsonTest`, `@RestClientTest`) for a piece of code',
    'Explain Spring\'s test context cache and why scattered `@MockitoBean` combinations slow a suite',
    'Name and organise tests so unit and integration tests run separately',
  ],
  prerequisites: ['java/testing-junit', 'java/mockito-and-assertj'],
  sections: [
    {
      id: 'pyramid',
      title: 'The pyramid, in Spring terms',
      blocks: [
        {
          type: 'p',
          text: 'In a NestJS project you probably have unit tests that build a service with `Test.createTestingModule` and mocked providers, and e2e tests that boot the app and hit it with supertest. Spring has the same two ends, plus a middle layer that Nest lacks: **slice tests**, which start only the part of the application context that one layer needs.',
        },
        {
          type: 'table',
          head: ['Level', 'What runs', 'Typical cost', 'Use for'],
          rows: [
            ['**Unit**', 'JUnit + Mockito, `new TaskService(...)`, no Spring', 'milliseconds', 'business rules, calculations, edge cases (most tests)'],
            ['**Slice**', '`@WebMvcTest`, `@DataJpaTest`, `@JsonTest`, `@RestClientTest`: one layer\'s beans', 'about a second per new context', 'HTTP mapping, validation, JSON, security rules, queries'],
            ['**Integration**', '`@SpringBootTest`, the whole context, real database (Testcontainers), often a real HTTP port', 'seconds per context, plus containers', 'wiring, transactions, migrations, a few end-to-end flows'],
          ],
          caption: 'Many fast tests at the bottom, fewer slow ones at the top. The shape matters less than the rule: test each behaviour at the cheapest level that can really catch its bugs.',
        },
        {
          type: 'p',
          text: 'Spring Boot 4 split testing support by module, like the starters. Each starter has a test companion that brings its slice annotation, plus `spring-boot-starter-test` (JUnit 6.1, AssertJ, Mockito, Spring Test) through them:',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
    implementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server'

    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'      // @WebMvcTest, MockMvc
    testImplementation 'org.springframework.boot:spring-boot-starter-data-jpa-test'    // @DataJpaTest
    testImplementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server-test'
    testImplementation 'org.springframework.boot:spring-boot-testcontainers'           // @ServiceConnection
    testImplementation 'org.testcontainers:testcontainers-junit-jupiter'
    testImplementation 'org.testcontainers:testcontainers-postgresql'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}`,
          caption: 'What start.spring.io generates for Boot 4.2. In Boot 3 a single `spring-boot-starter-test` brought every slice; in Boot 4 a missing `-test` starter shows up as "cannot find symbol WebMvcTest".',
        },
      ],
    },
    {
      id: 'unit-tests',
      title: 'Unit tests without Spring',
      blocks: [
        {
          type: 'p',
          text: 'Constructor injection pays off here. A service that receives its dependencies in the constructor can be built with `new`, with mocks or fakes, and tested in milliseconds. No annotation, no context, no `@MockitoBean`. Time is a dependency too: inject a `java.time.Clock` bean instead of calling `LocalDate.now()`, and tests can freeze it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskService {

    public static class TaskNotFoundException extends RuntimeException {
        public TaskNotFoundException(long id) { super("Task " + id + " not found"); }
    }

    private final TaskRepository tasks;
    private final Clock clock;

    public TaskService(TaskRepository tasks, Clock clock) {
        this.tasks = tasks;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<Task> overdueTasks() {
        return tasks.findByStatusNotAndDueDateBeforeOrderByDueDate(Task.Status.DONE, LocalDate.now(clock));
    }

    @Transactional
    public Task complete(long id) {
        Task task = tasks.findById(id).orElseThrow(() -> new TaskNotFoundException(id));
        task.complete();
        return task;
    }
}`,
        },
        {
          type: 'compare',
          title: 'The same unit test, in both stacks',
          left: {
            label: 'NestJS + Jest',
            lang: 'ts',
            code: `describe('TasksService', () => {
  const tasks = { findById: jest.fn(), findOverdue: jest.fn() };
  const clock = { today: () => new Date('2026-11-28') };
  const service = new TasksService(tasks as any, clock);

  it('fails for an unknown task', async () => {
    tasks.findById.mockResolvedValue(null);
    await expect(service.complete(99))
      .rejects.toThrow('Task 99 not found');
  });
});`,
          },
          right: {
            label: 'JUnit 6 + Mockito + AssertJ',
            lang: 'java',
            verify: 'spring',
            file: 'TaskServiceTest.java',
            code: `package com.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class TaskServiceTest {

    private final TaskRepository tasks = mock(TaskRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-28T09:00:00Z"), ZoneOffset.UTC);
    private final TaskService service = new TaskService(tasks, clock);   // no Spring

    @Test
    void overdueTasksAreThoseDueBeforeToday() {
        var late = new Task("Send invoice to Atlas Bank", LocalDate.of(2026, 11, 20));
        when(tasks.findByStatusNotAndDueDateBeforeOrderByDueDate(Task.Status.DONE, LocalDate.of(2026, 11, 28)))
                .thenReturn(List.of(late));

        assertThat(service.overdueTasks()).containsExactly(late);
    }

    @Test
    void completeMarksTheTaskDone() {
        var task = new Task("Review PR", null);
        when(tasks.findById(42L)).thenReturn(Optional.of(task));

        service.complete(42L);

        assertThat(task.getStatus()).isEqualTo(Task.Status.DONE);
        verify(tasks).findById(42L);
    }

    @Test
    void completeUnknownTaskFails() {
        when(tasks.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.complete(99L))
                .isInstanceOf(TaskService.TaskNotFoundException.class)
                .hasMessage("Task 99 not found");
    }
}`,
          },
          note: 'All three tests pass (checked with the JUnit Platform launcher). The `@Transactional` annotations are simply ignored here: there is no proxy, which is fine for logic tests. Whether the transaction really commits is an integration-test question.',
        },
        {
          type: 'p',
          text: 'The supporting types are ordinary: an entity whose `complete()` enforces its own rule, and a Spring Data repository interface (a mock in this test, a real query in [Data layer tests](/spring/data-layer-tests/)).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.LocalDate;

@Entity
public class Task {

    public enum Status { TODO, IN_PROGRESS, DONE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String title;
    @Enumerated(EnumType.STRING)
    private Status status = Status.TODO;
    private LocalDate dueDate;

    protected Task() {}

    public Task(String title, LocalDate dueDate) {
        this.title = title;
        this.dueDate = dueDate;
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public Status getStatus() { return status; }
    public LocalDate getDueDate() { return dueDate; }

    public void complete() {
        if (status == Status.DONE) {
            throw new IllegalStateException("Task already done");
        }
        status = Status.DONE;
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepository.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaskRepository extends JpaRepository<Task, Long> {

    List<Task> findByStatusNotAndDueDateBeforeOrderByDueDate(Task.Status status, LocalDate date);
}`,
        },
      ],
    },
    {
      id: 'slices',
      title: 'Slice tests: one layer, real Spring',
      blocks: [
        {
          type: 'p',
          text: 'Some behaviour only exists inside Spring: how a URL maps to a method, how JSON is bound and validated, which status an exception becomes, whether a security rule denies a request, what SQL a derived query produces. Mocking those away tests nothing. A **slice** starts the real infrastructure for one layer and excludes the rest: `@WebMvcTest` loads controllers, advices, filters and the MVC setup, but not your `@Service` or `@Repository` beans, which you replace with `@MockitoBean`.',
        },
        {
          type: 'table',
          head: ['Annotation (Boot 4 module)', 'Loads', 'Not loaded'],
          rows: [
            ['`@WebMvcTest` (`webmvc-test`)', '`@Controller`, `@ControllerAdvice`, `Filter`, `WebMvcConfigurer`, converters, Jackson, Spring Security defaults, `MockMvc`', '`@Service`, `@Repository`, `@Component`, your `@Configuration` classes (import them)'],
            ['`@DataJpaTest` (`data-jpa-test`)', 'JPA, Spring Data repositories, Flyway, `TestEntityManager`, an embedded database; each test in a rolled-back transaction', 'web layer, services'],
            ['`@JsonTest` (`spring-boot-test-autoconfigure`)', 'Jackson and `JacksonTester` for your DTOs', 'everything else'],
            ['`@RestClientTest` (`restclient-test`)', '`RestClient.Builder` and a `MockRestServiceServer`', 'everything else'],
            ['`@JdbcTest`, `@DataJdbcTest`', 'a `DataSource` and `JdbcClient`/`JdbcTemplate`, or Spring Data JDBC', 'JPA, web'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Your SecurityFilterChain is not in the slice',
          text: 'A `@WebMvcTest` does not pick up a `@Configuration` class, so your `SecurityConfig` is missing and Boot\'s default chain applies instead: HTTP Basic and CSRF on, so every `POST` in the test gets 403. Add `@Import(SecurityConfig.class)` to test the real rules. The details are in [Web layer tests](/spring/web-layer-tests/#testing-security).',
        },
      ],
    },
    {
      id: 'full-context',
      title: 'Full @SpringBootTest',
      blocks: [
        {
          type: 'p',
          text: '`@SpringBootTest` finds your `@SpringBootApplication` class and starts the whole context. With the default `webEnvironment = MOCK` there is no real server; add `@AutoConfigureMockMvc` and drive it with `MockMvcTester`. With `RANDOM_PORT`, Tomcat listens on a free port and `@AutoConfigureRestTestClient` gives you a `RestTestClient` pointed at it. Pair it with a real PostgreSQL in a container: [Integration tests and Testcontainers](/spring/integration-tests-testcontainers/).',
        },
        {
          type: 'list',
          items: [
            '**Worth it for:** the wiring of the whole app, transactions across layers, Flyway migrations on the real database, security in front of real endpoints, one happy path per important flow.',
            '**Not worth it for:** every validation rule, every branch of a service, every error status. Those belong in unit and slice tests, where a failure points at one class.',
            '**Smell:** an `@SpringBootTest` with five `@MockitoBean` fields. It pays the full start-up cost and then mocks the parts that make it an integration test.',
          ],
        },
      ],
    },
    {
      id: 'context-caching',
      title: 'Context caching: why suites get slow',
      blocks: [
        {
          type: 'p',
          text: 'Starting a context is the expensive part of a Spring test. The Spring TestContext framework therefore **caches contexts** in a static map for the whole JVM run, keyed by the test\'s configuration: the classes, active profiles, test properties, context customizers and **bean overrides** such as `@MockitoBean` and `@MockitoSpyBean`. Two test classes with the same key share one context; any difference creates a new one.',
        },
        {
          type: 'table',
          head: ['Test class', 'Configuration', 'Context'],
          rows: [
            ['`TaskApiIT`', '`@SpringBootTest(RANDOM_PORT)`, `@AutoConfigureRestTestClient`', 'starts context A (a few seconds)'],
            ['`ProjectApiIT`', 'same annotations', 'reuses A (0 s)'],
            ['`OverdueReminderIT`', 'same + `@MockitoBean Clock clock`', 'starts context B: the mock changes the key'],
            ['`ProfileIT`', 'same + `@ActiveProfiles("demo")`', 'starts context C'],
          ],
          caption: 'Checked with Boot 4.2: classes with identical annotations reused one context (no second "Started ... in" log line), and the class with an extra `@MockitoBean` started its own Tomcat, connection pool and, in a real suite, containers. A different profile changes the key the same way.',
        },
        {
          type: 'p',
          text: 'To keep the number of contexts small, give integration tests **one shared configuration**: a meta-annotation (or an abstract base class) that every integration test uses, with the same overrides declared once. Avoid `@DirtiesContext`, which throws a context away; it is almost always a workaround for tests that don\'t clean up their data.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowIntegrationTest.java',
          code: `package com.taskflow.support;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/** The one configuration all integration tests share, so they share one cached context. */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
@ActiveProfiles("test")
public @interface TaskflowIntegrationTest {
}`,
          caption: 'Each test class is then annotated `@TaskflowIntegrationTest`. If one test really needs a mock, consider declaring it here for all, rather than creating a second context for one class.',
        },
        {
          type: 'list',
          items: [
            'The cache holds at most **32** contexts by default (LRU), set with the JVM property `spring.test.context.cache.maxSize`. Every cached context keeps its threads, pools and containers alive.',
            'Since Spring Framework 7, inactive cached contexts are **paused** (their `Lifecycle` beans, such as schedulers and listeners, are stopped) when the suite switches to another context, and restarted on reuse (`spring.test.context.cache.pause`).',
            'To see what is happening, set `logging.level.org.springframework.test.context.cache=DEBUG`: it logs the cache size, hits and misses.',
            'The cache lives in the JVM: a build that forks a new JVM per test class (Maven Surefire `reuseForks=false`, Gradle `forkEvery 1`) loses it entirely.',
          ],
        },
      ],
    },
    {
      id: 'naming-and-structure',
      title: 'What to test where, naming and structure',
      blocks: [
        {
          type: 'table',
          head: ['Behaviour', 'Test level', 'Example'],
          rows: [
            ['A business rule (a task can\'t be completed twice)', 'unit', '`TaskTest`, `TaskServiceTest`'],
            ['Status codes, JSON shape, validation errors, Problem Details', '`@WebMvcTest`', '`TaskControllerTest`'],
            ['Who may call an endpoint (401, 403)', '`@WebMvcTest` with your `SecurityConfig`', '`TaskControllerSecurityTest`'],
            ['A custom JPQL or native query, fetch plans, N+1', '`@DataJpaTest`, ideally on PostgreSQL', '`TaskRepositoryTest`'],
            ['Migrations, transactions, the whole flow over HTTP', '`@SpringBootTest` + Testcontainers', '`TaskApiIT`'],
          ],
        },
        {
          type: 'list',
          items: [
            'Name the class after the unit under test (`TaskServiceTest`) and each method after the behaviour: `completeUnknownTaskFails`, not `testComplete2`. `@DisplayName` and `@Nested` from [Testing with JUnit](/java/testing-junit/#naming-and-nested) help for long specifications.',
            'Structure every test as **given / when / then**, separated by a blank line, with one behaviour per test.',
            'Mirror the main packages: `src/test/java/com/taskflow/tasks/TaskServiceTest.java` next to the class it tests, so package-private classes stay testable.',
            'Suffix integration tests with `IT` and run them separately: Maven Failsafe runs `*IT` in the `verify` phase while Surefire runs `*Test`; in Gradle use a tag or a dedicated task.',
          ],
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `tasks.named('test') {
    useJUnitPlatform {
        excludeTags 'integration'           // fast feedback: unit + slice tests
    }
}

tasks.register('integrationTest', Test) {
    description = 'Runs @Tag("integration") tests (needs Docker).'
    group = 'verification'
    testClassesDirs = sourceSets.test.output.classesDirs
    classpath = sourceSets.test.runtimeClasspath
    useJUnitPlatform {
        includeTags 'integration'
    }
    shouldRunAfter tasks.named('test')
}

tasks.named('check') {
    dependsOn tasks.named('integrationTest')
}`,
          caption: 'Add `@Tag("integration")` to the `@TaskflowIntegrationTest` meta-annotation and every integration test is tagged at once.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Fast tests get run',
          text: 'A suite that takes 40 seconds is run before every commit; one that takes 10 minutes is run by CI only, and failures arrive after you have moved on. Keep the unit and slice tests under a minute, and watch the number of Spring contexts as closely as the number of tests.',
        },
      ],
    },
  ],
  takeaways: [
    'Test each behaviour at the cheapest level that can catch its bugs: unit for logic, slices for Spring behaviour, `@SpringBootTest` for wiring and a few flows.',
    'Constructor injection lets you unit test services with `new`, mocks and a fixed `Clock`, without any Spring context.',
    'Slices start one layer: `@WebMvcTest` (controllers, advices, filters, security defaults) and `@DataJpaTest` (repositories, Flyway, rollback); import your own `@Configuration` when needed.',
    'Contexts are cached by configuration; each new `@MockitoBean` combination or profile starts another one. Share one meta-annotation for integration tests and avoid `@DirtiesContext`.',
    'Boot 4 has one `-test` starter per module (`spring-boot-starter-webmvc-test`, `-data-jpa-test`, ...).',
  ],
  interview: [
    {
      q: 'How do you structure tests in a Spring Boot application?',
      a: 'Mostly plain unit tests for domain and service logic, built with constructors and mocks, which run in milliseconds. Then slice tests for what only Spring can do: `@WebMvcTest` for request mapping, validation, JSON, error responses and security rules, and `@DataJpaTest` for custom queries, ideally against PostgreSQL in a container. On top, a small number of `@SpringBootTest` integration tests with Testcontainers that cover the main flows end to end, migrations and transactions. Integration tests are tagged and run as a separate Gradle task or with Failsafe.',
    },
    {
      q: 'What is the difference between `@WebMvcTest` and `@SpringBootTest`?',
      a: '`@WebMvcTest` is a slice: it starts only the MVC infrastructure plus controllers, advices, filters and converters, with services replaced by `@MockitoBean`, and it gives you `MockMvc` with no server. `@SpringBootTest` starts the whole application context; by default with a mock servlet environment, or with a real server on a random port. The slice is faster and its failures are more precise; the full test checks that everything is wired together.',
    },
    {
      q: 'Why does a Spring test suite get slower as it grows, and how do you fix it?',
      a: 'Usually because of context cache misses. Spring caches application contexts keyed by the test configuration, and every different set of `@MockitoBean` fields, profiles or properties creates and keeps another context, with its own pools, server and containers. I standardise integration tests on one meta-annotation so they share a context, avoid `@DirtiesContext`, push logic tests down to plain unit tests, and check the cache statistics with DEBUG logging on `org.springframework.test.context.cache`.',
    },
    {
      q: 'Why inject a `Clock` instead of calling `LocalDate.now()`?',
      a: 'Because the current time is a hidden input. With a `Clock` bean, production uses `Clock.systemUTC()` and tests use `Clock.fixed(...)`, so "overdue" or "expires in 15 minutes" logic is deterministic and testable at boundaries like midnight or a month end. It is the same idea as injecting a repository instead of creating one.',
    },
  ],
  quiz: [
    {
      q: 'Which test is the best place to check that `complete()` on an already finished task throws?',
      options: [
        '`@SpringBootTest` with Testcontainers',
        '`@WebMvcTest`',
        'A plain unit test of `Task` or `TaskService`',
        '`@DataJpaTest`',
      ],
      answer: 2,
      explain: 'It is pure logic with no Spring behaviour involved. A unit test runs in milliseconds and points straight at the failing rule; the slower tests add nothing here.',
    },
    {
      q: 'Three integration test classes use identical annotations; a fourth adds `@MockitoBean NotificationSender sender`. How many application contexts are started?',
      options: ['One', 'Two', 'Four', 'It depends on test order'],
      answer: 1,
      explain: 'Bean overrides are part of the context cache key. The three identical classes share one context; the fourth needs its own.',
    },
    {
      q: 'In Boot 4, `@WebMvcTest` can\'t be resolved by the compiler. What is the most likely cause?',
      options: [
        'It was renamed to `@MvcTest`',
        'The `spring-boot-starter-webmvc-test` dependency is missing',
        'It requires JUnit 4',
        'It only works with Kotlin',
      ],
      answer: 1,
      explain: 'Boot 4 moved each slice into its module\'s test starter. `@WebMvcTest` now lives in `org.springframework.boot.webmvc.test.autoconfigure`, from `spring-boot-starter-webmvc-test`.',
    },
    {
      q: 'What does `@DirtiesContext` do to suite speed?',
      options: [
        'Nothing, it only marks the test',
        'It removes the context from the cache, so the next test using that configuration starts a new one',
        'It makes all contexts reload in parallel',
        'It speeds up the suite by clearing memory',
      ],
      answer: 1,
      explain: 'A closed context must be rebuilt, paying the full start-up cost again. Reset state (database rows, mocks) instead of discarding the context.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Testing Spring Boot Applications', url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html' },
    { title: 'Spring Framework reference: Context Caching', url: 'https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html' },
    { title: 'Spring Framework reference: Context Pausing (7.0)', url: 'https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/context-pausing.html' },
    { title: 'Spring Framework reference: @MockitoBean and @MockitoSpyBean', url: 'https://docs.spring.io/spring-framework/reference/testing/annotations/integration-spring/annotation-mockitobean.html' },
  ],
  related: ['java/testing-junit', 'java/mockito-and-assertj', 'spring/web-layer-tests', 'spring/data-layer-tests', 'spring/integration-tests-testcontainers'],
  glossary: [
    {
      term: 'Slice test',
      definition: 'A Spring Boot test that starts only the beans of one layer (`@WebMvcTest`, `@DataJpaTest`, ...), with the rest left out or mocked.',
    },
    {
      term: 'Context cache',
      definition: 'The Spring TestContext framework\'s static cache of application contexts, keyed by test configuration and shared across test classes in one JVM.',
    },
    {
      term: '@MockitoBean',
      definition: 'A Spring Framework test annotation that replaces (or adds) a bean in the test context with a Mockito mock; it replaced Boot\'s removed `@MockBean`.',
    },
  ],
};

export default lesson;

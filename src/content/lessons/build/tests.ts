import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'tests',
  title: '7 · Tests',
  summary: 'Lock TaskFlow\'s behaviour in with the right test at each level: plain Mockito tests for the service rules, a `@WebMvcTest` slice for HTTP and Problem Details, `@DataJpaTest` against PostgreSQL in Testcontainers for the queries, and one `@SpringBootTest` that drives a whole flow over real HTTP.',
  level: 'intermediate',
  minutes: 18,
  objectives: [
    'Decide what each kind of test proves, and put each TaskFlow rule at the cheapest level that can prove it',
    'Unit-test `TaskService` with Mockito and a fixed `Clock`, without starting Spring',
    'Test a controller\'s HTTP contract with `@WebMvcTest`, `@MockitoBean` and `MockMvcTester`, Problem Details included',
    'Test queries and constraints with `@DataJpaTest` on a real PostgreSQL, and one end-to-end flow with `@SpringBootTest` and `RestTestClient`',
  ],
  prerequisites: ['build/error-handling', 'spring/testing-strategy'],
  sections: [
    {
      id: 'what-where',
      title: 'What to test where',
      blocks: [
        {
          type: 'p',
          text: 'TaskFlow already has three tests: `contextLoads` (step 1), the N+1 guard `TaskRepositoryTest` (step 3) and the entity rules in `TaskTest` (step 4). This step adds one test class per remaining level. The rule is the one from [A testing strategy for Spring apps](/spring/testing-strategy/#pyramid): test each behaviour at the **cheapest level that can see it**. A due-date rule doesn\'t need HTTP; a `Location` header doesn\'t need a database; a query needs a real database.',
        },
        {
          type: 'table',
          head: ['Test class', 'Kind', 'Starts', 'Proves'],
          rows: [
            ['`TaskTest` (step 4)', 'unit', 'nothing', 'entity rules: `completedAt`, no reassigning a done task'],
            ['`TaskServiceTest`', 'unit + Mockito', 'nothing', 'service rules: default priority, past due dates, unknown project'],
            ['`TaskControllerTest`', '`@WebMvcTest` slice', 'MVC, Jackson, validation, `ApiExceptionHandler`', 'URLs, status codes, `Location`, JSON, Problem Details'],
            ['`TaskRepositoryTest` (step 3), `ProjectRepositoryTest`', '`@DataJpaTest` slice', 'JPA, Flyway, PostgreSQL container', 'queries, statement counts, constraints'],
            ['`TaskflowApiTest`', '`@SpringBootTest`', 'everything, real HTTP port', 'the layers work together, data is really committed'],
          ],
          caption: 'Many fast tests at the bottom, a few slow ones at the top. All test files go under `src/test/java/dev/taskflow/`, in the package of the code they test.',
        },
      ],
    },
    {
      id: 'service-unit',
      title: 'The service rules, without Spring',
      blocks: [
        {
          type: 'p',
          text: '`TaskService` takes its four dependencies in the constructor (step 4), so a test can build it by hand: three Mockito mocks for the repositories and a **fixed clock**, so "today" is always 28 November 2026. No Spring context, no database, a few milliseconds per test. Create `src/test/java/dev/taskflow/task/TaskServiceTest.java`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskServiceTest.java',
          code: `package dev.taskflow.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import dev.taskflow.common.BusinessRuleException;
import dev.taskflow.common.NotFoundException;
import dev.taskflow.project.Project;
import dev.taskflow.project.ProjectRepository;
import dev.taskflow.user.UserRepository;

@ExtendWith(MockitoExtension.class)
class TaskServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-28T09:00:00Z");
    private static final LocalDate TODAY = LocalDate.parse("2026-11-28");

    @Mock
    private TaskRepository tasks;
    @Mock
    private ProjectRepository projects;
    @Mock
    private UserRepository users;

    private TaskService service;
    private final Project web = new Project("WEB", "Website relaunch", null, NOW);

    @BeforeEach
    void createService() {
        service = new TaskService(tasks, projects, users, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void aNewTaskWithoutPriorityIsMedium() {
        given(projects.findById(1L)).willReturn(Optional.of(web));
        given(tasks.save(any(Task.class))).willAnswer(invocation -> invocation.getArgument(0));

        var created = service.create(1L, new CreateTaskRequest("  Choose the hero image ", null, null, TODAY, null));

        assertThat(created.priority()).isEqualTo(TaskPriority.MEDIUM);
        assertThat(created.title()).isEqualTo("Choose the hero image");
        assertThat(created.status()).isEqualTo(TaskStatus.TODO);
        assertThat(created.createdAt()).isEqualTo(NOW);
    }

    @Test
    void aDueDateInThePastIsRejected() {
        given(projects.findById(1L)).willReturn(Optional.of(web));
        var request = new CreateTaskRequest("Plan the launch", null, null, TODAY.minusDays(1), null);

        assertThatThrownBy(() -> service.create(1L, request))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessage("Due date 2026-11-27 is in the past");
        then(tasks).should(never()).save(any());
    }

    @Test
    void anOldDueDateMayStayWhenOtherFieldsChange() {
        var task = new Task(web, "Write the pricing page", null, TaskPriority.HIGH, TODAY.minusDays(3), NOW);
        given(tasks.findById(1L)).willReturn(Optional.of(task));

        var updated = service.update(1L, new UpdateTaskRequest("Write the pricing page v2", null,
                TaskPriority.HIGH, TODAY.minusDays(3)));

        assertThat(updated.title()).isEqualTo("Write the pricing page v2");
        assertThat(updated.dueDate()).isEqualTo(TODAY.minusDays(3));
    }

    @Test
    void anUnknownProjectIsNotFound() {
        given(projects.findById(999L)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service.create(999L, new CreateTaskRequest("Plan", null, null, null, null)))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Project 999 not found");
    }
}`,
          highlight: [28, 46, 52, 70],
          caption: '`task/TaskServiceTest.java`. `willAnswer(invocation -> invocation.getArgument(0))` makes the mocked `save` return the task it received, like a database without the id.',
        },
        {
          type: 'list',
          items: [
            '**`@ExtendWith(MockitoExtension.class)`** creates the `@Mock` fields before each test and uses **strict stubs**: a `given(...)` that the test never uses fails the test, so stale setup doesn\'t pile up.',
            '**`Clock.fixed(NOW, ZoneOffset.UTC)`** is why the service takes a `Clock`: the past-due-date rule is tested on its boundary (yesterday is refused) with no `Thread.sleep` and no test that fails at midnight.',
            '**`then(tasks).should(never()).save(any())`** checks a side effect that must *not* happen: a refused task is never saved.',
            '**`anOldDueDateMayStayWhenOtherFieldsChange`** pins down the subtle rule of step 4: a due date that is already in the past may stay when the title changes. It is the kind of rule someone "simplifies" a year later.',
          ],
        },
        {
          type: 'compare',
          title: 'The same mock setup',
          left: {
            label: 'Jest (NestJS)',
            lang: 'ts',
            code: `const projects = { findById: jest.fn() };
projects.findById.mockResolvedValue(web);

await expect(service.create(1, request))
  .rejects.toThrow('Due date 2026-11-27 is in the past');
expect(tasks.save).not.toHaveBeenCalled();`,
          },
          right: {
            label: 'Mockito + AssertJ',
            lang: 'java',
            verify: 'fragment',
            code: `@Mock ProjectRepository projects;
given(projects.findById(1L)).willReturn(Optional.of(web));

assertThatThrownBy(() -> service.create(1L, request))
        .hasMessage("Due date 2026-11-27 is in the past");
then(tasks).should(never()).save(any());`,
          },
          note: '`given/willReturn` and `then/should` are Mockito\'s BDD aliases for `when/thenReturn` and `verify`. See [Mockito and AssertJ](/java/mockito-and-assertj/).',
        },
      ],
    },
    {
      id: 'web-slice',
      title: 'The HTTP contract with @WebMvcTest',
      blocks: [
        {
          type: 'p',
          text: 'A controller test checks what a unit test can\'t see: the URL mapping, JSON in and out, `@Valid`, the status codes and the error bodies of step 6. `@WebMvcTest(TaskController.class)` starts only Spring MVC around that controller, plus every `@ControllerAdvice`, so `ApiExceptionHandler` takes part. The service is a mock. Create `src/test/java/dev/taskflow/task/TaskControllerTest.java`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskControllerTest.java',
          code: `package dev.taskflow.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import dev.taskflow.common.ConflictException;

@WebMvcTest(TaskController.class)
class TaskControllerTest {

    private static final Instant NOW = Instant.parse("2026-11-28T09:00:00Z");

    @Autowired
    private MockMvcTester mvc;

    @MockitoBean
    private TaskService tasks;

    @Test
    void createAnswers201WithLocationAndTheTask() {
        var created = new TaskResponse(7L, 1L, "Write the pricing page", null, TaskStatus.TODO,
                TaskPriority.HIGH, LocalDate.parse("2026-12-15"), null, NOW, NOW, null);
        given(tasks.create(eq(1L), any(CreateTaskRequest.class))).willReturn(created);

        var result = mvc.post().uri("/api/projects/1/tasks")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"title": "Write the pricing page", "priority": "HIGH", "dueDate": "2026-12-15"}
                        """);

        assertThat(result)
                .hasStatus(HttpStatus.CREATED)
                .hasHeader("Location", "http://localhost/api/tasks/7")
                .bodyJson().isLenientlyEqualTo("""
                        {"id": 7, "projectId": 1, "status": "TODO", "dueDate": "2026-12-15", "assignee": null}
                        """);
    }

    @Test
    void aBlankTitleIs400WithFieldErrorsAndNeverReachesTheService() {
        var result = mvc.post().uri("/api/projects/1/tasks")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"title": "  ", "assigneeId": 0}
                        """);

        assertThat(result)
                .hasStatus(HttpStatus.BAD_REQUEST)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson()
                .hasPathSatisfying("$.code", code -> assertThat(code).isEqualTo("validation"))
                .extractingPath("$.errors[*].field").asArray().containsExactly("assigneeId", "title");
        then(tasks).shouldHaveNoInteractions();
    }

    @Test
    void aDoneTaskIs409ProblemDetails() {
        given(tasks.assign(1L, 2L)).willThrow(
                new ConflictException("task-done", "Task 1 is done; reopen it before changing the assignee"));

        var result = mvc.put().uri("/api/tasks/1/assignee")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"userId": 2}
                        """);

        assertThat(result)
                .hasStatus(HttpStatus.CONFLICT)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().isLenientlyEqualTo("""
                        {"type": "https://taskflow.dev/problems/task-done", "status": 409, "code": "task-done",
                         "detail": "Task 1 is done; reopen it before changing the assignee"}
                        """);
    }
}`,
          highlight: [22, 28, 30, 31, 47, 63, 66, 67],
          caption: '`task/TaskControllerTest.java`. No server runs: `MockMvcTester` passes the request straight to the `DispatcherServlet`, which is why the `Location` host is `localhost` without a port.',
        },
        {
          type: 'list',
          items: [
            '**`@MockitoBean`** (package `org.springframework.test.context.bean.override.mockito`) puts a Mockito mock in the context in place of `TaskService`. Boot\'s old `@MockBean` is gone in Boot 4. Without it the slice fails to start: `TaskController` needs a `TaskService` bean.',
            '**`MockMvcTester`** is the AssertJ flavour of MockMvc (Framework 6.2+): build the request, then `assertThat(result).hasStatus(...).bodyJson()...`. The classic `mockMvc.perform(...).andExpect(...)` style does the same; see [Web layer tests](/spring/web-layer-tests/#mockmvctester).',
            '**`isLenientlyEqualTo`** compares only the fields you list, in any order. The test pins the contract (`"status":"TODO"`, the date format, `"assignee":null`), not every byte.',
            '**`shouldHaveNoInteractions()`** proves that invalid input never reaches the service: validation happens at the edge.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t assert on validation messages',
          text: 'Hibernate Validator translates `must not be blank` into the JVM\'s language (or the request\'s `Accept-Language`): on a machine with a French locale the message is `ne doit pas être vide` and a test that compares messages fails there and passes in CI. The test above asserts on the field names and the `code`, which never change. Step 8 adds security, and this test will need a token; you will update it then.',
        },
      ],
    },
    {
      id: 'data-slice',
      title: 'Queries against a real PostgreSQL',
      blocks: [
        {
          type: 'p',
          text: 'The projection of step 3 counts in SQL with a `left join` and a `case`: exactly the code where H2 and PostgreSQL can disagree. Test it like `TaskRepositoryTest`: `@DataJpaTest` with the PostgreSQL container of `TestcontainersConfiguration`, so Flyway creates the real schema first. Create `src/test/java/dev/taskflow/project/ProjectRepositoryTest.java`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectRepositoryTest.java',
          code: `package dev.taskflow.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;

import dev.taskflow.TestcontainersConfiguration;
import dev.taskflow.task.Task;
import dev.taskflow.task.TaskPriority;
import dev.taskflow.task.TaskStatus;

@DataJpaTest
@Import(TestcontainersConfiguration.class)
class ProjectRepositoryTest {

    private static final Instant NOW = Instant.parse("2026-11-28T09:00:00Z");

    @Autowired
    private TestEntityManager em;

    @Autowired
    private ProjectRepository projects;

    @Test
    void summariesCountAllTasksAndOpenTasksPerProject() {
        var web = em.persist(new Project("WEB", "Website relaunch", null, NOW));
        var ops = em.persist(new Project("OPS", "Office move", null, NOW));
        var done = new Task(web, "Write the pricing page", null, TaskPriority.HIGH, null, NOW);
        done.changeStatus(TaskStatus.DONE, NOW);
        em.persist(done);
        em.persist(new Task(web, "Choose the hero image", null, TaskPriority.MEDIUM, null, NOW));
        em.flush();
        em.clear();

        assertThat(projects.findSummaries()).containsExactly(
                new ProjectSummary(ops.getId(), "OPS", "Office move", 0, 0),
                new ProjectSummary(web.getId(), "WEB", "Website relaunch", 2, 1));
    }

    @Test
    void theDatabaseRejectsADuplicateCode() {
        em.persistAndFlush(new Project("WEB", "Website relaunch", null, NOW));

        assertThatThrownBy(() -> projects.saveAndFlush(new Project("WEB", "Another website", null, NOW)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_projects_code");
    }
}`,
          highlight: [20, 21, 41, 43, 52, 53, 54],
          caption: '`project/ProjectRepositoryTest.java`. `ProjectSummary` is a record, so `containsExactly` compares values, and the order checks `order by p.name`.',
        },
        {
          type: 'list',
          items: [
            'The project with no tasks must appear with `0, 0`: that is what the `left join` is for. An inner join would drop it, and this test would catch it.',
            '`theDatabaseRejectsADuplicateCode` tests the guarantee behind the `409` of step 6: the unique constraint from `V1`, not the service check. `saveAndFlush` forces the `insert` now instead of at a commit that never comes (the test transaction is rolled back).',
            'Each test runs in a transaction rolled back at the end, so the two tests can both create `WEB`. See [Data layer tests](/spring/data-layer-tests/#datajpatest).',
          ],
        },
      ],
    },
    {
      id: 'end-to-end',
      title: 'One end-to-end flow over HTTP',
      blocks: [
        {
          type: 'p',
          text: 'One test should prove that the pieces fit: real HTTP, real JSON, real transactions, real PostgreSQL. `@SpringBootTest(webEnvironment = RANDOM_PORT)` starts the whole application on a free port, and `RestTestClient` (Framework 7) calls it. Write it as a user story: create two users, a project and a task, finish the task, try to reassign it. Create `src/test/java/dev/taskflow/TaskflowApiTest.java`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApiTest.java',
          code: `package dev.taskflow;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.client.RestTestClient;

import dev.taskflow.project.ProjectResponse;
import dev.taskflow.task.TaskResponse;
import dev.taskflow.task.TaskStatus;
import dev.taskflow.user.UserResponse;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
@Import(TestcontainersConfiguration.class)
class TaskflowApiTest {

    @Autowired
    private RestTestClient client;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void emptyTheDatabase() {
        jdbc.execute("truncate table tasks, projects, users restart identity");
    }

    @Test
    void aDoneTaskCannotBeReassigned() {
        var amal = post("/api/users", Map.of("email", "amal@taskflow.dev", "displayName", "Amal Idrissi"),
                UserResponse.class);
        var karim = post("/api/users", Map.of("email", "karim@taskflow.dev", "displayName", "Karim Benali"),
                UserResponse.class);
        var web = post("/api/projects", Map.of("code", "web", "name", "Website relaunch"), ProjectResponse.class);
        var task = post("/api/projects/" + web.id() + "/tasks",
                Map.of("title", "Write the pricing page", "assigneeId", amal.id()), TaskResponse.class);

        client.patch().uri("/api/tasks/{id}/status", task.id())
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("status", "DONE"))
                .exchange()
                .expectStatus().isOk();

        // read it back: proves the change was committed, not only returned
        var reloaded = client.get().uri("/api/tasks/{id}", task.id()).exchange()
                .expectStatus().isOk()
                .expectBody(TaskResponse.class).returnResult().getResponseBody();
        assertThat(reloaded.status()).isEqualTo(TaskStatus.DONE);
        assertThat(reloaded.completedAt()).isNotNull();

        client.put().uri("/api/tasks/{id}/assignee", task.id())
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("userId", karim.id()))
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody().jsonPath("$.code").isEqualTo("task-done");
    }

    private <T> T post(String uri, Map<String, Object> body, Class<T> type) {
        return client.post().uri(uri)
                .contentType(MediaType.APPLICATION_JSON).body(body)
                .exchange()
                .expectStatus().isCreated()
                .expectBody(type).returnResult().getResponseBody();
    }
}`,
          highlight: [22, 23, 24, 35, 54, 57, 58, 63, 64, 65],
          caption: '`TaskflowApiTest.java`, in the root test package. The name must differ from any main class, and `*ApiTest` makes the level visible.',
        },
        {
          type: 'list',
          items: [
            '**`@AutoConfigureRestTestClient`** (package `org.springframework.boot.resttestclient.autoconfigure`, from `spring-boot-starter-webmvc-test`) creates a `RestTestClient` bound to the random port. It replaces `TestRestTemplate`, deprecated for removal in Boot 4.2.',
            '**No rollback here.** The test calls the app over HTTP, so each request commits in the server\'s own transaction; a test transaction couldn\'t undo it. Start from a known state instead: `truncate … restart identity` empties the three tables and resets the ids.',
            '**Read it back.** The `GET` after the `PATCH` proves the status was committed. Step 4 showed that a write method without `@Transactional` *returns* the new data and writes nothing; only a test that reads the row again can catch that.',
            'Request bodies are `Map`s, not the request records: the test talks to the API the way a client does, so renaming a record component without changing the JSON doesn\'t break it, and changing the JSON does.',
          ],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Context caching',
          text: 'Spring caches application contexts between test classes with the same configuration. `TaskflowApplicationTests` and `TaskflowApiTest` have different `webEnvironment`s, so each starts its own context, and each context gets its own PostgreSQL container from `TestcontainersConfiguration`. Keep the number of distinct configurations small; see [Context caching](/spring/testing-strategy/#context-caching) and [Integration tests and Testcontainers](/spring/integration-tests-testcontainers/).',
        },
      ],
    },
    {
      id: 'run',
      title: 'Check it works: ./gradlew test',
      blocks: [
        {
          type: 'p',
          text: 'By default Gradle prints nothing for passing tests. Make it list them: in `build.gradle`, extend the `test` task as below. The rest of the file is what Initializr generated.',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `plugins {
	id 'java'
	id 'org.springframework.boot' version '4.2.0'
	id 'io.spring.dependency-management' version '1.1.7'
}

group = 'dev.taskflow'
version = '0.0.1-SNAPSHOT'

java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(21)
	}
}

repositories {
	mavenCentral()
}

dependencies {
	implementation 'org.springframework.boot:spring-boot-starter-actuator'
	implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
	implementation 'org.springframework.boot:spring-boot-starter-flyway'
	implementation 'org.springframework.boot:spring-boot-starter-validation'
	implementation 'org.springframework.boot:spring-boot-starter-webmvc'
	implementation 'org.flywaydb:flyway-database-postgresql'
	developmentOnly 'org.springframework.boot:spring-boot-docker-compose'
	runtimeOnly 'org.postgresql:postgresql'
	testImplementation 'org.springframework.boot:spring-boot-starter-actuator-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-data-jpa-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-flyway-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-validation-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
	testImplementation 'org.springframework.boot:spring-boot-testcontainers'
	testImplementation 'org.testcontainers:testcontainers-junit-jupiter'
	testImplementation 'org.testcontainers:testcontainers-postgresql'
	testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
	useJUnitPlatform()
	testLogging {
		events 'passed', 'skipped', 'failed'
	}
}`,
          highlight: [42, 43, 44],
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew test`,
          output: `> Task :test
ProjectRepositoryTest > theDatabaseRejectsADuplicateCode() PASSED
ProjectRepositoryTest > summariesCountAllTasksAndOpenTasksPerProject() PASSED
TaskRepositoryTest > loadsTheTasksOfAProjectWithTheirAssigneesInOneQuery() PASSED
TaskflowApiTest > aDoneTaskCannotBeReassigned() PASSED
TaskflowApplicationTests > contextLoads() PASSED
TaskControllerTest > aDoneTaskIs409ProblemDetails() PASSED
TaskControllerTest > aBlankTitleIs400WithFieldErrorsAndNeverReachesTheService() PASSED
TaskControllerTest > createAnswers201WithLocationAndTheTask() PASSED
TaskServiceTest > aDueDateInThePastIsRejected() PASSED
TaskServiceTest > anUnknownProjectIsNotFound() PASSED
TaskServiceTest > aNewTaskWithoutPriorityIsMedium() PASSED
TaskServiceTest > anOldDueDateMayStayWhenOtherFieldsChange() PASSED
TaskTest > completingATaskRecordsWhenItWasDone() PASSED
TaskTest > aDoneTaskCannotBeReassigned() PASSED

BUILD SUCCESSFUL in 11s`,
          caption: 'Fourteen tests. Trimmed: Spring\'s shutdown logs follow the list. Docker must be running; the first run pulls `postgres:18-alpine` and takes longer.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Check it works:** `./gradlew test` ends with `BUILD SUCCESSFUL` and lists 14 passing tests. The HTML report is in `build/reports/tests/test/index.html`.',
            '**Watch one fail.** Remove `@Transactional` from `TaskService.changeStatus` and run `./gradlew test --tests \'*TaskflowApiTest\'`: it fails at the read-back with `expected: DONE but was: TODO`. The `PATCH` still answered `200` with `"status":"DONE"`; only the second request saw that nothing was written. Put the annotation back.',
            'Without Docker, the three container-based classes fail to start. The other four don\'t need it: `./gradlew test --tests \'*TaskServiceTest\' --tests \'*TaskControllerTest\' --tests \'*TaskTest\'`.',
          ],
        },
        {
          type: 'p',
          text: 'Timings from one run on the authoring machine: `TaskTest` 1 ms, `TaskServiceTest` 0.2 s, `TaskControllerTest` 0.3 s, the repository tests under 0.5 s each, `TaskflowApiTest` about 7 s, most of it starting the application and its database. That ratio is the reason for the pyramid.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** a test suite with one class per level: Mockito unit tests for the rules, a web slice for the HTTP contract and Problem Details, repository tests on real PostgreSQL, and one end-to-end story over HTTP. Commit: `git add . && git commit -m "Add service, web, repository and end-to-end tests"`. **Next**, in [Security](/build/security/), users get passwords, the API gets JWTs, and these tests learn to send a token.',
        },
      ],
    },
  ],
  takeaways: [
    'Test each behaviour at the cheapest level that can see it: entity and service rules in plain unit tests, HTTP in a web slice, SQL against a real database, and only a few end-to-end flows.',
    'Constructor injection and an injected `Clock` make services testable with `new`, Mockito mocks and `Clock.fixed`.',
    '`@WebMvcTest` + `@MockitoBean` + `MockMvcTester` test URLs, JSON, validation and the exception handler without a server or a database.',
    '`@DataJpaTest` with a Testcontainers PostgreSQL tests the real schema, queries and constraints, and rolls back after each test.',
    '`@SpringBootTest(webEnvironment = RANDOM_PORT)` with `RestTestClient` commits for real: reset the data first, and read results back to prove they were written.',
  ],
  interview: [
    {
      q: 'What is the difference between `@WebMvcTest`, `@DataJpaTest` and `@SpringBootTest`?',
      a: '`@WebMvcTest` starts only the web layer: controllers, advice, Jackson, validation and filters, with services replaced by `@MockitoBean`s; it tests the HTTP contract quickly. `@DataJpaTest` starts only JPA, the `DataSource`, Flyway and repositories, with each test in a rolled-back transaction; I run it against PostgreSQL in Testcontainers. `@SpringBootTest` starts the whole context, optionally with a real server; I keep those few because they are slow and test the wiring rather than each rule.',
    },
    {
      q: 'How do you test code that depends on the current date or time?',
      a: 'I inject a `java.time.Clock` as a bean and never call `Instant.now()` or `LocalDate.now()` without it. Production uses a system clock; tests pass `Clock.fixed(instant, zone)` so boundaries like "yesterday is refused, today is accepted" are deterministic. Entities take the time as a parameter, so their tests don\'t need a clock at all.',
    },
    {
      q: 'Why use Testcontainers instead of H2 for repository tests?',
      a: 'Because H2 is a different database: its SQL dialect, types, constraint behaviour and query plans differ from PostgreSQL, so a test can pass on H2 and the query fail in production, or the reverse. Testcontainers runs the same PostgreSQL version as production, Flyway applies the real migrations, and `@ServiceConnection` wires the `DataSource` with no properties. The cost is Docker and a few seconds per container, which context caching amortises.',
    },
    {
      q: 'An end-to-end test with `@SpringBootTest(webEnvironment = RANDOM_PORT)` is annotated `@Transactional`. Does that roll back the data?',
      a: 'No. The test\'s transaction is bound to the test thread, but the HTTP request is handled on a server thread in its own transaction, which commits. So the rows stay, and the `@Transactional` only gives a false sense of isolation. I reset the state explicitly, for example by truncating tables before each test, or use unique data per test.',
    },
  ],
  quiz: [
    {
      q: 'In `TaskControllerTest`, what happens if you delete the `@MockitoBean TaskService tasks` field?',
      options: [
        'The real `TaskService` is used, with a real database',
        'The context fails to start: no bean of type `TaskService` for `TaskController`',
        'The tests pass, Spring creates an empty mock automatically',
        'Only the validation test passes',
      ],
      answer: 1,
      explain: '`@WebMvcTest` doesn\'t scan `@Service` beans, so nothing provides the controller\'s constructor argument and the context fails. `@MockitoBean` is how you provide it.',
    },
    {
      q: 'Why does `aBlankTitleIs400WithFieldErrorsAndNeverReachesTheService` check field names and not the messages?',
      options: [
        'Messages are not part of Problem Details',
        'Validation messages are localised, so the test would depend on the machine\'s locale',
        'MockMvcTester can\'t read nested JSON',
        'Messages are random',
      ],
      answer: 1,
      explain: 'Hibernate Validator interpolates messages in the JVM or request locale. A test comparing `must not be blank` fails on a French-locale laptop; field names and the `code` are stable.',
    },
    {
      q: 'In `TaskflowApiTest`, why read the task again with `GET` after the `PATCH`?',
      options: [
        'The `PATCH` returns no body',
        'To prove the change was committed: a write without a transaction can return the new data and save nothing',
        'RestTestClient needs a `GET` to close the connection',
        'To warm up the cache',
      ],
      answer: 1,
      explain: 'The response of the `PATCH` is built from the entity in memory. Only a separate request, with its own persistence context, shows what the database holds. Removing `@Transactional` from `changeStatus` makes exactly this assertion fail.',
    },
    {
      q: 'Which test is the right place to check "a task created without a priority gets `MEDIUM`"?',
      options: [
        'An end-to-end `@SpringBootTest`',
        'A `@DataJpaTest`',
        'A unit test of `TaskService` with mocks',
        'A `@WebMvcTest`',
      ],
      answer: 2,
      explain: 'The default lives in `TaskService.create`, in plain Java. A unit test proves it in milliseconds; the web slice mocks the service and couldn\'t see it, and the slower tests would prove it at a higher cost.',
    },
  ],
  sources: [
    {
      title: 'Spring Boot reference: Testing Spring Boot applications',
      url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html',
    },
    { title: 'Spring Boot reference: Testcontainers', url: 'https://docs.spring.io/spring-boot/reference/testing/testcontainers.html' },
    {
      title: 'Spring Framework reference: MockMvc AssertJ integration',
      url: 'https://docs.spring.io/spring-framework/reference/testing/mockmvc/assertj.html',
    },
    {
      title: 'Spring Framework reference: RestTestClient',
      url: 'https://docs.spring.io/spring-framework/reference/testing/resttestclient.html',
    },
    { title: 'Mockito documentation (javadoc)', url: 'https://javadoc.io/doc/org.mockito/mockito-core/latest/org/mockito/Mockito.html' },
  ],
  related: ['spring/testing-strategy', 'spring/web-layer-tests', 'spring/data-layer-tests', 'spring/integration-tests-testcontainers', 'java/mockito-and-assertj'],
  glossary: [
    {
      term: 'Test slice',
      definition: 'A Spring Boot test annotation such as `@WebMvcTest` or `@DataJpaTest` that starts only the beans of one layer, making the test faster and more focused than `@SpringBootTest`.',
    },
    {
      term: 'Strict stubs',
      definition: 'Mockito\'s default with `MockitoExtension`: a stubbing that the test never uses, or uses with different arguments, fails the test.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'data-layer-tests',
  title: 'Data layer tests',
  summary: 'Test repositories with @DataJpaTest: rolled-back transactions, TestEntityManager, the first-level cache trap, custom queries, counting SQL statements to catch N+1, Flyway migrations in tests, and when to swap the embedded database for PostgreSQL in a container.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Explain what `@DataJpaTest` starts, and why each test is rolled back',
    'Arrange data with `TestEntityManager` and use `flush()`/`clear()` so the query really hits the database',
    'Test custom JPQL queries and assert the number of SQL statements to catch N+1 regressions',
    'Run Flyway migrations in tests and validate entities against the migrated schema',
    'Choose between the embedded database and PostgreSQL with `@AutoConfigureTestDatabase` and Testcontainers',
  ],
  prerequisites: ['spring/testing-strategy', 'spring/spring-data-repositories', 'spring/fetching-and-n-plus-one'],
  sections: [
    {
      id: 'what-to-test',
      title: 'What is worth testing in a repository',
      blocks: [
        {
          type: 'p',
          text: 'You don\'t test that `save` saves: Spring Data and Hibernate are tested by their authors. You test **your** code that only the database can check: a JPQL or native query, a derived query with a tricky name, a fetch plan (`join fetch`, `@EntityGraph`), a mapping (enum as string, `@Version`, a unique constraint), and the migrations that create the schema. Prisma users know the feeling: the query builder compiles, but only a real database tells you whether the `where` is right.',
        },
        {
          type: 'p',
          text: 'The repository under test, from TaskFlow:',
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
import org.springframework.data.jpa.repository.Query;

public interface TaskRepository extends JpaRepository<Task, Long> {

    List<Task> findByAssigneeOrderByIdAsc(String assignee);

    @Query("""
            select t from Task t
            where t.status <> com.taskflow.tasks.TaskStatus.DONE
              and t.dueDate < :today
            order by t.dueDate, t.id""")
    List<Task> findOverdue(LocalDate today);

    @Query("select t from Task t join fetch t.project where t.assignee = :assignee order by t.id")
    List<Task> findWithProjectByAssignee(String assignee);
}`,
          caption: 'Three kinds of query: derived from the method name, an explicit JPQL query, and a fetch join. The second and third are the ones that deserve tests.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.LocalDate;

@Entity
@Table(name = "tasks")
public class Task {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id")
    private Project project;

    @Column(nullable = false)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TaskStatus status = TaskStatus.TODO;

    private String assignee;
    private LocalDate dueDate;

    @Version
    private long version;

    protected Task() {}

    public Task(Project project, String title) {
        this.project = project;
        this.title = title;
    }

    public Long getId() { return id; }
    public Project getProject() { return project; }
    public String getTitle() { return title; }
    public TaskStatus getStatus() { return status; }
    public String getAssignee() { return assignee; }
    public LocalDate getDueDate() { return dueDate; }

    public void assignTo(String assignee) { this.assignee = assignee; }
    public void dueOn(LocalDate dueDate) { this.dueDate = dueDate; }
    public void complete() { this.status = TaskStatus.DONE; }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Project.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_key", nullable = false, unique = true)
    private String key;

    @Column(nullable = false)
    private String name;

    protected Project() {}

    public Project(String key, String name) {
        this.key = key;
        this.name = name;
    }

    public Long getId() { return id; }
    public String getKey() { return key; }
    public String getName() { return name; }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskStatus.java',
          code: `package com.taskflow.tasks;

public enum TaskStatus { TODO, IN_PROGRESS, DONE }`,
        },
      ],
    },
    {
      id: 'datajpatest',
      title: '@DataJpaTest: a JPA slice in a rolled-back transaction',
      blocks: [
        {
          type: 'p',
          text: '`@DataJpaTest` (from `spring-boot-starter-data-jpa-test`, package `org.springframework.boot.data.jpa.test.autoconfigure`) starts JPA, Hibernate, your Spring Data repositories, Flyway or Liquibase, and a `TestEntityManager`. It does not start the web layer or your services. Unless told otherwise it **replaces the `DataSource` with an embedded database** (H2, HSQLDB or Derby, whichever is on the test classpath), and it makes every test method **`@Transactional`, rolled back at the end**: each test starts from the same empty schema without any cleanup code.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepositoryTest.java',
          code: `package com.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.persistence.EntityManagerFactory;
import java.time.LocalDate;
import java.util.List;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;

@DataJpaTest(properties = {
        "spring.jpa.properties.hibernate.generate_statistics=true",
        "spring.jpa.hibernate.ddl-auto=validate"           // entities must match the Flyway schema
})
class TaskRepositoryTest {

    @Autowired TestEntityManager em;
    @Autowired TaskRepository tasks;
    @Autowired EntityManagerFactory emf;

    private Statistics statistics;
    private Project taskflow;

    @BeforeEach
    void setUp() {
        statistics = emf.unwrap(SessionFactory.class).getStatistics();
        taskflow = em.persist(new Project("TF", "TaskFlow"));
    }

    @Test
    void findOverdueReturnsOpenTasksDueBeforeTheDate() {
        var late = new Task(taskflow, "Send invoice to Atlas Bank");
        late.dueOn(LocalDate.of(2026, 11, 1));
        var done = new Task(taskflow, "Renew domain");
        done.dueOn(LocalDate.of(2026, 11, 1));
        done.complete();
        var future = new Task(taskflow, "Plan Q1");
        future.dueOn(LocalDate.of(2026, 12, 31));
        em.persist(late);
        em.persist(done);
        em.persist(future);
        em.flush();
        em.clear();                       // forget the entities: the query must hit the database

        List<Task> overdue = tasks.findOverdue(LocalDate.of(2026, 11, 28));

        assertThat(overdue).extracting(Task::getTitle).containsExactly("Send invoice to Atlas Bank");
    }

    @Test
    void eachTestStartsFromAnEmptyTable() {
        assertThat(tasks.count()).isZero();     // rows inserted by other tests were rolled back
    }

    @Test
    void joinFetchLoadsProjectsInOneStatement() {
        for (String key : List.of("HR", "PAY", "OPS")) {
            var project = em.persist(new Project(key, "Project " + key));
            var task = new Task(project, "Kick-off " + key);
            task.assignTo("amal");
            em.persist(task);
        }
        em.flush();
        em.clear();

        statistics.clear();
        tasks.findByAssigneeOrderByIdAsc("amal").forEach(t -> t.getProject().getName());
        assertThat(statistics.getPrepareStatementCount()).isEqualTo(4);   // 1 + N: the N+1 problem

        em.clear();
        statistics.clear();
        tasks.findWithProjectByAssignee("amal").forEach(t -> t.getProject().getName());
        assertThat(statistics.getPrepareStatementCount()).isEqualTo(1);   // join fetch
    }
}`,
          highlight: [16, 17, 18, 31, 47, 48, 50, 57, 71, 73, 76, 78],
          caption: 'All three tests pass on Boot 4.2 with H2. The startup log shows the embedded database replacing the `DataSource` and Flyway migrating it before the first test.',
        },
        {
          type: 'list',
          items: [
            '**`TestEntityManager`** wraps the JPA `EntityManager` with test helpers: `persist`, `persistAndFlush`, `persistAndGetId`, `find`, `flush`, `clear`. Use it to *arrange* data, and the repository to *act*, so the test doesn\'t depend on the code it tests.',
            '**Rollback** comes from Spring\'s test transaction support: the transaction opened around each test method is flagged for rollback. The second test proves it: `count()` is zero whatever order JUnit runs the tests in, although the others insert rows.',
            'Because everything happens in one transaction, a test **never sees a commit**. Behaviour that only appears at commit time (deferred constraints, `@TransactionalEventListener(AFTER_COMMIT)`) needs an integration test.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The first-level cache answers instead of the database',
          text: 'Entities you persisted stay in the persistence context of the test transaction. Without `flush()` and `clear()`, `tasks.findById(id)` returns the very same Java object you created, with **zero SQL statements** (checked with Hibernate statistics), so a broken column mapping goes unnoticed. JPQL queries do flush first, but the result entities still come from the cache. Flush to send the inserts, clear to force a real read.',
        },
      ],
    },
    {
      id: 'counting-statements',
      title: 'Counting statements to catch N+1',
      blocks: [
        {
          type: 'p',
          text: 'The N+1 problem ([Fetching and the N+1 problem](/spring/fetching-and-n-plus-one/#n-plus-one)) is invisible in a result assertion: the list is correct, it just took 1 + N queries. Make it visible by **counting statements**. Hibernate keeps statistics when `hibernate.generate_statistics` is on; `getPrepareStatementCount()` tells you how many JDBC statements were prepared since the last `clear()`.',
        },
        {
          type: 'table',
          head: ['Query', 'Statements for 3 tasks in 3 projects', 'Why'],
          rows: [
            ['`findByAssigneeOrderByIdAsc` + `getProject().getName()`', '**4**', '1 for the tasks, then 1 per lazy project proxy'],
            ['`findWithProjectByAssignee` (`join fetch t.project`)', '**1**', 'tasks and projects in one `select ... join`'],
          ],
          caption: 'The numbers asserted in `joinFetchLoadsProjectsInOneStatement`, measured on Hibernate 7.4.',
        },
        {
          type: 'p',
          text: 'Assert the fixed number for queries that back list endpoints. When someone later adds a lazy association to the DTO mapping, the test fails with "expected 1 but was 21" instead of production slowing down. Two alternatives if you prefer not to touch Hibernate APIs: the `datasource-proxy` library (count queries at the JDBC level, independent of the ORM), or reading the SQL log during development with `org.hibernate.SQL=debug`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Call `statistics.clear()` right before the code you measure and `em.clear()` before that, otherwise inserts from the arrange step and entities already in the persistence context distort the count.',
        },
      ],
    },
    {
      id: 'flyway-in-tests',
      title: 'Flyway in tests',
      blocks: [
        {
          type: 'p',
          text: '`@DataJpaTest` includes Flyway auto-configuration, so with `spring-boot-starter-flyway` on the classpath your migrations run against the test database before the first test ("Migrating schema "PUBLIC" to version "1 - create projects and tasks"" in the log). That is good: the schema under test is the one production gets, not one Hibernate guessed. With Flyway in charge, Boot doesn\'t let Hibernate create tables; set `ddl-auto=validate` in tests so Hibernate checks that every entity matches the migrated schema and fails fast on a missing column or a wrong type.',
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'V1__create_projects_and_tasks.sql',
          code: `create table projects (
    id          bigint generated by default as identity primary key,
    project_key varchar(10)  not null unique,
    name        varchar(120) not null
);

create table tasks (
    id         bigint generated by default as identity primary key,
    project_id bigint       not null references projects (id),
    title      varchar(120) not null,
    status     varchar(20)  not null,
    assignee   varchar(120),
    due_date   date,
    version    bigint       not null default 0
);`,
          caption: 'Portable SQL, so it runs on H2 and on PostgreSQL. Real migrations soon use `jsonb`, partial indexes or `timestamptz`, and then H2 can\'t run them.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'H2 is not PostgreSQL',
          text: 'H2\'s compatibility mode covers the basics, but not PostgreSQL\'s functions, `jsonb`, `ilike`, array types, `on conflict`, locking behaviour or some identity semantics. A native query that passes on H2 can fail in production, and a Postgres-only migration fails on H2. Once the project uses anything specific (it will), test repositories against PostgreSQL. Don\'t maintain a second set of H2-flavoured migrations.',
        },
      ],
    },
    {
      id: 'real-postgres',
      title: 'PostgreSQL in a container',
      blocks: [
        {
          type: 'p',
          text: '`@AutoConfigureTestDatabase` controls the replacement. Its `replace` attribute defaults to `NON_TEST` in Boot 4: replace the `DataSource` *unless* it is auto-configured and connected to a test database, such as a Testcontainers container declared with `@ServiceConnection`. `Replace.NONE` means "never replace", which is required when the database comes from ordinary `spring.datasource.*` properties and harmless (and explicit) with a container.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TestcontainersConfiguration.java',
          code: `package com.taskflow;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    @Bean
    @ServiceConnection                   // DataSource and Flyway connect to this container
    PostgreSQLContainer postgresContainer() {
        return new PostgreSQLContainer(DockerImageName.parse("postgres:18-alpine"));
    }
}`,
          caption: 'The class start.spring.io generates when you pick Testcontainers and PostgreSQL; it is explained in [Integration tests and Testcontainers](/spring/integration-tests-testcontainers/). Testcontainers 2 moved the class to `org.testcontainers.postgresql`, without the generic parameter.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepositoryPostgresTest.java',
          code: `package com.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;

import com.taskflow.TestcontainersConfiguration;
import java.time.LocalDate;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)   // keep the container
@Import(TestcontainersConfiguration.class)
@Tag("integration")                                                           // needs Docker
class TaskRepositoryPostgresTest {

    @Autowired TestEntityManager em;
    @Autowired TaskRepository tasks;

    @Test
    void findOverdueOnPostgres() {
        var project = em.persist(new Project("TF", "TaskFlow"));
        var late = new Task(project, "Send invoice to Atlas Bank");
        late.dueOn(LocalDate.of(2026, 11, 1));
        em.persistAndFlush(late);
        em.clear();

        assertThat(tasks.findOverdue(LocalDate.of(2026, 11, 28)))
                .extracting(Task::getTitle)
                .containsExactly("Send invoice to Atlas Bank");
    }
}`,
          highlight: [15, 16, 17, 18],
          caption: 'Compiled here, not run: it needs a Docker daemon. Without one, the context fails with Boot\'s "Could not find a valid Docker environment for Testcontainers." message.',
        },
        {
          type: 'p',
          text: 'The container starts once per Spring context, and the context is cached, so all repository tests sharing this configuration reuse one PostgreSQL. Transactions still roll back after each test, so the container stays clean. Startup costs a few seconds the first time (image pull: much longer, once); after that a Postgres-backed `@DataJpaTest` suite is usually only slightly slower than H2, and far more honest.',
        },
        {
          type: 'table',
          head: ['', 'Embedded H2 (default)', 'PostgreSQL via Testcontainers'],
          rows: [
            ['Setup', 'add `com.h2database:h2` to test runtime', 'Docker + `spring-boot-testcontainers` + `testcontainers-postgresql`'],
            ['Speed', 'fastest', 'a few seconds per context'],
            ['Fidelity', 'basic SQL only', 'the production engine and version'],
            ['Migrations', 'must be portable', 'the real ones'],
            ['Good for', 'a young project with plain JPQL', 'everything else'],
          ],
        },
      ],
    },
  ],
  takeaways: [
    'Test your queries, fetch plans, mappings and migrations, not Spring Data\'s `save`.',
    '`@DataJpaTest` starts JPA, repositories, Flyway and `TestEntityManager`, in a transaction rolled back after each test.',
    'Arrange with `TestEntityManager`, then `flush()` and `clear()`, or the persistence context answers instead of the database.',
    'Turn on `hibernate.generate_statistics` and assert `getPrepareStatementCount()` to lock in "one query" for list endpoints.',
    'Migrations run in tests; use `ddl-auto=validate`. Prefer PostgreSQL through Testcontainers (`@ServiceConnection`, `Replace.NONE`) as soon as SQL gets database-specific.',
  ],
  interview: [
    {
      q: 'What does `@DataJpaTest` do?',
      a: 'It is the JPA test slice: it configures Hibernate, Spring Data repositories, Flyway or Liquibase and a `TestEntityManager`, and leaves out web and service beans. By default it swaps the `DataSource` for an embedded database, unless the configured one is a test database such as a Testcontainers service connection. Each test runs in a transaction that is rolled back afterwards, so tests are isolated without cleanup code.',
    },
    {
      q: 'How would you write a test that guarantees an endpoint\'s query doesn\'t have an N+1 problem?',
      a: 'In a `@DataJpaTest`, I persist a few parents with children, flush and clear the persistence context, enable Hibernate statistics and clear them, then call the repository method and touch the associations the DTO mapping uses. I assert `getPrepareStatementCount()` equals the expected number, typically one or two. A lazy association added later breaks the test with a clear count instead of a silent slowdown. datasource-proxy is an alternative that counts at the JDBC level.',
    },
    {
      q: 'H2 or a real database for repository tests?',
      a: 'H2 is fast and zero-setup, but it only emulates PostgreSQL. Native queries, `jsonb`, specific functions, locking and Postgres-only migrations behave differently or fail. So I use PostgreSQL in a Testcontainers container with `@ServiceConnection`, shared through the context cache, as soon as the project uses anything database-specific, which is almost immediately. The cost is Docker and a few seconds of startup.',
    },
    {
      q: 'Your repository test passes, but the column name in the entity is wrong. How is that possible?',
      a: 'Probably the test read back the entity from the persistence context instead of the database. Persisted entities are cached in the test\'s transaction, so `findById` returns the same instance without any SQL. Calling `flush()` and `clear()` on the `TestEntityManager` before acting forces a real round trip, and `ddl-auto=validate` with Flyway catches mapping mismatches when the context starts.',
    },
  ],
  quiz: [
    {
      q: 'A `@DataJpaTest` method inserts three tasks. The next test method calls `tasks.count()`. What does it return?',
      options: ['3', '0', '6', 'It depends on test order'],
      answer: 1,
      explain: 'Each test method runs in its own transaction, rolled back at the end. Nothing is committed, so every test sees the schema empty (apart from data inserted by migrations).',
    },
    {
      q: 'You `em.persist(task)` and immediately call `tasks.findById(task.getId())` without flushing or clearing. How many SELECT statements run?',
      options: ['One', 'Zero: the entity is returned from the persistence context', 'Two', 'It throws, the entity has no id yet'],
      answer: 1,
      explain: 'The persistence context already holds the entity under that id, so Hibernate returns the same instance. (With `IDENTITY` ids the insert ran at `persist` to get the id, but the read never reached the database.)',
    },
    {
      q: 'With Boot 4 defaults, a `@DataJpaTest` imports a configuration with a `@ServiceConnection` PostgreSQL container but has no `@AutoConfigureTestDatabase`. Which database is used?',
      options: [
        'H2, always',
        'The PostgreSQL container: the default `NON_TEST` mode doesn\'t replace a test database connection',
        'Whatever `spring.datasource.url` says in `application.yml`',
        'The context fails because two data sources exist',
      ],
      answer: 1,
      explain: '`Replace.NON_TEST` keeps a `DataSource` that is auto-configured against a test database such as a service connection. `Replace.NONE` is still the explicit way, and required for a database configured by plain properties.',
    },
    {
      q: 'Why set `spring.jpa.hibernate.ddl-auto=validate` in repository tests that use Flyway?',
      options: [
        'So Hibernate creates the tables faster',
        'So Hibernate checks the entity mappings against the schema the migrations created',
        'Because Flyway needs it',
        'To disable transactions',
      ],
      answer: 1,
      explain: 'Flyway owns the schema; `validate` makes Hibernate compare every entity with it at startup and fail on missing tables, columns or wrong types, so mapping drift is caught by the tests.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Testing Spring Boot Applications (auto-configured Data JPA tests)', url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html' },
    { title: 'Spring Boot API: AutoConfigureTestDatabase.Replace', url: 'https://docs.spring.io/spring-boot/api/java/org/springframework/boot/jdbc/test/autoconfigure/AutoConfigureTestDatabase.Replace.html' },
    { title: 'Spring Boot reference: Testcontainers', url: 'https://docs.spring.io/spring-boot/reference/testing/testcontainers.html' },
    { title: 'Testcontainers for Java: Postgres module', url: 'https://java.testcontainers.org/modules/databases/postgres/' },
  ],
  related: ['spring/fetching-and-n-plus-one', 'spring/flyway-migrations', 'spring/spring-data-repositories', 'spring/integration-tests-testcontainers', 'spring/testing-strategy'],
  glossary: [
    {
      term: '@DataJpaTest',
      definition: 'The Spring Boot JPA test slice: repositories, Hibernate, migrations and `TestEntityManager`, each test in a rolled-back transaction.',
    },
    {
      term: 'TestEntityManager',
      definition: 'A test-oriented wrapper around the JPA `EntityManager` for arranging data (`persist`, `persistAndFlush`, `flush`, `clear`).',
    },
  ],
};

export default lesson;

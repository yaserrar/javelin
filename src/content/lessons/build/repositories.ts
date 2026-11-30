import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'repositories',
  title: '3 · Repositories',
  summary: 'Add Spring Data repositories for users, projects and tasks: derived queries, a record projection that counts tasks in SQL, a fetch join that loads the task list in one query instead of N+1, and a repository test against a real PostgreSQL.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Declare repositories as interfaces and use derived query methods for simple lookups',
    'Write a JPQL `@Query` with a constructor expression that returns a record projection',
    'Spot the N+1 problem in a task list and fix it with `left join fetch`',
    'Prove the fix with a `@DataJpaTest` on Testcontainers that counts SQL statements',
  ],
  prerequisites: ['build/domain-and-migrations', 'spring/spring-data-repositories', 'spring/fetching-and-n-plus-one'],
  sections: [
    {
      id: 'what-we-need',
      title: 'What the API will ask the database',
      blocks: [
        {
          type: 'p',
          text: 'Design repositories from the use cases, not from the tables. The endpoints of step 5 need exactly these reads, on top of the usual find, save and delete by id:',
        },
        {
          type: 'table',
          head: ['Use case', 'Query', 'Technique'],
          rows: [
            ['Register a user, refuse a duplicate email', 'does a user with this email exist?', 'derived query `existsByEmail`'],
            ['List users', 'all users by display name', 'derived query `findAllByOrderByDisplayNameAsc`'],
            ['Create a project, refuse a duplicate code', 'does a project with this code exist?', 'derived query `existsByCode`'],
            ['List projects with their task counts', 'one row per project, counts computed by the database', '`@Query` + record projection'],
            ['List a project\'s tasks with the assignee\'s name', 'tasks of a project, plus their users', '`@Query` with `left join fetch`'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'One query per use case',
          text: 'Each endpoint should run a small, known number of SQL statements, whatever the amount of data. The task list is where that breaks by default, so it gets a dedicated query and a test.',
        },
      ],
    },
    {
      id: 'derived-queries',
      title: 'Users and derived queries',
      blocks: [
        {
          type: 'p',
          text: 'A Spring Data repository is an interface. At startup Spring Data creates an implementation (a proxy backed by `SimpleJpaRepository`) and registers it as a bean, so a service can inject `UserRepository` like any other dependency. Extending `JpaRepository<User, Long>` brings `save`, `findById`, `findAll`, `existsById`, `delete`, `count` and more; you add only what is specific.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserRepository.java',
          code: `package dev.taskflow.user;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Long> {

    boolean existsByEmail(String email);

    List<User> findAllByOrderByDisplayNameAsc();
}`,
          caption: '`user/UserRepository.java`. No implementation to write.',
        },
        {
          type: 'compare',
          title: 'The same two queries',
          left: {
            label: 'Prisma',
            lang: 'ts',
            code: `const taken = (await prisma.user.count({ where: { email } })) > 0;

const users = await prisma.user.findMany({
  orderBy: { displayName: 'asc' },
});`,
          },
          right: {
            label: 'Spring Data (generated SQL)',
            lang: 'sql',
            code: `-- existsByEmail(email)
select u1_0.id from users u1_0 where u1_0.email=? fetch first ? rows only

-- findAllByOrderByDisplayNameAsc()
select u1_0.id,u1_0.created_at,u1_0.display_name,u1_0.email
from users u1_0 order by u1_0.display_name`,
          },
          note: 'The method name **is** the query: `existsBy` + property, `findAllBy` + `OrderBy…Asc`. `exists` stops at the first row instead of counting them all. The SQL is what Hibernate 7.4 actually sent to PostgreSQL.',
        },
        {
          type: 'p',
          text: 'Spring Data parses these names when the application starts, not when they are first called. Misspell one and the app refuses to start, which is the check you want:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `Caused by: org.springframework.data.repository.query.QueryCreationException:
  Cannot create query for method [UserRepository.existsByEmial(java.lang.String)];
  No property 'emial' found for type 'User'; Did you mean 'email'`,
          caption: 'Real output for a typo. Derived queries are great for one or two conditions; beyond that the names get unreadable and `@Query` is clearer.',
        },
      ],
    },
    {
      id: 'projection',
      title: 'Projects and a record projection',
      blocks: [
        {
          type: 'p',
          text: 'The project list shows each project with its number of tasks and of open tasks. Loading every project, then every task, and counting in Java would move the whole table into memory. Let the database count and return just the numbers, straight into a record. A record (or interface) that holds part of an entity, or a computed result, is called a **projection**.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectSummary.java',
          code: `package dev.taskflow.project;

public record ProjectSummary(Long id, String code, String name, long taskCount, long openTaskCount) {
}`,
          caption: '`project/ProjectSummary.java`. It is also the JSON shape of `GET /api/projects` in step 5.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectRepository.java',
          code: `package dev.taskflow.project;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    boolean existsByCode(String code);

    @Query("""
            select new dev.taskflow.project.ProjectSummary(
                p.id, p.code, p.name,
                count(t),
                count(case when t.status <> dev.taskflow.task.TaskStatus.DONE then 1 end))
            from Project p
            left join Task t on t.project = p
            group by p.id, p.code, p.name
            order by p.name
            """)
    List<ProjectSummary> findSummaries();
}`,
          highlight: [13, 16, 18],
          caption: '`project/ProjectRepository.java`. JPQL, not SQL: it names entities (`Project`, `Task`) and fields (`t.project`, `t.status`).',
        },
        {
          type: 'list',
          items: [
            '**`select new dev.taskflow.project.ProjectSummary(…)`** is a **constructor expression**: Hibernate calls the record\'s constructor for each row. The class name must be fully qualified.',
            '**`left join Task t on t.project = p`** joins two entities that have no mapped collection between them (JPA 3.2 and Hibernate support entity joins). `left` keeps projects without tasks; they get `0`.',
            '**`count(case when … then 1 end)`** counts only the rows where the condition holds (`count` ignores nulls). The enum constant is written with its full name.',
            'A projection is **read-only**: no persistence context, no dirty checking, no lazy proxies, so it is the cheapest way to feed a list screen.',
          ],
        },
        {
          type: 'code',
          lang: 'sql',
          code: `select p1_0.id,p1_0.code,p1_0.name,count(t1_0.id),count(case when t1_0.status<>'DONE' then 1 end)
from projects p1_0 left join tasks t1_0 on t1_0.project_id=p1_0.id
group by p1_0.id,p1_0.code,p1_0.name order by p1_0.name`,
          caption: 'The SQL Hibernate generated: one statement for the whole list. Note how the enum became the string `\'DONE\'` because of `EnumType.STRING`.',
        },
      ],
    },
    {
      id: 'n-plus-one',
      title: 'Tasks, and the N+1 trap',
      blocks: [
        {
          type: 'p',
          text: 'The task list returns each task with its assignee\'s name. The obvious repository method is a derived query:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          code: `// The first idea. Don't keep it.
List<Task> findByProjectIdOrderByCreatedAtAscIdAsc(Long projectId);`,
          caption: 'Correct results, wrong number of queries.',
        },
        {
          type: 'p',
          text: 'It loads the tasks with one `SELECT`. But `assignee` is lazy, so each task holds a proxy, and the moment the mapping code calls `task.getAssignee().getDisplayName()`, Hibernate runs one more `SELECT` for that user. With three tasks assigned to Amal, Karim and Amal, this is what PostgreSQL received:',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `select t1_0.id,t1_0.assignee_id,t1_0.completed_at,...,t1_0.version from tasks t1_0
  where t1_0.project_id=? order by t1_0.created_at,t1_0.id
select u1_0.id,u1_0.created_at,u1_0.display_name,u1_0.email from users u1_0 where u1_0.id=?
select u1_0.id,u1_0.created_at,u1_0.display_name,u1_0.email from users u1_0 where u1_0.id=?`,
          caption: '1 query for the list + 1 per distinct assignee. Amal\'s second task costs nothing: she is already in the persistence context. With 200 tasks and 30 people, that is 31 round trips.',
        },
        {
          type: 'p',
          text: 'That is the **N+1 problem**. Making the association `EAGER` does not fix it (Hibernate still loads the users with separate queries after a JPQL query); it only makes it happen everywhere. The fix is to tell this one query to load the users too, with a **fetch join**:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepository.java',
          code: `package dev.taskflow.task;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TaskRepository extends JpaRepository<Task, Long> {

    @Query("""
            select t from Task t
            left join fetch t.assignee
            where t.project.id = :projectId
            order by t.createdAt, t.id
            """)
    List<Task> findAllByProjectIdWithAssignee(Long projectId);
}`,
          highlight: [12],
          caption: '`task/TaskRepository.java`. `left`, because unassigned tasks must stay in the list. `:projectId` binds to the parameter by name (Boot\'s Gradle plugin compiles with `-parameters`).',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `select t1_0.id,a1_0.id,a1_0.created_at,a1_0.display_name,a1_0.email,t1_0.completed_at,...,t1_0.version
from tasks t1_0 left join users a1_0 on a1_0.id=t1_0.assignee_id
where t1_0.project_id=? order by t1_0.created_at,t1_0.id`,
          caption: 'One statement, whatever the number of tasks. `t.project.id` reads the foreign key column: no join with `projects` is needed.',
        },
        {
          type: 'p',
          text: 'Spring Data also validates `@Query` strings at startup: write `t.asignee` and the app stops with `Could not resolve attribute \'asignee\' of \'dev.taskflow.task.Task\'`. Other fixes exist (`@EntityGraph`, batch fetching, DTO projections); [Fetching and N+1](/spring/fetching-and-n-plus-one/#join-fetch) compares them. A fetch join is the clearest when one use case needs one association.',
        },
      ],
    },
    {
      id: 'test',
      title: 'Prove it with a repository test',
      blocks: [
        {
          type: 'p',
          text: 'There is no endpoint yet, so check the query the way you will check it forever: with a test that fails if someone brings the N+1 back. Create `src/test/java/dev/taskflow/task/TaskRepositoryTest.java`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepositoryTest.java',
          code: `package dev.taskflow.task;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;

import dev.taskflow.TestcontainersConfiguration;
import dev.taskflow.project.Project;
import dev.taskflow.user.User;

@DataJpaTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@Import(TestcontainersConfiguration.class)
class TaskRepositoryTest {

    private static final Instant NOW = Instant.parse("2026-11-28T09:00:00Z");

    @Autowired
    private TestEntityManager em;

    @Autowired
    private TaskRepository tasks;

    private Project project;

    @BeforeEach
    void createTasks() {
        var amal = em.persist(new User("amal@taskflow.dev", "Amal", NOW));
        var karim = em.persist(new User("karim@taskflow.dev", "Karim", NOW));
        project = em.persist(new Project("WEB", "Website", null, NOW));
        for (var assignee : List.of(amal, karim, amal)) {
            var task = new Task(project, "Task for " + assignee.getDisplayName(), null,
                    TaskPriority.MEDIUM, null, NOW);
            task.assignTo(assignee, NOW);
            em.persist(task);
        }
        em.flush();
        em.clear(); // forget everything: the next reads must hit the database
    }

    @Test
    void loadsTheTasksOfAProjectWithTheirAssigneesInOneQuery() {
        Statistics stats = em.getEntityManager().getEntityManagerFactory()
                .unwrap(SessionFactory.class).getStatistics();
        stats.clear();

        var result = tasks.findAllByProjectIdWithAssignee(project.getId());

        assertThat(result)
                .extracting(task -> task.getAssignee().getDisplayName())
                .containsExactly("Amal", "Karim", "Amal");
        assertThat(stats.getPrepareStatementCount()).isEqualTo(1);
    }
}`,
          highlight: [21, 22, 46, 47, 52, 53, 61],
          caption: 'The statistics count every JDBC statement Hibernate prepares; the test expects exactly one.',
        },
        {
          type: 'list',
          items: [
            '**`@DataJpaTest`** starts only the persistence slice: the `DataSource`, Flyway, Hibernate and the repositories, no web layer, no services. Each test runs in a transaction that is rolled back at the end, so tests don\'t see each other\'s rows.',
            '**`@Import(TestcontainersConfiguration.class)`** brings the PostgreSQL container from step 1 (that is why it had to be `public`). Flyway runs `V1` in the container, so the test checks the real schema, real SQL and real PostgreSQL, not H2 pretending to be PostgreSQL.',
            'No `@AutoConfigureTestDatabase(replace = NONE)` is needed: its default (`NON_TEST`) keeps a database that comes from a `@ServiceConnection`.',
            '**`em.flush(); em.clear();`** writes the rows and empties the persistence context. Without `clear()`, the users would still be in memory and the test would pass even with the N+1 query.',
          ],
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew test --tests '*TaskRepositoryTest'`,
          output: `> Task :test

BUILD SUCCESSFUL`,
          caption: 'Docker must be running: the first run pulls `postgres:18-alpine`. The report is in `build/reports/tests/test/index.html`.',
        },
        {
          type: 'p',
          text: '**Check it works**, twice. First, the test passes. Second, prove it can fail: add the derived method back to `TaskRepository`, call it in the test instead of `findAllByProjectIdWithAssignee`, and run again. The test fails with `expected: 1L but was: 3L`. Put the fetch join back. A test you have never seen fail is a test you don\'t know works.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'See the SQL yourself',
          text: 'Add `"logging.level.org.hibernate.SQL=debug"` to the test\'s `properties` (`@DataJpaTest(properties = {…, …})`) and the statements appear in the test output. For the running app, use `./gradlew bootRun --args=\'--logging.level.org.hibernate.SQL=debug\'`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** three repositories: derived queries for lookups, a projection that counts in SQL, and a fetch join with a test that guards it. Commit: `git commit -am "Add repositories"` (add the new files first with `git add .`). **Next**, in [Services and DTOs](/build/services-and-dtos/), you put the use cases and the business rules on top of them.',
        },
      ],
    },
  ],
  takeaways: [
    'A repository is an interface; `JpaRepository<Entity, Id>` gives CRUD and Spring Data generates the rest from method names or `@Query`.',
    'Derived queries and `@Query` strings are validated at startup, so typos fail fast.',
    'For list screens and aggregates, return a record projection from a JPQL constructor expression: no entities, no persistence context.',
    'A lazy association read in a loop is N+1 queries; fix the query that needs it with `left join fetch`, not the mapping with `EAGER`.',
    'Test repositories with `@DataJpaTest` against a Testcontainers PostgreSQL, and assert on the statement count for queries that must stay single.',
  ],
  interview: [
    {
      q: 'What is the N+1 problem and how do you fix it in Spring Data JPA?',
      a: 'You run one query to load N entities, then one more query per entity when code touches a lazy association, typically while mapping to DTOs. It is invisible in code and grows with the data. I fix it per use case: a `join fetch` in a `@Query`, an `@EntityGraph` on the repository method, or a DTO projection that selects only the needed columns; batch fetching is a global safety net. I make it visible with SQL logging or Hibernate statistics in a repository test that asserts the number of statements.',
    },
    {
      q: 'When do you use a derived query, a JPQL `@Query`, or a native query?',
      a: 'Derived queries for simple lookups with one or two conditions, because they are short and checked at startup. `@Query` with JPQL as soon as the name becomes long, or for joins, fetch joins, aggregates and constructor expressions; it is still portable and validated against the entity model. Native SQL only for database-specific features like window functions, `jsonb` operators or full-text search, knowing that it bypasses the entity model and is not checked until it runs.',
    },
    {
      q: 'Why test repositories against PostgreSQL in Testcontainers instead of H2?',
      a: 'H2 in compatibility mode is a different database: it accepts some SQL PostgreSQL rejects and lacks features like `jsonb`, so a green H2 test doesn\'t prove the real migration or query works. With Testcontainers the test runs the real Flyway migrations on the same PostgreSQL version as production. Spring Boot\'s `@ServiceConnection` makes it a few lines, and `@DataJpaTest` keeps the context small, so the cost is mostly the container start, shared across tests.',
    },
  ],
  quiz: [
    {
      q: 'Three tasks are assigned to Amal, Karim and Amal. The task list uses a derived query and then reads each assignee\'s name. How many SQL statements run (empty persistence context)?',
      options: ['1', '2', '3', '4'],
      answer: 2,
      explain: 'One for the tasks, then one per **distinct** user: Amal and Karim. Amal\'s second task reuses the entity already loaded in the persistence context. With a fetch join it is 1.',
    },
    {
      q: 'Why `left join fetch t.assignee` rather than `join fetch t.assignee`?',
      options: [
        '`join fetch` is not valid JPQL',
        'An inner join drops tasks that have no assignee',
        '`left` is faster in PostgreSQL',
        'Hibernate ignores `fetch` without `left`',
      ],
      answer: 1,
      explain: 'An inner join only keeps rows that have a match, so unassigned tasks would disappear from the list. `join fetch` is valid; it just answers a different question.',
    },
    {
      q: 'What does `select new dev.taskflow.project.ProjectSummary(p.id, …)` return?',
      options: [
        'Managed `Project` entities',
        '`Object[]` rows that Spring Data converts later',
        'One `ProjectSummary` record per row, built by calling its constructor',
        'A proxy implementing `ProjectSummary`',
      ],
      answer: 2,
      explain: 'A constructor expression makes Hibernate instantiate the class for each result row. The results are plain records, not entities, so nothing is tracked. Proxies are used for interface-based projections.',
    },
    {
      q: 'In `TaskRepositoryTest`, what happens if you remove `em.clear()`?',
      options: [
        'The test fails because the rows are not saved',
        'The test may pass even with the N+1 query, because the users are still in the persistence context',
        'Nothing changes',
        'The transaction is committed',
      ],
      answer: 1,
      explain: 'Without `clear()`, the users persisted in `@BeforeEach` are still managed, so reading an assignee doesn\'t hit the database and the bad query looks fine. `flush()` writes the rows; `clear()` forces the next reads to go to the database.',
    },
  ],
  sources: [
    { title: 'Spring Data JPA reference: Query methods', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html' },
    { title: 'Spring Data JPA reference: Projections', url: 'https://docs.spring.io/spring-data/jpa/reference/repositories/projections.html' },
    {
      title: 'Spring Boot reference: Testing Spring Boot applications (@DataJpaTest)',
      url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html',
    },
    { title: 'Spring Boot reference: Testcontainers', url: 'https://docs.spring.io/spring-boot/reference/testing/testcontainers.html' },
  ],
  related: ['spring/spring-data-repositories', 'spring/fetching-and-n-plus-one', 'spring/pagination-and-sorting', 'spring/data-layer-tests'],
  glossary: [
    {
      term: 'Constructor expression',
      definition: 'A JPQL `select new com.example.Dto(…)` clause that makes the provider build one DTO per result row by calling its constructor.',
    },
    {
      term: 'Hibernate statistics',
      definition: 'Counters kept by the `SessionFactory` when `hibernate.generate_statistics=true` (statements prepared, entities loaded, …), useful to assert query counts in tests.',
    },
  ],
};

export default lesson;

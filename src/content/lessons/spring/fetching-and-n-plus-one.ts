import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'fetching-and-n-plus-one',
  title: 'Fetching and the N+1 problem',
  summary: 'How lazy loading works through proxies, why LazyInitializationException happens and why Open Session in View hides it, the N+1 problem shown in real Hibernate SQL, and the four fixes: JOIN FETCH, @EntityGraph, batch fetching and DTO projections.',
  level: 'advanced',
  minutes: 15,
  objectives: [
    'Explain what a Hibernate proxy is and when it runs a query',
    'Diagnose `LazyInitializationException`, and say why `spring.jpa.open-in-view` should be `false`',
    'Recognise the N+1 problem in code and in the SQL log',
    'Fix it with `JOIN FETCH`, `@EntityGraph`, batch fetching or a DTO projection, and pick between them',
    'Paginate queries that fetch collections, and turn on the SQL logging you need',
  ],
  prerequisites: ['spring/relationships', 'spring/spring-data-repositories'],
  sections: [
    {
      id: 'lazy-and-proxies',
      title: 'Lazy loading and proxies',
      blocks: [
        {
          type: 'p',
          text: 'Prisma never loads a relation you didn\'t `include`; there is no lazy loading at all. Hibernate does it the other way: a `LAZY` association is loaded the first time you touch it. To make that possible, it puts a stand-in object in the field. For a to-one association that stand-in is a **proxy**, a generated subclass of your entity (`Project$HibernateProxy`) that holds only the id. For a collection it is a Hibernate collection wrapper (`PersistentBag` for a `List`).',
        },
        {
          type: 'p',
          text: 'The model used in this lesson: tasks belong to a project and may have an assignee, both mapped `LAZY` as recommended in [Relationships](/spring/relationships/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.board;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "tasks")
public class Task {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id")
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignee_id")
    private AppUser assignee;

    protected Task() {}

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public Project getProject() { return project; }
    public AppUser getAssignee() { return assignee; }
}

@Entity
@Table(name = "projects")
class Project {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @OneToMany(mappedBy = "project")
    private List<Task> tasks = new ArrayList<>();

    protected Project() {}

    public Long getId() { return id; }
    public String getName() { return name; }
    public List<Task> getTasks() { return tasks; }
}

@Entity
@Table(name = "users")
class AppUser {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String displayName;

    protected AppUser() {}

    public Long getId() { return id; }
    public String getDisplayName() { return displayName; }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProxyDemo.java',
          code: `package com.taskflow.board;

import org.hibernate.Hibernate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

interface PlainTaskRepository extends JpaRepository<Task, Long> {}

@Service
class ProxyDemo {
    private final PlainTaskRepository tasks;

    ProxyDemo(PlainTaskRepository tasks) { this.tasks = tasks; }

    @Transactional(readOnly = true)
    void show(long taskId) {
        Task task = tasks.findById(taskId).orElseThrow();   // SELECT from tasks only
        Project project = task.getProject();

        System.out.println(project.getClass().getSimpleName());
        System.out.println(Hibernate.isInitialized(project));
        System.out.println(project.getId());                // known: no query
        System.out.println(project.getName());              // now SELECT from projects
        System.out.println(Hibernate.isInitialized(project));
    }
}`,
          output: `Project$HibernateProxy
false
1
TaskFlow API
true`,
          caption: 'Output and behaviour checked against Hibernate 7.4. The proxy answers `getId()` from what it holds; any other method loads the row.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Proxies intercept methods, not fields',
          text: 'Code inside another class that reads `project.name` directly (possible in the same package, or in `equals` with `other.name`) sees the proxy\'s own empty field: `null`, with no query and no error. Always go through getters when the object may be a proxy, and compare types with `instanceof`, since `proxy.getClass() != Project.class`.',
        },
      ],
    },
    {
      id: 'lazy-initialization',
      title: 'LazyInitializationException and Open Session in View',
      blocks: [
        {
          type: 'p',
          text: 'A proxy can only load data while its persistence context is open, which in Spring means inside the transaction that loaded it. Touch it afterwards and Hibernate throws. This is the exception every Spring developer meets in the first week:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `org.hibernate.LazyInitializationException: Cannot lazily initialize collection of role 'com.taskflow.board.Project.tasks' with key '1' (no session)

org.hibernate.LazyInitializationException: Could not initialize proxy [com.taskflow.board.Project#1] - no session`,
          caption: 'The Hibernate 7.4 messages for a lazy collection and a lazy to-one, touched after the transaction ended.',
        },
        {
          type: 'p',
          text: 'Spring Boot hides this by default in web apps. With `spring.jpa.open-in-view=true` (the default) it registers `OpenEntityManagerInViewInterceptor`, which keeps an `EntityManager` open for the **whole HTTP request**, so lazy loading also works in the controller and during JSON serialisation. Boot logs a warning at startup because this is a trade-off you should choose consciously:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `WARN JpaBaseConfiguration$JpaWebConfiguration : spring.jpa.open-in-view is enabled by default. Therefore, database queries may be performed during view rendering. Explicitly configure spring.jpa.open-in-view to disable this warning`,
        },
        {
          type: 'list',
          items: [
            'Queries run **outside** your service transactions, in auto-commit mode, scattered through controllers and serialisers, where nobody looks for them. N+1 problems become invisible.',
            'A database connection is held for the whole request, including slow serialisation and network writes, which exhausts the pool under load.',
            'The service layer stops defining what data a use case needs: the real contract becomes "whatever Jackson happened to touch".',
          ],
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  jpa:
    open-in-view: false   # lazy loading only inside @Transactional service methods`,
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Load what the use case needs, inside the service',
          text: 'With OSIV off, a `LazyInitializationException` is a useful signal: the service returned an entity whose data it didn\'t load. The fix is never "make it EAGER" or "turn OSIV back on". Fetch the data in the query, or return a DTO built inside the transaction.',
        },
      ],
    },
    {
      id: 'n-plus-one',
      title: 'The N+1 problem',
      blocks: [
        {
          type: 'p',
          text: 'The **N+1 problem**: one query loads N rows, then one more query per row loads an association. Nothing fails, tests pass on 5 rows, and production slows down with 500. It is the most asked JPA interview question, because lazy loading makes it so easy to write.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'BoardService.java',
          code: `package com.taskflow.board;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

record BoardRow(Long taskId, String title, String projectName) {}

@Service
public class BoardService {
    private final PlainTaskRepository tasks;

    public BoardService(PlainTaskRepository tasks) { this.tasks = tasks; }

    @Transactional(readOnly = true)
    public List<BoardRow> board() {
        return tasks.findAll().stream()                    // 1 query for the tasks
                .map(t -> new BoardRow(t.getId(), t.getTitle(),
                        t.getProject().getName()))         // +1 query per project
                .toList();
    }
}`,
          highlight: [17, 19],
          output: `select t1_0.id,t1_0.assignee_id,t1_0.project_id,t1_0.title from tasks t1_0
select p1_0.id,p1_0.name from projects p1_0 where p1_0.id=?
select p1_0.id,p1_0.name from projects p1_0 where p1_0.id=?
select p1_0.id,p1_0.name from projects p1_0 where p1_0.id=?`,
          caption: 'Six tasks in three projects: 1 + 3 queries. The persistence context caches each project, so the count is "one per distinct project", which is why it grows slowly in tests and fast in production.',
        },
        {
          type: 'compare',
          title: 'Where N+1 hides in each stack',
          left: {
            label: 'Prisma',
            lang: 'ts',
            code: `// N+1 is explicit: you can see the await in the loop
for (const task of await prisma.task.findMany()) {
  const project = await prisma.project.findUnique({
    where: { id: task.projectId },
  });
}

// the fix: include (Prisma batches it: 2 queries)
const tasks = await prisma.task.findMany({
  include: { project: true },
});`,
          },
          right: {
            label: 'Spring Data JPA',
            lang: 'java',
            verify: 'spring',
            file: 'TaskRepository.java',
            code: `package com.taskflow.board;

import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TaskRepository extends JpaRepository<Task, Long> {

    // Fix 1: a fetch join in JPQL
    @Query("select t from Task t join fetch t.project left join fetch t.assignee")
    List<Task> findAllForBoard();

    // Fix 1, declarative: same SQL shape, query still derived from the name
    @EntityGraph(attributePaths = {"project", "assignee"})
    List<Task> findByProjectId(Long projectId);
}`,
          },
          note: 'In JPA the extra queries hide behind a getter, `t.getProject().getName()`, which looks free. That is why you learn to read the SQL log.',
        },
      ],
    },
    {
      id: 'join-fetch',
      title: 'Fix 1: JOIN FETCH and @EntityGraph',
      blocks: [
        {
          type: 'p',
          text: 'A **fetch join** tells Hibernate to load the association in the same SQL statement and fill it in, so no proxy is left to initialise. `join fetch` is an inner join (tasks without a project would disappear, fine for an `optional = false` association); `left join fetch` keeps rows whose association is null, as for the assignee. `@EntityGraph(attributePaths = ...)` asks for the same thing on a derived or `@Query` method; Hibernate then chooses the join from the mapping (inner for `optional = false`, left otherwise).',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `-- findAllForBoard(): one statement, everything loaded
select t1_0.id,a1_0.id,a1_0.display_name,t1_0.project_id,p1_0.id,p1_0.name,t1_0.title
from tasks t1_0
join projects p1_0 on p1_0.id=t1_0.project_id
left join users a1_0 on a1_0.id=t1_0.assignee_id`,
          caption: 'Generated by Hibernate 7.4 (line breaks added).',
        },
        {
          type: 'p',
          text: 'Fetching a **collection** multiplies rows: a project with 40 tasks comes back as 40 rows. Since Hibernate 6 the duplicated root entities are removed in memory, so `select p from Project p join fetch p.tasks` returns each project once and `distinct` is no longer needed for that. Two limits remain:',
        },
        {
          type: 'list',
          items: [
            'Fetching two `List` collections at once (`join fetch p.tasks join fetch p.members`) fails with `MultipleBagFetchException: cannot simultaneously fetch multiple bags`. Even with `Set`s it would work but produce a cartesian product (40 tasks x 10 members = 400 rows). Fetch one collection per query, and load the other with a second query or batch fetching.',
            'A fetch join cannot be filtered: `join fetch p.tasks t where t.status = \'TODO\'` gives you projects whose `tasks` collection is **incomplete**, which Hibernate then treats as the real collection. Filter with a normal query on `Task` instead.',
          ],
        },
      ],
    },
    {
      id: 'batch-and-dto',
      title: 'Fix 2 and 3: batch fetching and DTO projections',
      blocks: [
        {
          type: 'p',
          text: '**Batch fetching** keeps lazy loading but loads proxies in groups. When the first uninitialised project is touched, Hibernate loads it together with up to N other projects that are waiting as proxies in the same persistence context, with one `IN` query. Set it globally, or per association with `@BatchSize`.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  jpa:
    properties:
      hibernate:
        default_batch_fetch_size: 50`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          code: `@OneToMany(mappedBy = "project")
@org.hibernate.annotations.BatchSize(size = 50)
private List<Task> tasks = new ArrayList<>();`,
          caption: 'The same, for one collection or entity class only.',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `-- the N+1 loop from above, with default_batch_fetch_size = 16
select t1_0.id,t1_0.assignee_id,t1_0.project_id,t1_0.title from tasks t1_0
select p1_0.id,p1_0.name from projects p1_0 where p1_0.id in (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          caption: 'On H2, Hibernate 7.4 pads the list to the batch size (unused slots are bound as `null`) so the statement can be reused. The exact SQL depends on the dialect.',
        },
        {
          type: 'p',
          text: 'Batch fetching turns N+1 into roughly N/50 + 1 without changing any query, which makes it a good **safety net** to enable in every project. It is not a substitute for fetching the right data on purpose.',
        },
        {
          type: 'p',
          text: 'The best fix for a read screen is often to not load entities at all. A **DTO projection** selects exactly the columns the response needs, in one query, with no proxies, no persistence context bookkeeping and no possibility of N+1:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'BoardQueries.java',
          code: `package com.taskflow.board;

import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

record BoardItem(Long taskId, String title, String projectName, String assigneeName) {}

public interface BoardQueries extends Repository<Task, Long> {

    @Query("""
            select new com.taskflow.board.BoardItem(t.id, t.title, p.name, a.displayName)
            from Task t
            join t.project p
            left join t.assignee a
            order by p.name, t.id""")
    List<BoardItem> board();
}`,
          caption: 'Plain joins, not fetch joins: we select columns, not entities to fill in.',
        },
        {
          type: 'table',
          head: ['Fix', 'Best for', 'Watch out'],
          rows: [
            ['`JOIN FETCH` / `@EntityGraph`', 'Loading entities you will modify, with their to-one associations', 'One collection per query; no filtering on the fetched collection'],
            ['Batch fetching', 'A global safety net; nested or optional associations', 'Still several queries; hides the design question'],
            ['DTO projection', 'Read-only screens and API responses', 'Not managed: you can\'t change and save them'],
          ],
        },
      ],
    },
    {
      id: 'pagination-with-fetch',
      title: 'Pagination with collection fetch joins',
      blocks: [
        {
          type: 'p',
          text: 'An old trap: `select p from Project p left join fetch p.tasks` with a `Pageable`. SQL `LIMIT` counts rows, but each project is several rows, so a limit of 20 could return 3 projects with a truncated task list. Until Hibernate 7.3, Hibernate therefore loaded **every** matching row and paginated in memory, logging `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory` (set `hibernate.query.fail_on_pagination_over_collection_fetch=true` to make that an error). Interviewers still ask about it.',
        },
        {
          type: 'p',
          text: 'Hibernate **7.4** fixes this on every database that supports limits in subqueries (all supported ones except Sybase ASE): it paginates the root entities in a subquery, then joins the collection. The repository method is unchanged:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectRepository.java',
          code: `package com.taskflow.board;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    @Query(value = "select p from Project p left join fetch p.tasks",
           countQuery = "select count(p) from Project p")
    Page<Project> findPageWithTasks(Pageable pageable);
}`,
          output: `select p1_0.id,p1_0.name,t1_0.project_id,t1_0.id,t1_0.assignee_id,t1_0.title
from (select p1_0.id,p1_0.name from projects p1_0 order by p1_0.name offset ? rows fetch first ? rows only) p1_0(id,name)
left join tasks t1_0 on p1_0.id=t1_0.project_id order by p1_0.name
select count(p1_0.id) from projects p1_0`,
          caption: 'Hibernate 7.4 on H2 for `PageRequest.of(0, 2, Sort.by("name"))`. The explicit `countQuery` avoids counting the joined rows.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'On older Hibernate versions, or when you want full control, paginate in two steps: a page of ids (`select p.id from Project p order by p.name`), then `select p from Project p left join fetch p.tasks where p.id in :ids`. Pagination itself is covered in [Pagination and sorting](/spring/pagination-and-sorting/).',
        },
      ],
    },
    {
      id: 'seeing-sql',
      title: 'Seeing the SQL',
      blocks: [
        {
          type: 'p',
          text: 'You can\'t fix what you don\'t see. Turn on SQL logging in development and read it every time you write a new query. Use the logger categories rather than `show-sql`, which prints straight to standard output, bypassing your logging configuration.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application-dev.yml',
          code: `spring:
  jpa:
    properties:
      hibernate:
        format_sql: true          # multi-line SQL
        log_slow_query: 200       # log statements slower than 200 ms (org.hibernate.SQL_SLOW)
logging:
  level:
    org.hibernate.SQL: debug                 # every statement
    org.hibernate.orm.jdbc.bind: trace       # the bound parameter values
    org.hibernate.SQL_SLOW: info`,
          caption: '`org.hibernate.orm.jdbc.bind` is the Hibernate 6+ category; old tutorials use `org.hibernate.type.descriptor.sql`, which no longer prints anything.',
        },
        {
          type: 'p',
          text: 'Logging catches problems you look for. To keep them from coming back, assert the number of statements in a repository test (Hibernate\'s `Statistics`, or a library such as datasource-proxy), or review the SQL of each new endpoint as part of code review. See [Data layer tests](/spring/data-layer-tests/).',
        },
      ],
    },
  ],
  takeaways: [
    'A lazy to-one association holds a proxy (a subclass of the entity) that loads the row on first method call; `getId()` is free.',
    '`LazyInitializationException` means data was touched after its transaction ended; fix the query or return a DTO, never switch to EAGER.',
    'Set `spring.jpa.open-in-view=false`: OSIV hides N+1 queries and holds a connection for the whole request.',
    'N+1 is one query for a list plus one per row for an association; fix it with `JOIN FETCH` or `@EntityGraph`, batch fetching, or a DTO projection.',
    'Fetch at most one collection per query; Hibernate 7.4 paginates collection fetch joins correctly in a subquery, older versions paginated in memory.',
    'Read the SQL: `org.hibernate.SQL=debug` and `org.hibernate.orm.jdbc.bind=trace` in development.',
  ],
  interview: [
    {
      q: 'What is the N+1 select problem and how do you fix it?',
      a: 'You run one query to load N entities, then accessing a lazy association on each one triggers one more query per entity, so N+1 round trips instead of one or two. It shows up in the SQL log as the same `select ... where id=?` repeated. I fix it per use case: a `JOIN FETCH` or `@EntityGraph` when I need the entities, a DTO projection with plain joins for read-only responses, and `hibernate.default_batch_fetch_size` as a global safety net that groups the remaining lazy loads into `IN` queries. Making the association EAGER is not a fix; it causes the same extra queries everywhere.',
      code: {
        lang: 'java',
        verify: 'spring',
        file: 'TaskFetchQueries.java',
        code: `package com.taskflow.board;

import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface TaskFetchQueries extends Repository<Task, Long> {
    @Query("select t from Task t join fetch t.project where t.project.id = :projectId")
    List<Task> findWithProject(Long projectId);
}`,
      },
    },
    {
      q: 'What causes `LazyInitializationException`, and what do you think of Open Session in View?',
      a: 'A lazy proxy or collection is accessed after the persistence context that loaded it was closed, typically after the `@Transactional` service method returned an entity to the controller. Open Session in View keeps the `EntityManager` open for the whole request so the error goes away, but it moves queries out of the service transaction into the web layer, hides N+1 problems, and keeps a connection busy during serialisation. I disable it with `spring.jpa.open-in-view=false` and make each service method load what its caller needs, usually returning DTOs.',
    },
    {
      q: 'Why is paginating a query with a collection fetch join tricky?',
      a: 'SQL limits count rows, and a fetch join returns one row per child, so a database-level limit would cut collections in the middle. Hibernate 6 and earlier 7.x versions therefore fetched all rows and applied the page in memory, with the `HHH90003004` warning, which is terrible with large tables. Hibernate 7.4 pushes the limit into a subquery over the root entities and then joins the children, so it is now correct and efficient on databases that support limits in subqueries. Without that, the classic solution is two queries: page the ids, then fetch the entities with their collection for those ids.',
    },
    {
      q: 'How does a lazy `@ManyToOne` work under the hood?',
      a: 'Hibernate creates a proxy, a runtime subclass of the target entity generated with ByteBuddy, that knows only the foreign key value. Calling `getId()` returns it without a query; calling any other method makes the proxy ask the persistence context to load the entity, then delegates to it. That is why entities and their methods can\'t be final, and why you compare entity types with `instanceof` rather than `getClass()`.',
    },
  ],
  quiz: [
    {
      q: 'With OSIV disabled, a controller calls `taskService.find(id)` (a `@Transactional` method returning the `Task` entity) and then reads `task.getProject().getName()`. What happens?',
      options: [
        'It works: the proxy opens a new transaction',
        '`LazyInitializationException`, because the persistence context is closed',
        'It returns `null`',
        'Hibernate loads the project eagerly because it is needed',
      ],
      answer: 1,
      explain: 'The proxy can only load inside the persistence context that created it, which closed when the service method returned. With OSIV on it would "work", by running the query from the controller.',
    },
    {
      q: 'Which change does **not** fix an N+1 problem on `task.getProject()`?',
      options: [
        'A query with `join fetch t.project`',
        '`@EntityGraph(attributePaths = "project")` on the repository method',
        'Changing the mapping to `@ManyToOne(fetch = FetchType.EAGER)`',
        'A DTO projection that selects `t.project.name` in the query',
      ],
      answer: 2,
      explain: 'An EAGER to-one is loaded with secondary selects after a query, so `findAll()` still runs one extra query per distinct project, now on every screen. The other three load the project in the same statement.',
    },
    {
      q: 'What does `hibernate.default_batch_fetch_size: 50` change?',
      options: [
        'JDBC inserts are sent 50 at a time',
        'Lazy proxies and collections are initialised up to 50 at a time with an `IN` query',
        'Queries return at most 50 rows',
        'The sequence allocation size becomes 50',
      ],
      answer: 1,
      explain: 'Batch fetching groups lazy loads. Insert batching is `hibernate.jdbc.batch_size`, and the sequence increment is `allocationSize`; the names are easy to confuse.',
    },
    {
      q: 'You write `select p from Project p join fetch p.tasks join fetch p.members` where both are `List`s. What happens?',
      options: [
        'It works, with a cartesian product',
        '`MultipleBagFetchException: cannot simultaneously fetch multiple bags`',
        'Hibernate silently ignores the second fetch',
        'It works only with `distinct`',
      ],
      answer: 1,
      explain: 'Hibernate refuses to fetch two bags (unordered `List`s) in one query, because it could not tell duplicates from real elements. With `Set`s it would run, but multiply rows; fetch one collection per query instead.',
    },
  ],
  sources: [
    { title: 'Hibernate ORM 7.4 User Guide: fetching and batch fetching', url: 'https://docs.hibernate.org/orm/7.4/userguide/html_single/' },
    { title: 'What\'s new in Hibernate ORM 7.4 (limits and fetch joins)', url: 'https://docs.hibernate.org/orm/7.4/whats-new/' },
    { title: 'Spring Boot reference: SQL databases (Open EntityManager in View)', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html' },
    { title: 'Spring Data JPA reference: query methods (@EntityGraph)', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html' },
  ],
  related: ['spring/relationships', 'spring/transactions', 'spring/pagination-and-sorting', 'spring/data-layer-tests'],
  glossary: [
    {
      term: 'N+1 problem',
      definition: 'One query that loads N rows followed by one extra query per row to load an association.',
    },
    {
      term: 'Proxy (Hibernate)',
      definition: 'A generated subclass of an entity that holds only its id and loads the row on first use; used for lazy to-one associations.',
    },
    {
      term: 'Fetch join',
      definition: 'A JPQL `join fetch` that loads an association in the same SQL statement and initialises it on the returned entities.',
    },
    {
      term: 'Open Session in View',
      definition: 'Keeping the persistence context open for the whole web request (`spring.jpa.open-in-view`, on by default in Boot) so lazy loading works outside services.',
    },
  ],
};

export default lesson;

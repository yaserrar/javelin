import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'spring-data-repositories',
  title: 'Spring Data repositories',
  summary: 'Declare a repository interface and let Spring Data write the implementation: derived query methods, JPQL and native @Query, projections into interfaces and records, what save really does, bulk updates, and dynamic filters with specifications.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Choose a repository base interface and know which methods it gives you',
    'Write derived query methods, and switch to `@Query` (JPQL or native) when the name gets too long',
    'Return only the columns you need with interface and record projections',
    'Explain `save`: when it calls `persist`, when `merge`, and why you use its return value',
    'Run bulk updates with `@Modifying` and build dynamic filters with `JpaSpecificationExecutor`',
  ],
  prerequisites: ['spring/jpa-entities', 'java/optional', 'java/generics'],
  sections: [
    {
      id: 'repository-interfaces',
      title: 'A repository is an interface',
      blocks: [
        {
          type: 'p',
          text: 'Prisma generates a client from your schema at build time. Spring Data generates a repository implementation at **startup**: you declare an interface that extends one of its base interfaces, and Spring creates a proxy bean that implements every method, including ones you invent following its naming rules. You inject the interface like any other bean.',
        },
        {
          type: 'p',
          text: 'The examples use a small TaskFlow model: a `Task` belongs to a `Project`. The `@ManyToOne` mapping is the subject of [Relationships](/spring/relationships/); here it only matters that `task.project.code` can be navigated in queries.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "tasks")
public class Task {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TaskStatus status = TaskStatus.TODO;

    private LocalDate dueDate;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id")
    private Project project;

    protected Task() {}

    public Task(Project project, String title, LocalDate dueDate, Instant createdAt) {
        this.project = project;
        this.title = title;
        this.dueDate = dueDate;
        this.createdAt = createdAt;
    }

    public void complete() { this.status = TaskStatus.DONE; }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public TaskStatus getStatus() { return status; }
    public LocalDate getDueDate() { return dueDate; }
    public Project getProject() { return project; }
}

@Entity
@Table(name = "projects")
class Project {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 10)
    private String code;

    @Column(nullable = false)
    private String name;

    protected Project() {}

    Project(String code, String name) {
        this.code = code;
        this.name = name;
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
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
          caption: 'Public on purpose: the interface projection below returns it, and Spring Data\'s JDK proxy cannot implement a getter whose type is package-private (`IllegalAccessError` at runtime).',
        },
        {
          type: 'table',
          head: ['Interface', 'Adds', 'Use it when'],
          rows: [
            ['`Repository<T, ID>`', 'Nothing: a marker', 'You want to expose only the methods you declare (a read-only repository, for example)'],
            ['`ListCrudRepository<T, ID>`', '`save`, `saveAll`, `findById`, `findAll`, `count`, `existsById`, `delete...`, returning `List`', 'Plain CRUD, store-agnostic'],
            ['`ListPagingAndSortingRepository<T, ID>`', '`findAll(Sort)`, `findAll(Pageable)`', 'Combined with the one above'],
            ['`JpaRepository<T, ID>`', 'All of the above, plus `flush`, `saveAndFlush`, `deleteAllInBatch`, `getReferenceById`, query by example', 'The usual choice in a JPA app'],
          ],
          caption: 'The older `CrudRepository` returns `Iterable` from `findAll`; the `List...` variants (Spring Data 3+) return `List`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: '`findById` returns `Optional<Task>`, the Java version of Prisma\'s `Task | null`. Turn absence into a domain error at the service boundary: `tasks.findById(id).orElseThrow(() -> new TaskNotFoundException(id))`, which your advice maps to a 404 (see [Error handling](/spring/error-handling/) and [Optional](/java/optional/)).',
        },
      ],
    },
    {
      id: 'derived-queries',
      title: 'Derived query methods',
      blocks: [
        {
          type: 'p',
          text: 'Spring Data parses method names: a subject (`find`, `count`, `exists`, `delete`, optionally `First`/`Top3`), `By`, then property paths joined with `And`/`Or`, operators, and an optional `OrderBy`. `ProjectCode` walks the `project` association to its `code`, which becomes a join.',
        },
        {
          type: 'compare',
          title: 'The same queries with Prisma Client and with a Spring Data repository',
          left: {
            label: 'Prisma',
            lang: 'ts',
            code: `const todo = await prisma.task.findMany({
  where: { project: { code: 'API' }, status: 'TODO' },
  orderBy: { dueDate: 'asc' },
});

const open = await prisma.task.count({
  where: { status: 'TODO' },
});

const duplicate = (await prisma.task.count({
  where: {
    projectId,
    title: { equals: title, mode: 'insensitive' },
  },
})) > 0;`,
          },
          right: {
            label: 'TaskRepository.java',
            lang: 'java',
            verify: 'spring',
            file: 'TaskRepository.java',
            code: `package com.taskflow.tasks;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface TaskRepository
        extends JpaRepository<Task, Long>, JpaSpecificationExecutor<Task> {

    List<Task> findByProjectCodeAndStatusOrderByDueDateAsc(
            String projectCode, TaskStatus status);

    long countByStatus(TaskStatus status);

    boolean existsByProjectIdAndTitleIgnoreCase(Long projectId, String title);

    List<Task> findByDueDateBeforeAndStatusNot(LocalDate date, TaskStatus status);

    Optional<Task> findFirstByProjectIdOrderByDueDateAsc(Long projectId);
}`,
          },
          note: '`JpaSpecificationExecutor` is for the dynamic filters at the end of this lesson. No implementation class exists anywhere: Spring Data builds one from the names.',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `-- findByProjectCodeAndStatusOrderByDueDateAsc("API", TODO)
select t1_0.id,t1_0.created_at,t1_0.due_date,t1_0.project_id,t1_0.status,t1_0.title
from tasks t1_0 join projects p1_0 on p1_0.id=t1_0.project_id
where p1_0.code=? and t1_0.status=? order by t1_0.due_date

-- existsByProjectIdAndTitleIgnoreCase(1, "write docs")
select t1_0.id from tasks t1_0
where t1_0.project_id=? and upper(t1_0.title)=upper(?) fetch first ? rows only`,
          caption: 'SQL Hibernate 7.4 generated on H2 (reformatted onto several lines). `exists` stops at the first row.',
        },
        {
          type: 'table',
          head: ['Keyword', 'Example', 'SQL'],
          rows: [
            ['`And`, `Or`', '`findByStatusAndDueDate`', '`status = ? and due_date = ?`'],
            ['`Before`, `After`, `LessThan`, `Between`', '`findByDueDateBefore`', '`due_date < ?`'],
            ['`In`, `NotIn`', '`findByStatusIn(Collection<TaskStatus>)`', '`status in (...)`'],
            ['`Containing`, `StartingWith`, `IgnoreCase`', '`findByTitleContainingIgnoreCase`', '`upper(title) like upper(?)`, with `%` added for you'],
            ['`IsNull`, `IsNotNull`, `Not`', '`findByDueDateIsNull`', '`due_date is null`'],
            ['`First`, `Top10`, `Distinct`', '`findTop10ByOrderByDueDateDesc`', '`order by ... fetch first 10 rows only`'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Typos fail at startup, not in production',
          text: 'Spring Data checks every derived method when it creates the repository. A method called `findByTitel` stops the application with `No property \'titel\' found for type \'Task\'; Did you mean \'title\'`. Use derived queries for one to three conditions; beyond that the name stops being readable and `@Query` is clearer.',
        },
      ],
    },
    {
      id: 'query-annotation',
      title: '@Query: JPQL and native SQL',
      blocks: [
        {
          type: 'p',
          text: '`@Query` takes **JPQL** by default: SQL-like, but over entities and their fields (`Task t`, `t.project.code`), not tables and columns. Hibernate translates it to the database\'s dialect, and the query is parsed at startup, so a typo in an entity or field name also fails fast. Add `nativeQuery = true` for real SQL when you need a database feature JPQL lacks (window functions, `jsonb` operators, `distinct on`); you then lose portability and startup validation.',
        },
        {
          type: 'p',
          text: 'Queries for reports and screens often don\'t belong next to CRUD. A repository can extend the bare `Repository` marker and declare exactly what it offers; Spring Data implements it the same way.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskReportRepository.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface TaskReportRepository extends Repository<Task, Long> {

    @Query("""
            select t from Task t
            where t.project.code = :code
              and t.status <> com.taskflow.tasks.TaskStatus.DONE
              and t.dueDate < :today
            order by t.dueDate""")
    List<Task> findOverdue(@Param("code") String projectCode, @Param("today") LocalDate today);

    @Query(value = """
            select count(*) from tasks
            where due_date < current_date and status <> 'DONE'""",
            nativeQuery = true)
    long countOverdueNative();

    // projections, see the next section
    List<TaskSummary> findByProjectId(Long projectId);

    @Query("""
            select new com.taskflow.tasks.TaskRow(t.id, t.title, p.name)
            from Task t join t.project p
            where t.status = :status""")
    List<TaskRow> findRows(@Param("status") TaskStatus status);

    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("update Task t set t.status = :to where t.project.id = :projectId and t.status = :from")
    int moveAll(@Param("projectId") Long projectId,
                @Param("from") TaskStatus from,
                @Param("to") TaskStatus to);
}`,
          highlight: [13, 14, 15, 16, 17, 21, 22, 23, 24, 37, 38, 39],
          caption: 'Text blocks keep long queries readable. `@Param` is optional when compiling with `-parameters` (Boot\'s Gradle and Maven plugins do), but it makes the binding explicit.',
        },
        {
          type: 'p',
          text: 'A **modifying query** (`update` or `delete` in JPQL) runs as one SQL statement, which is far cheaper than loading 500 tasks and changing them one by one. It needs `@Modifying` and a transaction: called outside one, Spring Data throws `InvalidDataAccessApiUsageException: No active transaction for update or delete query`. Usually the transaction comes from the service; the `@Transactional` on the method above makes it safe to call on its own.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Bulk updates bypass the persistence context',
          text: 'A JPQL `update` goes straight to the database. Tasks already loaded in the current persistence context keep their old status, `@Version` is not incremented, and entity callbacks don\'t run. `clearAutomatically = true` clears the persistence context afterwards so the next read sees the new values (any unflushed changes are lost, so add `flushAutomatically = true` if you modified entities before the call).',
        },
      ],
    },
    {
      id: 'projections',
      title: 'Projections: read only what you need',
      blocks: [
        {
          type: 'p',
          text: 'Returning entities loads every column and puts each object in the persistence context, where it is tracked for changes. For a list screen or an export you usually want a few fields. A **projection** is a return type that is not the entity, and Spring Data narrows the `SELECT` to match it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskSummary.java',
          code: `package com.taskflow.tasks;

/** Interface projection: Spring Data implements the getters with a proxy. */
public interface TaskSummary {
    Long getId();
    String getTitle();
    TaskStatus getStatus();
}

/** DTO projection: a record, built through its constructor. */
record TaskRow(Long id, String title, String projectName) {}`,
        },
        {
          type: 'code',
          lang: 'sql',
          code: `-- findByProjectId(1) returning List<TaskSummary>
select t1_0.id,t1_0.title,t1_0.status from tasks t1_0 where t1_0.project_id=?

-- findRows(TODO) returning List<TaskRow>
select t1_0.id,t1_0.title,p1_0.name from tasks t1_0 join projects p1_0 on p1_0.id=t1_0.project_id where t1_0.status=?`,
          caption: 'Only the projected columns are selected; the results are not managed entities, so there is no dirty checking either.',
        },
        {
          type: 'list',
          items: [
            '**Interface projections** work with derived queries and `@Query`. Nested ones (`ProjectSummary getProject()`) are supported, but they can make Hibernate select the whole associated entity; check the SQL.',
            '**Record (class) projections** work with derived queries directly: `List<TaskTitle> findByStatus(TaskStatus status)` with `record TaskTitle(Long id, String title)` selects just `id` and `title`. In a JPQL `@Query`, write the constructor expression `select new com.taskflow.tasks.TaskRow(...)` with the fully qualified name.',
            '**Dynamic projections**: `<T> List<T> findByProjectId(Long id, Class<T> type)` lets the caller choose.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          text: 'Entities are for changing state; projections are for reading it. A `GET /projects/{id}/tasks` endpoint can go straight from a record projection to JSON, skipping both the entity and a mapper. That single habit avoids most of the lazy-loading and N+1 trouble described in [Fetching and the N+1 problem](/spring/fetching-and-n-plus-one/).',
        },
      ],
    },
    {
      id: 'save-semantics',
      title: 'What save really does',
      blocks: [
        {
          type: 'p',
          text: '`save` is not "INSERT or UPDATE". `SimpleJpaRepository.save` asks whether the entity is **new**: by default, if it has a non-primitive `@Version` field, new means that field is `null`; otherwise new means the id is `null`. A new entity goes to `entityManager.persist` (which makes *that* object managed). Anything else goes to `entityManager.merge`, which loads the row, copies your object\'s state onto the managed instance, and returns that **other** instance.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

interface ProjectRepository extends JpaRepository<Project, Long> {}

@Service
public class TaskService {

    private final TaskRepository tasks;
    private final ProjectRepository projects;
    private final Clock clock;

    public TaskService(TaskRepository tasks, ProjectRepository projects, Clock clock) {
        this.tasks = tasks;
        this.projects = projects;
        this.clock = clock;
    }

    @Transactional
    public Long create(Long projectId, String title, LocalDate dueDate) {
        // A proxy holding only the id: no SELECT, enough to set the foreign key
        Project project = projects.getReferenceById(projectId);
        Task task = tasks.save(new Task(project, title, dueDate, Instant.now(clock))); // persist
        return task.getId();
    }

    @Transactional
    public void complete(Long taskId) {
        Task task = tasks.findById(taskId).orElseThrow();
        task.complete(); // managed: dirty checking writes it, no save() needed
    }

    @Transactional
    public Task reattach(Task detached) {
        Task managed = tasks.save(detached); // merge: SELECT, copy state, UPDATE if changed
        return managed;                      // keep using this one, not 'detached'
    }
}`,
          highlight: [29, 30, 37, 42],
          caption: '`getReferenceById` throws `EntityNotFoundException` only when the proxy is used and the row is missing; with a foreign key, the insert fails instead.',
        },
        {
          type: 'list',
          items: [
            'Calling `save` on an entity you just loaded in the same transaction is harmless but useless: it is already managed.',
            'After `merge`, the object you passed in stays detached. Changing it afterwards does nothing; use the returned instance.',
            '**Don\'t set a generated id by hand** to "update by id". With Hibernate 7, `save` on a new `Task` with `id = 999` treats it as detached, finds no row and throws `ObjectOptimisticLockingFailureException: Row was already updated or deleted by another transaction for entity [... with id \'999\']`.',
            'Entities with **assigned ids** (a natural key, a UUID you create) always look "not new" and pay a `SELECT` on every `save`. Implement `Persistable<ID>` with an `isNew()` flag, as the Spring Data reference shows, to get a plain `persist`.',
          ],
        },
      ],
    },
    {
      id: 'specifications',
      title: 'Dynamic filters with JpaSpecificationExecutor',
      blocks: [
        {
          type: 'p',
          text: 'A search endpoint with five optional filters would need dozens of derived methods. In Prisma you build a `where` object conditionally. In Spring Data JPA you build a **specification**: a small object that contributes one predicate, combined with `and`/`or`. Spring Data JPA 4 adds `PredicateSpecification`, a simpler lambda `(from, builder) -> predicate`, alongside the classic `Specification`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskSearch.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.domain.PredicateSpecification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

record TaskFilter(TaskStatus status, String text, LocalDate dueBefore) {}

final class TaskSpecs {
    private TaskSpecs() {}

    static PredicateSpecification<Task> hasStatus(TaskStatus status) {
        return (from, cb) -> cb.equal(from.get("status"), status);
    }

    static PredicateSpecification<Task> titleContains(String text) {
        return (from, cb) -> cb.like(cb.lower(from.get("title")), "%" + text.toLowerCase() + "%");
    }

    static PredicateSpecification<Task> dueBefore(LocalDate date) {
        return (from, cb) -> cb.lessThan(from.get("dueDate"), date);
    }
}

@Service
public class TaskSearch {

    private final TaskRepository tasks;

    public TaskSearch(TaskRepository tasks) {
        this.tasks = tasks;
    }

    @Transactional(readOnly = true)
    public List<Task> search(TaskFilter filter) {
        PredicateSpecification<Task> spec = PredicateSpecification.unrestricted();
        if (filter.status() != null) spec = spec.and(TaskSpecs.hasStatus(filter.status()));
        if (filter.text() != null) spec = spec.and(TaskSpecs.titleContains(filter.text()));
        if (filter.dueBefore() != null) spec = spec.and(TaskSpecs.dueBefore(filter.dueBefore()));
        return tasks.findAll(spec);
    }
}`,
          highlight: [38, 39, 40, 41, 42],
          caption: '`unrestricted()` is the neutral starting point (no `where` clause). With only `status` and `dueBefore` set, Hibernate runs `... where t1_0.status=? and t1_0.due_date<?`.',
        },
        {
          type: 'p',
          text: 'Specifications use the Criteria API with string attribute names, so a renamed field breaks at runtime rather than at compile time; the JPA static metamodel (`Task_.status`, generated by `hibernate-processor`) fixes that. Querydsl is a popular alternative with a fluent, type-safe API. For truly complex reporting, a native query or plain `JdbcClient` is often the honest choice.',
        },
      ],
    },
  ],
  takeaways: [
    'Declare an interface extending `JpaRepository<Entity, Id>` (or the bare `Repository` to expose only chosen methods); Spring Data generates the implementation at startup.',
    'Derived method names cover simple queries and are validated at startup; move to `@Query` with JPQL, or `nativeQuery = true` for database-specific SQL, when names get long.',
    'Interface and record projections select only the needed columns and skip dirty checking: use them for reads.',
    '`save` calls `persist` for new entities and `merge` otherwise; managed entities need no `save`, and after a merge you must use the returned instance.',
    '`@Modifying` queries need a transaction and bypass the persistence context, `@Version` and callbacks.',
    'Build optional filters with `JpaSpecificationExecutor` and composable `PredicateSpecification`s.',
  ],
  interview: [
    {
      q: 'How does Spring Data JPA implement a repository interface you never implemented?',
      a: 'At startup the repository infrastructure creates a proxy for each repository interface. CRUD methods are delegated to `SimpleJpaRepository`, which uses the `EntityManager`. For other methods it parses the method name into a query (or reads `@Query`) and builds and validates the JPQL once, which is why a misspelled property fails the application at startup. Calls then go through the proxy, which also applies transactions: `SimpleJpaRepository` methods are `@Transactional`, read-only for finders.',
    },
    {
      q: 'What is the difference between `persist` and `merge`, and which one does `save` use?',
      a: '`persist` makes the given transient instance managed and schedules an insert. `merge` takes a detached (or new) instance, loads or creates the managed instance with the same id, copies the state onto it and returns that managed copy, while the argument stays detached. `save` calls `persist` when the entity is new, judged by a null id or a null non-primitive `@Version`, and `merge` otherwise. So with assigned ids every `save` does a `SELECT` first, unless the entity implements `Persistable`.',
    },
    {
      q: 'When do you use a projection instead of returning entities?',
      a: 'Whenever the caller only reads. A projection, an interface with getters or a record, makes Hibernate select only the needed columns, and the results are not managed, so there is no snapshot and no dirty checking. It also removes the lazy-loading questions, because there are no associations to navigate. I return entities when I am going to change them inside the transaction.',
    },
    {
      q: 'What should you watch out for with `@Modifying` queries?',
      a: 'They need an active transaction, otherwise Spring Data throws `InvalidDataAccessApiUsageException`. They execute directly in the database, so entities already loaded in the persistence context become stale, optimistic-locking versions are not incremented and lifecycle callbacks are skipped. I use `clearAutomatically = true`, or design the service so nothing loaded is used after the bulk update.',
    },
  ],
  quiz: [
    {
      q: 'What does `findById` return in a `JpaRepository<Task, Long>`?',
      options: ['`Task`, or `null` when missing', '`Optional<Task>`', '`List<Task>`', '`Task`, or it throws `EntityNotFoundException`'],
      answer: 1,
      explain: '`CrudRepository.findById` returns `Optional<T>`. It is `getReferenceById` that returns a lazy proxy which throws `EntityNotFoundException` when it is used and the row is missing.',
    },
    {
      q: 'You call `Task saved = repository.save(detachedTask);` then `detachedTask.complete();` in the same transaction. What is written at commit?',
      options: [
        'The task with status `DONE`',
        'The state of `detachedTask` before `complete()` was called',
        'Nothing at all',
        'An exception: the task is detached',
      ],
      answer: 1,
      explain: '`save` on a non-new entity calls `merge`, which copies the state onto a managed instance and returns it as `saved`. `detachedTask` stays detached, so later changes to it are not tracked; you should have called `saved.complete()`.',
    },
    {
      q: 'Which return type makes Spring Data select only the `id` and `title` columns?',
      options: [
        '`List<Task>` with `@Transactional(readOnly = true)`',
        '`List<TaskTitle>` where `record TaskTitle(Long id, String title)`',
        '`List<Task>` with `FetchType.LAZY` on every field',
        '`Stream<Task>`',
      ],
      answer: 1,
      explain: 'A record (or interface) projection narrows the `SELECT` to its components. Read-only transactions skip dirty checking, but still load every column of the entity.',
    },
    {
      q: 'A service loads 10 tasks, then calls a `@Modifying` JPQL update that sets all of them to `DONE`, then reads `task.getStatus()` on the loaded tasks. What does it see?',
      options: [
        '`DONE`, because the update is executed in the same transaction',
        'The old status, unless the persistence context was cleared',
        'A `LazyInitializationException`',
        'An `OptimisticLockException`',
      ],
      answer: 1,
      explain: 'Bulk JPQL updates go directly to the database and do not touch already managed instances. `@Modifying(clearAutomatically = true)` clears the context so that the next load reads fresh rows.',
    },
  ],
  sources: [
    { title: 'Spring Data JPA reference: query methods', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html' },
    { title: 'Spring Data JPA reference: projections', url: 'https://docs.spring.io/spring-data/jpa/reference/repositories/projections.html' },
    { title: 'Spring Data JPA reference: persisting entities (entity state detection)', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html' },
    { title: 'Spring Data JPA reference: specifications', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/specifications.html' },
  ],
  related: ['spring/jpa-entities', 'spring/fetching-and-n-plus-one', 'spring/pagination-and-sorting', 'spring/transactions', 'spring/data-layer-tests'],
  glossary: [
    {
      term: 'Derived query',
      definition: 'A repository method whose query Spring Data builds from its name, such as `findByProjectCodeAndStatus`.',
    },
    {
      term: 'JPQL',
      definition: 'The Jakarta Persistence Query Language: SQL-like queries written against entities and their fields instead of tables and columns.',
    },
    {
      term: 'Projection',
      definition: 'A repository return type other than the entity (an interface or a record) that limits the query to the selected properties.',
    },
    {
      term: 'Specification',
      definition: 'A composable query predicate (`Specification` or `PredicateSpecification`) passed to `JpaSpecificationExecutor` to build dynamic filters.',
    },
  ],
};

export default lesson;

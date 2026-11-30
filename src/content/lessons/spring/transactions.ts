import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'transactions',
  title: 'Transactions',
  summary: 'Use @Transactional the way senior Spring developers do: on service methods, through a proxy (and the self-invocation trap that comes with it), with the right rollback rules, propagation and isolation, read-only reads, optimistic locking with @Version, and TransactionTemplate when you need code instead of annotations.',
  level: 'advanced',
  minutes: 15,
  objectives: [
    'Place transaction boundaries on service methods and explain what `@Transactional` does at runtime',
    'Explain the proxy mechanism and fix the self-invocation pitfall',
    'Predict rollback behaviour for checked and unchecked exceptions, and configure it',
    'Choose propagation (`REQUIRED`, `REQUIRES_NEW`...) and isolation levels on purpose',
    'Prevent lost updates with `@Version` and handle `ObjectOptimisticLockingFailureException`',
  ],
  prerequisites: ['spring/jpa-entities', 'spring/spring-data-repositories', 'java/exceptions'],
  sections: [
    {
      id: 'boundaries',
      title: 'What a transaction is, and where it belongs',
      blocks: [
        {
          type: 'p',
          text: 'A database transaction groups statements so they succeed or fail together. The four guarantees, **ACID**, are what interviewers expect you to name:',
        },
        {
          type: 'list',
          items: [
            '**Atomicity**: all statements are committed, or none (rollback).',
            '**Consistency**: constraints hold before and after (foreign keys, unique keys, checks).',
            '**Isolation**: concurrent transactions don\'t see each other\'s partial work, to a degree set by the isolation level.',
            '**Durability**: once committed, the data survives a crash.',
          ],
        },
        {
          type: 'p',
          text: 'In Prisma you open a transaction with a callback and pass the `tx` client around. In Spring you annotate a method: everything it does through repositories, the `EntityManager` or `JdbcClient` on the same thread joins the same transaction, and there is no `tx` object to thread through.',
        },
        {
          type: 'compare',
          title: 'Moving a task to another project, atomically',
          left: {
            label: 'Prisma',
            lang: 'ts',
            code: `await prisma.$transaction(async (tx) => {
  const task = await tx.task.update({
    where: { id: taskId },
    data: { projectId: targetId },
  });
  await tx.activity.create({
    data: { taskId, kind: 'MOVED' },
  });
});`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'spring',
            file: 'TaskMoves.java',
            code: `package com.taskflow.tx;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskMoves {
    private final TaskRepository tasks;
    private final ProjectRepository projects;
    private final ActivityRepository activity;

    public TaskMoves(TaskRepository tasks, ProjectRepository projects,
                     ActivityRepository activity) {
        this.tasks = tasks;
        this.projects = projects;
        this.activity = activity;
    }

    @Transactional
    public void move(Long taskId, Long targetProjectId) {
        Task task = tasks.findById(taskId).orElseThrow();
        task.moveTo(projects.getReferenceById(targetProjectId)); // dirty checking
        activity.save(new Activity(taskId, "MOVED"));
    } // commit here; any RuntimeException above rolls both back
}`,
          },
          note: 'The repositories don\'t receive a transaction: Spring binds the transaction and its `EntityManager` to the current thread, and every data access on that thread uses them.',
        },
        {
          type: 'p',
          text: 'Put `@Transactional` on **service** methods, one per use case. Controllers should not hold transactions (they would include serialisation and HTTP work), and repository methods are already transactional individually: `SimpleJpaRepository` is annotated `@Transactional(readOnly = true)`, with read-write transactions on `save` and `delete`. Two repository calls without a service transaction are two separate transactions.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Model.java',
          code: `package com.taskflow.tx;

import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity
@Table(name = "tasks")
class Task {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id")
    private Project project;

    @Version
    private Long version; // optimistic locking, see below

    protected Task() {}

    void moveTo(Project target) { this.project = target; }
    void rename(String title) { this.title = title; }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public Long getVersion() { return version; }
}

@Entity
@Table(name = "projects")
class Project {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    protected Project() {}
}

@Entity
@Table(name = "activity")
class Activity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long taskId;
    private String kind;

    protected Activity() {}

    Activity(Long taskId, String kind) {
        this.taskId = taskId;
        this.kind = kind;
    }
}

interface TaskRepository extends JpaRepository<Task, Long> {}
interface ProjectRepository extends JpaRepository<Project, Long> {}
interface ActivityRepository extends JpaRepository<Activity, Long> {}`,
          caption: 'The entities and repositories used in the examples.',
        },
      ],
    },
    {
      id: 'proxies-and-self-invocation',
      title: 'How @Transactional works: proxies and self-invocation',
      blocks: [
        {
          type: 'p',
          text: '`@Transactional` is not magic in the method itself. At startup Spring wraps the bean in a **proxy** (a CGLIB subclass for classes) and injects the proxy everywhere. A call from outside goes through the proxy, which asks the `PlatformTransactionManager` (here `JpaTransactionManager`) to begin a transaction, calls your method, then commits or rolls back. It is the decorator pattern applied by the container; see [Decorator and proxy](/principles/decorator-and-proxy/).',
        },
        {
          type: 'p',
          text: 'The consequence is the most famous Spring interview trap: a call from one method of a bean to another method **of the same bean** uses `this`, not the proxy, so the annotation on the called method is ignored.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ImportService.java',
          code: `package com.taskflow.tx;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class ImportService {

    public void importAll(List<String> titles) {   // no @Transactional
        titles.forEach(this::importOne);           // this.importOne(): bypasses the proxy
    }

    @Transactional
    public void importOne(String title) {
        System.out.println("transaction active: "
                + TransactionSynchronizationManager.isActualTransactionActive());
    }
}`,
          highlight: [12, 15],
          output: 'transaction active: false',
          caption: 'Checked on Spring Framework 7.1: called through `importAll`, `importOne` runs without a transaction. Called directly from another bean, it prints `true`.',
        },
        {
          type: 'list',
          items: [
            '**Move the method to another bean** (`TaskImporter.importOne`), injected into the first: the call now crosses a proxy. This is the usual fix and often a better design.',
            'Make the outer method the transactional one, if the whole batch should be atomic.',
            'Use a `TransactionTemplate` inside the method (last section) when you need a transaction per item.',
            'Injecting the bean into itself, or `AopContext.currentProxy()`, works but hides the problem; AspectJ weaving (`mode = ASPECTJ`) removes proxies but is rarely worth the build complexity.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Other ways the annotation is silently ignored',
          text: 'A `private` method (the proxy can\'t override it; `protected` and package-private methods work on class-based proxies since Spring 6.0); a `final` method or class; an object created with `new` instead of injected; a call from a `@PostConstruct` method, before the proxy is fully in place. In every case nothing fails: you just don\'t get a transaction.',
        },
      ],
    },
    {
      id: 'rollback-rules',
      title: 'Rollback rules',
      blocks: [
        {
          type: 'p',
          text: 'By default the proxy rolls back on **unchecked exceptions** (`RuntimeException` and `Error`) and **commits** on checked exceptions. The reasoning dates from EJB: a checked exception was meant to be an expected business outcome. In practice it surprises people coming from TypeScript, where every `throw` is the same.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ReportExport.java',
          code: `package com.taskflow.tx;

import java.io.IOException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportExport {
    private final TaskRepository tasks;

    public ReportExport(TaskRepository tasks) { this.tasks = tasks; }

    @Transactional // default rules
    public void renameAndExport(Long taskId) throws IOException {
        tasks.findById(taskId).orElseThrow().rename("Exported");
        throw new IOException("disk full"); // checked: the rename is COMMITTED
    }

    @Transactional(rollbackFor = Exception.class)
    public void renameAndExportSafely(Long taskId) throws IOException {
        tasks.findById(taskId).orElseThrow().rename("Exported");
        throw new IOException("disk full"); // now rolled back
    }
}`,
          highlight: [13, 16, 19, 22],
          caption: 'Verified: after `renameAndExport` throws, the task title in the database is "Exported".',
        },
        {
          type: 'p',
          text: 'Options: `rollbackFor` / `noRollbackFor` per method, or since Spring 6.2 a global default, `@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)`. Most Spring code avoids the question by throwing unchecked domain exceptions, which is also what the error handling advice expects (see [Error handling](/spring/error-handling/)).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'UnexpectedRollbackException',
          text: 'An inner `@Transactional` method (default propagation, so it joins the outer transaction) throws a `RuntimeException`; the outer method catches it and carries on. The exception passed through the inner proxy, which marked the **shared** transaction rollback-only. At the end of the outer method the commit fails with `UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only`. Catching an exception does not undo the rollback mark; if the inner work should be allowed to fail independently, it needs its own transaction (`REQUIRES_NEW`).',
        },
      ],
    },
    {
      id: 'propagation-and-isolation',
      title: 'Propagation and isolation',
      blocks: [
        {
          type: 'p',
          text: '**Propagation** decides what happens when a transactional method is called while a transaction may already exist.',
        },
        {
          type: 'table',
          head: ['Propagation', 'If a transaction exists', 'If none exists'],
          rows: [
            ['`REQUIRED` (default)', 'Join it', 'Start one'],
            ['`REQUIRES_NEW`', 'Suspend it, start an independent one', 'Start one'],
            ['`SUPPORTS`', 'Join it', 'Run without'],
            ['`MANDATORY`', 'Join it', 'Throw `IllegalTransactionStateException`'],
            ['`NOT_SUPPORTED`', 'Suspend it, run without', 'Run without'],
            ['`NEVER`', 'Throw', 'Run without'],
            ['`NESTED`', 'A savepoint inside it. Works with JDBC\'s `DataSourceTransactionManager`; the `JpaTransactionManager` Boot configures for JPA refuses it by default (`NestedTransactionNotSupportedException`), because rolling back to a savepoint would not roll back the persistence context', 'Start one'],
          ],
        },
        {
          type: 'p',
          text: '`REQUIRES_NEW` is the one you use on purpose: an audit record or a "failed attempt" counter that must be saved even if the business transaction rolls back. It needs a second database connection while the first is suspended, so don\'t call it in a loop under load.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'AuditLog.java',
          code: `package com.taskflow.tx;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLog {
    private final ActivityRepository activity;

    public AuditLog(ActivityRepository activity) { this.activity = activity; }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Long taskId, String kind) {
        activity.save(new Activity(taskId, kind)); // committed when this method returns
    }
}

@Service
class Archiver {
    private final AuditLog audit;

    Archiver(AuditLog audit) { this.audit = audit; }

    @Transactional
    public void archive(Long taskId) {
        audit.record(taskId, "ARCHIVE_ATTEMPT"); // separate bean: through the proxy
        throw new IllegalStateException("Task has open subtasks"); // rolls back archive only
    }
}`,
          caption: 'After `archive` fails, the `ARCHIVE_ATTEMPT` row is still in the table: it was committed by its own transaction.',
        },
        {
          type: 'p',
          text: '**Isolation** decides which effects of concurrent transactions you can observe. The default, `Isolation.DEFAULT`, means "the database\'s default", which is `READ_COMMITTED` on PostgreSQL.',
        },
        {
          type: 'table',
          head: ['Level', 'Prevents', 'Still possible'],
          rows: [
            ['`READ_UNCOMMITTED`', 'Nothing', 'Dirty reads (PostgreSQL treats it as read committed)'],
            ['`READ_COMMITTED`', 'Dirty reads', 'Non-repeatable reads, phantoms, lost updates'],
            ['`REPEATABLE_READ`', '+ non-repeatable reads', 'Phantoms in the SQL standard (not in PostgreSQL), write skew'],
            ['`SERIALIZABLE`', 'All anomalies', 'Nothing, but transactions may fail and must be retried'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Raising isolation is rarely the first answer. The common real bug is a **lost update** (two users edit the same task, the last write wins silently), and `READ_COMMITTED` plus optimistic locking solves it cheaply.',
        },
      ],
    },
    {
      id: 'read-only-and-boundaries',
      title: 'readOnly, and what belongs inside a transaction',
      blocks: [
        {
          type: 'p',
          text: '`@Transactional(readOnly = true)` is a hint to every layer. Spring sets the JDBC connection read-only, and Hibernate switches the session to manual flush and skips dirty-checking snapshots. Changes to entities in a read-only transaction are simply not written. Use it on query methods: it is cheaper and documents intent.',
        },
        {
          type: 'p',
          text: 'The transaction is also the boundary of lazy loading: entities stay attached until the method returns, so build your DTOs inside it (see [Fetching and the N+1 problem](/spring/fetching-and-n-plus-one/)). A common pattern is a class-level `@Transactional(readOnly = true)` with read-write `@Transactional` on the commands, the same scheme `SimpleJpaRepository` uses.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Short transactions',
          text: 'A transaction holds a connection from a small pool (HikariCP: 10 by default) and, after writes, row locks. Don\'t call other HTTP APIs, send emails or upload files inside one. Do the slow work before, or after the commit (for example with `@TransactionalEventListener(phase = AFTER_COMMIT)`), so a slow partner can\'t exhaust your pool.',
        },
      ],
    },
    {
      id: 'locking',
      title: 'Optimistic and pessimistic locking',
      blocks: [
        {
          type: 'p',
          text: '**Optimistic locking** assumes conflicts are rare and detects them. Add a `@Version` field (as in the `Task` entity above): Hibernate increments it on each update and adds it to the `WHERE` clause. If another transaction updated the row first, zero rows match and the update fails.',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `update tasks set project_id=?,title=?,version=? where id=? and version=?`,
          caption: 'The update Hibernate 7.4 generates for a versioned entity: the new version in `SET`, the version you read in `WHERE`.',
        },
        {
          type: 'p',
          text: 'Spring translates the failure into `ObjectOptimisticLockingFailureException` (a subclass of `OptimisticLockingFailureException`), with a message such as `Row was already updated or deleted by another transaction for entity [com.taskflow.tx.Task with id \'2\']`. In an API, map it to **409 Conflict** and let the client reload. For a web client that keeps data for minutes, send the version in the DTO and compare it before applying the change, so the check covers the whole edit and not only the last milliseconds.',
        },
        {
          type: 'p',
          text: 'When retrying is the right answer (an automatic counter update, not a user\'s edit), Spring Framework 7 has a built-in `@Retryable`. Enable it with `@EnableResilientMethods`. The retry advice is always applied **outside** the transaction advice, so each attempt runs in a fresh transaction with freshly loaded data.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCounters.java',
          code: `package com.taskflow.tx;

import org.springframework.context.annotation.Configuration;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.resilience.annotation.EnableResilientMethods;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Configuration
@EnableResilientMethods
class ResilienceConfig {}

@Service
public class TaskCounters {
    private final TaskRepository tasks;

    public TaskCounters(TaskRepository tasks) { this.tasks = tasks; }

    @Retryable(includes = OptimisticLockingFailureException.class, maxRetries = 3, delay = 50)
    @Transactional
    public void rename(Long taskId, String title) {
        tasks.findById(taskId).orElseThrow().rename(title);
    }
}`,
          caption: 'Checked with a forced conflict: attempt 1 fails at flush, attempt 2 runs in a new transaction and succeeds.',
        },
        {
          type: 'p',
          text: '**Pessimistic locking** takes a database lock when reading, so others wait instead of failing. In Spring Data, annotate a query method with `@Lock(LockModeType.PESSIMISTIC_WRITE)` to get `select ... for update`. Use it for short, high-contention critical sections, such as allocating the next invoice number; it must run inside a transaction, and a lock timeout or a deadlock becomes your new failure mode.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'LockingTaskRepository.java',
          code: `package com.taskflow.tx;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface LockingTaskRepository extends Repository<Task, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Task t where t.id = :id")
    Optional<Task> findByIdForUpdate(Long id);
}`,
        },
      ],
    },
    {
      id: 'transaction-template',
      title: 'Programmatic transactions with TransactionTemplate',
      blocks: [
        {
          type: 'p',
          text: 'Sometimes the boundary is not a whole method: one transaction per item of an import, or a transaction that must end before an HTTP call. `TransactionTemplate` (auto-configured by Boot) runs a lambda in a transaction, with the same propagation and isolation settings. It is the closest thing to Prisma\'s `$transaction(async (tx) => ...)`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CsvImport.java',
          code: `package com.taskflow.tx;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class CsvImport {
    private final TransactionTemplate tx;
    private final ActivityRepository activity;

    public CsvImport(TransactionTemplate tx, ActivityRepository activity) {
        this.tx = tx;
        this.activity = activity;
    }

    /** Each line commits or fails on its own; returns how many lines failed. */
    public int importLines(Long taskId, List<String> kinds) {
        int failed = 0;
        for (String kind : kinds) {
            try {
                tx.executeWithoutResult(status -> activity.save(new Activity(taskId, kind)));
            } catch (RuntimeException e) {
                failed++;
            }
        }
        return failed;
    }
}`,
          highlight: [22],
          caption: '`execute(status -> ...)` returns a value; `status.setRollbackOnly()` rolls back without throwing. No self-invocation problem, because there is no proxy involved.',
        },
      ],
    },
  ],
  takeaways: [
    'Put `@Transactional` on service methods, one per use case; repository methods are transactional on their own, but separately.',
    'It works through a proxy: calls from the same bean (`this.method()`), private methods and objects created with `new` get no transaction.',
    'Default rollback is on unchecked exceptions only; checked exceptions commit unless you set `rollbackFor` (or `rollbackOn = ALL_EXCEPTIONS` globally).',
    '`REQUIRED` joins the current transaction; `REQUIRES_NEW` suspends it for independent work such as audit logs.',
    'Use `readOnly = true` for reads, keep transactions short, and add `@Version` to entities that users edit concurrently.',
    'Use `TransactionTemplate` when the boundary is not a whole method.',
  ],
  interview: [
    {
      q: 'Why doesn\'t `@Transactional` work when a method calls another method of the same class?',
      a: 'Spring implements `@Transactional` with a proxy around the bean: the transaction logic runs in the proxy before and after delegating to the real object. A call from one method to another inside the bean is a plain call on `this`, so it never goes through the proxy and the annotation on the callee is ignored. The fix is to move the transactional method to another bean, make the caller transactional, or use `TransactionTemplate`; AspectJ weaving is the heavy alternative.',
    },
    {
      q: 'Does a checked exception roll back a Spring transaction?',
      a: 'Not by default. Spring rolls back on `RuntimeException` and `Error` and commits on checked exceptions, a convention inherited from EJB. You can change it per method with `rollbackFor = Exception.class`, or globally since Spring 6.2 with `@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)`. In practice I throw unchecked domain exceptions from services, so the default does what people expect.',
    },
    {
      q: 'What is the difference between `REQUIRED` and `REQUIRES_NEW`?',
      a: '`REQUIRED`, the default, joins an existing transaction or starts one, so inner and outer work commit or roll back together; an exception in the inner method marks the whole transaction rollback-only, even if the caller catches it. `REQUIRES_NEW` suspends the current transaction and runs in a new, independent one on another connection, which commits or rolls back on its own. I use it for things like audit entries that must survive a business rollback.',
    },
    {
      q: 'How do you prevent lost updates when two users edit the same task?',
      a: 'With optimistic locking: a `@Version` column that Hibernate increments on each update and checks in the `WHERE` clause. The second writer\'s update matches no row and fails with `ObjectOptimisticLockingFailureException`, which I map to a 409 so the client can reload and retry. For long edits, the client sends back the version it read, so the check covers the whole edit. Pessimistic locks (`select for update`) are for short critical sections with heavy contention, not for user edits.',
    },
    {
      q: 'What does `readOnly = true` actually do?',
      a: 'It is a hint propagated to each layer. Spring marks the JDBC connection read-only, which some drivers and databases use for optimisation or routing to replicas, and Hibernate sets the session to manual flush and doesn\'t keep dirty-checking snapshots, which saves memory and CPU. As a result, changes made to entities inside a read-only transaction are not written. It doesn\'t make the code unable to call write methods; it just documents and optimises read paths.',
    },
  ],
  quiz: [
    {
      q: 'A `@Service` has `public void a() { b(); }` and `@Transactional public void b() {...}`. A controller calls `a()`. Is `b()` transactional?',
      options: [
        'Yes, `@Transactional` on `b` always applies',
        'No, the call to `b` goes through `this`, not the proxy',
        'Only if `b` is `private`',
        'Only with `propagation = REQUIRES_NEW`',
      ],
      answer: 1,
      explain: 'The proxy only intercepts calls that come in from outside the bean. Internal calls skip it, whatever the propagation setting. Making `b` private would make it worse: private methods are never proxied.',
    },
    {
      q: 'A `@Transactional` method saves a task, then throws `IOException`. With default settings, what happens to the save?',
      options: ['It is rolled back', 'It is committed', 'It depends on the isolation level', 'Spring throws `UnexpectedRollbackException`'],
      answer: 1,
      explain: 'Checked exceptions don\'t trigger rollback by default. Add `rollbackFor = IOException.class` (or `Exception.class`), or throw an unchecked exception.',
    },
    {
      q: 'Inside a `REQUIRED` transaction, the outer method catches a `RuntimeException` thrown by an inner `@Transactional` method of another bean (also `REQUIRED`). What happens at the end of the outer method?',
      options: [
        'The transaction commits normally',
        '`UnexpectedRollbackException`: the transaction was marked rollback-only',
        'Only the inner method\'s changes are rolled back',
        'The exception is rethrown automatically',
      ],
      answer: 1,
      explain: 'Both methods share one transaction. When the exception crossed the inner proxy it marked that transaction rollback-only; catching it later does not clear the mark, so the commit turns into a rollback and Spring tells you with `UnexpectedRollbackException`.',
    },
    {
      q: 'Which mechanism is designed to stop the "last write wins" problem in an edit form?',
      options: [
        '`@Transactional(isolation = Isolation.SERIALIZABLE)` on every method',
        'A `@Version` field on the entity',
        '`@Transactional(readOnly = true)`',
        '`Propagation.REQUIRES_NEW`',
      ],
      answer: 1,
      explain: 'Optimistic locking detects that the row changed since it was read. Serializable isolation only covers concurrent transactions, not a user who loaded the form five minutes ago in another transaction.',
    },
  ],
  sources: [
    { title: 'Spring Framework reference: using @Transactional', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html' },
    { title: 'Spring Framework reference: transaction propagation', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html' },
    { title: 'Spring Framework reference: rolling back a declarative transaction', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html' },
    { title: 'Spring Framework reference: resilience features (@Retryable)', url: 'https://docs.spring.io/spring-framework/reference/core/resilience.html' },
    { title: 'Spring Data JPA reference: locking', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html' },
  ],
  related: ['spring/jpa-entities', 'spring/fetching-and-n-plus-one', 'spring/error-handling', 'principles/decorator-and-proxy', 'spring/data-layer-tests'],
  glossary: [
    {
      term: 'Propagation',
      definition: 'The rule (`REQUIRED`, `REQUIRES_NEW`...) that decides whether a transactional method joins, suspends or refuses an existing transaction.',
    },
    {
      term: 'Self-invocation',
      definition: 'A call from one method of a bean to another of the same bean, which bypasses the Spring proxy and therefore annotations such as `@Transactional`.',
    },
    {
      term: 'Optimistic locking',
      definition: 'Detecting concurrent updates with a version column checked in the `WHERE` clause, instead of locking rows when reading.',
    },
    {
      term: 'Isolation level',
      definition: 'How much a transaction is shielded from the effects of concurrent transactions, from `READ_UNCOMMITTED` to `SERIALIZABLE`.',
    },
  ],
};

export default lesson;

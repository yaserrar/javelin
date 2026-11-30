import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'async-and-scheduling',
  title: 'Async work and scheduling',
  summary: 'Run work in the background with @Async (proxy rules, CompletableFuture, error handling, executors, virtual threads) and on a schedule with @Scheduled (fixed rate, fixed delay, cron in Africa/Casablanca), then handle the multi-instance problems: duplicate runs, ShedLock, database locks, and when a message broker is the right tool.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Use `@Async` correctly: proxy rules, `CompletableFuture` results and exception handling',
    'Configure the task executor, or switch it to virtual threads, and carry the MDC across threads',
    'Schedule jobs with `fixedRate`, `fixedDelay` and `cron` in an explicit time zone',
    'Prevent duplicate runs when several instances run the same schedule',
    'Explain when `@Async` is not enough and a message broker is needed',
  ],
  prerequisites: ['java/executors-and-completablefuture', 'spring/transactions'],
  sections: [
    {
      id: 'async-basics',
      title: '@Async: run a method on another thread',
      blocks: [
        {
          type: 'p',
          text: 'Some work should not make the HTTP caller wait: sending an email when a task is assigned, generating a PDF report, calling a slow webhook. In Node you would fire a promise without awaiting it (and hope), or push a job to BullMQ. In Spring the first step is `@Async`: the call returns immediately and the method body runs on a thread of a **task executor**.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'AsyncConfig.java',
          code: `package com.taskflow.async;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration(proxyBeanMethods = false)
@EnableAsync
@EnableScheduling
class AsyncConfig {
}`,
          caption: 'Nothing happens without `@EnableAsync` (and `@EnableScheduling` for the second half of this lesson): the annotations are simply ignored.',
        },
        {
          type: 'compare',
          title: 'Fire-and-forget after an assignment',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class Notifications {
  taskAssigned(taskId: number, email: string) {
    // not awaited: runs on the event loop later
    void this.mailer
      .send(email, \`Task \${taskId} is yours\`)
      .catch((e) => this.logger.error(e));
  }
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'spring',
            file: 'Notifications.java',
            code: `package com.taskflow.async;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
public class Notifications {
    private static final Logger log = LoggerFactory.getLogger(Notifications.class);

    @Async
    public void taskAssigned(long taskId, String assigneeEmail) {
        log.info("Emailing assignee of task {}", taskId); // runs on task-1, task-2...
        if (assigneeEmail.isBlank()) {
            throw new IllegalArgumentException("No email for task " + taskId);
        }
        // mailSender.send(...)
    }
}`,
            highlight: [12],
          },
          note: 'Checked on Boot 4.2: the body runs on threads named `task-1`, `task-2`... of Boot\'s auto-configured executor, while the caller continues on its request thread.',
        },
        {
          type: 'p',
          text: '`@Async` is applied by a proxy, exactly like `@Transactional` and `@Cacheable`, so the same rules apply: the call must come from another bean (a self-call `this.taskAssigned(...)` runs synchronously), and the method can\'t be `private` or `final`. See [Transactions](/spring/transactions/#proxies-and-self-invocation).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A new thread means a new transaction context',
          text: 'The async method does not run in the caller\'s transaction, and it may run *before* that transaction commits: it can read data that is not committed yet (and not see it), or send an email for an assignment that is then rolled back. For "do this after the commit", publish an event and handle it with `@TransactionalEventListener` (below). Pass ids, not JPA entities: the entity belongs to the caller\'s persistence context.',
        },
      ],
    },
    {
      id: 'results-and-errors',
      title: 'Return values and exceptions',
      blocks: [
        {
          type: 'p',
          text: 'An `@Async` method returns `void` or a future, usually `CompletableFuture<T>`. Inside the method you return `CompletableFuture.completedFuture(value)`: the proxy has already moved you to another thread, and it hands the caller a future that completes when your method returns.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Reports.java',
          code: `package com.taskflow.async;

import java.util.concurrent.CompletableFuture;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
public class Reports {

    @Async
    public CompletableFuture<String> weekly(long projectId) {
        if (projectId < 0) {
            throw new IllegalStateException("No project " + projectId);
        }
        String report = "Weekly report of project " + projectId; // slow work here
        return CompletableFuture.completedFuture(report);
    }
}`,
          caption: 'A caller can start several reports and `join()` them, or chain `thenApply`. If the method throws, `join()` throws a `CompletionException` wrapping it (checked on Boot 4.2). See [Executors and CompletableFuture](/java/executors-and-completablefuture/).',
        },
        {
          type: 'p',
          text: 'A `void` method has no future to carry the exception, so nobody sees it: Spring passes it to an `AsyncUncaughtExceptionHandler`, which by default only logs it. Install your own to log it properly (and count it in a metric). Implementing `AsyncConfigurer` with only this method keeps Boot\'s executor:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'AsyncErrors.java',
          code: `package com.taskflow.async;

import java.lang.reflect.Method;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.aop.interceptor.AsyncUncaughtExceptionHandler;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.AsyncConfigurer;

@Configuration(proxyBeanMethods = false)
class AsyncErrors implements AsyncConfigurer {
    private static final Logger log = LoggerFactory.getLogger(AsyncErrors.class);

    @Override
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (Throwable ex, Method method, Object... params) ->
                log.error("@Async {} failed", method.getName(), ex);
    }
}`,
          caption: 'Checked on Boot 4.2: `getAsyncExecutor()` is not overridden, so `@Async` methods still run on the auto-configured `task-N` threads.',
        },
        {
          type: 'p',
          text: 'The usual "after commit, in the background" pattern combines an application event with both annotations. The listener runs only if the transaction commits, and on an executor thread (checked on Boot 4.2: an assignment whose transaction rolled back sent nothing):',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskAssignment.java',
          code: `package com.taskflow.async;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

record TaskAssigned(long taskId, String assigneeEmail) {}

@Service
class TaskAssignment {
    private final ApplicationEventPublisher events;

    TaskAssignment(ApplicationEventPublisher events) {
        this.events = events;
    }

    @Transactional
    public void assign(long taskId, String assigneeEmail) {
        // update the task row...
        events.publishEvent(new TaskAssigned(taskId, assigneeEmail));
    }
}

@Component
class AssignmentEmails {
    private static final Logger log = LoggerFactory.getLogger(AssignmentEmails.class);

    @Async
    @TransactionalEventListener // default phase: AFTER_COMMIT
    void on(TaskAssigned event) {
        log.info("Emailing {} about task {}", event.assigneeEmail(), event.taskId());
        // mailSender.send(...)
    }
}`,
          highlight: [25, 33, 34],
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'This is still in memory: if the JVM dies after the commit and before the email is sent, the email is lost. When that is unacceptable, write the work to an **outbox table** in the same transaction and process it with a scheduled job or a broker (last section).',
        },
      ],
    },
    {
      id: 'executors',
      title: 'Executors, virtual threads and the MDC',
      blocks: [
        {
          type: 'p',
          text: 'Without an `Executor` bean of your own, Boot auto-configures one, named `applicationTaskExecutor`. On platform threads it is a `ThreadPoolTaskExecutor` with **8 core threads and an unbounded queue**. Because the queue never fills, `max-size` is never used: under load, tasks pile up in memory instead of being rejected. Bound it:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  task:
    execution:
      thread-name-prefix: async-
      pool:
        core-size: 8
        max-size: 16
        queue-capacity: 500         # when full, grow to max-size, then reject
      shutdown:
        await-termination: true     # let running tasks finish on shutdown
        await-termination-period: 30s
    scheduling:
      pool:
        size: 4                     # default 1: one slow job delays all the others`,
          caption: 'When the queue and the pool are both full, the executor throws `TaskRejectedException` to the caller: a visible failure is better than an unbounded backlog.',
        },
        {
          type: 'p',
          text: 'With `spring.threads.virtual.enabled: true` (Java 21+), the executor becomes a `SimpleAsyncTaskExecutor` that starts one virtual thread per task, and the scheduler a `SimpleAsyncTaskScheduler`; the `pool` properties no longer apply. Virtual threads are cheap, so the limit you need is on the *downstream* resource: `spring.task.execution.simple.concurrency-limit` caps parallel tasks. See [Virtual threads](/java/virtual-threads/#spring-boot).',
        },
        {
          type: 'p',
          text: 'Thread-local context does not cross to the executor thread: the MDC (request id), the security context and the current trace are empty there. Boot applies a single `TaskDecorator` bean to its executor, which is the hook to copy context:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'MdcTaskDecorator.java',
          code: `package com.taskflow.async;

import java.util.Map;
import org.slf4j.MDC;
import org.springframework.core.task.TaskDecorator;
import org.springframework.stereotype.Component;

@Component
class MdcTaskDecorator implements TaskDecorator {
    @Override
    public Runnable decorate(Runnable task) {
        Map<String, String> context = MDC.getCopyOfContextMap(); // on the caller's thread
        return () -> {
            if (context != null) {
                MDC.setContextMap(context);                    // on the worker thread
            }
            try {
                task.run();
            } finally {
                MDC.clear();
            }
        };
    }
}`,
          highlight: [12, 15, 20],
          caption: 'Checked on Boot 4.2, with platform and with virtual threads: the `requestId` put in the MDC by the caller is visible inside the `@Async` method. For traces, set `spring.task.execution.propagate-context: true` instead.',
        },
      ],
    },
    {
      id: 'scheduled',
      title: '@Scheduled: fixed rate, fixed delay and cron',
      blocks: [
        {
          type: 'p',
          text: 'With `@EnableScheduling`, any bean method annotated `@Scheduled` (no arguments, usually `void`) runs on the task scheduler. It is the equivalent of `@Cron` and `@Interval` in `@nestjs/schedule`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowJobs.java',
          code: `package com.taskflow.async;

import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class TaskflowJobs {
    private static final Logger log = LoggerFactory.getLogger(TaskflowJobs.class);

    // 08:00 Monday to Friday, Moroccan time (sec min hour day month weekday)
    @Scheduled(cron = "0 0 8 * * MON-FRI", zone = "Africa/Casablanca")
    void sendDailyDigest() {
        log.info("Sending the daily digest");
    }

    // 5 minutes after the previous run *ends*; configurable, ISO-8601 duration
    @Scheduled(fixedDelayString = "\${taskflow.reminders.delay:PT5M}", initialDelayString = "PT1M")
    void sendDueDateReminders() {
        log.info("Sending due-date reminders");
    }

    // every 30 seconds from the previous *start*, however long a run takes
    @Scheduled(fixedRate = 30, timeUnit = TimeUnit.SECONDS)
    void refreshExchangeRates() {
        log.debug("Refreshing exchange rates");
    }
}`,
          highlight: [14, 20, 26],
        },
        {
          type: 'table',
          head: ['Mode', 'Next run', 'Use for'],
          rows: [
            ['`fixedRate`', 'A fixed time after the previous **start**. On the default pooled scheduler a late run waits for the previous one; with virtual threads each run gets its own thread, so a slow run can overlap the next', 'Polling at a steady pace'],
            ['`fixedDelay`', 'A fixed time after the previous **end**', 'Batches whose duration varies: never piles up'],
            ['`cron`', 'At calendar times, in `zone` (default: the server\'s zone)', 'Business schedules: "08:00 on working days"'],
          ],
        },
        {
          type: 'p',
          text: 'Spring cron expressions have **six** fields, starting with seconds; a five-field Unix cron such as `0 8 * * MON-FRI` fails at startup with "Cron expression must consist of 6 fields". Checked with Spring\'s `CronExpression` on Framework 7.1:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CronCheck.java',
          code: `package com.taskflow.async;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.springframework.scheduling.support.CronExpression;

public class CronCheck {
    public static void main(String[] args) {
        var digest = CronExpression.parse("0 0 8 * * MON-FRI");
        var casablanca = ZoneId.of("Africa/Casablanca");

        var saturday = ZonedDateTime.of(2026, 11, 28, 10, 0, 0, 0, casablanca);
        System.out.println(digest.next(saturday));

        var duringRamadan = ZonedDateTime.of(2027, 2, 20, 10, 0, 0, 0, casablanca);
        System.out.println(digest.next(duringRamadan));
    }
}`,
          output: `2026-11-30T08:00+01:00[Africa/Casablanca]
2027-02-22T08:00Z[Africa/Casablanca]`,
          caption: 'Checked on JDK 21: Saturday rolls over to Monday, and during Ramadan 2027 Morocco is on UTC+0 instead of UTC+1, which the zone id handles.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Always set the zone',
          text: 'Containers usually run in UTC, so `cron = "0 0 8 * * *"` without `zone` sends the digest at 08:00 UTC, which is 09:00 in Casablanca most of the year and 08:00 during Ramadan. Use a zone id (`Africa/Casablanca`, `Europe/Paris`), never a fixed offset like `+01:00`, so daylight-saving and Ramadan changes are applied for you.',
        },
        {
          type: 'p',
          text: 'Two more traps: the default scheduler has **one thread**, so a 10-minute job delays every other job (raise `spring.task.scheduling.pool.size` or enable virtual threads); and an exception in a scheduled method is logged and the schedule continues, so a job that fails every time fails silently unless you alert on its logs or a metric.',
        },
      ],
    },
    {
      id: 'multi-instance',
      title: 'Several instances: every job runs N times',
      blocks: [
        {
          type: 'p',
          text: '`@Scheduled` knows nothing about other instances. Deploy TaskFlow with three replicas and the daily digest is sent three times. The fix depends on the job:',
        },
        {
          type: 'list',
          items: [
            '**A distributed lock** so only one instance runs each execution. **ShedLock** is the common library: a lock row per job in your database (or Redis, Mongo...), taken before the run.',
            '**A database work queue** for "process pending rows": each instance claims rows with `SELECT ... FOR UPDATE SKIP LOCKED`, so they share the work instead of duplicating it.',
            '**Run it elsewhere**: a Kubernetes `CronJob` that starts a container for each run, or a single "worker" deployment with scheduling enabled (`@ConditionalOnProperty`) while the API replicas have it off.',
            '**Make the job idempotent** in any case: record what was sent (digest per user per day) so a second run does nothing.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          file: 'SchedulingLockConfig.java',
          code: `// net.javacrumbs.shedlock:shedlock-spring and shedlock-provider-jdbc-template (7.x)
@Configuration
@EnableSchedulerLock(defaultLockAtMostFor = "10m")
class SchedulingLockConfig {
    @Bean
    LockProvider lockProvider(DataSource dataSource) {
        return new JdbcTemplateLockProvider(JdbcTemplateLockProvider.Configuration.builder()
            .withJdbcTemplate(new JdbcTemplate(dataSource))
            .usingDbTime()          // the database clock, not each pod's clock
            .build());
    }
}

// in TaskflowJobs:
@Scheduled(cron = "0 0 8 * * MON-FRI", zone = "Africa/Casablanca")
@SchedulerLock(name = "dailyDigest", lockAtMostFor = "15m", lockAtLeastFor = "1m")
void sendDailyDigest() { ... }`,
          caption: 'ShedLock skips the run (it doesn\'t wait) when another instance holds the lock. `lockAtMostFor` releases the lock if the holder dies; set it well above the normal run time.',
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'V7__shedlock.sql',
          code: `-- ShedLock's table (PostgreSQL), created by a Flyway migration
CREATE TABLE shedlock (
    name       VARCHAR(64)  NOT NULL PRIMARY KEY,
    lock_until TIMESTAMP    NOT NULL,
    locked_at  TIMESTAMP    NOT NULL,
    locked_by  VARCHAR(255) NOT NULL
);

-- Work-queue alternative: each instance claims different rows
SELECT id FROM notifications
WHERE sent_at IS NULL
ORDER BY id
LIMIT 50
FOR UPDATE SKIP LOCKED;`,
        },
      ],
    },
    {
      id: 'when-a-broker',
      title: 'When to reach for a message broker',
      blocks: [
        {
          type: 'p',
          text: '`@Async` and `@Scheduled` are in-process tools. The queue is a Java object in one JVM: a restart, a deploy or a crash loses whatever is waiting, there is no retry policy, and work can\'t move to a less busy instance. BullMQ gives a Node app durability through Redis; in the Java world the equivalent step is a **message broker**.',
        },
        {
          type: 'table',
          head: ['Need', '`@Async` / `@Scheduled`', 'Broker (RabbitMQ, Kafka)'],
          rows: [
            ['Survive a restart or crash', 'No: in-memory queue', 'Yes: messages are persisted'],
            ['Retries, dead-letter queue', 'Write it yourself (`@Retryable` helps)', 'Built in or standard patterns'],
            ['Spread work over instances', 'No', 'Yes: competing consumers'],
            ['Other services react to the event', 'No', 'Yes: that is the point'],
            ['Extra infrastructure', 'None', 'A broker to run and monitor'],
          ],
        },
        {
          type: 'p',
          text: 'A reasonable path for a service like TaskFlow: start with `@Async` for best-effort side effects (notifications that may occasionally be lost), add an outbox table plus a locked scheduled job when work must not be lost, and move to RabbitMQ (`spring-boot-starter-amqp`) or Kafka (`spring-kafka`) when several services consume the events or the volume needs horizontal scaling.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'Messaging with Kafka and RabbitMQ, and microservice patterns around it, are planned for a future track of Javelin. For interviews now, be able to explain the trade-offs in the table above and the outbox pattern.',
        },
      ],
    },
  ],
  takeaways: [
    '`@EnableAsync` + `@Async` run a method on Boot\'s task executor; it is proxy-based, so self-calls, `private` and `final` methods run synchronously.',
    'Return `CompletableFuture<T>` to give callers the result and the exception; `void` methods need an `AsyncUncaughtExceptionHandler`.',
    'Boot\'s default pool has 8 threads and an unbounded queue: set `queue-capacity`, or use virtual threads with a concurrency limit; copy the MDC with a `TaskDecorator`.',
    '`@TransactionalEventListener` + `@Async` runs side effects after commit, in the background.',
    '`@Scheduled` cron has six fields; always set `zone` (for Morocco, `Africa/Casablanca`), and raise the one-thread scheduler pool if jobs are slow.',
    'With several instances every job runs on each one: use ShedLock, `FOR UPDATE SKIP LOCKED`, a dedicated worker, or a broker.',
  ],
  interview: [
    {
      q: 'Your `@Async` method runs synchronously. What could be wrong?',
      a: 'First, `@EnableAsync` may be missing, in which case the annotation is ignored. Most often it is self-invocation: the method is called from another method of the same bean, through `this`, so the call never reaches the proxy that moves it to the executor. It can also be a `private` or `final` method, which the CGLIB proxy can\'t override, or an object created with `new` rather than injected. The fix is usually to move the async method to a separate bean.',
    },
    {
      q: 'How are exceptions handled in `@Async` methods?',
      a: 'If the method returns a `CompletableFuture`, the exception completes the future exceptionally, and the caller sees it as a `CompletionException` from `join()` or in `exceptionally`/`handle`. If it returns `void`, there is no caller to receive it, so Spring hands it to an `AsyncUncaughtExceptionHandler`, which only logs by default. I configure my own handler through `AsyncConfigurer` to log with context and increment a metric, and I alert on it.',
    },
    {
      q: 'You run three replicas of a service with a `@Scheduled` job that sends invoices. What happens and how do you fix it?',
      a: 'Each replica has its own scheduler, so the job runs three times and customers get three invoices. The quick fix is a distributed lock such as ShedLock with a database table, so only one instance runs each execution; for batch processing of rows I prefer a work queue with `SELECT ... FOR UPDATE SKIP LOCKED` so instances share the rows. Alternatively the job moves to a single worker or a Kubernetes `CronJob`. Independently of the mechanism, the job should be idempotent, for example by recording which invoices were sent.',
    },
    {
      q: 'When would you use a message broker instead of `@Async`?',
      a: '`@Async` keeps its queue in memory, so pending work is lost on restart or crash, there are no built-in retries and it can\'t distribute work across instances. When work must not be lost, needs retries and a dead-letter queue, must scale across instances, or other services need to react to the event, I use a broker such as RabbitMQ or Kafka. To publish reliably from a database transaction I write to an outbox table in the same transaction and relay it to the broker.',
    },
  ],
  quiz: [
    {
      q: 'What is the difference between `fixedRate = 60000` and `fixedDelay = 60000`?',
      options: [
        'None; they are aliases',
        '`fixedRate` measures from the start of the previous run, `fixedDelay` from its end',
        '`fixedRate` runs on several threads in parallel, `fixedDelay` on one',
        '`fixedDelay` waits 60 seconds before the first run, `fixedRate` doesn\'t',
      ],
      answer: 1,
      explain: 'With `fixedRate` the next run is scheduled a minute after the previous one *started*; with `fixedDelay`, a minute after it *finished*. The delay before the first run is `initialDelay`, for both.',
    },
    {
      q: 'A container runs in UTC. When does `@Scheduled(cron = "0 0 8 * * MON-FRI")` fire?',
      options: [
        'At 08:00 in Casablanca, because Spring detects the user\'s zone',
        'At 08:00 UTC, which is 09:00 in Casablanca most of the year',
        'Never: the expression is invalid',
        'At 08:00 in every zone where an instance runs',
      ],
      answer: 1,
      explain: 'Without `zone`, cron uses the JVM\'s default zone, here UTC. Add `zone = "Africa/Casablanca"` to fire at local business time, including during Ramadan when Morocco moves to UTC+0.',
    },
    {
      q: 'Boot\'s auto-configured executor is a `ThreadPoolTaskExecutor` with default settings. A burst of 10,000 `@Async` calls arrives. What happens?',
      options: [
        'The pool grows to 10,000 threads',
        '8 threads work and the other tasks wait in an unbounded queue',
        'Calls beyond 8 are rejected with `TaskRejectedException`',
        'The calls run synchronously on the caller\'s thread',
      ],
      answer: 1,
      explain: 'The default queue is unbounded, so the pool never grows past its 8 core threads and `max-size` has no effect. Set `queue-capacity` to get growth to `max-size` and, beyond it, rejection.',
    },
    {
      q: 'Which annotation pair sends an email only after the surrounding transaction commits, without making the request wait?',
      options: [
        '`@Transactional` + `@Async` on the email method',
        '`@Async` + `@TransactionalEventListener` on an event listener',
        '`@Scheduled` + `@Transactional`',
        '`@EventListener` alone',
      ],
      answer: 1,
      explain: '`@TransactionalEventListener` (phase `AFTER_COMMIT` by default) runs only if the publishing transaction commits, and `@Async` moves it to the executor. A plain `@Async` call can run before the commit, or for a transaction that later rolls back.',
    },
  ],
  sources: [
    {
      title: 'Spring Boot reference: Task Execution and Scheduling',
      url: 'https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html',
    },
    {
      title: 'Spring Framework reference: Task Execution and Scheduling (@Async, @Scheduled, cron)',
      url: 'https://docs.spring.io/spring-framework/reference/integration/scheduling.html',
    },
    { title: 'Spring Boot reference: Observability (context propagation)', url: 'https://docs.spring.io/spring-boot/reference/actuator/observability.html' },
    { title: 'ShedLock (README, compatibility matrix)', url: 'https://github.com/lukas-krecan/ShedLock' },
  ],
  related: ['java/virtual-threads', 'java/executors-and-completablefuture', 'spring/transactions', 'spring/logging'],
  glossary: [
    {
      term: 'Task executor',
      definition: 'Spring\'s abstraction over a thread pool (or virtual threads) that runs `@Async` methods and other background tasks.',
    },
    {
      term: 'ShedLock',
      definition: 'A library that makes a `@Scheduled` job run on only one instance at a time, using a lock stored in a shared database or cache.',
    },
    {
      term: 'Outbox pattern',
      definition: 'Writing outgoing messages to a table in the same transaction as the data change, then delivering them from that table, so none are lost.',
    },
  ],
};

export default lesson;

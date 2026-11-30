import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'observer',
  title: 'Observer',
  summary: 'Let one object announce that something happened and let any number of listeners react: functional listeners, `PropertyChangeListener`, and Spring application events with `@EventListener` and `@TransactionalEventListener`, synchronous by default.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Explain the Observer pattern and the coupling it removes from a service with many side effects',
    'Implement observers with functional listeners, and read the classic `PropertyChangeListener` style',
    'Publish and handle Spring application events with `ApplicationEventPublisher` and `@EventListener`',
    'Choose the right `@TransactionalEventListener` phase, and explain why Spring events are synchronous by default',
  ],
  prerequisites: ['java/lambdas', 'spring/ioc-and-dependency-injection'],
  sections: [
    {
      id: 'the-problem',
      title: 'The problem: a service that knows every side effect',
      blocks: [
        {
          type: 'p',
          text: 'Assigning a task in TaskFlow should save the assignment, then email the assignee, write an audit entry, update the search index and post to the team\'s Slack channel. Written directly, the service depends on all of them:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskAssignmentService.java',
          code: `interface Mailer { void send(String to, String subject); }
interface AuditLog { void record(String entry); }
interface SearchIndex { void reindexTask(long taskId); }
interface SlackClient { void post(String channel, String text); }

public class TaskAssignmentService {
    private final Mailer mailer;
    private final AuditLog audit;
    private final SearchIndex search;
    private final SlackClient slack;

    public TaskAssignmentService(Mailer mailer, AuditLog audit, SearchIndex search, SlackClient slack) {
        this.mailer = mailer;
        this.audit = audit;
        this.search = search;
        this.slack = slack;
    }

    public void assign(long taskId, String assignee) {
        // ... save the assignment ...
        mailer.send(assignee, "You have a new task");
        audit.record("task " + taskId + " assigned to " + assignee);
        search.reindexTask(taskId);
        slack.post("#team", assignee + " took task " + taskId);
    }
}`,
          caption: 'Without the pattern: four dependencies, a fifth for the next feature, and a Slack outage now breaks task assignment.',
        },
        {
          type: 'p',
          text: 'The **Observer** pattern (Gang of Four) defines a one-to-many dependency: when a **subject** changes, all its registered **observers** (listeners) are notified. The subject only knows "a list of listeners", not who they are. Adding a side effect means adding a listener; the service doesn\'t change.',
        },
      ],
    },
    {
      id: 'functional-listeners',
      title: 'Observers with functional listeners',
      blocks: [
        {
          type: 'p',
          text: 'In modern Java, a listener is usually a `Consumer<Event>` and the event is a record. The subject keeps a list, offers `subscribe` (which returns a way to unsubscribe) and calls each listener on `publish`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'TaskEventsDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

public class TaskEventsDemo {
    record TaskAssigned(long taskId, String title, String assignee) {}

    static final class TaskEvents {
        private final List<Consumer<TaskAssigned>> listeners = new ArrayList<>();

        Runnable subscribe(Consumer<TaskAssigned> listener) {
            listeners.add(listener);
            return () -> listeners.remove(listener);
        }

        void publish(TaskAssigned event) {
            for (var listener : List.copyOf(listeners)) {
                listener.accept(event);
            }
        }
    }

    static final class TaskService {
        private final TaskEvents events;

        TaskService(TaskEvents events) {
            this.events = events;
        }

        void assign(long taskId, String title, String assignee) {
            System.out.println("saved: " + title + " -> " + assignee);
            events.publish(new TaskAssigned(taskId, title, assignee));
        }
    }

    public static void main(String[] args) {
        var events = new TaskEvents();
        events.subscribe(e -> System.out.println("email " + e.assignee() + ": you were assigned '" + e.title() + "'"));
        Runnable stopAudit = events.subscribe(e -> System.out.println("audit: task " + e.taskId() + " assigned"));

        var service = new TaskService(events);
        service.assign(42, "Review PR", "Sara");

        stopAudit.run();
        service.assign(43, "Plan sprint", "Karim");
    }
}`,
          highlight: [11, 12, 13, 17, 18, 19, 32],
          output: `saved: Review PR -> Sara
email Sara: you were assigned 'Review PR'
audit: task 42 assigned
saved: Plan sprint -> Karim
email Karim: you were assigned 'Plan sprint'`,
          caption: '`List.copyOf` lets a listener unsubscribe during `publish` without a `ConcurrentModificationException`. With several threads, use a `CopyOnWriteArrayList` instead.',
        },
        {
          type: 'compare',
          title: 'Node\'s EventEmitter is the same pattern',
          left: {
            label: 'Node.js',
            lang: 'ts',
            code: `import { EventEmitter } from 'node:events';

const events = new EventEmitter();

events.on('task.assigned', (e) => sendEmail(e.assignee));
events.on('task.assigned', (e) => audit(e.taskId));

// calls both listeners synchronously, in order
events.emit('task.assigned', { taskId: 42, assignee: 'Sara' });`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `@EventListener
void sendEmail(TaskAssigned e) { mailer.send(e.assignee(), "New task"); }

@EventListener
void audit(TaskAssigned e) { auditLog.record("task " + e.taskId()); }

// calls both listeners synchronously, in the caller's thread
events.publishEvent(new TaskAssigned(42, "Review PR", "Sara"));`,
          },
          note: 'Two differences: Spring routes by the **event\'s Java type** instead of a string name (no typos, and a listener for a supertype receives subtypes), and the container finds listeners itself. Both are synchronous by default. NestJS\'s `@nestjs/event-emitter` with `@OnEvent` is the closest Nest equivalent.',
        },
      ],
    },
    {
      id: 'property-change',
      title: 'The classic style: PropertyChangeListener',
      blocks: [
        {
          type: 'p',
          text: 'Older Java code (Swing, JavaBeans tooling) uses listener interfaces registered with `addXxxListener` methods. The JDK\'s generic helper is `java.beans.PropertyChangeSupport`: the subject fires an event with the property name, old and new value, and skips the event if nothing changed.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ProjectWatch.java',
          code: `import java.beans.PropertyChangeListener;
import java.beans.PropertyChangeSupport;

public class ProjectWatch {
    static final class Project {
        private final PropertyChangeSupport changes = new PropertyChangeSupport(this);
        private String status = "ACTIVE";
        private long budgetCents = 1_000_000;

        void addPropertyChangeListener(PropertyChangeListener listener) {
            changes.addPropertyChangeListener(listener);
        }

        void addPropertyChangeListener(String property, PropertyChangeListener listener) {
            changes.addPropertyChangeListener(property, listener);
        }

        void setStatus(String newStatus) {
            var old = status;
            status = newStatus;
            changes.firePropertyChange("status", old, newStatus);
        }

        void setBudgetCents(long newBudget) {
            var old = budgetCents;
            budgetCents = newBudget;
            changes.firePropertyChange("budgetCents", old, newBudget);
        }
    }

    public static void main(String[] args) {
        var project = new Project();
        project.addPropertyChangeListener(evt -> System.out.println(
                evt.getPropertyName() + ": " + evt.getOldValue() + " -> " + evt.getNewValue()));
        project.addPropertyChangeListener("status", evt -> {
            if ("ARCHIVED".equals(evt.getNewValue())) {
                System.out.println("notify owner: project archived");
            }
        });

        project.setBudgetCents(800_000);
        project.setStatus("ARCHIVED");
        project.setStatus("ARCHIVED"); // same value: no event
    }
}`,
          output: `budgetCents: 1000000 -> 800000
status: ACTIVE -> ARCHIVED
notify owner: project archived`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t use java.util.Observer',
          text: '`java.util.Observer` and `Observable` are deprecated since Java 9: `Observable` is a class you must extend, its events carry an untyped `Object`, and notification order is unspecified. Use typed listeners, `PropertyChangeSupport`, or Spring events.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Listeners keep objects alive',
          text: 'A subject holds strong references to its listeners. A long-lived subject (a singleton, a cache) with listeners that are never removed is a classic memory leak. Return an unsubscribe handle, as above, and use it.',
        },
      ],
    },
    {
      id: 'spring-events',
      title: 'Spring application events',
      blocks: [
        {
          type: 'p',
          text: 'Spring ships the pattern in the container. The subject injects `ApplicationEventPublisher` and calls `publishEvent(Object)`; any bean method annotated `@EventListener` whose parameter type matches is an observer. The event can be any object; a record named in the past tense (`TaskAssigned`) is the convention.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskAssigned.java',
          code: `package com.example.tasks;

public record TaskAssigned(long taskId, String title, String assignee) {}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.example.tasks;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class TaskService {

    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;

    TaskService(JdbcClient jdbc, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    @Transactional
    void assign(long taskId, String title, String assignee) {
        jdbc.sql("UPDATE tasks SET assignee = ? WHERE id = ?")
                .params(assignee, taskId)
                .update();
        events.publishEvent(new TaskAssigned(taskId, title, assignee));
    }
}`,
          highlight: [12, 24],
          caption: 'The service now knows one thing: "a task was assigned". It has no idea email, audit or Slack exist.',
        },
        {
          type: 'p',
          text: 'The reference documentation is explicit: "by default, event listeners receive events synchronously. This means that the `publishEvent()` method blocks until all listeners have finished processing the event." A plain `@EventListener` therefore runs **in the caller\'s thread and inside the caller\'s transaction**, and an exception it throws propagates back to `publishEvent` and rolls back the assignment.',
        },
        {
          type: 'table',
          head: ['Behaviour of `@EventListener`', 'Consequence'],
          rows: [
            ['runs in the publisher\'s thread', '`publishEvent` is as slow as the slowest listener'],
            ['joins the publisher\'s transaction', 'it can write in the same transaction (useful for an audit row)'],
            ['exceptions propagate to the publisher', 'a failing SMTP server rolls back the business change'],
            ['order is unspecified unless you add `@Order`', 'don\'t rely on one listener running before another'],
          ],
          caption: 'The default `SimpleApplicationEventMulticaster`, with no executor and no error handler configured.',
        },
      ],
    },
    {
      id: 'transactional-events',
      title: '@TransactionalEventListener and its phases',
      blocks: [
        {
          type: 'p',
          text: 'Sending the email from a plain `@EventListener` has two bugs. If the transaction rolls back after the event, Sara gets an email about an assignment that never happened. If the email fails, it rolls back an assignment that was fine. The fix is to bind the listener to the transaction\'s outcome with `@TransactionalEventListener`. The event is held until the transaction reaches the chosen **phase**.',
        },
        {
          type: 'table',
          head: ['`phase`', 'Runs', 'Typical use'],
          rows: [
            ['`AFTER_COMMIT` (default)', 'after a successful commit', 'emails, Slack, calls to other systems'],
            ['`AFTER_ROLLBACK`', 'after a rollback', 'alerting, compensation'],
            ['`AFTER_COMPLETION`', 'after commit or rollback', 'cleanup, metrics'],
            ['`BEFORE_COMMIT`', 'just before commit, still inside the transaction', 'last writes or checks that must be part of the transaction'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'AssignmentNotifications.java',
          code: `package com.example.tasks;

import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
class AssignmentNotifications {

    interface Mailer {
        void send(String to, String subject);
    }

    private final Mailer mailer;
    private final JdbcClient jdbc;

    AssignmentNotifications(Mailer mailer, JdbcClient jdbc) {
        this.mailer = mailer;
        this.jdbc = jdbc;
    }

    // same transaction as the assignment: the audit row commits or rolls back with it
    @EventListener
    void audit(TaskAssigned event) {
        jdbc.sql("INSERT INTO audit_log (entry) VALUES (?)")
                .param("task " + event.taskId() + " assigned to " + event.assignee())
                .update();
    }

    // only once the assignment is committed, on another thread (needs @EnableAsync)
    @Async
    @TransactionalEventListener
    void emailAssignee(TaskAssigned event) {
        mailer.send(event.assignee(), "You were assigned: " + event.title());
    }

    // after commit there is no usable transaction: writing needs a new one
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    void recordNotification(TaskAssigned event) {
        jdbc.sql("INSERT INTO notifications (task_id, recipient) VALUES (?, ?)")
                .params(event.taskId(), event.assignee())
                .update();
    }
}`,
          highlight: [28, 36, 37, 43, 44],
        },
        {
          type: 'list',
          items: [
            '**No transaction, no event.** If `publishEvent` is called outside a transaction, a `@TransactionalEventListener` is not invoked at all, unless you set `fallbackExecution = true`. A common "my listener never runs" bug.',
            '**Writing after commit** needs `@Transactional(propagation = REQUIRES_NEW)`. Since Spring 6.1 a `@Transactional` on a transactional event listener is rejected at startup unless it is `REQUIRES_NEW` or `NOT_SUPPORTED`.',
            '**`@Async`** moves the listener to a task executor, so a slow SMTP server doesn\'t slow the request. Exceptions then no longer reach the publisher, and an async listener can\'t publish a follow-up event by returning it. See [Async work and scheduling](/spring/async-and-scheduling/).',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'In-memory events are lost on a crash',
          text: 'Spring events live in memory. If the JVM dies between the commit and the `AFTER_COMMIT` listener, the email is never sent. When delivery must be guaranteed, store the event in the same transaction (the **outbox** pattern) and process it afterwards. Spring Modulith\'s event publication registry does exactly that on top of Spring events.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'When not to use events',
      blocks: [
        {
          type: 'list',
          items: [
            '**The caller needs the result.** If assignment must fail when the assignee has no email, check it in the service. Events are for reactions, not for steps of the main use case.',
            '**Two listeners, one place.** Events add indirection: "who reacts to `TaskAssigned`?" is a search, not a glance at the method. For one or two stable side effects inside one module, a direct call is clearer.',
            '**Ordering matters.** If listener B needs what listener A wrote, you have a hidden sequence; make it an explicit call.',
            '**Across services.** Spring events don\'t leave the JVM. Between services, use a broker (Kafka, RabbitMQ) and the outbox pattern.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Publish facts, not commands',
          text: 'Name events for what happened (`TaskAssigned`, `InvoicePaid`), not for what someone should do (`SendEmail`). The publisher states a fact and stays ignorant of the consequences. That is the decoupling the pattern is for.',
        },
      ],
    },
  ],
  takeaways: [
    'Observer lets a subject notify any number of listeners without knowing them; adding a side effect means adding a listener.',
    'In plain Java, use typed events (records) and functional listeners with an unsubscribe handle; `java.util.Observer` is deprecated.',
    'Spring events: inject `ApplicationEventPublisher`, publish a record, handle it with `@EventListener`; dispatch is by Java type.',
    'Spring events are synchronous by default: same thread, same transaction, exceptions reach the publisher.',
    'Use `@TransactionalEventListener` (default `AFTER_COMMIT`) for side effects such as email; add `@Async` to decouple timing, and an outbox when delivery must survive a crash.',
  ],
  interview: [
    {
      q: 'How does the Observer pattern appear in Spring?',
      a: 'Through application events. A bean publishes any object with `ApplicationEventPublisher.publishEvent`, and every bean method annotated `@EventListener` whose parameter type matches gets called; the context is the subject and the listeners are the observers. Spring itself publishes events such as `ContextRefreshedEvent` and Boot\'s `ApplicationReadyEvent`. It decouples a service from side effects like emails and audit logs.',
    },
    {
      q: 'Are Spring events asynchronous?',
      a: 'No, not by default. The default multicaster calls listeners one after another in the publisher\'s thread, so `publishEvent` blocks until they finish, the listeners join the publisher\'s transaction, and an exception in a listener propagates to the publisher. You make a listener asynchronous with `@Async` (and `@EnableAsync`), or configure an executor on the multicaster for all of them.',
    },
    {
      q: 'Why would you use `@TransactionalEventListener` instead of `@EventListener`?',
      a: 'To react to the outcome of the transaction, not to the moment of publishing. With the default `AFTER_COMMIT` phase, an email about an assignment is sent only if the assignment really committed, and a mail failure can\'t roll it back. Other phases are `BEFORE_COMMIT`, `AFTER_ROLLBACK` and `AFTER_COMPLETION`. Two traps: without an active transaction the listener isn\'t called unless `fallbackExecution = true`, and writing to the database after commit needs `REQUIRES_NEW`.',
    },
    {
      q: 'Your `AFTER_COMMIT` listener sends emails. What can still go wrong?',
      a: 'The event is in memory, so a crash or restart between commit and the listener loses it, and a failure in the listener is not retried. If the email must be delivered, I store the event in an outbox table in the same transaction and process it with retries, or use Spring Modulith\'s event publication registry. I would also make the listener `@Async` so a slow mail server doesn\'t delay the HTTP response.',
    },
  ],
  quiz: [
    {
      q: 'A plain `@EventListener` throws an exception. The publisher called `publishEvent` inside a `@Transactional` method. What happens by default?',
      options: [
        'The exception is logged and ignored',
        'The exception propagates to the publisher, and the transaction rolls back',
        'The listener is retried three times',
        'The event is queued and delivered later',
      ],
      answer: 1,
      explain: 'Default listeners run synchronously in the publisher\'s thread and transaction, so the exception travels back through `publishEvent`. Only `@Async` listeners (or a multicaster with an error handler) isolate the publisher from listener failures.',
    },
    {
      q: 'What is the default phase of `@TransactionalEventListener`?',
      options: ['`BEFORE_COMMIT`', '`AFTER_COMMIT`', '`AFTER_COMPLETION`', 'It runs immediately, like `@EventListener`'],
      answer: 1,
      explain: '`AFTER_COMMIT` is the default: the listener runs only if the surrounding transaction committed. `AFTER_COMPLETION` runs after commit or rollback.',
    },
    {
      q: 'You call `publishEvent` from a method with no transaction. The listener is a `@TransactionalEventListener`. What happens?',
      options: [
        'It runs immediately',
        'It is not invoked, unless `fallbackExecution = true`',
        'Spring starts a transaction for it',
        'Startup fails',
      ],
      answer: 1,
      explain: 'A transactional listener is bound to a transaction phase; with no transaction there is no phase to wait for, so the event is discarded for that listener. `fallbackExecution = true` makes it run immediately instead.',
    },
    {
      q: 'How does Spring decide which `@EventListener` methods receive an event?',
      options: [
        'By a string event name, like Node\'s `EventEmitter`',
        'By the Java type of the method parameter (and its supertypes)',
        'Every listener receives every event',
        'By the bean name',
      ],
      answer: 1,
      explain: 'Dispatch is by type: a listener for `TaskAssigned` receives `TaskAssigned` events (and subtypes). You can narrow further with the `condition` attribute, a SpEL expression.',
    },
  ],
  sources: [
    { title: 'Observer (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/observer' },
    {
      title: 'Spring Framework reference: Standard and custom events',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html',
    },
    {
      title: 'Spring Framework reference: Transaction-bound events',
      url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html',
    },
    {
      title: 'PropertyChangeSupport (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/java/beans/PropertyChangeSupport.html',
    },
    { title: 'Node.js: Events (EventEmitter)', url: 'https://nodejs.org/api/events.html' },
  ],
  related: ['spring/transactions', 'spring/async-and-scheduling', 'principles/coupling-and-cohesion', 'principles/strategy'],
  glossary: [
    {
      term: 'Observer pattern',
      definition: 'A subject keeps a list of listeners and notifies all of them when something happens, without knowing what they do.',
    },
    {
      term: 'Application event',
      definition: 'An object published through Spring\'s `ApplicationEventPublisher` and delivered to matching `@EventListener` methods.',
    },
    {
      term: 'Transactional event listener',
      definition: 'A Spring listener (`@TransactionalEventListener`) that runs at a phase of the publishing transaction, by default after commit.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'hexagonal-architecture',
  title: 'Hexagonal architecture',
  summary: 'Ports and adapters in a Spring Boot app: a framework-free domain at the centre, inbound and outbound ports, a JPA adapter behind a TaskRepository port, how Spring wires it, what it buys in tests, what it costs, and how it relates to clean architecture.',
  level: 'advanced',
  minutes: 13,
  objectives: [
    'Explain ports and adapters, and how the dependency direction differs from a layered architecture',
    'Define inbound and outbound ports for a TaskFlow use case',
    'Implement a `TaskRepository` port with a Spring Data JPA adapter, and wire the pieces with Spring',
    'Test the domain and use cases with in-memory adapters, without a Spring context',
    'Judge when hexagonal architecture pays off and when it is overkill, and compare it with clean architecture',
  ],
  prerequisites: ['principles/layered-architecture', 'principles/dependency-inversion'],
  sections: [
    {
      id: 'the-idea',
      title: 'Ports and adapters',
      blocks: [
        {
          type: 'p',
          text: 'Alistair Cockburn described **hexagonal architecture**, also called **ports and adapters**, in 2005. The application (domain model plus use cases) sits at the centre and knows nothing about the web, the database or any framework. It talks to the outside world only through **ports**: interfaces that the application itself defines, in its own terms. **Adapters** connect a port to a technology: a REST controller, a JPA repository, an SMTP client.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `          driving side                                  driven side
   (who calls the application)                 (what the application calls)

  REST controller ─▶ [CompleteTask]  ┌──────────────┐  [TaskRepository] ◀─ JPA adapter ─▶ PostgreSQL
  Scheduled job   ─▶   inbound port  │  use cases + │   outbound port
  Test            ─▶                 │    domain    │  [TaskEvents]     ◀─ Kafka / in-memory adapter
                                     └──────────────┘
                 adapters depend on ports; ports belong to the centre`,
          caption: 'The hexagon is only a picture: it has as many sides as you have ports.',
        },
        {
          type: 'list',
          items: [
            '**Inbound (driving) ports** are the use cases the application offers: `CompleteTask`, `AssignTask`. Inbound adapters (controllers, message listeners, CLI commands, tests) call them.',
            '**Outbound (driven) ports** are what the application needs from the world: `TaskRepository`, `TaskEvents`, `Clock`. Outbound adapters implement them with a real technology.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'All dependencies point inward',
          text: 'In a layered app the service depends on the repository layer below it. In a hexagon the domain *defines* `TaskRepository` and the JPA code implements it, so the persistence adapter depends on the domain, never the reverse. That is [dependency inversion](/principles/dependency-inversion/) applied to the whole application.',
        },
      ],
    },
    {
      id: 'domain-and-ports',
      title: 'The domain and its ports',
      blocks: [
        {
          type: 'p',
          text: 'A TaskFlow feature organised as a hexagon. Each adapter gets its own package (many teams write `adapter.in.web` and `adapter.out.persistence`; this lesson uses the shorter `adapter.web`):',
        },
        {
          type: 'code',
          lang: 'text',
          code: `com.taskflow.task
├── domain                       plain Java: no Spring, no JPA
│   ├── Task                     entity with behaviour
│   ├── TaskRepository           outbound port
│   └── TaskEvents               outbound port
├── application
│   ├── CompleteTask             inbound port (use case)
│   └── CompleteTaskService      implements the use case with the outbound ports
└── adapter
    ├── web/TaskController                   inbound adapter
    ├── persistence/TaskJpaEntity            JPA mapping, separate from domain.Task
    ├── persistence/SpringDataTasks          Spring Data interface
    ├── persistence/JpaTaskRepository        outbound adapter: implements TaskRepository
    └── events/SpringTaskEvents              outbound adapter: ApplicationEventPublisher`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.task.domain;

// No framework import in the domain package.
public class Task {
    private final long id;
    private final String title;
    private boolean done;

    public Task(long id, String title, boolean done) {
        this.id = id;
        this.title = title;
        this.done = done;
    }

    public TaskCompleted complete() {
        if (done) {
            throw new IllegalStateException("Task " + id + " is already done");
        }
        done = true;
        return new TaskCompleted(id);
    }

    public long id() { return id; }
    public String title() { return title; }
    public boolean done() { return done; }
}`,
          caption: 'The entity enforces its rule and returns an event describing what happened.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepository.java',
          code: `package com.taskflow.task.domain;

import java.util.Optional;

/** Outbound port: what the domain needs from storage, in domain terms. */
public interface TaskRepository {
    Optional<Task> findById(long id);
    void save(Task task);
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskEvents.java',
          code: `package com.taskflow.task.domain;

/** Outbound port for telling the rest of the system what happened. */
public interface TaskEvents {
    void publish(TaskCompleted event);
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCompleted.java',
          code: `package com.taskflow.task.domain;

public record TaskCompleted(long taskId) {}`,
        },
        {
          type: 'p',
          text: 'The port is shaped by what the use cases need (`findById`, `save`), not by what JPA offers. It does not extend `JpaRepository`: that would drag `Pageable`, `flush` and Spring Data into the domain. The inbound port and its implementation sit in the application package:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CompleteTaskService.java',
          code: `package com.taskflow.task.application;

import com.taskflow.task.domain.TaskEvents;
import com.taskflow.task.domain.TaskRepository;
import org.springframework.transaction.annotation.Transactional;

class TaskNotFoundException extends RuntimeException {
    TaskNotFoundException(long id) { super("Task " + id + " not found"); }
}

public class CompleteTaskService implements CompleteTask {
    private final TaskRepository tasks;
    private final TaskEvents events;

    public CompleteTaskService(TaskRepository tasks, TaskEvents events) {
        this.tasks = tasks;
        this.events = events;
    }

    @Override
    @Transactional
    public void complete(long taskId) {
        var task = tasks.findById(taskId).orElseThrow(() -> new TaskNotFoundException(taskId));
        var event = task.complete();
        tasks.save(task);
        events.publish(event);
    }
}`,
          highlight: [11, 21, 23, 24, 25, 26],
          caption: 'The use case knows only ports. `@Transactional` is the one Spring annotation many teams accept here: the transaction boundary is an application concern.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CompleteTask.java',
          code: `package com.taskflow.task.application;

/** Inbound port: the use case, as the outside world sees it. */
public interface CompleteTask {
    void complete(long taskId);
}`,
        },
      ],
    },
    {
      id: 'adapters',
      title: 'Adapters: JPA and the web',
      blocks: [
        {
          type: 'p',
          text: 'The persistence adapter owns everything JPA: the mapped entity, the Spring Data interface and the mapping to and from the domain object. It is the only code that changes if you move from JPA to jOOQ or to another database.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'JpaTaskRepository.java',
          code: `package com.taskflow.task.adapter.persistence;

import com.taskflow.task.domain.Task;
import com.taskflow.task.domain.TaskRepository;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Entity
@Table(name = "task")
class TaskJpaEntity {
    @Id Long id;
    String title;
    boolean done;

    protected TaskJpaEntity() {}

    TaskJpaEntity(Long id, String title, boolean done) {
        this.id = id;
        this.title = title;
        this.done = done;
    }
}

interface SpringDataTasks extends JpaRepository<TaskJpaEntity, Long> {}

@Repository
public class JpaTaskRepository implements TaskRepository {
    private final SpringDataTasks jpa;

    JpaTaskRepository(SpringDataTasks jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<Task> findById(long id) {
        return jpa.findById(id).map(e -> new Task(e.id, e.title, e.done));
    }

    @Override
    public void save(Task task) {
        jpa.save(new TaskJpaEntity(task.id(), task.title(), task.done()));
    }
}`,
          highlight: [30, 31, 39, 40, 41, 44, 45, 46],
          caption: 'The price of purity: two classes for one table, and mapping in both directions. `@Repository` also translates JPA exceptions into Spring\'s `DataAccessException`s.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.taskflow.task.adapter.web;

import com.taskflow.task.application.CompleteTask;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TaskController {
    private final CompleteTask completeTask; // the inbound port, not the service class

    TaskController(CompleteTask completeTask) {
        this.completeTask = completeTask;
    }

    @PostMapping("/api/tasks/{id}/completion")
    ResponseEntity<Void> complete(@PathVariable long id) {
        completeTask.complete(id);
        return ResponseEntity.noContent().build();
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SpringTaskEvents.java',
          code: `package com.taskflow.task.adapter.events;

import com.taskflow.task.domain.TaskCompleted;
import com.taskflow.task.domain.TaskEvents;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

@Component
public class SpringTaskEvents implements TaskEvents {
    private final ApplicationEventPublisher publisher;

    SpringTaskEvents(ApplicationEventPublisher publisher) {
        this.publisher = publisher;
    }

    @Override
    public void publish(TaskCompleted event) {
        publisher.publishEvent(event); // later: a Kafka adapter, same port
    }
}`,
        },
      ],
    },
    {
      id: 'wiring',
      title: 'How Spring wires the hexagon',
      blocks: [
        {
          type: 'p',
          text: 'Spring is the natural composition root for this design. Adapters are components found by scanning, and each one is the only bean of its port type, so injection by type connects them. The use case class has no stereotype annotation, so a small configuration class creates it from the ports:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskModuleConfig.java',
          code: `package com.taskflow.task;

import com.taskflow.task.application.CompleteTask;
import com.taskflow.task.application.CompleteTaskService;
import com.taskflow.task.domain.TaskEvents;
import com.taskflow.task.domain.TaskRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class TaskModuleConfig {

    @Bean
    CompleteTask completeTask(TaskRepository tasks, TaskEvents events) {
        return new CompleteTaskService(tasks, events); // Spring finds the JPA and events adapters
    }
}`,
          caption: '`@Transactional` on `CompleteTaskService` still works: the bean returned here is proxied like any other.',
        },
        {
          type: 'p',
          text: 'Many teams skip this class and put `@Service` on `CompleteTaskService`. That is a reasonable compromise: one annotation in the application layer, none in the domain. What matters is that the **domain package** has no Spring or JPA imports. Tools like ArchUnit or Spring Modulith can enforce that rule in a test.',
        },
      ],
    },
    {
      id: 'testing',
      title: 'What it buys you in tests',
      blocks: [
        {
          type: 'p',
          text: 'Because the use case depends only on interfaces you own, you can test it with tiny in-memory adapters: no Spring context, no database, no mocks to configure. These tests run in milliseconds and read like specifications.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'HexagonDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

public class HexagonDemo {
    // domain + ports
    static class Task {
        final long id; boolean done;
        Task(long id, boolean done) { this.id = id; this.done = done; }
        TaskCompleted complete() {
            if (done) throw new IllegalStateException("Task " + id + " is already done");
            done = true;
            return new TaskCompleted(id);
        }
    }
    record TaskCompleted(long taskId) {}
    interface TaskRepository { Optional<Task> findById(long id); void save(Task t); }
    interface TaskEvents { void publish(TaskCompleted e); }

    // use case
    record CompleteTaskService(TaskRepository tasks, TaskEvents events) {
        void complete(long id) {
            var task = tasks.findById(id).orElseThrow();
            var event = task.complete();
            tasks.save(task);
            events.publish(event);
        }
    }

    // in-memory adapters for tests
    static class InMemoryTasks implements TaskRepository {
        final Map<Long, Task> rows = new TreeMap<>();
        public Optional<Task> findById(long id) { return Optional.ofNullable(rows.get(id)); }
        public void save(Task t) { rows.put(t.id, t); }
    }
    static class RecordingEvents implements TaskEvents {
        final List<TaskCompleted> published = new ArrayList<>();
        public void publish(TaskCompleted e) { published.add(e); }
    }

    public static void main(String[] args) {
        var tasks = new InMemoryTasks();
        tasks.save(new Task(7, false));
        var events = new RecordingEvents();
        var useCase = new CompleteTaskService(tasks, events);

        useCase.complete(7);
        System.out.println("done=" + tasks.rows.get(7L).done + " events=" + events.published);

        try {
            useCase.complete(7);
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          output: `done=true events=[TaskCompleted[taskId=7]]
Task 7 is already done`,
          caption: 'The whole hexagon in one file, with test adapters. In the real project these are JUnit tests, and the JPA adapter gets its own `@DataJpaTest`.',
        },
        {
          type: 'p',
          text: 'The adapters are tested separately, each against its technology: the JPA adapter with `@DataJpaTest` and Testcontainers, the controller with `@WebMvcTest` and a mocked `CompleteTask`. See [Data layer tests](/spring/data-layer-tests/) and [Web layer tests](/spring/web-layer-tests/).',
        },
      ],
    },
    {
      id: 'cost',
      title: 'The cost, and clean architecture',
      blocks: [
        {
          type: 'p',
          text: 'Hexagonal architecture is not free. You maintain two models (domain `Task` and `TaskJpaEntity`) and the mapping between them, you lose some JPA conveniences in the domain (lazy relations, dirty checking: the adapter must `save` explicitly), and a simple feature spreads over more files. It pays off when the domain logic is rich and long-lived, when several adapters drive the same use cases (REST, messaging, batch), or when you expect to replace infrastructure. For a CRUD service it is overkill; a layered feature package is faster to build and easier to read.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'A pragmatic middle',
          text: 'Many Spring teams keep one model: the domain entity carries JPA annotations, and only the *other* outbound ports (events, external APIs, clock) get adapters. You keep most of the testing benefit and lose the double mapping. Apply the full pattern to the core domain only, not to every feature.',
        },
        {
          type: 'table',
          head: ['', 'Layered', 'Hexagonal (ports and adapters)', 'Clean architecture'],
          rows: [
            ['Author, year', 'Traditional (Fowler\'s presentation / domain / data)', 'Alistair Cockburn, 2005', 'Robert C. Martin, 2012'],
            ['Centre', 'Database at the bottom', 'Application and domain', 'Entities, then use cases'],
            ['Dependency direction', 'Down, towards persistence', 'Inward, towards the domain', 'Inward (the "dependency rule")'],
            ['Persistence is', 'The bottom layer', 'An adapter behind a port', 'A detail in the outer ring'],
            ['Typical Spring shape', '`controller` → `service` → `repository`', '`adapter` → `application` → `domain` ← `adapter`', 'Same as hexagonal, with more named rings'],
          ],
          caption: 'Hexagonal, onion and clean architecture are variations of one idea: keep business rules independent of frameworks and I/O.',
        },
      ],
    },
  ],
  takeaways: [
    'Hexagonal architecture puts the domain and use cases at the centre; they talk to the world only through ports they define.',
    'Inbound ports are use cases called by driving adapters (controllers, listeners); outbound ports are needs implemented by driven adapters (JPA, messaging).',
    'Adapters depend on ports, so all dependencies point inward; the domain package has no Spring or JPA imports.',
    'Spring wires it naturally: adapters are scanned beans injected by port type, and a `@Bean` method (or `@Service`) creates the use case.',
    'It buys fast, context-free tests and replaceable infrastructure at the price of extra models and mapping; skip it for CRUD.',
  ],
  interview: [
    {
      q: 'Explain hexagonal architecture.',
      a: 'It is Alistair Cockburn\'s ports and adapters pattern. The application core, domain model plus use cases, defines interfaces called ports: inbound ports for the use cases it offers and outbound ports for what it needs, like a `TaskRepository`. Adapters connect those ports to technology: a REST controller drives an inbound port, a JPA class implements the repository port. All dependencies point to the core, so the business logic can be tested and evolved without the web layer or the database.',
    },
    {
      q: 'How is it different from a layered architecture?',
      a: 'In a layered architecture the service depends on the persistence layer below it, so the database is at the bottom of the dependency graph. In a hexagonal architecture the domain owns the repository interface and the persistence code implements it, so persistence depends on the domain. Layered code also tends to let JPA entities and Spring types flow everywhere, while hexagonal keeps them in adapters.',
    },
    {
      q: 'How would you implement a repository port with Spring Data JPA?',
      a: 'The domain defines a small `TaskRepository` interface in its own terms. In a persistence adapter package I write a JPA entity class, a Spring Data interface for it, and an `@Repository` class that implements the port by delegating to Spring Data and mapping between the JPA entity and the domain object. Spring injects that adapter wherever the port is required, because it is the only bean of that type. I test it with `@DataJpaTest` and Testcontainers.',
    },
    {
      q: 'When would you not use hexagonal architecture?',
      a: 'For CRUD services or small applications where the domain has few rules, because the extra models, mapping and files cost more than they save. Also when the team is new to it and the deadline is tight. A pragmatic middle is to keep JPA annotations on the domain entities and introduce ports only for external systems, or to apply the full pattern only to the core domain.',
    },
  ],
  quiz: [
    {
      q: 'In a hexagonal TaskFlow, which package declares the `TaskRepository` interface?',
      options: [
        'The persistence adapter, next to the Spring Data interface',
        'The domain (or application) core',
        'The web adapter',
        'A shared `config` package',
      ],
      answer: 1,
      explain: 'Ports belong to the core, which defines what it needs. If the interface lived in the persistence package, the domain would depend on persistence, which is the layered direction.',
    },
    {
      q: 'Which of these is an inbound (driving) adapter?',
      options: [
        'A JPA repository implementation',
        'A REST controller that calls the `CompleteTask` use case',
        'An SMTP email sender',
        'The domain `Task` entity',
      ],
      answer: 1,
      explain: 'Driving adapters call into the application: controllers, message listeners, scheduled jobs, tests. Repositories and email senders are driven adapters that the application calls through outbound ports.',
    },
    {
      q: 'Why should the domain `TaskRepository` port not extend `JpaRepository`?',
      options: [
        'Because Spring can\'t inject interfaces that extend `JpaRepository`',
        'Because it would make the domain depend on Spring Data and expose persistence operations the use cases don\'t need',
        'Because `JpaRepository` is deprecated',
        'Because ports must be abstract classes',
      ],
      answer: 1,
      explain: 'The point of the port is that the core depends on nothing technical. Extending `JpaRepository` imports Spring Data into the domain and widens the contract to dozens of methods.',
    },
    {
      q: 'What is the main cost of a strict hexagonal design with JPA?',
      options: [
        'Slower queries',
        'A separate JPA entity and domain model, with mapping code between them',
        'It can\'t use transactions',
        'Spring can\'t scan adapter packages',
      ],
      answer: 1,
      explain: 'Performance and transactions are unaffected. The real cost is duplication: two classes per aggregate and the mapping in both directions, plus losing dirty checking in the domain.',
    },
  ],
  sources: [
    { title: 'Alistair Cockburn: Hexagonal Architecture', url: 'https://alistair.cockburn.us/hexagonal-architecture/' },
    { title: 'Robert C. Martin: The Clean Architecture', url: 'https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html' },
    { title: 'Spring Framework reference: Dependency Injection', url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html' },
    { title: 'Spring Modulith reference: Verifying Application Module Structure', url: 'https://docs.spring.io/spring-modulith/reference/verification.html' },
  ],
  related: ['principles/layered-architecture', 'principles/dependency-inversion', 'principles/adapter', 'spring/project-structure'],
  glossary: [
    {
      term: 'Port',
      definition: 'An interface owned by the application core: inbound ports expose its use cases, outbound ports describe what it needs from the outside world.',
    },
    {
      term: 'Adapter',
      definition: 'Code that connects a port to a technology, such as a REST controller driving a use case or a JPA class implementing a repository port.',
    },
    {
      term: 'Hexagonal architecture',
      definition: 'Alistair Cockburn\'s ports and adapters pattern, in which the domain sits at the centre and all dependencies point inward.',
    },
  ],
};

export default lesson;

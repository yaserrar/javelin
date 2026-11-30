import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'layered-architecture',
  title: 'Layered architecture',
  summary: 'Controller, service, repository: what each layer owns and must not do, where DTOs stop, why transactions belong to the service layer, the anemic domain model debate, and when the layers become ceremony.',
  level: 'core',
  minutes: 13,
  objectives: [
    'State the responsibilities and the rules of the controller, service and repository layers',
    'Follow one TaskFlow use case through the three layers in Spring',
    'Decide where DTOs are mapped and why entities should not cross the service boundary',
    'Explain why `@Transactional` belongs on service methods',
    'Argue both sides of the anemic domain model debate, and spot layers that add nothing',
  ],
  prerequisites: ['spring/rest-controllers', 'spring/beans-and-scopes'],
  sections: [
    {
      id: 'three-layers',
      title: 'Three layers, one direction',
      blocks: [
        {
          type: 'p',
          text: 'Almost every Spring Boot code base you will join is **layered**: a web layer that speaks HTTP, a service layer that implements use cases, and a persistence layer that talks to the database. NestJS projects have the same shape (controllers, providers, repositories), so the idea is familiar. What interviewers probe is whether you know the *rules* that make it work.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `HTTP ──▶  Controller   (web layer)          @RestController
             │  request DTO → command / parameters
             ▼
          Service      (application layer)  @Service, @Transactional
             │  entities, domain rules
             ▼
          Repository   (persistence layer)  Spring Data interface
             │
             ▼
          PostgreSQL`,
          caption: 'Each layer calls only the layer below it. Nothing below knows about anything above.',
        },
        {
          type: 'table',
          head: ['Layer', 'Owns', 'Must not'],
          rows: [
            ['Controller', 'URLs, HTTP methods, status codes, headers; reading and validating the request; mapping to and from DTOs', 'Contain business rules, call repositories, open transactions'],
            ['Service', 'One method per use case; business rules and orchestration; transaction boundaries; authorisation decisions about data', 'Know about HTTP (`HttpServletRequest`, `ResponseEntity`, status codes)'],
            ['Repository', 'Queries and persistence of one aggregate (a `Task`, a `Project`)', 'Contain business rules, call services'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Dependencies point down, knowledge stays local',
          text: 'The rule that makes layers useful is the direction of dependencies. Because the service does not know about HTTP, the same use case can be called from a controller, a scheduled job or a message listener. Because the controller does not know about SQL, the query can change without touching the API.',
        },
      ],
    },
    {
      id: 'walkthrough',
      title: 'One use case through the layers',
      blocks: [
        {
          type: 'p',
          text: 'The TaskFlow use case "assign a task to a project member" as `PUT /api/tasks/{id}/assignee`. Start at the bottom: an entity and its repository.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.task;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity
public class Task {
    @Id @GeneratedValue
    private Long id;
    private long projectId;
    private String title;
    private Long assigneeId;
    private boolean done;

    protected Task() {} // for JPA

    public Task(long projectId, String title) {
        this.projectId = projectId;
        this.title = title;
    }

    public void assignTo(long userId) {
        if (done) {
            throw new IllegalStateException("Task " + id + " is done and can't be reassigned");
        }
        this.assigneeId = userId;
    }

    public Long id() { return id; }
    public long projectId() { return projectId; }
    public String title() { return title; }
    public Long assigneeId() { return assigneeId; }
}

interface TaskRepository extends JpaRepository<Task, Long> {}`,
          highlight: [24, 25, 26, 27, 28, 29],
          caption: 'The entity guards its own rule: a done task can\'t be reassigned. More on this "rich" style below.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.task;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

record TaskResponse(long id, String title, Long assigneeId) {}

class TaskNotFoundException extends RuntimeException {
    TaskNotFoundException(long id) { super("Task " + id + " not found"); }
}

class NotAProjectMemberException extends RuntimeException {
    NotAProjectMemberException(long userId, long projectId) {
        super("User " + userId + " is not a member of project " + projectId);
    }
}

interface MembershipChecker {
    boolean isMember(long userId, long projectId);
}

@Service
@Transactional(readOnly = true)
class TaskService {
    private final TaskRepository tasks;
    private final MembershipChecker members;

    TaskService(TaskRepository tasks, MembershipChecker members) {
        this.tasks = tasks;
        this.members = members;
    }

    @Transactional
    TaskResponse assign(long taskId, long userId) {
        var task = tasks.findById(taskId).orElseThrow(() -> new TaskNotFoundException(taskId));
        if (!members.isMember(userId, task.projectId())) {
            throw new NotAProjectMemberException(userId, task.projectId());
        }
        task.assignTo(userId);           // no save(): the change is flushed at commit
        return new TaskResponse(task.id(), task.title(), task.assigneeId());
    }
}`,
          highlight: [23, 33, 35, 39, 40],
          caption: 'The use case: load, check, change, map. It throws domain exceptions and knows nothing about HTTP.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.taskflow.task;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

record AssignTaskRequest(@Positive long userId) {}

@RestController
@RequestMapping("/api/tasks")
class TaskController {
    private final TaskService service;

    TaskController(TaskService service) {
        this.service = service;
    }

    @PutMapping("/{id}/assignee")
    TaskResponse assign(@PathVariable long id, @Valid @RequestBody AssignTaskRequest request) {
        return service.assign(id, request.userId());
    }
}`,
          caption: 'Thin: read, validate, delegate, return. The exceptions become 404 and 409 in a `@RestControllerAdvice`; see [Error handling](/spring/error-handling/).',
        },
      ],
    },
    {
      id: 'dto-boundaries',
      title: 'Where DTOs stop',
      blocks: [
        {
          type: 'p',
          text: 'Two boundaries matter. **Request DTOs stop at the controller**: the service receives plain parameters or a command record, so it can be called from places that have no JSON body. **Entities stop at the service**: the service returns response records, built inside the transaction while lazy relations can still load.',
        },
        {
          type: 'table',
          head: ['Option', 'Pros', 'Cons'],
          rows: [
            ['Service returns entities, controller maps', 'Services reusable for internal callers', 'Lazy loading outside the transaction (`LazyInitializationException`, or hidden queries with open-in-view); entities leak into the web layer'],
            ['**Service returns response DTOs**', 'Entities never leave the transaction; the API shape is explicit', 'Several endpoints may need several DTOs from one service'],
            ['Service takes request DTOs', 'Less code', 'The service depends on the web contract; validation annotations mix with domain logic'],
          ],
          caption: 'The bold row is the usual choice in Spring code bases, and the one this course uses.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'open-in-view hides the problem',
          text: 'Spring Boot enables `spring.jpa.open-in-view` by default (and logs a warning about it): the persistence context stays open until the response is written, so a controller that touches a lazy relation silently runs extra queries. Set it to `false` and return DTOs from services; a mistake then fails loudly in tests. See [DTOs and mapping](/spring/dtos-and-mapping/).',
        },
      ],
    },
    {
      id: 'transactions',
      title: 'Transactions belong to the service layer',
      blocks: [
        {
          type: 'p',
          text: 'A use case is a unit of work: assigning a task and writing an activity entry must both happen or neither. Only the service knows where that unit starts and ends, so `@Transactional` goes on service methods. Spring Data repository methods are transactional on their own, but each call gets its own transaction, so two repository calls from a controller are two separate commits.',
        },
        {
          type: 'compare',
          title: 'Moving a task to another project',
          left: {
            label: 'In the controller (avoid)',
            lang: 'java',
            verify: 'spring',
            file: 'MoveController.java',
            code: `package com.taskflow.bad;

import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

interface Projects {
    void decrementTaskCount(long projectId);
    void incrementTaskCount(long projectId);
}

@RestController
class MoveController {
    private final Projects projects;

    MoveController(Projects projects) {
        this.projects = projects;
    }

    @PostMapping("/api/tasks/{id}/move/{from}/{to}")
    void move(@PathVariable long id, @PathVariable long from, @PathVariable long to) {
        projects.decrementTaskCount(from); // commit 1
        projects.incrementTaskCount(to);   // commit 2: if this fails, counts are wrong
    }
}`,
          },
          right: {
            label: 'In the service',
            lang: 'java',
            verify: 'spring',
            file: 'MoveService.java',
            code: `package com.taskflow.good;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

interface Projects {
    void decrementTaskCount(long projectId);
    void incrementTaskCount(long projectId);
}

@Service
public class MoveService {
    private final Projects projects;

    MoveService(Projects projects) {
        this.projects = projects;
    }

    @Transactional // one commit, or one rollback
    public void move(long taskId, long from, long to) {
        projects.decrementTaskCount(from);
        projects.incrementTaskCount(to);
    }
}`,
          },
          note: 'A runtime exception in `incrementTaskCount` rolls back the decrement too. The controller then only calls `moveService.move(...)`.',
        },
        {
          type: 'p',
          text: 'A common convention, used in `TaskService` above: `@Transactional(readOnly = true)` on the class, so every query method runs read-only, and plain `@Transactional` on the methods that write. Remember that transactions work through a proxy: a call from one method of the service to another bypasses it ([Beans, scopes and lifecycle](/spring/beans-and-scopes/#proxies)). Propagation and rollback rules are in [Transactions](/spring/transactions/).',
        },
      ],
    },
    {
      id: 'anemic-or-rich',
      title: 'Anemic or rich domain model',
      blocks: [
        {
          type: 'p',
          text: 'In many layered code bases the entities are bags of getters and setters, and all the logic lives in services: `task.setAssigneeId(userId)` after the service checked that the task is not done. Martin Fowler named this the **anemic domain model** and called it an anti-pattern: the data and the rules that protect it are separated, so any code that can reach a setter can break the rule.',
        },
        {
          type: 'compare',
          title: 'The same rule, two homes',
          left: {
            label: 'Anemic',
            lang: 'java',
            verify: 'spring',
            file: 'AnemicTask.java',
            code: `package com.taskflow.anemic;

public class AnemicTask {
    private boolean done;
    private Long assigneeId;

    public boolean isDone() { return done; }
    public void setDone(boolean done) { this.done = done; }
    public void setAssigneeId(Long id) { this.assigneeId = id; }
}

class AnemicTaskService {
    void assign(AnemicTask task, long userId) {
        if (task.isDone()) {             // every caller must remember this
            throw new IllegalStateException("done");
        }
        task.setAssigneeId(userId);
    }
}`,
          },
          right: {
            label: 'Rich',
            lang: 'java',
            verify: 'spring',
            file: 'RichTask.java',
            code: `package com.taskflow.rich;

public class RichTask {
    private boolean done;
    private Long assigneeId;

    public void assignTo(long userId) {
        if (done) {                      // the rule can't be skipped
            throw new IllegalStateException("done");
        }
        this.assigneeId = userId;
    }

    public void complete() {
        this.done = true;
    }
}`,
          },
          note: 'No setters in the rich version: the only way to change the assignee is the method that checks the rule.',
        },
        {
          type: 'p',
          text: 'The balanced position, and a good interview answer: **entities enforce their own invariants** (rules about their own fields), **services orchestrate** (load, check things that involve other aggregates or external systems, such as project membership, call the entity, save, publish events). Anemic models are acceptable for CRUD-heavy features with no rules; they hurt where business logic is real.',
        },
      ],
    },
    {
      id: 'ceremony',
      title: 'When layers become ceremony',
      blocks: [
        {
          type: 'p',
          text: 'Layers are a means, not a goal. Watch for these signs that they cost more than they give:',
        },
        {
          type: 'list',
          items: [
            '**`TaskService` + `TaskServiceImpl` with one implementation.** Spring does not need interfaces to inject or proxy (CGLIB subclasses the class). Add an interface when there are two implementations or a real boundary, not by reflex. That habit dates from older Spring versions that used JDK interface proxies.',
            '**Pass-through services** whose methods only call `repository.findById`. For simple reads, it is fine for the service to be thin, or for a query service to return projections directly.',
            '**Mapper layers for identical shapes.** A static `TaskResponse.from(task)` is often enough; a mapping framework for three fields is noise.',
            '**A DTO per layer** (request DTO, command, domain object, entity, response DTO) for a CRUD endpoint. Collapse them until a difference appears.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Layers inside features',
          text: 'Layering and packaging are separate choices. The layers above live comfortably inside feature packages (`task/TaskController`, `task/TaskService`, `task/TaskRepository`), as shown in [Project structure](/spring/project-structure/). When the domain becomes complex enough that you want it free of Spring and JPA entirely, the next step is [Hexagonal architecture](/principles/hexagonal-architecture/).',
        },
      ],
    },
  ],
  takeaways: [
    'Controller = HTTP, service = use cases and transactions, repository = persistence; dependencies only point down.',
    'Request DTOs stop at the controller; entities stop at the service, which returns response records built inside the transaction.',
    'Put `@Transactional` on service methods: one use case, one unit of work. Repository calls from a controller are separate commits.',
    'Prefer entities that guard their own invariants, with services that orchestrate; a purely anemic model scatters the rules.',
    'Drop layers that add nothing: single-implementation interfaces, pass-through services, mappers for identical shapes.',
  ],
  interview: [
    {
      q: 'Describe the layered architecture of a typical Spring Boot application.',
      a: 'Three layers with dependencies pointing down. The controller layer handles HTTP: mapping, validation, DTOs and status codes. The service layer implements use cases, holds business rules and orchestration, and defines transaction boundaries. The repository layer, usually Spring Data interfaces, handles persistence. The benefits are separation of concerns and testability: a service can be tested with mocked repositories, and a controller with `@WebMvcTest` and a mocked service.',
    },
    {
      q: 'Where do you put `@Transactional`, and why not on the controller or the repository?',
      a: 'On public service methods, because a service method is a use case and the use case is the unit of work that must commit or roll back as a whole. On the controller it would mix HTTP and persistence concerns and keep transactions open during serialisation. Repository methods are already transactional individually, which is too fine-grained: two calls would be two commits. I often put `@Transactional(readOnly = true)` on the service class and `@Transactional` on write methods.',
    },
    {
      q: 'What is an anemic domain model, and is it always bad?',
      a: 'It is a model where entities only hold data with getters and setters, and all behaviour sits in services. Fowler calls it an anti-pattern because the rules are separated from the data they protect, so they get duplicated or bypassed. I prefer entities that enforce their own invariants through methods like `assignTo` or `complete`, with services orchestrating across aggregates and infrastructure. For simple CRUD with no business rules, an anemic model is pragmatic and fine.',
    },
    {
      q: 'Do you create an interface for every service?',
      a: 'No. Spring can inject and proxy concrete classes, since Boot uses CGLIB class-based proxies by default, and Mockito can mock classes, so an interface with a single `Impl` adds a file without adding flexibility. I introduce an interface when there are several implementations, or when it marks a real boundary, such as a port in a hexagonal design or a client for an external system.',
    },
  ],
  quiz: [
    {
      q: 'Which responsibility belongs in the controller?',
      options: [
        'Checking that the assignee is a member of the project',
        'Choosing the HTTP status code and mapping the request body to parameters',
        'Starting the transaction',
        'Writing the JPQL query',
      ],
      answer: 1,
      explain: 'Membership is a business rule (service), the transaction is the use case boundary (service), and queries belong to the repository. The controller translates between HTTP and the service.',
    },
    {
      q: 'A controller calls `projectRepository.save(p)` and then `taskRepository.save(t)`. The second call throws. What is in the database?',
      options: [
        'Nothing: both are rolled back',
        'The project change is committed, the task change is not',
        'Both changes are committed',
        'It depends on `open-in-view`',
      ],
      answer: 1,
      explain: 'Each Spring Data repository method runs in its own transaction when no outer transaction exists, so the first save commits on its own. A `@Transactional` service method around both calls makes them one unit. Open-in-view keeps the persistence context open, not a transaction.',
    },
    {
      q: 'Why do services usually return response DTOs rather than entities?',
      options: [
        'Entities can\'t be serialised to JSON',
        'So entities, and their lazy relations, never leave the transaction and the API shape stays explicit',
        'Spring requires it',
        'DTOs are faster than entities',
      ],
      answer: 1,
      explain: 'Entities can be serialised, which is exactly the problem: lazy relations load outside the transaction (or fail) and internal fields leak into the API. Building records inside the service method avoids both.',
    },
    {
      q: 'Which is a sign of the anemic domain model?',
      options: [
        'Entities with methods like `assignTo(userId)` that check rules',
        'Entities with only getters and setters, and every rule checked in services',
        'Services that call several repositories',
        'Using records for DTOs',
      ],
      answer: 1,
      explain: 'Anemic means the entity has data but no behaviour. Services calling several repositories is normal orchestration, not anemia.',
    },
  ],
  sources: [
    { title: 'Martin Fowler: Presentation Domain Data Layering', url: 'https://martinfowler.com/bliki/PresentationDomainDataLayering.html' },
    { title: 'Martin Fowler: Anemic Domain Model', url: 'https://martinfowler.com/bliki/AnemicDomainModel.html' },
    { title: 'Spring Framework reference: Using @Transactional', url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html' },
    { title: 'Spring Boot reference: Structuring Your Code', url: 'https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html' },
  ],
  related: ['principles/hexagonal-architecture', 'principles/single-responsibility', 'spring/transactions', 'spring/dtos-and-mapping'],
  glossary: [
    {
      term: 'Layered architecture',
      definition: 'An organisation of code into presentation, application (service) and persistence layers in which each layer depends only on the layer below.',
    },
    {
      term: 'Anemic domain model',
      definition: 'A domain model whose objects hold data but no behaviour, leaving all business rules in service classes.',
    },
    {
      term: 'Unit of work',
      definition: 'A set of changes that must succeed or fail together; in Spring, a `@Transactional` service method.',
    },
  ],
};

export default lesson;

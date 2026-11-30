import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'services-and-dtos',
  title: '4 · Services and DTOs',
  summary: 'Write TaskFlow\'s use cases as transactional services that take request records and return response records, enforce the business rules (a done task can\'t be reassigned, a due date can\'t be in the past), throw domain exceptions, and read the time from an injected Clock.',
  level: 'intermediate',
  minutes: 20,
  objectives: [
    'Decide what belongs in a service, an entity and a DTO, and why services return records instead of entities',
    'Inject a `Clock` bean so every timestamp and "today" is testable',
    'Model broken rules as a small sealed hierarchy of unchecked domain exceptions, free of HTTP',
    'Place `@Transactional` correctly: read-only by default, read-write on commands, no `save()` for updates',
    'Unit-test an entity rule without Spring',
  ],
  prerequisites: ['build/repositories', 'spring/transactions', 'spring/dtos-and-mapping'],
  sections: [
    {
      id: 'shape',
      title: 'Who does what',
      blocks: [
        {
          type: 'p',
          text: 'Before writing code, fix the responsibilities. The rule of thumb: the **controller** speaks HTTP, the **service** runs one use case in one transaction, the **entity** protects its own consistency, the **repository** talks to the database. Records carry data across the boundary.',
        },
        {
          type: 'table',
          head: ['Layer', 'TaskFlow example', 'Knows about HTTP?', 'Knows about SQL?'],
          rows: [
            ['Controller (step 5)', '`PATCH /api/tasks/7/status` → `taskService.changeStatus(7, DONE)`', 'yes', 'no'],
            ['Service', 'load task 7, change its status, map it to a `TaskResponse`', 'no', 'no (uses repositories)'],
            ['Entity', '`task.changeStatus(DONE, now)` sets `completedAt`; `assignTo` refuses if done', 'no', 'no'],
            ['Repository', '`findById`, `findAllByProjectIdWithAssignee`', 'no', 'yes (JPQL)'],
          ],
        },
        {
          type: 'compare',
          title: 'The same service shape',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class TaskService {
  constructor(private readonly prisma: PrismaService) {}

  async changeStatus(id: number, status: TaskStatus) {
    const task = await this.prisma.task.update({
      where: { id },
      data: { status },
    });
    return toTaskResponse(task);
  }
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `@Service
@Transactional(readOnly = true)
public class TaskService {
    // constructor injection of TaskRepository, Clock, ...

    @Transactional
    public TaskResponse changeStatus(Long id, TaskStatus status) {
        var task = find(id);
        task.changeStatus(status, clock.instant());
        return TaskResponse.from(task);
    }
}`,
          },
          note: 'Same idea, two differences. The method is synchronous (one thread per request, no `await`). And there is no `update` call: inside a transaction, Hibernate notices that the loaded entity changed and writes the `UPDATE` at commit (**dirty checking**).',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Services return DTOs, not entities',
          text: 'With `open-in-view: false`, the persistence context closes when the service method returns. An entity returned to the controller still has lazy proxies inside; Jackson touches them and you get a `LazyInitializationException`, or worse, a serialised graph you never meant to publish. Mapping to a record **inside** the transaction reads exactly what the response needs and nothing else. See [DTOs and mapping](/spring/dtos-and-mapping/#why-dtos).',
        },
      ],
    },
    {
      id: 'clock',
      title: 'A Clock bean',
      blocks: [
        {
          type: 'p',
          text: 'Two rules depend on time: timestamps (`createdAt`, `completedAt`) and "a due date can\'t be in the past". If services call `Instant.now()`, no test can assert them exactly. Inject a `java.time.Clock` instead: production gets the system clock, tests get `Clock.fixed(...)`. Create the `common` package for things that are not a feature.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ClockConfig.java',
          code: `package dev.taskflow.common;

import java.time.Clock;
import java.time.ZoneOffset;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class ClockConfig {

    @Bean
    Clock clock() {
        // UTC, truncated to milliseconds: what we return is exactly what PostgreSQL stores
        return Clock.tickMillis(ZoneOffset.UTC);
    }
}`,
          caption: '`common/ClockConfig.java`. Package-private: nothing calls it, Spring finds it by scanning.',
        },
        {
          type: 'p',
          text: 'Why `tickMillis` and not `Clock.systemUTC()`? PostgreSQL stores `timestamptz` with microseconds, while a Linux JVM\'s clock has nanoseconds. With the plain system clock, the `createdAt` in a `POST` response could be `…46.636123789Z` and the same task read back later `…46.636124Z`: a flaky test waiting to happen. Milliseconds also look like the `Date.toISOString()` values a TypeScript client expects. And UTC means "today" for due dates is the UTC date, the same on every server.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'What a missing bean looks like',
          text: 'Forget `ClockConfig` and the app refuses to start with a clear report: "Parameter 1 of constructor in dev.taskflow.project.ProjectService required a bean of type \'java.time.Clock\' that could not be found." That is constructor injection paying off: wiring errors appear at startup, not at the first request.',
        },
      ],
    },
    {
      id: 'exceptions',
      title: 'Domain exceptions',
      blocks: [
        {
          type: 'p',
          text: 'When a rule is broken, the service throws. TaskFlow needs three kinds of failure, and each will become one HTTP status in step 6: the thing doesn\'t exist (404), the request clashes with the current state (409), the request is well-formed but a business rule rejects it (422). A **sealed** base class lists them, so step 6 can map them with an exhaustive `switch`. See [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DomainException.java',
          code: `package dev.taskflow.common;

/** A broken business rule. Each subtype becomes one HTTP status in step 6. */
public abstract sealed class DomainException extends RuntimeException
        permits NotFoundException, ConflictException, BusinessRuleException {

    private final String code;

    protected DomainException(String code, String message) {
        super(message);
        this.code = code;
    }

    /** Stable, machine-readable name of the rule, e.g. {@code task-done}. */
    public String code() {
        return code;
    }
}`,
          caption: '`common/DomainException.java`. The `code` (`task-done`, `due-date-in-past`) is for machines; the message is for humans.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'NotFoundException.java',
          code: `package dev.taskflow.common;

/** The thing you asked for does not exist. */
public final class NotFoundException extends DomainException {

    public NotFoundException(String resource, Object id) {
        super("not-found", resource + " " + id + " not found");
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ConflictException.java',
          code: `package dev.taskflow.common;

/** The request is valid, but clashes with the current state (a duplicate, a closed task). */
public final class ConflictException extends DomainException {

    public ConflictException(String code, String message) {
        super(code, message);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'BusinessRuleException.java',
          code: `package dev.taskflow.common;

/** The request is well-formed, but a business rule rejects its content. */
public final class BusinessRuleException extends DomainException {

    public BusinessRuleException(String code, String message) {
        super(code, message);
    }
}`,
          caption: 'Each subclass is `final`, as a sealed hierarchy requires (or `sealed`/`non-sealed`). All four live in one package, which the unnamed module requires.',
        },
        {
          type: 'list',
          items: [
            '**Unchecked** (`RuntimeException`): callers can\'t do anything useful with a "task is done" error except let it reach the HTTP layer, and `@Transactional` rolls back on unchecked exceptions by default (not on checked ones). See [rollback rules](/spring/transactions/#rollback-rules).',
            '**No `@ResponseStatus`, no `HttpStatus`**: the service layer doesn\'t know it is behind HTTP. A scheduled job or a message listener can call the same service. The mapping to status codes is one class in step 6.',
            '**A few types with codes**, rather than one class per rule: enough structure for the HTTP mapping, without twenty exception classes.',
          ],
        },
      ],
    },
    {
      id: 'records',
      title: 'Request and response records',
      blocks: [
        {
          type: 'p',
          text: 'Each feature gets its records next to its service. Responses have a static `from(entity)` factory: mapping by hand is a few lines, explicit, and checked by the compiler (MapStruct exists if mapping ever becomes a chore). Requests are plain records for now; step 5 adds the validation annotations.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserResponse.java',
          code: `package dev.taskflow.user;

import java.time.Instant;

public record UserResponse(Long id, String email, String displayName, Instant createdAt) {

    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getEmail(), user.getDisplayName(), user.getCreatedAt());
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateUserRequest.java',
          code: `package dev.taskflow.user;

public record CreateUserRequest(String email, String displayName) {
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectResponse.java',
          code: `package dev.taskflow.project;

import java.time.Instant;

public record ProjectResponse(Long id, String code, String name, String description,
                              Instant createdAt, Instant updatedAt) {

    public static ProjectResponse from(Project project) {
        return new ProjectResponse(project.getId(), project.getCode(), project.getName(),
                project.getDescription(), project.getCreatedAt(), project.getUpdatedAt());
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateProjectRequest.java',
          code: `package dev.taskflow.project;

public record CreateProjectRequest(String code, String name, String description) {
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UpdateProjectRequest.java',
          code: `package dev.taskflow.project;

public record UpdateProjectRequest(String name, String description) {
}`,
          caption: 'No `code` here: a project code never changes. The request type itself documents what a client may update.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskResponse.java',
          code: `package dev.taskflow.task;

import java.time.Instant;
import java.time.LocalDate;

public record TaskResponse(
        Long id,
        Long projectId,
        String title,
        String description,
        TaskStatus status,
        TaskPriority priority,
        LocalDate dueDate,
        Assignee assignee,
        Instant createdAt,
        Instant updatedAt,
        Instant completedAt) {

    public record Assignee(Long id, String displayName) {
    }

    public static TaskResponse from(Task task) {
        var user = task.getAssignee();
        var assignee = user == null ? null : new Assignee(user.getId(), user.getDisplayName());
        return new TaskResponse(task.getId(), task.getProject().getId(), task.getTitle(),
                task.getDescription(), task.getStatus(), task.getPriority(), task.getDueDate(),
                assignee, task.getCreatedAt(), task.getUpdatedAt(), task.getCompletedAt());
    }
}`,
          highlight: [19, 24, 25],
          caption: '`task/TaskResponse.java`. The nested `Assignee` record gives the client a name to display without a second call. `task.getProject().getId()` reads the id from the lazy proxy without a query.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateTaskRequest.java',
          code: `package dev.taskflow.task;

import java.time.LocalDate;

public record CreateTaskRequest(String title, String description, TaskPriority priority,
                                LocalDate dueDate, Long assigneeId) {
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UpdateTaskRequest.java',
          code: `package dev.taskflow.task;

import java.time.LocalDate;

public record UpdateTaskRequest(String title, String description, TaskPriority priority,
                                LocalDate dueDate) {
}`,
          caption: 'Status and assignee are not here: they change through their own operations, which carry their own rules.',
        },
      ],
    },
    {
      id: 'user-and-project-services',
      title: 'UserService and ProjectService',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserService.java',
          code: `package dev.taskflow.user;

import java.time.Clock;
import java.util.List;
import java.util.Locale;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.taskflow.common.ConflictException;
import dev.taskflow.common.NotFoundException;

@Service
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository users;
    private final Clock clock;

    public UserService(UserRepository users, Clock clock) {
        this.users = users;
        this.clock = clock;
    }

    @Transactional
    public UserResponse create(CreateUserRequest request) {
        var email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw new ConflictException("email-taken", "Email " + email + " is already registered");
        }
        var user = users.save(new User(email, request.displayName().trim(), clock.instant()));
        return UserResponse.from(user);
    }

    public List<UserResponse> list() {
        return users.findAllByOrderByDisplayNameAsc().stream().map(UserResponse::from).toList();
    }

    public UserResponse get(Long id) {
        return users.findById(id)
                .map(UserResponse::from)
                .orElseThrow(() -> new NotFoundException("User", id));
    }
}`,
          highlight: [14, 25, 27, 28, 29],
          caption: '`user/UserService.java`. The email is normalised before the check, so `Amal@TaskFlow.dev` and `amal@taskflow.dev` are the same user.',
        },
        {
          type: 'list',
          items: [
            '**`@Transactional(readOnly = true)` on the class**, `@Transactional` on each write method. Reads are the default and cost less: Hibernate skips dirty checking and never flushes, and PostgreSQL runs the transaction as `READ ONLY`. A write method that inherits the read-only default can\'t silently commit half its work.',
            '**`public` methods only.** `@Transactional` works through a proxy around the bean, so it applies to calls coming from outside: a `private` method, or a call from one method of the service to another, is not intercepted (the self-invocation trap). See [proxies and self-invocation](/spring/transactions/#proxies-and-self-invocation).',
            '**The duplicate check is a courtesy.** Two simultaneous requests can both pass `existsByEmail`; the `uq_users_email` constraint stops the second one with a `DataIntegrityViolationException`, which step 6 also maps to 409.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The forgotten @Transactional',
          text: 'Remove `@Transactional` from `ProjectService.create` and the request fails with `ERROR: cannot execute INSERT in a read-only transaction`: loud, good. Remove it from `update` and it is worse: the response shows the new name, but nothing is written, because a read-only transaction never flushes dirty entities. Both behaviours were checked against PostgreSQL. A test that reads the row back (step 7) catches the second one.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectService.java',
          code: `package dev.taskflow.project;

import java.time.Clock;
import java.util.List;
import java.util.Locale;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.taskflow.common.ConflictException;
import dev.taskflow.common.NotFoundException;

@Service
@Transactional(readOnly = true)
public class ProjectService {

    private final ProjectRepository projects;
    private final Clock clock;

    public ProjectService(ProjectRepository projects, Clock clock) {
        this.projects = projects;
        this.clock = clock;
    }

    @Transactional
    public ProjectResponse create(CreateProjectRequest request) {
        var code = request.code().trim().toUpperCase(Locale.ROOT);
        if (projects.existsByCode(code)) {
            throw new ConflictException("project-code-taken", "Project code " + code + " is already used");
        }
        var project = new Project(code, request.name().trim(), request.description(), clock.instant());
        return ProjectResponse.from(projects.save(project));
    }

    public List<ProjectSummary> list() {
        return projects.findSummaries();
    }

    public ProjectResponse get(Long id) {
        return ProjectResponse.from(find(id));
    }

    @Transactional
    public ProjectResponse update(Long id, UpdateProjectRequest request) {
        var project = find(id);
        project.update(request.name().trim(), request.description(), clock.instant());
        return ProjectResponse.from(project); // no save(): the change is flushed at commit
    }

    @Transactional
    public void delete(Long id) {
        projects.delete(find(id)); // the database deletes its tasks (on delete cascade)
    }

    private Project find(Long id) {
        return projects.findById(id).orElseThrow(() -> new NotFoundException("Project", id));
    }
}`,
          highlight: [43, 44, 45, 46, 47],
          caption: '`project/ProjectService.java`. `update` never calls `save`: the project is managed, so the changed fields are flushed at commit.',
        },
      ],
    },
    {
      id: 'task-service',
      title: 'The task rules and TaskService',
      blocks: [
        {
          type: 'p',
          text: 'Where does each rule go? A rule that only needs the entity\'s own state belongs **in the entity**: then no caller, today or in a year, can break it. A rule that needs something from outside (the clock, another aggregate, a repository) belongs **in the service**.',
        },
        {
          type: 'table',
          head: ['Rule', 'Lives in', 'Because'],
          rows: [
            ['A done task can\'t be reassigned or unassigned', '`Task.assignTo` / `Task.unassign`', 'it only depends on the task\'s status'],
            ['`completedAt` follows the status', '`Task.changeStatus`', 'two fields of one entity that must agree'],
            ['A new due date can\'t be in the past', '`TaskService`', 'it needs the clock'],
            ['The project and the assignee must exist', '`TaskService`', 'it needs repositories'],
            ['Title not blank, at most 200 characters', 'request record (step 5)', 'pure input shape, checked before any use case runs'],
          ],
        },
        {
          type: 'p',
          text: 'So `Task` changes: `assignTo` and `unassign` now refuse a done task. Replace the file with this version:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package dev.taskflow.task;

import java.time.Instant;
import java.time.LocalDate;

import dev.taskflow.common.ConflictException;
import dev.taskflow.project.Project;
import dev.taskflow.user.User;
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

@Entity
@Table(name = "tasks")
public class Task {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false, updatable = false)
    private Project project;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 2000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TaskStatus status;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TaskPriority priority;

    private LocalDate dueDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignee_id")
    private User assignee;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    private Instant completedAt;

    @Version
    private long version;

    protected Task() {
        // for JPA
    }

    public Task(Project project, String title, String description, TaskPriority priority,
                LocalDate dueDate, Instant now) {
        this.project = project;
        this.title = title;
        this.description = description;
        this.priority = priority;
        this.dueDate = dueDate;
        this.status = TaskStatus.TODO;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void updateDetails(String title, String description, TaskPriority priority,
                              LocalDate dueDate, Instant now) {
        this.title = title;
        this.description = description;
        this.priority = priority;
        this.dueDate = dueDate;
        this.updatedAt = now;
    }

    public void changeStatus(TaskStatus newStatus, Instant now) {
        if (newStatus == status) {
            return;
        }
        this.status = newStatus;
        this.completedAt = newStatus == TaskStatus.DONE ? now : null;
        this.updatedAt = now;
    }

    public void assignTo(User user, Instant now) {
        requireOpen();
        this.assignee = user;
        this.updatedAt = now;
    }

    public void unassign(Instant now) {
        requireOpen();
        this.assignee = null;
        this.updatedAt = now;
    }

    private void requireOpen() {
        if (status == TaskStatus.DONE) {
            throw new ConflictException("task-done",
                    "Task " + id + " is done; reopen it before changing the assignee");
        }
    }

    public Long getId() {
        return id;
    }

    public Project getProject() {
        return project;
    }

    public String getTitle() {
        return title;
    }

    public String getDescription() {
        return description;
    }

    public TaskStatus getStatus() {
        return status;
    }

    public TaskPriority getPriority() {
        return priority;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public User getAssignee() {
        return assignee;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public long getVersion() {
        return version;
    }
}`,
          highlight: [6, 100, 106, 111, 112, 113, 114, 115, 116],
          caption: '`task/Task.java`, step 4 version. `requireOpen` is a guard clause: check, throw, and the happy path stays flat.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package dev.taskflow.task;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.taskflow.common.BusinessRuleException;
import dev.taskflow.common.NotFoundException;
import dev.taskflow.project.ProjectRepository;
import dev.taskflow.user.User;
import dev.taskflow.user.UserRepository;

@Service
@Transactional(readOnly = true)
public class TaskService {

    private final TaskRepository tasks;
    private final ProjectRepository projects;
    private final UserRepository users;
    private final Clock clock;

    public TaskService(TaskRepository tasks, ProjectRepository projects, UserRepository users, Clock clock) {
        this.tasks = tasks;
        this.projects = projects;
        this.users = users;
        this.clock = clock;
    }

    @Transactional
    public TaskResponse create(Long projectId, CreateTaskRequest request) {
        var project = projects.findById(projectId)
                .orElseThrow(() -> new NotFoundException("Project", projectId));
        requireNotInPast(request.dueDate());
        var now = clock.instant();
        var priority = request.priority() != null ? request.priority() : TaskPriority.MEDIUM;
        var task = new Task(project, request.title().trim(), request.description(), priority,
                request.dueDate(), now);
        if (request.assigneeId() != null) {
            task.assignTo(findUser(request.assigneeId()), now);
        }
        return TaskResponse.from(tasks.save(task));
    }

    public List<TaskResponse> listByProject(Long projectId) {
        if (!projects.existsById(projectId)) {
            throw new NotFoundException("Project", projectId);
        }
        return tasks.findAllByProjectIdWithAssignee(projectId).stream().map(TaskResponse::from).toList();
    }

    public TaskResponse get(Long id) {
        return TaskResponse.from(find(id));
    }

    @Transactional
    public TaskResponse update(Long id, UpdateTaskRequest request) {
        var task = find(id);
        if (!Objects.equals(request.dueDate(), task.getDueDate())) {
            requireNotInPast(request.dueDate()); // an old due date may stay; a new one can't be past
        }
        task.updateDetails(request.title().trim(), request.description(), request.priority(),
                request.dueDate(), clock.instant());
        return TaskResponse.from(task);
    }

    @Transactional
    public TaskResponse changeStatus(Long id, TaskStatus status) {
        var task = find(id);
        task.changeStatus(status, clock.instant());
        return TaskResponse.from(task);
    }

    @Transactional
    public TaskResponse assign(Long id, Long userId) {
        var task = find(id);
        task.assignTo(findUser(userId), clock.instant());
        return TaskResponse.from(task);
    }

    @Transactional
    public TaskResponse unassign(Long id) {
        var task = find(id);
        task.unassign(clock.instant());
        return TaskResponse.from(task);
    }

    @Transactional
    public void delete(Long id) {
        tasks.delete(find(id));
    }

    private Task find(Long id) {
        return tasks.findById(id).orElseThrow(() -> new NotFoundException("Task", id));
    }

    private User findUser(Long id) {
        return users.findById(id).orElseThrow(() -> new NotFoundException("User", id));
    }

    private void requireNotInPast(LocalDate dueDate) {
        if (dueDate != null && dueDate.isBefore(LocalDate.now(clock))) {
            throw new BusinessRuleException("due-date-in-past", "Due date " + dueDate + " is in the past");
        }
    }
}`,
          highlight: [35, 36, 37, 39, 43, 62, 63, 104, 105, 106],
          caption: '`task/TaskService.java`. Every write method loads, calls one entity method with `clock.instant()`, and maps the result.',
        },
        {
          type: 'list',
          items: [
            '**`create`** loads the project with `findById` (a missing project must be a 404, not a foreign key error), checks the due date, defaults the priority to `MEDIUM`, and assigns through `assignTo` so the same rules apply as for a later assignment.',
            '**`update`** checks the due date only if it changed. A task created in November with a due date of 1 December must still be editable on 2 December; only *setting* a past date is refused.',
            '**`listByProject`** checks that the project exists first, so an unknown project is a 404 rather than an empty list, then uses the fetch join from step 3. **`get`** uses plain `findById`: for one task, loading the assignee with a second small query is fine. N+1 only hurts in lists.',
            '**`TaskService` injects `ProjectRepository` and `UserRepository`** from the other features. It is the simplest thing that works; the stricter alternative is to call a method of `ProjectService` that returns the entity, so each feature owns access to its tables. Pick one convention per codebase.',
          ],
        },
      ],
    },
    {
      id: 'check',
      title: 'Check it works',
      blocks: [
        {
          type: 'p',
          text: 'The rule in `Task` is plain Java, so test it as plain Java: no Spring context, no database, milliseconds to run. Create `src/test/java/dev/taskflow/task/TaskTest.java`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskTest.java',
          code: `package dev.taskflow.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;

import org.junit.jupiter.api.Test;

import dev.taskflow.common.ConflictException;
import dev.taskflow.project.Project;
import dev.taskflow.user.User;

class TaskTest {

    private static final Instant NOW = Instant.parse("2026-11-28T09:00:00Z");

    private final Project project = new Project("WEB", "Website", null, NOW);
    private final User sara = new User("sara@taskflow.dev", "Sara", NOW);

    @Test
    void completingATaskRecordsWhenItWasDone() {
        var task = new Task(project, "Publish the pricing page", null, TaskPriority.HIGH, null, NOW);
        var later = NOW.plusSeconds(3600);

        task.changeStatus(TaskStatus.DONE, later);

        assertThat(task.getStatus()).isEqualTo(TaskStatus.DONE);
        assertThat(task.getCompletedAt()).isEqualTo(later);
    }

    @Test
    void aDoneTaskCannotBeReassigned() {
        var task = new Task(project, "Publish the pricing page", null, TaskPriority.HIGH, null, NOW);
        task.changeStatus(TaskStatus.DONE, NOW);

        assertThatThrownBy(() -> task.assignTo(sara, NOW))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("is done");
    }
}`,
          caption: 'A fixed `NOW` instead of the clock: the entity takes the time as a parameter, so the test controls it. Service tests with Mockito and `Clock.fixed` come in step 7.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew test --tests 'dev.taskflow.task.TaskTest'
./gradlew bootRun`,
          output: `BUILD SUCCESSFUL
...
... Started TaskflowApplication in 2.1 seconds`,
          caption: 'The test passes, and the app starts: every service found its repositories and the `Clock`.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '`TaskTest` passes. Remove `requireOpen()` from `assignTo` and run it again: `aDoneTaskCannotBeReassigned` fails. Put it back.',
            'The app starts. Spring created `UserService`, `ProjectService` and `TaskService` and injected their dependencies through the constructors.',
            'The full suite still passes: `./gradlew test` (with Docker running).',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** the application core: three services that run each use case in a transaction, records in and out, the business rules in the right places, domain exceptions and a testable clock. Commit: `git add . && git commit -m "Add services, DTOs and domain rules"`. **Next**, in [Controllers and validation](/build/controllers-and-validation/), you put HTTP in front of it and validate the input.',
        },
      ],
    },
  ],
  takeaways: [
    'Controllers speak HTTP, services run one use case in one transaction, entities guard their own state, repositories do SQL.',
    'Services take request records and return response records mapped inside the transaction; entities never leave the service.',
    'Inject a `Clock` (here `Clock.tickMillis(ZoneOffset.UTC)`) and pass `now` into entities; never call `Instant.now()` deep in the domain.',
    'Broken rules are unchecked domain exceptions (`NotFoundException`, `ConflictException`, `BusinessRuleException`) with a code and no HTTP knowledge.',
    'Class-level `@Transactional(readOnly = true)`, method-level `@Transactional` on writes, public methods only, and no `save()` for managed entities.',
  ],
  interview: [
    {
      q: 'Where do you put `@Transactional`, and why not on the controller or the repository?',
      a: 'On public service methods, because a use case is the unit of work: everything it reads and writes must commit or roll back together. The controller should not hold a transaction while it deals with HTTP, and repository methods are too small, since a use case usually calls several. I put `@Transactional(readOnly = true)` on the class and `@Transactional` on write methods. It only works on calls through the Spring proxy, so internal calls to another annotated method of the same bean don\'t start a new transaction.',
    },
    {
      q: 'Why does `update` work without calling `repository.save()`?',
      a: 'Because the entity was loaded in the current transaction, it is managed by the persistence context. Hibernate keeps a snapshot of its state and, at flush time before commit, compares the entity with the snapshot and issues an `UPDATE` for the changed columns, including the version check. `save` is only needed for new entities; calling it on a managed one is harmless but misleading.',
    },
    {
      q: 'Should domain exceptions be checked or unchecked in a Spring application?',
      a: 'Unchecked. The caller of a service usually can\'t recover from "project not found" or "task is done", it can only let it propagate to a central handler that turns it into an HTTP response. Checked exceptions would leak into every signature. There is also a transactional reason: by default Spring rolls back on `RuntimeException` and `Error` but commits on checked exceptions, unless you configure `rollbackFor`.',
    },
    {
      q: 'How do you make time-dependent code testable in Java?',
      a: 'Inject a `java.time.Clock` bean and get time from it: `clock.instant()`, `LocalDate.now(clock)`. In production the bean is a system clock in UTC; in tests I construct the class with `Clock.fixed(instant, ZoneOffset.UTC)`, or replace the bean with a `@Primary` test configuration. Entities take `now` as a parameter, so they never need the clock themselves.',
    },
  ],
  quiz: [
    {
      q: 'A task was created with due date 2026-12-01. On 2026-12-02 its title is edited and the same due date is sent. What does `TaskService.update` do?',
      options: [
        'Throws `BusinessRuleException` because the due date is in the past',
        'Updates the title; the unchanged due date is not checked',
        'Clears the due date',
        'Throws `ConflictException`',
      ],
      answer: 1,
      explain: 'The service only checks the due date when it changes. Refusing an unchanged past date would make overdue tasks impossible to edit, which is exactly when people edit them.',
    },
    {
      q: '`ProjectService` has `@Transactional(readOnly = true)` on the class and `@Transactional` on `update`. Which transaction does `update` run in?',
      options: [
        'Read-only, the class annotation wins',
        'Read-write, the method annotation overrides the class one',
        'Two nested transactions',
        'None, annotations on both levels cancel out',
      ],
      answer: 1,
      explain: 'Spring resolves `@Transactional` attributes from the most specific place: a method annotation overrides the class annotation. Other methods keep the read-only default.',
    },
    {
      q: 'Why does `TaskService.get` return a `TaskResponse` instead of the `Task` entity?',
      options: [
        'Jackson can\'t serialise classes, only records',
        'With open-in-view off, lazy fields would fail or leak outside the transaction; the record contains exactly what the API promises',
        'Entities are not thread-safe',
        'Spring MVC only accepts records as return values',
      ],
      answer: 1,
      explain: 'Jackson can serialise classes, but an entity outside its transaction has uninitialised proxies (`LazyInitializationException`) and exposes every field, including future ones. Mapping inside the service makes the response explicit and safe.',
    },
    {
      q: 'Which `@Transactional` default makes `ConflictException extends RuntimeException` a good choice?',
      options: [
        'Spring retries the transaction on runtime exceptions',
        'Spring rolls back on unchecked exceptions and commits on checked ones by default',
        'Runtime exceptions are not logged',
        'Checked exceptions can\'t cross a proxy',
      ],
      answer: 1,
      explain: 'By default, a transaction is rolled back for `RuntimeException` and `Error`. A checked exception would commit whatever was done before it was thrown, unless you add `rollbackFor`. Spring does not retry anything by itself.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: Using @Transactional',
      url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html',
    },
    { title: 'Java SE 21 API: java.time.Clock', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/Clock.html' },
    {
      title: 'Spring Data JPA reference: Persisting entities',
      url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html',
    },
  ],
  related: ['spring/transactions', 'spring/dtos-and-mapping', 'java/sealed-and-pattern-matching', 'java/exceptions', 'principles/layered-architecture'],
  glossary: [
    {
      term: 'Domain exception',
      definition: 'An exception that names a broken business rule (not found, conflict, rule violated) in domain terms, without any HTTP status; the web layer maps it to a response.',
    },
    {
      term: 'Injected clock',
      definition: 'A `java.time.Clock` bean that code asks for the current time, so tests can replace it with `Clock.fixed(...)`.',
    },
  ],
};

export default lesson;

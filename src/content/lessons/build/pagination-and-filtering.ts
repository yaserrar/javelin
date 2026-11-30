import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'pagination-and-filtering',
  title: '9 · Pagination and filtering',
  summary: 'Turn TaskFlow\'s task list into a real list endpoint: page, size and a whitelisted sort, filters for status, assignee and due date as a bound record and a Spring Data `Specification`, a stable `PagedModel` JSON shape, a maximum page size, and a `V3` migration with the indexes the query needs, checked with `EXPLAIN`.',
  level: 'intermediate',
  minutes: 16,
  objectives: [
    'Design a list endpoint: query parameters for filters, page, size and sort, and a stable response shape',
    'Bind optional filters into a record and translate them into a `Specification` with only the conditions that are present',
    'Page with `Pageable`, keep the assignee in the same query with `@EntityGraph`, and make the order stable',
    'Protect the endpoint: maximum page size, a sort whitelist, clean `400`s, and indexes that match the query',
  ],
  prerequisites: ['build/security', 'spring/pagination-and-sorting'],
  sections: [
    {
      id: 'contract',
      title: 'The list contract',
      blocks: [
        {
          type: 'p',
          text: '`GET /api/projects/{projectId}/tasks` returns every task of the project in one array. With 2,000 tasks that is a slow query, a large response and a browser that struggles. Make it a list endpoint with offset pagination, the model from [Pagination and sorting](/spring/pagination-and-sorting/#pageable-and-page):',
        },
        {
          type: 'table',
          head: ['Query parameter', 'Meaning', 'Default / limit'],
          rows: [
            ['`status`', '`TODO`, `IN_PROGRESS` or `DONE`', 'any'],
            ['`assigneeId`', 'tasks assigned to this user', 'any'],
            ['`dueBefore`', 'due date strictly before this ISO date, e.g. `2026-12-31`', 'any'],
            ['`page`', 'zero-based page number', '`0`'],
            ['`size`', 'items per page', '`20`, at most `100`'],
            ['`sort`', '`property` or `property,desc`, repeatable; `createdAt`, `dueDate`, `title`, `id`', '`createdAt`, then `id`'],
          ],
        },
        {
          type: 'code',
          lang: 'json',
          code: `{
  "content": [ { "id": 1, "title": "Write the pricing page", "status": "TODO", ... } ],
  "page": { "size": 20, "number": 0, "totalElements": 5, "totalPages": 1 }
}`,
          caption: 'The response: Spring Data\'s `PagedModel`, a small and documented shape. Returning a raw `Page` would serialise `PageImpl` with a dozen implementation fields.',
        },
        {
          type: 'compare',
          title: 'Query parameters into an object',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `class TaskQuery {
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsPositive() @Type(() => Number) assigneeId?: number;
  @IsOptional() @IsDateString() dueBefore?: string;
  @IsOptional() @Max(100) @Type(() => Number) size = 20;
}

@Get(':projectId/tasks')
list(@Param('projectId') id: number, @Query() q: TaskQuery) {
  return this.tasks.search(id, q);   // skip/take built by hand
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `public record TaskFilter(TaskStatus status, @Positive Long assigneeId,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueBefore) {}

@GetMapping("/projects/{projectId}/tasks")
PagedModel<TaskResponse> search(@PathVariable Long projectId,
        @Valid TaskFilter filter,                 // bound from ?status=&assigneeId=&dueBefore=
        @PageableDefault(size = 20, sort = "createdAt") Pageable pageable) { ... }`,
          },
          note: 'A record parameter without annotation is bound from the query string through its constructor. `Pageable` is resolved by Spring Data from `page`, `size` and `sort`, so paging code is not repeated in every controller.',
        },
      ],
    },
    {
      id: 'specification',
      title: 'Filters as a record, conditions as a Specification',
      blocks: [
        {
          type: 'p',
          text: 'Every filter is optional, so the `where` clause depends on which ones are present. Derived query methods can\'t express that (eight combinations would need eight methods), and concatenating JPQL strings is how injection bugs start. A **`Specification`** is one condition built with the JPA Criteria API; Spring Data combines them with `and` and runs them with paging. Start with the filter record in the `task` package:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskFilter.java',
          code: `package dev.taskflow.task;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;

import jakarta.validation.constraints.Positive;

/** Optional filters of the task list, bound from the query string: ?status=TODO&assigneeId=2&dueBefore=2026-12-31 */
public record TaskFilter(
        TaskStatus status,
        @Positive Long assigneeId,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueBefore) {
}`,
          caption: '`task/TaskFilter.java`. `@DateTimeFormat` tells Spring\'s conversion service how to parse `dueBefore`; `null` means "no filter".',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskSpecifications.java',
          code: `package dev.taskflow.task;

import java.util.ArrayList;

import org.springframework.data.jpa.domain.Specification;

/** The WHERE clause of the task list, built from the filters that are present. */
final class TaskSpecifications {

    private TaskSpecifications() {
    }

    static Specification<Task> matching(Long projectId, TaskFilter filter) {
        var conditions = new ArrayList<Specification<Task>>();
        conditions.add(inProject(projectId));
        if (filter.status() != null) {
            conditions.add((task, query, cb) -> cb.equal(task.get("status"), filter.status()));
        }
        if (filter.assigneeId() != null) {
            conditions.add((task, query, cb) -> cb.equal(task.get("assignee").get("id"), filter.assigneeId()));
        }
        if (filter.dueBefore() != null) {
            conditions.add((task, query, cb) -> cb.lessThan(task.get("dueDate"), filter.dueBefore()));
        }
        return Specification.allOf(conditions);
    }

    private static Specification<Task> inProject(Long projectId) {
        return (task, query, cb) -> cb.equal(task.get("project").get("id"), projectId);
    }
}`,
          highlight: [13, 15, 16, 17, 19, 20, 22, 23, 25, 29],
          caption: '`task/TaskSpecifications.java`. Each lambda receives the `Root<Task>` (`task`), the query and the `CriteriaBuilder` (`cb`). Values are bound as parameters, never concatenated into SQL.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'String attribute names',
          text: '`task.get("dueDate")` is checked only when the query runs: a typo fails at the first request, not at startup like a derived query. Tests catch it (below). For compile-time safety, add Hibernate\'s annotation processor (`annotationProcessor \'org.hibernate.orm:hibernate-processor\'`), which generates a `Task_` metamodel class so you can write `task.get(Task_.dueDate)`.',
        },
        {
          type: 'p',
          text: 'The repository gains `JpaSpecificationExecutor<Task>`, which adds `findAll(Specification, Pageable)`. Overriding that one method adds an entity graph, so each page loads its assignees in the same `select` (the N+1 lesson of step 3). The fetch-join query of step 3 is no longer used by the service, so it goes, and its test is updated below.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepository.java',
          code: `package dev.taskflow.task;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface TaskRepository extends JpaRepository<Task, Long>, JpaSpecificationExecutor<Task> {

    /** The inherited method, plus the assignee in the same select: no N+1 when mapping a page. */
    @Override
    @EntityGraph(attributePaths = "assignee")
    Page<Task> findAll(Specification<Task> spec, Pageable pageable);
}`,
          highlight: [10, 12, 13, 14, 15],
          caption: '`task/TaskRepository.java`. Spring Data applies the graph to the page query only, not to the `count` query, where a fetch would make no sense.',
        },
      ],
    },
    {
      id: 'service-and-controller',
      title: 'Paging in the service, request rules in the controller',
      blocks: [
        {
          type: 'p',
          text: '`listByProject` becomes `search`. It still answers `404` for an unknown project instead of an empty page, and it makes the order **stable**: many tasks share a `createdAt` or a `dueDate`, and with ties the database may return them in a different order on each query, so a task can appear on two pages or on none. Adding the unique `id` as the last sort key fixes that.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package dev.taskflow.task;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Objects;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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

    public Page<TaskResponse> search(Long projectId, TaskFilter filter, Pageable pageable) {
        if (!projects.existsById(projectId)) {
            throw new NotFoundException("Project", projectId);
        }
        var spec = TaskSpecifications.matching(projectId, filter);
        return tasks.findAll(spec, withStableOrder(pageable)).map(TaskResponse::from);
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

    /** Adds "id" as the last sort key, so rows with equal values never swap between pages. */
    private static Pageable withStableOrder(Pageable pageable) {
        var sort = pageable.getSort();
        if (sort.getOrderFor("id") == null) {
            sort = sort.and(Sort.by("id"));
        }
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort);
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
          highlight: [51, 55, 56, 100, 101, 102, 103, 104, 105, 106],
          caption: '`task/TaskService.java`. `Page.map` converts the entities to DTOs inside the transaction and keeps the page metadata.',
        },
        {
          type: 'p',
          text: 'Which properties a client may sort by is part of the HTTP contract, so the controller checks it. Bean Validation can\'t express it, so add a small exception that already is a Problem Details response: `ErrorResponseException` is Spring\'s base class for that, and `ApiExceptionHandler`\'s base class renders it without a handler method.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'InvalidRequestException.java',
          code: `package dev.taskflow.common;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** A 400 for request details that Bean Validation can't express, such as an unknown sort property. */
public class InvalidRequestException extends ErrorResponseException {

    public InvalidRequestException(String code, String detail) {
        super(HttpStatus.BAD_REQUEST, Problems.of(HttpStatus.BAD_REQUEST, code, "Invalid request", detail), null);
    }
}`,
          caption: '`common/InvalidRequestException.java`. A web exception, used by controllers only; domain rules stay in the sealed `DomainException` family.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package dev.taskflow.task;

import java.util.Set;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.data.web.PagedModel;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import dev.taskflow.common.InvalidRequestException;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api")
class TaskController {

    private static final Set<String> SORTABLE = Set.of("createdAt", "dueDate", "title", "id");

    private final TaskService tasks;

    TaskController(TaskService tasks) {
        this.tasks = tasks;
    }

    @PostMapping("/projects/{projectId}/tasks")
    ResponseEntity<TaskResponse> create(@PathVariable Long projectId,
                                        @Valid @RequestBody CreateTaskRequest request) {
        var task = tasks.create(projectId, request);
        var location = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/tasks/{id}").buildAndExpand(task.id()).toUri();
        return ResponseEntity.created(location).body(task);
    }

    @GetMapping("/projects/{projectId}/tasks")
    PagedModel<TaskResponse> search(@PathVariable Long projectId, @Valid TaskFilter filter,
                                    @PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
        for (Sort.Order order : pageable.getSort()) {
            if (!SORTABLE.contains(order.getProperty())) {
                throw new InvalidRequestException("invalid-sort", "Cannot sort by '" + order.getProperty()
                        + "'; use one of " + SORTABLE.stream().sorted().toList());
            }
        }
        return new PagedModel<>(tasks.search(projectId, filter, pageable));
    }

    @GetMapping("/tasks/{id}")
    TaskResponse get(@PathVariable Long id) {
        return tasks.get(id);
    }

    @PutMapping("/tasks/{id}")
    TaskResponse update(@PathVariable Long id, @Valid @RequestBody UpdateTaskRequest request) {
        return tasks.update(id, request);
    }

    @PatchMapping("/tasks/{id}/status")
    TaskResponse changeStatus(@PathVariable Long id, @Valid @RequestBody ChangeStatusRequest request) {
        return tasks.changeStatus(id, request.status());
    }

    @PutMapping("/tasks/{id}/assignee")
    TaskResponse assign(@PathVariable Long id, @Valid @RequestBody AssignTaskRequest request) {
        return tasks.assign(id, request.userId());
    }

    @DeleteMapping("/tasks/{id}/assignee")
    TaskResponse unassign(@PathVariable Long id) {
        return tasks.unassign(id);
    }

    @DeleteMapping("/tasks/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id) {
        tasks.delete(id);
    }
}`,
          highlight: [30, 47, 48, 49, 50, 51, 52, 53, 56],
          caption: '`task/TaskController.java`. `@Valid` on the filter runs `@Positive` on `assigneeId`. The other endpoints are unchanged.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Why not sort by priority?',
          text: 'Without the whitelist, `?sort=assignee.email` sorts by a joined column nobody indexed, and `?sort=nope` throws `PropertyReferenceException`, a `500`. And some properties sort wrongly: `priority` is stored as text, so PostgreSQL orders it `HIGH`, `LOW`, `MEDIUM` (checked). Sorting by priority properly needs a numeric column or a `case` expression in a custom query; until then it is not offered.',
        },
        {
          type: 'p',
          text: 'Two settings in `application.yml`: a lower maximum page size (Spring Data\'s default is 2,000), and the `via-dto` serialisation mode, so any `Page` returned by a future endpoint gets the same `PagedModel` shape instead of the unstable default (which logs a warning on first use).',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  application:
    name: taskflow
  config:
    import: optional:file:.env[.properties]
  data:
    web:
      pageable:
        max-page-size: 100
        serialization-mode: via-dto
  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate

taskflow:
  jwt:
    secret: \${TASKFLOW_JWT_SECRET}`,
          highlight: [6, 7, 8, 9, 10],
        },
        {
          type: 'p',
          text: 'Query parameters bring one more kind of error: a value that can\'t be converted (`?status=FINISHED`, `?dueBefore=31/12/2026`). Spring reports it as a field error whose default message is `Failed to convert value of type \'java.lang.String\' to required type \'dev.taskflow.task.TaskStatus\'…`: Java class names in a public API. One change in `ApiExceptionHandler` replaces conversion failures with a neutral message:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ApiExceptionHandler.java',
          code: `package dev.taskflow.common;

import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.exc.MismatchedInputException;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    /** One entry of the {@code errors} list of a 400. */
    record InvalidField(String field, String message) {
    }

    @ExceptionHandler
    ProblemDetail domain(DomainException ex) {
        return switch (ex) {
            case NotFoundException e ->
                    Problems.of(HttpStatus.NOT_FOUND, e.code(), "Resource not found", e.getMessage());
            case ConflictException e ->
                    Problems.of(HttpStatus.CONFLICT, e.code(), "Conflict with the current state", e.getMessage());
            case BusinessRuleException e ->
                    Problems.of(HttpStatus.UNPROCESSABLE_CONTENT, e.code(), "Business rule violated", e.getMessage());
        };
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var errors = ex.getBindingResult().getFieldErrors().stream()
                .map(error -> new InvalidField(error.getField(), error.isBindingFailure()
                        ? "has an invalid value" // a type conversion failed: don't echo Java type names
                        : error.getDefaultMessage()))
                .sorted(Comparator.comparing(InvalidField::field).thenComparing(InvalidField::message))
                .toList();
        var body = Problems.of(HttpStatus.BAD_REQUEST, "validation", "Invalid request",
                "The request has " + errors.size() + " invalid field(s)");
        body.setProperty("errors", errors);
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var body = Problems.of(HttpStatus.BAD_REQUEST, "malformed-body", "Malformed request body",
                "The body is not valid JSON for this endpoint");
        if (ex.getCause() instanceof MismatchedInputException mismatch && !mismatch.getPath().isEmpty()) {
            var field = mismatch.getPath().stream()
                    .map(JacksonException.Reference::getPropertyName)
                    .filter(Objects::nonNull)
                    .collect(Collectors.joining("."));
            var type = mismatch.getTargetType();
            var message = type != null && type.isEnum()
                    ? "must be one of " + Arrays.toString(type.getEnumConstants())
                    : "has the wrong type";
            body.setDetail("Field '" + field + "' " + message);
            body.setProperty("errors", List.of(new InvalidField(field, message)));
        }
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    @ExceptionHandler
    ProblemDetail concurrentUpdate(OptimisticLockingFailureException ex) {
        log.info("Concurrent update rejected: {}", ex.getMessage());
        return Problems.of(HttpStatus.CONFLICT, "concurrent-update", "Concurrent update",
                "The resource was changed by another request; reload it and try again");
    }

    @ExceptionHandler
    ProblemDetail integrity(DataIntegrityViolationException ex) {
        log.warn("Integrity violation: {}", ex.getMostSpecificCause().getMessage());
        return Problems.of(HttpStatus.CONFLICT, "conflict", "Conflict with existing data",
                "The request conflicts with data that already exists");
    }

    /** Not ours: rethrowing lets Spring Security answer 401/403 (see SecurityConfig). */
    @ExceptionHandler({AccessDeniedException.class, AuthenticationException.class})
    void security(RuntimeException ex) {
        throw ex;
    }

    @ExceptionHandler
    ProblemDetail unexpected(Exception ex, HttpServletRequest request) {
        log.error("Unexpected error on {} {}", request.getMethod(), request.getRequestURI(), ex);
        return Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, "internal", "Internal error",
                "Something went wrong on our side");
    }
}`,
          highlight: [56, 57, 58],
          caption: '`common/ApiExceptionHandler.java`, lines 56–58 changed. `isBindingFailure()` is true when the value never reached the field because conversion failed.',
        },
      ],
    },
    {
      id: 'indexes',
      title: 'Indexes for the list: V3',
      blocks: [
        {
          type: 'p',
          text: 'Every page runs `where project_id = ? [and status = ?] order by created_at, id offset ? fetch first ? rows only`, plus a `count`. The only index on `project_id` so far is `ix_tasks_project_id` from `V1`: PostgreSQL can find the project\'s rows, but must read all of them and sort them to return 20. An index whose columns match the filter *and* the order lets it read exactly 20 entries and stop.',
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'V3__task_list_indexes.sql',
          code: `-- The task list always filters by project and pages in (created_at, id) order by default;
-- the status filter is the most common one.
create index ix_tasks_project_created on tasks (project_id, created_at, id);
create index ix_tasks_project_status_created on tasks (project_id, status, created_at, id);

-- Both new indexes start with project_id, so this one is now redundant.
drop index ix_tasks_project_id;`,
          caption: '`src/main/resources/db/migration/V3__task_list_indexes.sql`. The leading `project_id` also serves the `on delete cascade` from `projects`, which is why the old index can go.',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `explain (analyze, costs off, timing off, summary on)
select * from tasks t where t.project_id = 7 and t.status = 'TODO'
order by t.created_at, t.id offset 0 rows fetch first 20 rows only;`,
          output: `-- with V3
 Limit (actual rows=20 loops=1)
   ->  Index Scan using ix_tasks_project_status_created on tasks t (actual rows=20 loops=1)
         Index Cond: ((project_id = 7) AND ((status)::text = 'TODO'::text))
 Execution Time: 0.060 ms

-- with only ix_tasks_project_id (V1)
 Limit (actual rows=20 loops=1)
   ->  Sort (actual rows=20 loops=1)
         Sort Key: created_at, id
         Sort Method: top-N heapsort  Memory: 27kB
         ->  Bitmap Heap Scan on tasks t (actual rows=667 loops=1)
               Recheck Cond: (project_id = 7)
               Filter: ((status)::text = 'TODO'::text)
               Rows Removed by Filter: 1333
               ->  Bitmap Index Scan on ix_tasks_project_id (actual rows=2000 loops=1)
 Execution Time: 2.099 ms`,
          caption: 'Real plans on PostgreSQL with 400,000 tasks in 200 projects (trimmed). With V3: 20 index entries read, no sort. Without: 2,000 rows read, 1,333 thrown away, then a sort. The gap grows with the size of the project.',
        },
        {
          type: 'list',
          items: [
            'The **count** can\'t stop at 20: it visits every matching index entry. That is the price of `totalElements`. Spring Data skips it when the first page is not full (the filtered request below ran no `count`). For huge lists, return a `Slice` or use keyset pagination: see [The cost of counting and of deep offsets](/spring/pagination-and-sorting/#cost).',
            'Indexes cost writes and disk. Add them for queries you run and measured, not for every column a client might filter on: `dueBefore` and `assigneeId` filters here use the project index and filter the rows, which is fine at this size.',
          ],
        },
      ],
    },
    {
      id: 'tests',
      title: 'Tests: the repository and the binding',
      blocks: [
        {
          type: 'p',
          text: '`TaskRepositoryTest` tested the fetch join that was just removed. Update it to test the paged query: still no N+1 (exactly two statements, the page and the count), and the filters combined. A fourth task in another project proves the project condition.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepositoryTest.java',
          code: `package dev.taskflow.task;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import dev.taskflow.TestcontainersConfiguration;
import dev.taskflow.project.Project;
import dev.taskflow.user.User;

@DataJpaTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@Import(TestcontainersConfiguration.class)
class TaskRepositoryTest {

    private static final Instant NOW = Instant.parse("2026-11-28T09:00:00Z");
    private static final TaskFilter NO_FILTER = new TaskFilter(null, null, null);

    @Autowired
    private TestEntityManager em;

    @Autowired
    private TaskRepository tasks;

    private Project project;
    private User karim;

    @BeforeEach
    void createTasks() {
        var amal = em.persist(new User("amal@taskflow.dev", "Amal", NOW));
        karim = em.persist(new User("karim@taskflow.dev", "Karim", NOW));
        project = em.persist(new Project("WEB", "Website", null, NOW));
        var other = em.persist(new Project("OPS", "Office move", null, NOW));
        var day = 1;
        for (var assignee : List.of(amal, karim, amal)) {
            var task = new Task(project, "Task for " + assignee.getDisplayName(), null,
                    TaskPriority.MEDIUM, LocalDate.of(2026, 12, day++), NOW);
            task.assignTo(assignee, NOW);
            em.persist(task);
        }
        em.persist(new Task(other, "Not in WEB", null, TaskPriority.LOW, null, NOW));
        em.flush();
        em.clear(); // forget everything: the next reads must hit the database
    }

    @Test
    void pagesTheTasksOfAProjectWithTheirAssigneesInTwoQueries() {
        Statistics stats = em.getEntityManager().getEntityManagerFactory()
                .unwrap(SessionFactory.class).getStatistics();
        stats.clear();

        var page = tasks.findAll(TaskSpecifications.matching(project.getId(), NO_FILTER),
                PageRequest.of(0, 2, Sort.by("createdAt", "id")));

        assertThat(page.getContent())
                .extracting(task -> task.getAssignee().getDisplayName())
                .containsExactly("Amal", "Karim");
        assertThat(page.getTotalElements()).isEqualTo(3);
        assertThat(stats.getPrepareStatementCount()).isEqualTo(2); // the page and the count
    }

    @Test
    void combinesTheFilters() {
        var filter = new TaskFilter(TaskStatus.TODO, karim.getId(), LocalDate.of(2026, 12, 3));

        var page = tasks.findAll(TaskSpecifications.matching(project.getId(), filter), PageRequest.of(0, 20));

        assertThat(page.getContent()).extracting(Task::getTitle).containsExactly("Task for Karim");
    }
}`,
          highlight: [29, 38, 45, 46, 49, 53, 59, 64, 65, 67, 69, 70, 71, 72, 74, 75, 76, 78, 80],
          caption: '`task/TaskRepositoryTest.java`. Page size 2 of 3 tasks, so Spring Data must count; with size 20 it would skip the count and the statement count would be 1.',
        },
        {
          type: 'p',
          text: 'And a new web test for the query string. It lives in its own class to keep `TaskControllerTest` focused on writes; the configuration is the same, so Spring reuses the cached context.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskListControllerTest.java',
          code: `package dev.taskflow.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import dev.taskflow.security.SecurityConfig;

@WebMvcTest(TaskController.class)
@Import(SecurityConfig.class)
class TaskListControllerTest {

    @Autowired
    private MockMvcTester mvc;

    @MockitoBean
    private TaskService tasks;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void bindsFiltersPageAndSortFromTheQueryString() {
        var pageable = ArgumentCaptor.forClass(Pageable.class);
        given(tasks.search(eq(1L), any(), any())).willReturn(Page.empty());

        var result = mvc.get().uri("/api/projects/1/tasks?status=TODO&assigneeId=2&dueBefore=2026-12-31"
                + "&page=1&size=500&sort=dueDate,desc").with(jwt());

        assertThat(result).hasStatusOk();
        then(tasks).should().search(eq(1L),
                eq(new TaskFilter(TaskStatus.TODO, 2L, LocalDate.parse("2026-12-31"))), pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isEqualTo(1);
        assertThat(pageable.getValue().getPageSize()).isEqualTo(100); // capped by max-page-size
        assertThat(pageable.getValue().getSort()).isEqualTo(Sort.by(Sort.Order.desc("dueDate")));
    }

    @Test
    void answersAStablePageShape() {
        given(tasks.search(eq(1L), any(), any())).willReturn(new PageImpl<>(List.of(), Pageable.ofSize(20), 0));

        assertThat(mvc.get().uri("/api/projects/1/tasks").with(jwt()))
                .hasStatusOk()
                .bodyJson().isStrictlyEqualTo("""
                        {"content": [], "page": {"size": 20, "number": 0, "totalElements": 0, "totalPages": 0}}
                        """);
    }

    @Test
    void refusesToSortByAnUnknownProperty() {
        assertThat(mvc.get().uri("/api/projects/1/tasks?sort=assignee.email").with(jwt()))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("invalid-sort");
        then(tasks).shouldHaveNoInteractions();
    }
}`,
          highlight: [47, 48, 51, 52, 54, 55, 64, 65, 71, 72],
          caption: '`task/TaskListControllerTest.java`. `isStrictlyEqualTo` pins the whole JSON shape: a change to the page format is a breaking change for clients and should fail a test.',
        },
      ],
    },
    {
      id: 'check',
      title: 'Check it works',
      blocks: [
        {
          type: 'p',
          text: 'Restart with SQL logging (`./gradlew bootRun --args=\'--logging.level.org.hibernate.SQL=debug\'`); Flyway applies `V3`. Log in as Amal and create five tasks in project 1: the three of step 5, "Translate the FAQ into Arabic" (Karim, due 2027-01-10) and "Set up analytics" (Karim, due 2026-12-01, then `DONE`). Real responses:',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/api/projects/1/tasks?size=2
Authorization: Bearer {{amalToken}}`,
          output: `HTTP/1.1 200
Content-Type: application/json

{"content":[
   {"id":1,"title":"Write the pricing page","status":"TODO","priority":"HIGH","dueDate":"2026-12-15",
    "assignee":{"id":1,"displayName":"Amal Idrissi"}, ...},
   {"id":2,"title":"Choose the hero image","status":"TODO","priority":"MEDIUM","dueDate":null,"assignee":null, ...}],
 "page":{"size":2,"number":0,"totalElements":5,"totalPages":3}}`,
        },
        {
          type: 'code',
          lang: 'text',
          code: `select count(*) from projects p1_0 where p1_0.id=?
select t1_0.id,a1_0.id,a1_0.created_at,a1_0.display_name,…,t1_0.version from tasks t1_0
  left join users a1_0 on a1_0.id=t1_0.assignee_id
  where t1_0.project_id=? order by t1_0.created_at,t1_0.id offset ? rows fetch first ? rows only
select count(t1_0.id) from tasks t1_0 where t1_0.project_id=?`,
          caption: 'Three statements: the project check (`existsById`), the page with its assignees, the count. `id` was appended to the sort by `withStableOrder`.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/api/projects/1/tasks?status=TODO&assigneeId=2&dueBefore=2026-12-31&sort=dueDate
Authorization: Bearer {{amalToken}}`,
          output: `HTTP/1.1 200

{"content":[{"id":3,"title":"Fix the footer links","status":"TODO","priority":"LOW","dueDate":"2026-12-05",
             "assignee":{"id":2,"displayName":"Karim Benali"}, ...}],
 "page":{"size":20,"number":0,"totalElements":1,"totalPages":1}}`,
          caption: 'SQL: `where t1_0.project_id=? and t1_0.status=? and t1_0.assignee_id=? and t1_0.due_date<? order by t1_0.due_date,t1_0.id`, and no `count`: the first page was not full, so the total is known. "Set up analytics" is excluded (done), so is the FAQ (due in 2027).',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/api/projects/1/tasks?sort=assignee.email
###
GET http://localhost:8080/api/projects/1/tasks?status=FINISHED
###
GET http://localhost:8080/api/projects/1/tasks?size=5000&page=-1`,
          output: `HTTP/1.1 400
{"detail":"Cannot sort by 'assignee.email'; use one of [createdAt, dueDate, id, title]","status":400,
 "title":"Invalid request","type":"https://taskflow.dev/problems/invalid-sort","code":"invalid-sort"}

HTTP/1.1 400
{"detail":"The request has 1 invalid field(s)","status":400,"title":"Invalid request",
 "type":"https://taskflow.dev/problems/validation","code":"validation",
 "errors":[{"field":"status","message":"has an invalid value"}]}

HTTP/1.1 200
… "page":{"size":100,"number":0,"totalElements":5,"totalPages":1}`,
          caption: 'Headers `Authorization: Bearer {{amalToken}}` omitted. An oversized `size` is capped silently and a negative `page` falls back to `0`: Spring Data\'s behaviour, not an error.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew test`,
          output: `TaskListControllerTest > bindsFiltersPageAndSortFromTheQueryString() PASSED
TaskListControllerTest > refusesToSortByAnUnknownProperty() PASSED
TaskListControllerTest > answersAStablePageShape() PASSED
TaskRepositoryTest > combinesTheFilters() PASSED
TaskRepositoryTest > pagesTheTasksOfAProjectWithTheirAssigneesInTwoQueries() PASSED
...
BUILD SUCCESSFUL in 8s`,
          caption: 'Twenty-one tests (trimmed to the new and changed ones).',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Check it works:** `?size=2` returns two tasks and `"totalElements":5`; the filters narrow the list; the SQL log shows one page query with a `left join users`.',
            'Remove `@EntityGraph` from `TaskRepository` and run `TaskRepositoryTest`: `pagesTheTasksOfAProjectWithTheirAssigneesInTwoQueries` fails with `expected: 2L but was: 4L` (the page, the count, then one `select` per assignee). Put it back.',
            '`psql`: `\\d tasks` lists `ix_tasks_project_created` and `ix_tasks_project_status_created`, and no `ix_tasks_project_id`.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** a production-grade list endpoint: optional filters bound into a record and turned into a `Specification`, paging with a capped size and a stable order, a whitelisted sort, a documented `PagedModel` shape, and indexes that match the query, all covered by tests. Commit: `git add . && git commit -m "Page, sort and filter the task list"`. **Next**, in [Ship it](/build/ship-it/), TaskFlow gets API docs, health and metrics, JSON logs and a Docker image.',
        },
      ],
    },
  ],
  takeaways: [
    'A list endpoint takes filters, `page`, `size` and `sort` as query parameters and returns a stable shape such as `PagedModel`, never a raw `Page`.',
    'Bind optional filters into a record and build a `Specification` from the ones present: values become bind parameters, no string concatenation.',
    'Override `findAll(Specification, Pageable)` with `@EntityGraph` to load associations in the page query; the count query stays plain.',
    'Always end the sort with a unique key (`id`) so pages don\'t overlap or skip rows.',
    'Cap `max-page-size`, whitelist sort properties, and give conversion errors a neutral message.',
    'Index the filter and the order together, and check the plan with `EXPLAIN (ANALYZE)` on realistic data.',
  ],
  interview: [
    {
      q: 'How do you implement dynamic filters with Spring Data JPA?',
      a: 'For a fixed small set I use derived queries or `@Query` with optional parameters, but for combinations of optional filters I use `Specification`s: each filter is a small Criteria API predicate, and I add only those whose value is present, then call `findAll(spec, pageable)` from `JpaSpecificationExecutor`. Values are bound as parameters, so there is no injection risk. Alternatives are Querydsl or, for complex reporting queries, a hand-written native query with a DTO projection.',
    },
    {
      q: 'Your paginated endpoint sometimes shows the same item on two pages. Why?',
      a: 'Usually because the sort is not unique: rows with the same `createdAt` have no defined order, and PostgreSQL can return them differently in each query, so an item moves across the page boundary. I always add a unique tie-breaker such as `id` as the last sort key. The other cause is offset pagination on data that changes between requests; inserts shift rows, and keyset pagination solves that.',
    },
    {
      q: 'What does a `Page` cost compared to a `Slice`?',
      a: 'A `Page` needs the total, so Spring Data runs a second `count` query with the same filters, except when the first page is not full. On a large filtered table that count can cost more than the page itself because it visits every matching row. A `Slice` fetches one extra row to know whether there is a next page and runs no count, which fits infinite scrolling; keyset pagination also avoids the growing cost of deep offsets.',
    },
    {
      q: 'Why whitelist sort properties instead of passing the client\'s `sort` straight to the repository?',
      a: 'An unknown property throws `PropertyReferenceException`, a `500` unless handled. A valid but unindexed property, or a property path into a joined table, lets any client trigger expensive sorts, and sorting by a hidden field can leak information through the order. Some properties also sort misleadingly, like enums stored as text. A whitelist keeps the sortable surface small, indexed and documented, and invalid input gets a clear `400`.',
    },
  ],
  quiz: [
    {
      q: 'A client sends `?size=5000`. With `spring.data.web.pageable.max-page-size: 100`, what happens?',
      options: ['`400 Bad Request`', 'The page has 100 items: the size is capped silently', 'The page has 5,000 items', 'The default size of 20 is used'],
      answer: 1,
      explain: 'Spring Data\'s `Pageable` resolver caps the size at `max-page-size` without an error. `TaskListControllerTest` checks it: the service receives a page size of 100.',
    },
    {
      q: 'Why does `withStableOrder` append `id` to the sort?',
      options: [
        'PostgreSQL requires a primary key in `order by`',
        'To make the order deterministic when sort values are equal, so pages don\'t overlap or skip items',
        'To use the primary key index for every query',
        'Spring Data needs it to count',
      ],
      answer: 1,
      explain: 'Without a unique last key, rows with equal values may be returned in any order, and that order can differ between the query for page 1 and the query for page 2.',
    },
    {
      q: 'Which index serves `where project_id = ? and status = ? order by created_at, id limit 20` without a sort step?',
      options: [
        '`(status)`',
        '`(created_at, id)`',
        '`(project_id, status, created_at, id)`',
        '`(project_id)` plus `(status)`',
      ],
      answer: 2,
      explain: 'Equality columns first, then the order columns: the index entries for one project and status are already in `created_at, id` order, so PostgreSQL reads 20 and stops, as the `EXPLAIN` output shows.',
    },
    {
      q: 'You remove `@EntityGraph(attributePaths = "assignee")` from `findAll`. What changes for a page of 20 tasks with 5 different assignees?',
      options: [
        'Nothing: the assignee is `LAZY`, so it is never loaded',
        'Up to 5 extra `select`s when the DTOs are mapped: the N+1 problem',
        'The count query fails',
        'Spring Data adds the join automatically',
      ],
      answer: 1,
      explain: '`TaskResponse.from` reads `getAssignee().getDisplayName()`, which initialises each lazy proxy with its own query (users already loaded are not fetched twice). The entity graph puts the `left join` in the page query instead.',
    },
  ],
  sources: [
    {
      title: 'Spring Data JPA reference: Specifications',
      url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/specifications.html',
    },
    {
      title: 'Spring Data Commons reference: Web support (Pageable, PagedModel)',
      url: 'https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html',
    },
    {
      title: 'Spring Boot reference: Spring Data web properties',
      url: 'https://docs.spring.io/spring-boot/appendix/application-properties/index.html',
    },
    { title: 'PostgreSQL 18 documentation: Indexes and ORDER BY', url: 'https://www.postgresql.org/docs/18/indexes-ordering.html' },
    { title: 'PostgreSQL 18 documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/18/using-explain.html' },
  ],
  related: ['spring/pagination-and-sorting', 'spring/spring-data-repositories', 'spring/fetching-and-n-plus-one', 'spring/flyway-migrations'],
  glossary: [
    {
      term: 'Specification',
      definition: 'A Spring Data JPA interface for one reusable query condition built with the Criteria API; specifications can be combined and executed with paging through `JpaSpecificationExecutor`.',
    },
    {
      term: 'Stable sort',
      definition: 'An ordering that is fully determined by its keys, usually by ending with a unique column, so repeated queries return rows in the same order.',
    },
  ],
};

export default lesson;

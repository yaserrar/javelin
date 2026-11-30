import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'dtos-and-mapping',
  title: 'DTOs and mapping',
  summary: 'Why a Spring API should never expose JPA entities, how to shape request and response records, where mapping code lives, and how to handle PATCH and versioned DTOs.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Explain the concrete risks of returning or binding JPA entities in controllers',
    'Design request and response records per use case, and map them by hand',
    'Decide where mapping lives and when MapStruct is worth adding',
    'Implement partial updates (PATCH) without losing the difference between "absent" and `null`',
    'Evolve DTOs without breaking clients, including Spring Framework 7 API versioning',
  ],
  prerequisites: ['spring/request-data', 'java/records'],
  sections: [
    {
      id: 'why-dtos',
      title: 'Why not just return the entity?',
      blocks: [
        {
          type: 'p',
          text: 'A **DTO** (data transfer object) is a type whose only job is to cross a boundary: the JSON a client sends or receives. An **entity** is a class JPA maps to a table. Returning the entity looks like less code, and with Prisma in NestJS many teams do return the model type. In Spring with JPA it causes real bugs.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Version;
import java.time.LocalDate;

@Entity
public class Task {

    @Id
    @GeneratedValue
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    private Project project;

    private String title;
    private String description;
    private LocalDate dueDate;
    private String internalNotes;   // for the team only
    private Long ownerId;

    @Version
    private long version;

    protected Task() {
    }

    public Task(Project project, String title, Long ownerId) {
        this.project = project;
        this.title = title;
        this.ownerId = ownerId;
    }

    public Long getId() { return id; }
    public Project getProject() { return project; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public LocalDate getDueDate() { return dueDate; }
    public String getInternalNotes() { return internalNotes; }
    public Long getOwnerId() { return ownerId; }
    public long getVersion() { return version; }

    public void rename(String title) { this.title = title; }
    public void describe(String description) { this.description = description; }
    public void reschedule(LocalDate dueDate) { this.dueDate = dueDate; }
}`,
          caption: 'A typical entity: lazy relation, internal fields, an optimistic-locking version. Behaviour methods instead of public setters.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Project.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import java.util.ArrayList;
import java.util.List;

@Entity
public class Project {

    @Id
    @GeneratedValue
    private Long id;

    private String key;    // "WEB"
    private String name;

    @OneToMany(mappedBy = "project")
    private List<Task> tasks = new ArrayList<>();

    protected Project() {
    }

    public Long getId() { return id; }
    public String getKey() { return key; }
    public String getName() { return name; }
    public List<Task> getTasks() { return tasks; }
}`,
        },
        {
          type: 'list',
          items: [
            '**Leaking data.** `internalNotes`, `ownerId` and every future column are in the JSON the moment someone adds them to the entity.',
            '**Lazy loading surprises.** Jackson calls `getProject()`, which triggers a query, or throws `LazyInitializationException` if the session is closed. With Boot\'s default `spring.jpa.open-in-view=true` it "works" by running extra queries during serialisation, the N+1 problem in disguise.',
            '**Infinite recursion.** `Task.project.tasks[0].project...` until Jackson 3 gives up with a `StreamConstraintsException` (maximum nesting depth 500), unless you sprinkle `@JsonIgnore`, which couples the entity to the JSON format.',
            '**Mass assignment.** Binding a request body straight to `Task` lets a client set `ownerId` or `version`. This is the Spring version of forgetting `whitelist: true` in NestJS.',
            '**A frozen API.** Renaming a column renames a JSON field and breaks every client. The API contract and the table should evolve separately.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Turn off open-in-view',
          text: 'Set `spring.jpa.open-in-view=false` in new projects. Lazy loading then only works inside your `@Transactional` service methods, which forces mapping to DTOs there and makes stray queries during JSON rendering impossible. Boot logs a warning at startup when you leave it on implicitly.',
        },
      ],
    },
    {
      id: 'request-and-response-records',
      title: 'Request and response records',
      blocks: [
        {
          type: 'p',
          text: 'Use **one record per use case**, not one DTO per entity. Creating a task, renaming it and listing tasks need different fields, and a shared "TaskDto" with half its fields `null` depending on the endpoint is the confusion DTOs were meant to prevent. Records are ideal: immutable, short, and Jackson and Bean Validation understand them.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskDtos.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;

/** POST /api/projects/{projectId}/tasks */
record CreateTaskRequest(String title, String description, LocalDate dueDate) {}

/** PUT /api/tasks/{id}: the full editable state, every field required */
record UpdateTaskRequest(String title, String description, LocalDate dueDate, long version) {}

/** What clients see. Note what is missing: internalNotes, ownerId. */
record TaskResponse(long id, String title, String description, LocalDate dueDate,
                    ProjectRef project, long version) {

    record ProjectRef(long id, String key) {}

    static TaskResponse from(Task task) {
        Project p = task.getProject();
        return new TaskResponse(task.getId(), task.getTitle(), task.getDescription(),
                task.getDueDate(), new ProjectRef(p.getId(), p.getKey()), task.getVersion());
    }
}

/** GET /api/projects/{projectId}/tasks: a lighter row for lists */
record TaskSummary(long id, String title, LocalDate dueDate) {}`,
          highlight: [12, 13, 15, 17, 18, 19, 20],
          caption: 'Several small records in one file, package-private. A nested `ProjectRef` instead of the whole project avoids both recursion and over-fetching.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'The response DTO is a contract',
          text: 'Every field you add to a response is a promise you must keep. Start with the minimum the client needs and add fields on request; removing one later is a breaking change.',
        },
      ],
    },
    {
      id: 'mapping',
      title: 'Mapping by hand, and where it lives',
      blocks: [
        {
          type: 'p',
          text: 'Mapping is plain code: read from one object, call a constructor. Two common homes: a static factory on the response record (`TaskResponse.from(task)`, above), which is fine for simple cases, or a dedicated mapper component when mapping needs other objects or grows beyond a few lines.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskMapper.java',
          code: `package com.taskflow.tasks;

import org.springframework.stereotype.Component;

@Component
class TaskMapper {

    Task toNewEntity(CreateTaskRequest request, Project project, long currentUserId) {
        var task = new Task(project, request.title().trim(), currentUserId);
        task.describe(request.description());
        task.reschedule(request.dueDate());
        return task;
    }

    void applyUpdate(UpdateTaskRequest request, Task task) {
        task.rename(request.title().trim());
        task.describe(request.description());
        task.reschedule(request.dueDate());
    }

    TaskResponse toResponse(Task task) {
        return TaskResponse.from(task);
    }

    TaskSummary toSummary(Task task) {
        return new TaskSummary(task.getId(), task.getTitle(), task.getDueDate());
    }
}`,
          caption: '`ownerId` comes from the authenticated user, never from the request. The mapper decides which fields a client may influence.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

import java.util.NoSuchElementException;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

interface TaskRepository extends JpaRepository<Task, Long> {}

interface ProjectRepository extends JpaRepository<Project, Long> {}

@Service
class TaskService {

    private final TaskRepository tasks;
    private final ProjectRepository projects;
    private final TaskMapper mapper;

    TaskService(TaskRepository tasks, ProjectRepository projects, TaskMapper mapper) {
        this.tasks = tasks;
        this.projects = projects;
        this.mapper = mapper;
    }

    @Transactional
    TaskResponse create(long projectId, CreateTaskRequest request, long currentUserId) {
        Project project = projects.findById(projectId)
                .orElseThrow(() -> new NoSuchElementException("Project " + projectId));
        Task saved = tasks.save(mapper.toNewEntity(request, project, currentUserId));
        return mapper.toResponse(saved);           // mapped inside the transaction
    }

    @Transactional(readOnly = true)
    TaskResponse get(long id) {
        return tasks.findById(id).map(mapper::toResponse)
                .orElseThrow(() -> new NoSuchElementException("Task " + id));
    }
}`,
          highlight: [30, 35],
          caption: 'The service speaks DTOs at its boundary, so lazy relations are read while the persistence context is still open.',
        },
        {
          type: 'p',
          text: 'Where exactly to map is a team convention. The pragmatic default in Spring codebases: **controllers take and return DTOs, services accept DTOs or commands and return DTOs, entities never leave the service layer**. Stricter hexagonal designs keep services free of web DTOs and map in the controller; it costs more mapping code in exchange for a domain that knows nothing about HTTP.',
        },
        {
          type: 'p',
          text: '**MapStruct** generates mapper implementations at compile time from an interface. It is fast (plain method calls, no reflection), and the compiler warns when a target field is unmapped. It pays off with many large, similar DTOs; for a handful of records, hand mapping is clearer and easier to debug. Avoid reflection-based mappers such as ModelMapper, which fail at runtime instead of at compile time.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          code: `@Mapper(componentModel = "spring")   // generates a @Component TaskMapperImpl
interface TaskMapStructMapper {

    @Mapping(target = "project", source = "project")
    TaskResponse toResponse(Task task);

    TaskResponse.ProjectRef toRef(Project project);
}`,
          caption: 'MapStruct, for comparison. Needs `org.mapstruct:mapstruct` and its annotation processor `org.mapstruct:mapstruct-processor` (1.6.3 at the time of writing).',
        },
      ],
    },
    {
      id: 'partial-updates',
      title: 'Partial updates with PATCH',
      blocks: [
        {
          type: 'p',
          text: '`PUT` replaces the editable state: the client sends every field. `PATCH` changes only what the client sends. The difficulty is in Java types: in a record, "the client did not send `description`" and "the client sent `\\"description\\": null` to clear it" both arrive as `null`.',
        },
        {
          type: 'table',
          head: ['Approach', 'How', 'Trade-off'],
          rows: [
            ['Nullable fields', 'record with all fields optional; `null` means "leave unchanged"', 'simple, but a field can never be cleared'],
            ['JSON Merge Patch (RFC 7396)', 'read the body as a `JsonNode`, check `has(field)`', 'exact semantics, a little more code'],
            ['Specific commands', '`POST /tasks/42/reschedule`, `POST /tasks/42/complete`', 'explicit intent, best for business actions'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskPatchController.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
class TaskPatchController {

    private final TaskRepository tasks;

    TaskPatchController(TaskRepository tasks) {
        this.tasks = tasks;
    }

    // Content-Type: application/merge-patch+json
    // {"description": null, "dueDate": "2026-12-20"}  -> clears description, moves the due date,
    //                                                    leaves the title alone
    @PatchMapping(path = "/api/tasks/{id}", consumes = "application/merge-patch+json")
    @Transactional
    TaskResponse patch(@PathVariable long id, @RequestBody JsonNode patch) {
        Task task = tasks.findById(id).orElseThrow();
        if (patch.has("title")) {
            task.rename(patch.get("title").asString());
        }
        if (patch.has("description")) {
            JsonNode value = patch.get("description");
            task.describe(value.isNull() ? null : value.asString());
        }
        if (patch.has("dueDate")) {
            JsonNode value = patch.get("dueDate");
            task.reschedule(value.isNull() ? null : LocalDate.parse(value.asString()));
        }
        return TaskResponse.from(task);
    }
}`,
          highlight: [23, 25, 30, 32],
          caption: 'Calling the repository from the controller keeps the example short; in a real app this body moves to the service. In Jackson 3, `asString()` is the main name for what Jackson 2 called `asText()`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'PATCH and validation',
          text: 'A `JsonNode` is not validated by `@Valid`. Either validate each field you apply (a blank title is still invalid in a PATCH), or merge the patch onto the current DTO and validate the result with an injected `jakarta.validation.Validator` before saving.',
        },
      ],
    },
    {
      id: 'versioning-dtos',
      title: 'Evolving and versioning DTOs',
      blocks: [
        {
          type: 'p',
          text: 'Most changes do not need a new version. **Adding** an optional request field or a response field is safe: Jackson ignores unknown fields by default, and well-behaved clients do too (the *tolerant reader* rule). **Removing, renaming or changing the type** of a field breaks clients. When you must break, keep the old DTO and add a new one.',
        },
        {
          type: 'p',
          text: 'Spring Framework 7 added first-class **API versioning**. You choose where the version comes from (a header, a query parameter, a path segment or a media type parameter), and mappings declare which version they serve with the new `version` attribute.',
        },
        {
          type: 'code',
          lang: 'yaml',
          code: `spring:
  mvc:
    apiversion:
      use:
        header: API-Version   # or query-parameter / path-segment / media-type-parameter
      default: "1"            # requests without the header get version 1`,
          caption: 'Spring Boot 4 properties. Without a version strategy configured, the `version` attribute fails at startup.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskVersionedController.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TaskVersionedController {

    /** v1 sent the due date as "deadline". Kept for old mobile clients. */
    record TaskResponseV1(long id, String title, LocalDate deadline) {}

    private final TaskService tasks;

    TaskVersionedController(TaskService tasks) {
        this.tasks = tasks;
    }

    @GetMapping(path = "/api/tasks/{id}", version = "1")
    TaskResponseV1 getV1(@PathVariable long id) {
        TaskResponse task = tasks.get(id);
        return new TaskResponseV1(task.id(), task.title(), task.dueDate());
    }

    @GetMapping(path = "/api/tasks/{id}", version = "2")
    TaskResponse getV2(@PathVariable long id) {
        return tasks.get(id);
    }
}`,
          highlight: [20, 26],
          caption: 'Both versions share the service; only the DTO differs. A request with `API-Version: 3` gets a 400 "Invalid API version".',
        },
      ],
    },
  ],
  takeaways: [
    'Never return or bind JPA entities: they leak fields, trigger lazy loading during serialisation, recurse and allow mass assignment.',
    'Write one small record per use case (create, update, response, summary) rather than one DTO per entity.',
    'Map by hand with constructors or a mapper component; consider MapStruct only when there are many large mappings.',
    'Map inside the transactional service, and set `spring.jpa.open-in-view=false`.',
    'PATCH needs to tell "absent" from `null`: use JSON Merge Patch with `JsonNode`, or explicit command endpoints.',
    'Add fields freely, never remove or rename them; break with a new DTO and Spring Framework 7 API versioning.',
  ],
  interview: [
    {
      q: 'Why use DTOs instead of exposing JPA entities directly?',
      a: 'Entities model the database, DTOs model the API, and they change for different reasons. Exposing entities leaks internal fields, triggers lazy loading or `LazyInitializationException` during JSON serialisation, can recurse through bidirectional relations, and binding requests to entities lets clients set fields like ids or owners. DTOs also let the schema evolve without breaking clients. Records make DTOs cheap enough that there is no reason to skip them.',
    },
    {
      q: 'Where do you map between entities and DTOs?',
      a: 'At the service boundary, inside the transaction: the service loads entities, applies changes and returns response DTOs, so lazy associations are read while the persistence context is open and entities never reach the controller. I keep simple mappings as static factories on the record and move to a mapper component when mapping needs collaborators. In a stricter hexagonal design the controller maps between web DTOs and domain commands instead.',
    },
    {
      q: 'How do you implement PATCH in Spring?',
      a: 'The key problem is distinguishing a missing field from an explicit `null`, which a plain record cannot do. For general partial updates I use JSON Merge Patch: accept `application/merge-patch+json` as a `JsonNode`, apply only the fields present, validate the result and save. For business operations like completing or reassigning a task, I prefer explicit command endpoints, which carry intent and are easier to authorise and audit.',
    },
    {
      q: 'MapStruct or hand-written mapping?',
      a: 'MapStruct generates plain Java at compile time, so it is fast and reports unmapped fields at build time, which helps with many large DTOs. Hand mapping is explicit and easy to debug, and with records it is a constructor call. I start by hand and introduce MapStruct when mapping code becomes repetitive, and I avoid reflection-based mappers that fail only at runtime.',
    },
  ],
  quiz: [
    {
      q: 'A controller returns a `Task` entity whose `project` is `@ManyToOne(fetch = LAZY)`, with `spring.jpa.open-in-view=false`. What is the most likely result?',
      options: [
        'The JSON contains `"project": null`',
        'Jackson triggers lazy loading after the transaction ended, causing a `LazyInitializationException` or a serialisation error',
        'Spring automatically maps the entity to a DTO',
        'The `project` field is skipped because it is lazy',
      ],
      answer: 1,
      explain: 'Serialisation happens after the service transaction has closed. Without open-in-view there is no session to load the proxy, so it fails. With open-in-view on, it "works" by running extra queries during rendering, which is worse in production.',
    },
    {
      q: 'In a PATCH handler using a record `PatchTaskRequest(String description)`, how can you tell "client wants to clear the description" from "client did not mention it"?',
      options: [
        'Check `description == null`',
        'You can\'t with a plain record: both are `null`. Use a `JsonNode` (or a wrapper type) to check presence',
        'Use `Optional<String>`, which Jackson sets to `null` when absent and `Optional.empty()` when null',
        'Use `@JsonInclude(NON_NULL)` on the record',
      ],
      answer: 1,
      explain: 'A record component has one value, and both cases produce `null`. `JsonNode.has("description")` sees presence. Option 3 sounds clever but relies on subtle behaviour, and `Optional` fields go against Java conventions.',
    },
    {
      q: 'You add a new optional field `priority` to `CreateTaskRequest`. Is it a breaking change for existing clients?',
      options: [
        'Yes, every client must send it',
        'No: clients that don\'t send it get `null`, and nothing else changes',
        'Yes, Jackson rejects requests without it',
        'Only if the field is an enum',
      ],
      answer: 1,
      explain: 'An optional field with a wrapper or reference type is additive. It would break clients only if it were required (validated as `@NotNull`) or a primitive, which Jackson 3 rejects when missing.',
    },
    {
      q: 'Which of these is a risk of binding `@RequestBody Task task` directly to the entity?',
      options: [
        'Slower JSON parsing',
        'A client can set fields it should not control, such as `ownerId` or `version`',
        'Records cannot be used anywhere in the application',
        'Spring refuses to bind entities',
      ],
      answer: 1,
      explain: 'This is mass assignment: any field Jackson can set becomes client-controlled. A request DTO lists exactly the fields a client may send, and the mapper decides the rest.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: API Versioning',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html',
    },
    {
      title: 'Spring Boot reference: Data Access, open-in-view (Using Spring Data Repositories / JPA)',
      url: 'https://docs.spring.io/spring-boot/reference/data/sql.html',
    },
    { title: 'RFC 7396: JSON Merge Patch', url: 'https://www.rfc-editor.org/rfc/rfc7396' },
    { title: 'MapStruct reference guide', url: 'https://mapstruct.org/documentation/stable/reference/html/' },
  ],
  related: ['spring/validation', 'spring/jpa-entities', 'spring/fetching-and-n-plus-one', 'spring/transactions', 'build/services-and-dtos'],
  glossary: [
    {
      term: 'DTO',
      definition: 'Data transfer object: a type, usually a record in modern Java, that only carries data across a boundary such as an HTTP API.',
    },
    {
      term: 'Mass assignment',
      definition: 'A vulnerability where a client sets fields it should not control because request data is bound directly to a domain or persistence object.',
    },
    {
      term: 'JSON Merge Patch',
      definition: 'RFC 7396 partial update format: fields present in the patch replace the target\'s values, `null` removes them, absent fields are left unchanged.',
    },
  ],
};

export default lesson;

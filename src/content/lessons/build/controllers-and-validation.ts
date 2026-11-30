import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'controllers-and-validation',
  title: '5 · Controllers and validation',
  summary: 'Put a REST API in front of TaskFlow\'s services: thin controllers for users, projects and tasks, Bean Validation on the request records, 201 Created with a Location header, PATCH for status changes, and a full walk through the API with real requests and responses.',
  level: 'intermediate',
  minutes: 18,
  objectives: [
    'Design TaskFlow\'s endpoints: resources, nested collections and command sub-resources like `/status`',
    'Add Jakarta Bean Validation constraints to request records and trigger them with `@Valid`',
    'Write thin controllers that return `201 Created` with a `Location` header, `200` and `204`',
    'Drive the whole API with HTTP requests and read what Spring answers, errors included',
  ],
  prerequisites: ['build/services-and-dtos', 'spring/rest-controllers', 'spring/validation'],
  sections: [
    {
      id: 'api-design',
      title: 'The endpoints',
      blocks: [
        {
          type: 'p',
          text: 'Decide the URLs before writing the controllers. Resources are plural nouns; a collection that only exists inside a parent is nested under it; an operation with its own rules gets its own small sub-resource instead of hiding inside a generic update.',
        },
        {
          type: 'table',
          head: ['Method and path', 'Body', 'Answer'],
          rows: [
            ['`POST /api/users`', '`CreateUserRequest`', '`201` + `Location`, `UserResponse`'],
            ['`GET /api/users`, `GET /api/users/{id}`', '', '`200`'],
            ['`POST /api/projects`', '`CreateProjectRequest`', '`201` + `Location`, `ProjectResponse`'],
            ['`GET /api/projects`', '', '`200`, `ProjectSummary[]` with task counts'],
            ['`GET`, `PUT`, `DELETE /api/projects/{id}`', '`UpdateProjectRequest` for `PUT`', '`200`, `200`, `204`'],
            ['`POST /api/projects/{projectId}/tasks`', '`CreateTaskRequest`', '`201`, `Location: /api/tasks/{id}`'],
            ['`GET /api/projects/{projectId}/tasks`', '', '`200`, `TaskResponse[]` (one SQL query)'],
            ['`GET`, `PUT`, `DELETE /api/tasks/{id}`', '`UpdateTaskRequest` for `PUT`', '`200`, `200`, `204`'],
            ['`PATCH /api/tasks/{id}/status`', '`{"status":"DONE"}`', '`200`, `TaskResponse`'],
            ['`PUT /api/tasks/{id}/assignee`', '`{"userId":2}`', '`200`, `TaskResponse`'],
            ['`DELETE /api/tasks/{id}/assignee`', '', '`200`, `TaskResponse` (unassigned)'],
          ],
          caption: 'Tasks are created and listed through their project, but a single task has its own URL: its id is unique, so `/api/tasks/7` is shorter and stable.',
        },
        {
          type: 'list',
          items: [
            '**`PATCH` for the status.** `PUT` replaces a whole resource; `PATCH` applies a partial change. Changing the status changes one aspect of a task and triggers its own rule (`completedAt`), so it is a `PATCH` on a dedicated `/status` path with a one-field body. Step 8 can also protect it separately.',
            '**`PUT`/`DELETE` on `/assignee`.** The assignee is modelled as a sub-resource: you put one there or remove it. Both answer the updated task so the client can redraw without another request. Both are idempotent, like the HTTP methods promise: assigning Karim twice leaves Karim assigned.',
            '**`PUT /api/tasks/{id}`** edits the details (title, description, priority, due date) and replaces all of them: a missing `description` means "no description".',
          ],
        },
      ],
    },
    {
      id: 'validation',
      title: 'Validate the input at the edge',
      blocks: [
        {
          type: 'p',
          text: 'The request records of step 4 now get their constraints. Bean Validation (Hibernate Validator 9.1, the `validation` starter) reads annotations on record components; `@Valid` on a controller parameter runs them before your method is called. This is the job `class-validator` decorators and a `ValidationPipe` do in NestJS. Replace the five request records and add two new ones.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateUserRequest.java',
          code: `package dev.taskflow.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateUserRequest(
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(max = 100) String displayName) {
}`,
          highlight: [8, 9],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateProjectRequest.java',
          code: `package dev.taskflow.project;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateProjectRequest(
        @NotBlank
        @Pattern(regexp = "[A-Za-z][A-Za-z0-9]{1,9}", message = "must be 2 to 10 letters or digits, starting with a letter")
        String code,
        @NotBlank @Size(max = 100) String name,
        @Size(max = 2000) String description) {
}`,
          highlight: [8, 9, 11, 12],
          caption: 'The regex is matched against the whole value. The service upper-cases it afterwards, so `web` becomes `WEB`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UpdateProjectRequest.java',
          code: `package dev.taskflow.project;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProjectRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 2000) String description) {
}`,
          highlight: [7, 8],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateTaskRequest.java',
          code: `package dev.taskflow.task;

import java.time.LocalDate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record CreateTaskRequest(
        @NotBlank @Size(max = 200) String title,
        @Size(max = 2000) String description,
        TaskPriority priority,
        LocalDate dueDate,
        @Positive Long assigneeId) {
}`,
          highlight: [10, 11, 14],
          caption: '`priority` stays optional (the service defaults it to `MEDIUM`); `@Positive` rejects `0` and negative ids before any query runs.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UpdateTaskRequest.java',
          code: `package dev.taskflow.task;

import java.time.LocalDate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateTaskRequest(
        @NotBlank @Size(max = 200) String title,
        @Size(max = 2000) String description,
        @NotNull TaskPriority priority,
        LocalDate dueDate) {
}`,
          highlight: [10, 11, 12],
          caption: 'On a full replacement the priority is required: `PUT` without it would be ambiguous.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ChangeStatusRequest.java',
          code: `package dev.taskflow.task;

import jakarta.validation.constraints.NotNull;

public record ChangeStatusRequest(@NotNull TaskStatus status) {
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'AssignTaskRequest.java',
          code: `package dev.taskflow.task;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record AssignTaskRequest(@NotNull @Positive Long userId) {
}`,
          caption: 'Two web-only records: the services take a plain `TaskStatus` and `Long`.',
        },
        {
          type: 'table',
          head: ['Check', 'Where', 'Fails with'],
          rows: [
            ['JSON is well-formed, `"status"` is a real `TaskStatus`, `"2026-12-15"` is a date', 'Jackson, before validation', '`400`'],
            ['`title` not blank, `code` matches the pattern, `userId` present and positive', 'Bean Validation (`@Valid`)', '`400`'],
            ['Project 999 exists, the task is not done, the due date is not in the past', 'service and entity (step 4)', 'domain exception, `404`/`409`/`422` from step 6'],
          ],
          caption: 'Shape at the edge, rules in the domain. A constraint annotation must never need the database or the clock.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '`@NotNull` vs `@NotBlank` vs nothing',
          text: '`@NotBlank` (strings) rejects `null`, `""` and `"   "`; `@NotNull` only rejects `null`; `@Size` and `@Pattern` **accept** `null`, so an optional field needs nothing more than its size. Remember that a missing JSON property arrives as `null` in a record component, and that a missing **primitive** (`int`, `long`) is a `400` from Jackson 3 before validation runs: use wrapper types (`Long`) for optional numbers.',
        },
      ],
    },
    {
      id: 'controllers',
      title: 'Three thin controllers',
      blocks: [
        {
          type: 'compare',
          title: 'The same create endpoint',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Controller('api/users')
export class UserController {
  constructor(private readonly users: UserService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateUserDto, @Res({ passthrough: true }) res: Response) {
    const user = await this.users.create(dto);
    res.location(\`/api/users/\${user.id}\`);
    return user;
  }
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `@RestController
@RequestMapping("/api/users")
class UserController {

    @PostMapping
    ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest request) {
        var user = users.create(request);
        var location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(user.id()).toUri();
        return ResponseEntity.created(location).body(user);
    }
}`,
          },
          note: 'Two Spring habits. `@Valid` is per parameter: without it the constraints are ignored (NestJS\'s global `ValidationPipe` has no exact equivalent). `ResponseEntity` is how a handler sets the status and headers at run time; `created(uri)` means `201` plus `Location`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserController.java',
          code: `package dev.taskflow.user;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/users")
class UserController {

    private final UserService users;

    UserController(UserService users) {
        this.users = users;
    }

    @PostMapping
    ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest request) {
        var user = users.create(request);
        var location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(user.id()).toUri();
        return ResponseEntity.created(location).body(user);
    }

    @GetMapping
    List<UserResponse> list() {
        return users.list();
    }

    @GetMapping("/{id}")
    UserResponse get(@PathVariable Long id) {
        return users.get(id);
    }
}`,
          caption: '`user/UserController.java`. Package-private class and methods: Spring MVC calls them by reflection, nobody else should.',
        },
        {
          type: 'p',
          text: '`ServletUriComponentsBuilder.fromCurrentRequest()` starts from the URL of the current request (`http://localhost:8080/api/users`) and appends `/{id}`, so the `Location` is absolute and right whatever the host. Each controller method does three things at most: unpack HTTP, call one service method, pack HTTP. No `try/catch`, no repository, no business rule. See [thin controllers](/spring/rest-controllers/#thin-controllers).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectController.java',
          code: `package dev.taskflow.project;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/projects")
class ProjectController {

    private final ProjectService projects;

    ProjectController(ProjectService projects) {
        this.projects = projects;
    }

    @PostMapping
    ResponseEntity<ProjectResponse> create(@Valid @RequestBody CreateProjectRequest request) {
        var project = projects.create(request);
        var location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(project.id()).toUri();
        return ResponseEntity.created(location).body(project);
    }

    @GetMapping
    List<ProjectSummary> list() {
        return projects.list();
    }

    @GetMapping("/{id}")
    ProjectResponse get(@PathVariable Long id) {
        return projects.get(id);
    }

    @PutMapping("/{id}")
    ProjectResponse update(@PathVariable Long id, @Valid @RequestBody UpdateProjectRequest request) {
        return projects.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id) {
        projects.delete(id);
    }
}`,
          caption: '`project/ProjectController.java`. A `void` method with `@ResponseStatus(NO_CONTENT)` answers `204` with no body.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package dev.taskflow.task;

import java.util.List;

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

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api")
class TaskController {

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
    List<TaskResponse> listByProject(@PathVariable Long projectId) {
        return tasks.listByProject(projectId);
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
          highlight: [22, 31, 35, 36, 37, 55, 60, 65],
          caption: '`task/TaskController.java`. One class for both URL families; the `Location` of a new task is built from the context path because it is not under the request URL.',
        },
      ],
    },
    {
      id: 'try-it',
      title: 'Check it works: walk through the API',
      blocks: [
        {
          type: 'p',
          text: 'Start the app (`./gradlew bootRun`; Docker Compose starts PostgreSQL for you) and send these requests in order, from IntelliJ\'s HTTP client (save them in a `taskflow.http` file), the VS Code REST Client, or `curl -i`. The responses below are real; your timestamps differ, and the JSON is formatted for reading.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST http://localhost:8080/api/users
Content-Type: application/json

{"email": "Amal@TaskFlow.dev", "displayName": "Amal Idrissi"}`,
          output: `HTTP/1.1 201
Location: http://localhost:8080/api/users/1
Content-Type: application/json

{
  "id": 1,
  "email": "amal@taskflow.dev",
  "displayName": "Amal Idrissi",
  "createdAt": "2026-11-28T22:50:46.422Z"
}`,
          caption: 'The email was normalised by the service. Create Karim the same way (`karim@taskflow.dev`, "Karim Benali"): he gets id 2.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST http://localhost:8080/api/projects
Content-Type: application/json

{"code": "web", "name": "Website relaunch", "description": "New marketing site for the spring campaign"}`,
          output: `HTTP/1.1 201
Location: http://localhost:8080/api/projects/1
Content-Type: application/json

{
  "id": 1,
  "code": "WEB",
  "name": "Website relaunch",
  "description": "New marketing site for the spring campaign",
  "createdAt": "2026-11-28T22:50:46.540Z",
  "updatedAt": "2026-11-28T22:50:46.540Z"
}`,
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST http://localhost:8080/api/projects/1/tasks
Content-Type: application/json

{"title": "Write the pricing page", "priority": "HIGH", "dueDate": "2026-12-15", "assigneeId": 1}`,
          output: `HTTP/1.1 201
Location: http://localhost:8080/api/tasks/1
Content-Type: application/json

{
  "id": 1,
  "projectId": 1,
  "title": "Write the pricing page",
  "description": null,
  "status": "TODO",
  "priority": "HIGH",
  "dueDate": "2026-12-15",
  "assignee": { "id": 1, "displayName": "Amal Idrissi" },
  "createdAt": "2026-11-28T22:50:46.636Z",
  "updatedAt": "2026-11-28T22:50:46.636Z",
  "completedAt": null
}`,
          caption: 'Pick a due date after today. Add two more: `{"title": "Choose the hero image"}` (no priority: it becomes `MEDIUM`) and `{"title": "Fix the footer links", "assigneeId": 2}`.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/api/projects`,
          output: `HTTP/1.1 200
Content-Type: application/json

[ { "id": 1, "code": "WEB", "name": "Website relaunch", "taskCount": 3, "openTaskCount": 3 } ]`,
          caption: 'The projection from step 3. `GET /api/projects/1/tasks` returns the three tasks with their assignees, and with `--args=\'--logging.level.org.hibernate.SQL=debug\'` you see a single `select … left join users …`.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `PATCH http://localhost:8080/api/tasks/1/status
Content-Type: application/json

{"status": "DONE"}`,
          output: `HTTP/1.1 200
Content-Type: application/json

{
  "id": 1,
  "projectId": 1,
  "title": "Write the pricing page",
  "description": null,
  "status": "DONE",
  "priority": "HIGH",
  "dueDate": "2026-12-15",
  "assignee": { "id": 1, "displayName": "Amal Idrissi" },
  "createdAt": "2026-11-28T22:50:46.636Z",
  "updatedAt": "2026-11-28T22:50:46.761Z",
  "completedAt": "2026-11-28T22:50:46.761Z"
}`,
          caption: 'The SQL log shows `update tasks set … version=? where id=? and version=?`: the optimistic lock from step 2 at work, written at commit by dirty checking.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `PUT http://localhost:8080/api/projects/1
Content-Type: application/json

{"name": "Website relaunch 2027", "description": null}

###

DELETE http://localhost:8080/api/tasks/3`,
          output: `HTTP/1.1 200
Content-Type: application/json

{ "id": 1, "code": "WEB", "name": "Website relaunch 2027", "description": null,
  "createdAt": "2026-11-28T22:50:46.540Z", "updatedAt": "2026-11-28T22:50:46.889Z" }

HTTP/1.1 204`,
          caption: '`###` separates requests in an `.http` file. `DELETE /api/projects/1` would answer `204` too, and PostgreSQL would delete the project\'s tasks with it.',
        },
      ],
    },
    {
      id: 'errors-today',
      title: 'What errors look like today',
      blocks: [
        {
          type: 'p',
          text: 'Now send bad requests. Validation and JSON errors are handled by Spring MVC itself, but the answer says almost nothing:',
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST http://localhost:8080/api/projects
Content-Type: application/json

{"code": "x", "name": ""}

###

PATCH http://localhost:8080/api/tasks/2/status
Content-Type: application/json

{"status": "FINISHED"}`,
          output: `HTTP/1.1 400
Content-Type: application/json

{"timestamp":"2026-11-28T22:50:46.835Z","status":400,"error":"Bad Request","path":"/api/projects"}

HTTP/1.1 400
Content-Type: application/json

{"timestamp":"2026-11-28T22:50:46.876Z","status":400,"error":"Bad Request","path":"/api/tasks/2/status"}`,
          caption: 'The log says why (`MethodArgumentNotValidException` for the first, `Cannot deserialize value of type TaskStatus from String "FINISHED"` for the second), but the client is told nothing.',
        },
        {
          type: 'p',
          text: 'And the domain exceptions of step 4 are not mapped to HTTP yet, so Spring treats them as bugs:',
        },
        {
          type: 'code',
          lang: 'http',
          code: `PUT http://localhost:8080/api/tasks/1/assignee
Content-Type: application/json

{"userId": 2}

###

GET http://localhost:8080/api/projects/999`,
          output: `HTTP/1.1 500
Content-Type: application/json

{"timestamp":"2026-11-28T22:50:46.807Z","status":500,"error":"Internal Server Error","path":"/api/tasks/1/assignee"}

HTTP/1.1 500
Content-Type: application/json

{"timestamp":"2026-11-28T22:50:46.864Z","status":500,"error":"Internal Server Error","path":"/api/projects/999"}`,
          caption: 'In the log: `ConflictException: Task 1 is done; reopen it before changing the assignee` and `NotFoundException: Project 999 not found`, each with an ERROR stack trace.',
        },
        {
          type: 'p',
          text: 'The rules work: the done task was **not** reassigned, the unknown project was **not** invented, a past due date (`"dueDate": "2026-01-01"`) is refused, and so is a second project with code `WEB`. Only the answers are wrong: a client can\'t tell a typo from a server crash. Reopen the task (`PATCH …/status` with `IN_PROGRESS`) and the same `PUT …/assignee` returns `200` with Karim as assignee.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Fixed in the next step',
          text: 'Step 6 adds one `@RestControllerAdvice` that turns every one of these into an RFC 9457 Problem Details response: `400` with the list of invalid fields, `404`, `409` for the done task and the duplicate code, `422` for the past due date. You will resend exactly these requests and compare.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** a working REST API: sixteen endpoints over three services, validated input, correct `201`/`200`/`204` answers with `Location` headers, and a task list that costs one query. Commit: `git add . && git commit -m "Add REST controllers and validation"`. **Next**, in [Error handling](/build/error-handling/), every failure gets a precise, consistent answer.',
        },
      ],
    },
  ],
  takeaways: [
    'Plural resources, nested collections for things that only exist in a parent, and small sub-resources (`/status`, `/assignee`) for operations with their own rules.',
    'Constraints go on request records; `@Valid` on the `@RequestBody` parameter runs them before the handler, and invalid input never reaches a service.',
    'Validate shape at the edge, enforce rules in services and entities: annotations must not need the database or the clock.',
    '`ResponseEntity.created(location).body(dto)` for `201` + `Location`; `@ResponseStatus(NO_CONTENT)` on a `void` method for `204`.',
    'Before step 6, invalid input is a bare `400` and every domain exception a `500`: the rules hold, the answers don\'t yet.',
  ],
  interview: [
    {
      q: 'What does `@Valid` do on a `@RequestBody` parameter, and what happens when validation fails?',
      a: 'After Jackson has converted the body to the record, Spring MVC runs Bean Validation on it, cascading into nested objects marked `@Valid`. If any constraint fails, the handler is not called and Spring throws `MethodArgumentNotValidException`, which by default becomes a `400` with no field details. In a real API I handle it in a `@RestControllerAdvice` (or `ResponseEntityExceptionHandler`) and return Problem Details listing each field and message.',
    },
    {
      q: 'How would you model changing a task\'s status in a REST API, and why?',
      a: 'As `PATCH /tasks/{id}/status` with `{"status":"DONE"}` returning the updated task. It is a partial change with its own rules, completion time, permissions, maybe an event, so a dedicated operation keeps it explicit instead of being one field among many in a generic update. `PUT /tasks/{id}` remains for replacing the editable details. An alternative is JSON Merge Patch on the task itself, which is more generic but makes each field\'s rules harder to see.',
    },
    {
      q: 'Why return `201 Created` with a `Location` header from a POST?',
      a: '`201` tells the client a new resource exists, which is more precise than `200`, and `Location` gives its canonical URL, so the client doesn\'t have to know how URLs are built. Returning the created representation in the body as well saves a follow-up `GET`. In Spring, `ResponseEntity.created(uri).body(dto)` does both, and `ServletUriComponentsBuilder` builds the URI from the current request so it is correct behind any host.',
    },
    {
      q: 'Where should "a due date can\'t be in the past" be checked: a validation annotation or the service?',
      a: 'In the service. Bean Validation is for the shape of the input and should be stateless: `@FutureOrPresent` would depend on the validator\'s clock, which is awkward to control in tests. The rule also has a subtlety: an existing past due date may stay when other fields are edited, which only the service can know because it sees the current task. So annotations check format and the service checks business rules with the injected `Clock`.',
    },
  ],
  quiz: [
    {
      q: 'You forget `@Valid` on `@RequestBody CreateProjectRequest request`. What happens on `{"code": "x", "name": ""}`?',
      options: [
        '`400 Bad Request`, Spring validates request bodies automatically',
        'The constraints are ignored and the service is called with the invalid data',
        'The application fails to start',
        '`422 Unprocessable Content`',
      ],
      answer: 1,
      explain: 'Constraint annotations do nothing on their own; `@Valid` (or `@Validated`) on the parameter is what triggers validation of a request body. Without it the invalid record reaches the service.',
    },
    {
      q: 'Which constraint accepts a missing (`null`) `description` but rejects one of 3,000 characters?',
      options: ['`@NotBlank @Size(max = 2000)`', '`@NotNull @Size(max = 2000)`', '`@Size(max = 2000)`', '`@NotEmpty`'],
      answer: 2,
      explain: '`@Size` considers `null` valid, so on its own it makes the field optional but bounded. Adding `@NotBlank` or `@NotNull` would make it required.',
    },
    {
      q: 'What does `POST /api/projects/1/tasks` return as `Location` in TaskFlow?',
      options: [
        '`http://localhost:8080/api/projects/1/tasks/4`',
        '`http://localhost:8080/api/tasks/4`',
        'No `Location`: only the body',
        '`/tasks/4`',
      ],
      answer: 1,
      explain: 'A task\'s canonical URL is `/api/tasks/{id}`, so the controller builds it from the context path (`fromCurrentContextPath()`) instead of appending to the request URL as the users and projects controllers do.',
    },
    {
      q: 'Before step 6, `GET /api/projects/999` returns `500`. Why?',
      options: [
        'The query fails because the id doesn\'t exist',
        '`NotFoundException` is an unhandled exception, and Spring treats unhandled exceptions as server errors',
        'Path variables can\'t be `Long`',
        'The transaction is read-only',
      ],
      answer: 1,
      explain: 'The service throws `NotFoundException`, a plain runtime exception with no `@ResponseStatus` and no handler yet, so the error handling falls back to `500`. Step 6 maps it to `404`.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: Validation in Spring MVC',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html',
    },
    {
      title: 'Spring Framework reference: ResponseEntity',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html',
    },
    {
      title: 'Spring Framework reference: Mapping requests',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html',
    },
    { title: 'RFC 5789: PATCH method for HTTP', url: 'https://www.rfc-editor.org/rfc/rfc5789' },
  ],
  related: ['spring/rest-controllers', 'spring/validation', 'spring/responses-and-status-codes', 'spring/request-data', 'principles/rest-api-design'],
  glossary: [
    {
      term: 'Location header',
      definition: 'The response header that gives the URL of a newly created resource, sent with `201 Created`.',
    },
    {
      term: 'Sub-resource',
      definition: 'A resource addressed below another one (`/api/tasks/7/status`, `/api/tasks/7/assignee`), used to model one aspect or operation of its parent explicitly.',
    },
  ],
};

export default lesson;

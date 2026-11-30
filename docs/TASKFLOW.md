# TaskFlow: the capstone codebase

The `build` track ("Build your first API") builds one Spring Boot API, **TaskFlow**, from an empty
folder to a tested, secured, shipped service. This document is the design every step follows.
Steps 1–5 are written (`src/content/lessons/build/*.ts`); steps 6–10 must build on exactly the
files listed here.

Verification reminder: `npm run verify:snippets -- --lesson build/<slug>` compiles step N's
`spring` snippets together with all `spring` snippets of steps 1..N-1 (same package + file name:
the latest version wins). So every Java file is shown complete with its `package` line, a changed
file is shown again in full (use `highlight`), and no step may use a file that no earlier step
showed. Main and test files compile in one source tree, so test class names must not clash with
main ones.

## 1. Stack and coordinates

| Thing | Value |
|---|---|
| Spring Boot / Java | 4.2.0 / 21 (Temurin) |
| Build | Gradle, **Groovy DSL** (`build.gradle`), wrapper Gradle 9.9.2 (what Initializr generates) |
| Group / artifact / name | `dev.taskflow` / `taskflow` / `taskflow` |
| Base package / main class | `dev.taskflow` / `dev.taskflow.TaskflowApplication` |
| Database | PostgreSQL 18 (`postgres:18-alpine`), local via `compose.yaml` + `spring-boot-docker-compose` |
| Migrations | Flyway (`spring-boot-starter-flyway` + `flyway-database-postgresql`) |
| Tests | JUnit 6, AssertJ, Mockito, Testcontainers 2.0 (`postgres:18-alpine`, same image as dev) |
| Port | 8080 (default) |

Initializr command (step 1 shows it and the equivalent web form):

```bash
curl https://start.spring.io/starter.zip \
  -d type=gradle-project -d language=java -d bootVersion=4.2.0 -d javaVersion=21 \
  -d groupId=dev.taskflow -d artifactId=taskflow -d name=taskflow -d packageName=dev.taskflow \
  -d packaging=jar \
  -d dependencies=web,validation,data-jpa,flyway,postgresql,docker-compose,actuator,testcontainers \
  -o taskflow.zip
```

### `build.gradle` after step 1 (exactly what Initializr generated, unchanged)

```groovy
plugins {
	id 'java'
	id 'org.springframework.boot' version '4.2.0'
	id 'io.spring.dependency-management' version '1.1.7'
}

group = 'dev.taskflow'
version = '0.0.1-SNAPSHOT'

java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(21)
	}
}

repositories {
	mavenCentral()
}

dependencies {
	implementation 'org.springframework.boot:spring-boot-starter-actuator'
	implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
	implementation 'org.springframework.boot:spring-boot-starter-flyway'
	implementation 'org.springframework.boot:spring-boot-starter-validation'
	implementation 'org.springframework.boot:spring-boot-starter-webmvc'
	implementation 'org.flywaydb:flyway-database-postgresql'
	developmentOnly 'org.springframework.boot:spring-boot-docker-compose'
	runtimeOnly 'org.postgresql:postgresql'
	testImplementation 'org.springframework.boot:spring-boot-starter-actuator-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-data-jpa-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-flyway-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-validation-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
	testImplementation 'org.springframework.boot:spring-boot-testcontainers'
	testImplementation 'org.testcontainers:testcontainers-junit-jupiter'
	testImplementation 'org.testcontainers:testcontainers-postgresql'
	testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
	useJUnitPlatform()
}
```

Planned changes (later steps show the full new `build.gradle`):

- **Step 8** adds `implementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server'`
  and `testImplementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server-test'`
  (the resource-server starter brings `spring-boot-starter-security`; Initializr id `oauth2-resource-server`).
- **Step 10** may add `springdoc-openapi-starter-webmvc-ui:3.2.1` (optional) and packaging
  (`./gradlew bootJar`, `bootBuildImage` or a Dockerfile).

Security is deliberately **not** added in step 1: with it on the classpath every endpoint would
answer 401 until step 8.

### Files at the project root (step 1)

- `compose.yaml`:

```yaml
services:
  postgres:
    image: 'postgres:18-alpine'
    environment:
      - 'POSTGRES_DB=taskflow'
      - 'POSTGRES_USER=taskflow'
      - 'POSTGRES_PASSWORD=secret'
    ports:
      - '5432'
```

  `'5432'` publishes the container port on a **random** host port; Boot's Docker Compose support
  discovers it and creates the `DataSource` connection details from the `postgres` image name.
  No `spring.datasource.*` is needed in dev. Default lifecycle: `docker compose up` on start,
  `docker compose stop` on shutdown (data survives restarts; `docker compose down` wipes it).
- `.gitignore`: Initializr's, plus `.env` and `*.log` (step 1 shows the addition).
- `application.properties` is deleted and replaced by `src/main/resources/application.yml`.

### `src/main/resources/application.yml` (state after step 2; no change in steps 3–5)

```yaml
spring:
  application:
    name: taskflow
  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate
```

Step 1 has only `spring.application.name` and `spring.jpa.open-in-view: false`; step 2 adds
`ddl-auto: validate`. Step 6 adds `spring.mvc.problemdetails.enabled: true` (see §6).
For SQL logging the lessons use a command-line flag, not a file change:
`./gradlew bootRun --args='--logging.level.org.hibernate.SQL=debug'`.

## 2. Packages (package by feature)

```
dev.taskflow
├── TaskflowApplication.java            @SpringBootApplication (generated)
├── common/                             cross-cutting, no feature logic
│   ├── ClockConfig.java                @Bean Clock (step 4)
│   ├── DomainException.java            sealed base (step 4)
│   ├── NotFoundException.java          → 404 (step 4)
│   ├── ConflictException.java          → 409 (step 4)
│   └── BusinessRuleException.java      → 422 (step 4)
├── user/
│   ├── User.java                       entity (step 2)
│   ├── UserRepository.java             (step 3)
│   ├── UserService.java                (step 4)
│   ├── UserResponse.java               (step 4)
│   ├── CreateUserRequest.java          (step 4 plain, step 5 with constraints)
│   └── UserController.java             (step 5)
├── project/
│   ├── Project.java                    entity (step 2)
│   ├── ProjectRepository.java          (step 3)
│   ├── ProjectSummary.java             record projection (step 3)
│   ├── ProjectService.java             (step 4)
│   ├── ProjectResponse.java            (step 4)
│   ├── CreateProjectRequest.java       (step 4 plain, step 5 with constraints)
│   ├── UpdateProjectRequest.java       (step 4 plain, step 5 with constraints)
│   └── ProjectController.java          (step 5)
└── task/
    ├── Task.java                       entity (step 2; step 4 adds the "done" rule)
    ├── TaskStatus.java                 enum TODO, IN_PROGRESS, DONE (step 2)
    ├── TaskPriority.java               enum LOW, MEDIUM, HIGH (step 2)
    ├── TaskRepository.java             (step 3)
    ├── TaskService.java                (step 4)
    ├── TaskResponse.java               with nested record Assignee (step 4)
    ├── CreateTaskRequest.java          (step 4 plain, step 5 with constraints)
    ├── UpdateTaskRequest.java          (step 4 plain, step 5 with constraints)
    ├── ChangeStatusRequest.java        (step 5)
    ├── AssignTaskRequest.java          (step 5)
    └── TaskController.java             (step 5)

src/test/java/dev/taskflow
├── TaskflowApplicationTests.java       generated @SpringBootTest + @Import(TestcontainersConfiguration) (step 1)
├── TestcontainersConfiguration.java    made **public**, image pinned to postgres:18-alpine (step 1)
├── TestTaskflowApplication.java        generated: run the app with a Testcontainers DB (step 1)
└── task/
    ├── TaskRepositoryTest.java         @DataJpaTest, fetch join = 1 statement (step 3)
    └── TaskTest.java                   plain unit test of the entity rules (step 4)

src/main/resources
├── application.yml
└── db/migration/V1__create_schema.sql  (step 2)
```

Visibility rules used so far: entities, repositories, services, DTO records and exceptions are
`public` (other features and tests use them); controllers and `ClockConfig` are package-private
(nobody calls them). `TaskService` injects `ProjectRepository` and `UserRepository` directly
(pragmatic cross-feature reads; the lesson names the trade-off).

## 3. Domain model and database

All ids are `Long` with `GenerationType.IDENTITY` (`bigint generated by default as identity`).
All timestamps are `Instant` ↔ `timestamptz`; they come from the injected `Clock` (never
`Instant.now()`), passed into entity constructors and methods as `now`. Entities have a
`protected` no-arg constructor, a public constructor for valid creation, getters, **no setters**,
and intention-named methods. Column names come from Boot's default snake_case naming
(`displayName` → `display_name`), so `@Column(name = ...)` is not used. No bidirectional
associations: `Task` → `Project` and `Task` → `User` are unidirectional `@ManyToOne(fetch = LAZY)`.
No `equals`/`hashCode` on entities (not needed: no entity is put in a `Set`).

| Entity (table) | Fields |
|---|---|
| `User` (`users`) | `id`, `email` (lower-cased by the service, unique), `displayName`, `createdAt` |
| `Project` (`projects`) | `id`, `code` (upper-cased, unique, `updatable = false`), `name`, `description?`, `createdAt`, `updatedAt` |
| `Task` (`tasks`) | `id`, `project` (LAZY, required, `updatable = false`), `title`, `description?`, `status` (`TaskStatus`, STRING), `priority` (`TaskPriority`, STRING), `dueDate?` (`LocalDate`), `assignee?` (LAZY `User`), `createdAt`, `updatedAt`, `completedAt?`, `@Version long version` |

Entity methods:
- `Project.update(name, description, now)`.
- `Task(project, title, description, priority, dueDate, now)` → status `TODO`.
- `Task.updateDetails(title, description, priority, dueDate, now)`.
- `Task.changeStatus(newStatus, now)`: no-op if unchanged; sets `completedAt = now` when it becomes
  `DONE`, clears it otherwise.
- `Task.assignTo(user, now)` / `Task.unassign(now)`: from step 4 both call `requireOpen()`, which
  throws `ConflictException("task-done", "Task <id> is done; reopen it before changing the assignee")`.

### `V1__create_schema.sql` (step 2)

```sql
create table users (
    id           bigint generated by default as identity primary key,
    email        varchar(254) not null,
    display_name varchar(100) not null,
    created_at   timestamptz  not null,
    constraint uq_users_email unique (email)
);

create table projects (
    id          bigint generated by default as identity primary key,
    code        varchar(10)   not null,
    name        varchar(100)  not null,
    description varchar(2000),
    created_at  timestamptz   not null,
    updated_at  timestamptz   not null,
    constraint uq_projects_code unique (code)
);

create table tasks (
    id           bigint generated by default as identity primary key,
    project_id   bigint        not null,
    title        varchar(200)  not null,
    description  varchar(2000),
    status       varchar(20)   not null,
    priority     varchar(10)   not null,
    due_date     date,
    assignee_id  bigint,
    created_at   timestamptz   not null,
    updated_at   timestamptz   not null,
    completed_at timestamptz,
    version      bigint        not null default 0,
    constraint fk_tasks_project  foreign key (project_id)  references projects (id) on delete cascade,
    constraint fk_tasks_assignee foreign key (assignee_id) references users (id)    on delete set null,
    constraint ck_tasks_status   check (status in ('TODO', 'IN_PROGRESS', 'DONE')),
    constraint ck_tasks_priority check (priority in ('LOW', 'MEDIUM', 'HIGH'))
);

create index ix_tasks_project_id  on tasks (project_id);
create index ix_tasks_assignee_id on tasks (assignee_id);
```

Migration numbering reserved for later steps (never edit V1 once applied):
- **V2** (step 8): `alter table users add column password_hash varchar(100);` and
  `alter table users add column role varchar(20) not null default 'USER'` with
  `check (role in ('USER', 'ADMIN'))`. `password_hash` nullable because existing dev rows have none.
- **V3** (step 9, if needed): indexes for filtering, e.g. `create index ix_tasks_project_status on tasks (project_id, status);`.

## 4. Repositories (step 3)

```java
public interface UserRepository extends JpaRepository<User, Long> {
    boolean existsByEmail(String email);
    List<User> findAllByOrderByDisplayNameAsc();
}

public interface ProjectRepository extends JpaRepository<Project, Long> {
    boolean existsByCode(String code);

    @Query("""
            select new dev.taskflow.project.ProjectSummary(
                p.id, p.code, p.name,
                count(t),
                count(case when t.status <> dev.taskflow.task.TaskStatus.DONE then 1 end))
            from Project p
            left join Task t on t.project = p
            group by p.id, p.code, p.name
            order by p.name
            """)
    List<ProjectSummary> findSummaries();
}

public record ProjectSummary(Long id, String code, String name, long taskCount, long openTaskCount) {}

public interface TaskRepository extends JpaRepository<Task, Long> {
    @Query("""
            select t from Task t
            left join fetch t.assignee
            where t.project.id = :projectId
            order by t.createdAt, t.id
            """)
    List<Task> findAllByProjectIdWithAssignee(Long projectId);
}
```

Facts checked on Hibernate 7.4 / PostgreSQL: the naive derived `findByProjectIdOrderByCreatedAtAscIdAsc`
plus reading `getAssignee().getDisplayName()` runs 1 + (distinct assignees) statements (users already
in the persistence context are not reloaded); the fetch join runs **1**. `task.getProject().getId()`
on the lazy proxy does **not** query `projects`. A typo in JPQL or a derived name fails at startup
(`QueryCreationException` … `Could not resolve attribute 'asignee'` / `No property 'emial' found for
type 'User'; Did you mean 'email'`).

Step 9 note: to page and filter tasks, add `JpaSpecificationExecutor<Task>` (or `Pageable` on a
query) and keep the assignee fetched, e.g. override `findAll(Specification, Pageable)` with
`@EntityGraph(attributePaths = "assignee")`, or add a `countQuery`. Show the full new
`TaskRepository`, keeping `findAllByProjectIdWithAssignee` (TaskRepositoryTest uses it) or
updating that test in the same step.

## 5. Services, DTOs, rules (step 4)

- `ClockConfig` (`common`, package-private `@Configuration(proxyBeanMethods = false)`):
  `@Bean Clock clock() { return Clock.tickMillis(ZoneOffset.UTC); }` — millisecond ticks so the
  `Instant` returned in a response equals what PostgreSQL stores (`timestamptz` keeps microseconds;
  Linux clocks give nanoseconds). Tests replace it with `Clock.fixed(...)`; bean overriding is off
  in Boot, so use a `@TestConfiguration` with `@Primary`, or construct services by hand in unit tests.
- Services: `@Service @Transactional(readOnly = true)` on the class, `@Transactional` on each
  write method. Services **return DTO records** (mapping happens inside the transaction, so lazy
  associations are readable; `open-in-view` is off). Updates rely on dirty checking (no `save()`).
- Mapping: static `from(Entity)` factory on each response record.
- Domain exceptions (`dev.taskflow.common`), all unchecked:

```java
public abstract sealed class DomainException extends RuntimeException
        permits NotFoundException, ConflictException, BusinessRuleException {
    protected DomainException(String code, String message)
    public String code()
}
public final class NotFoundException extends DomainException      // NotFoundException(String resource, Object id), code "not-found", message "Project 999 not found"
public final class ConflictException extends DomainException      // ConflictException(String code, String message)
public final class BusinessRuleException extends DomainException  // BusinessRuleException(String code, String message)
```

| Code | Exception | Thrown by | Message example |
|---|---|---|---|
| `not-found` | `NotFoundException` | every service `find…` | `Project 999 not found`, `Task 7 not found`, `User 3 not found` |
| `email-taken` | `ConflictException` | `UserService.create` | `Email amal@taskflow.dev is already registered` |
| `project-code-taken` | `ConflictException` | `ProjectService.create` | `Project code WEB is already used` |
| `task-done` | `ConflictException` | `Task.assignTo` / `Task.unassign` | `Task 1 is done; reopen it before changing the assignee` |
| `due-date-in-past` | `BusinessRuleException` | `TaskService.create` / `update` (update only if the date changed) | `Due date 2026-01-01 is in the past` |

The "today" for due dates is `LocalDate.now(clock)`, i.e. the UTC date.
Duplicate checks (`existsByEmail`, `existsByCode`) are racy; the unique constraints are the real
guard and raise `DataIntegrityViolationException` → step 6 should map it to 409 too.

Service API:

```java
UserService:    UserResponse create(CreateUserRequest); List<UserResponse> list(); UserResponse get(Long id)
ProjectService: ProjectResponse create(CreateProjectRequest); List<ProjectSummary> list();
                ProjectResponse get(Long id); ProjectResponse update(Long id, UpdateProjectRequest); void delete(Long id)
TaskService:    TaskResponse create(Long projectId, CreateTaskRequest); List<TaskResponse> listByProject(Long projectId);
                TaskResponse get(Long id); TaskResponse update(Long id, UpdateTaskRequest);
                TaskResponse changeStatus(Long id, TaskStatus); TaskResponse assign(Long id, Long userId);
                TaskResponse unassign(Long id); void delete(Long id)
```

DTO records (constraints added in step 5):

```java
record UserResponse(Long id, String email, String displayName, Instant createdAt)
record CreateUserRequest(@NotBlank @Email @Size(max = 254) String email, @NotBlank @Size(max = 100) String displayName)
record ProjectResponse(Long id, String code, String name, String description, Instant createdAt, Instant updatedAt)
record CreateProjectRequest(@NotBlank @Pattern(regexp = "[A-Za-z][A-Za-z0-9]{1,9}", message = "...") String code,
                            @NotBlank @Size(max = 100) String name, @Size(max = 2000) String description)
record UpdateProjectRequest(@NotBlank @Size(max = 100) String name, @Size(max = 2000) String description)
record TaskResponse(Long id, Long projectId, String title, String description, TaskStatus status,
                    TaskPriority priority, LocalDate dueDate, Assignee assignee,
                    Instant createdAt, Instant updatedAt, Instant completedAt)
    record Assignee(Long id, String displayName)            // nested in TaskResponse
record CreateTaskRequest(@NotBlank @Size(max = 200) String title, @Size(max = 2000) String description,
                         TaskPriority priority /* null → MEDIUM */, LocalDate dueDate, @Positive Long assigneeId)
record UpdateTaskRequest(@NotBlank @Size(max = 200) String title, @Size(max = 2000) String description,
                         @NotNull TaskPriority priority, LocalDate dueDate)
record ChangeStatusRequest(@NotNull TaskStatus status)
record AssignTaskRequest(@NotNull @Positive Long userId)
```

`TaskResponse` does not expose `version` (the `@Version` column protects concurrent transactions;
exposing it as an ETag / `If-Match` is an optional extension for step 6 or 9, not required).

## 6. HTTP API (step 5)

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/api/users` | `CreateUserRequest` | 201, `Location: /api/users/{id}`, `UserResponse` |
| GET | `/api/users` | | 200, `UserResponse[]` by display name |
| GET | `/api/users/{id}` | | 200, `UserResponse` |
| POST | `/api/projects` | `CreateProjectRequest` | 201, `Location: /api/projects/{id}`, `ProjectResponse` |
| GET | `/api/projects` | | 200, `ProjectSummary[]` by name |
| GET | `/api/projects/{id}` | | 200, `ProjectResponse` |
| PUT | `/api/projects/{id}` | `UpdateProjectRequest` | 200, `ProjectResponse` |
| DELETE | `/api/projects/{id}` | | 204 (tasks deleted by `on delete cascade`) |
| POST | `/api/projects/{projectId}/tasks` | `CreateTaskRequest` | 201, `Location: /api/tasks/{id}`, `TaskResponse` |
| GET | `/api/projects/{projectId}/tasks` | | 200, `TaskResponse[]` (fetch join, step 9 pages/filters it) |
| GET | `/api/tasks/{id}` | | 200, `TaskResponse` |
| PUT | `/api/tasks/{id}` | `UpdateTaskRequest` | 200, `TaskResponse` |
| PATCH | `/api/tasks/{id}/status` | `ChangeStatusRequest` | 200, `TaskResponse` |
| PUT | `/api/tasks/{id}/assignee` | `AssignTaskRequest` | 200, `TaskResponse` |
| DELETE | `/api/tasks/{id}/assignee` | | 200, `TaskResponse` (unassigned) |
| DELETE | `/api/tasks/{id}` | | 204 |

Controllers: `UserController` (`/api/users`), `ProjectController` (`/api/projects`), `TaskController`
(`@RequestMapping("/api")`, full paths on methods). Bodies are `@Valid @RequestBody`. Location:
`ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")` for users/projects,
`fromCurrentContextPath().path("/api/tasks/{id}")` for tasks.

JSON (Jackson 3 defaults, checked): `Instant` as `"2026-11-28T22:50:46.636Z"`, `LocalDate` as
`"2026-12-15"`, enums by name, nulls included (`"description":null`), `"assignee":{"id":1,"displayName":"Amal Idrissi"}`.

**Error responses at the end of step 5 (before step 6), real output:**
- Bean Validation failure / unreadable JSON (`"status":"FINISHED"`, `{}` for a `@NotNull`):
  `400 {"timestamp":"…","status":400,"error":"Bad Request","path":"/api/projects"}` (no details).
- Every `DomainException` (unknown id, done task reassigned, past due date, duplicate code):
  `500 {"timestamp":"…","status":500,"error":"Internal Server Error","path":"…"}` and an ERROR
  stack trace in the log. Step 5 tells the reader explicitly that step 6 fixes this.

## 7. Error format (step 6 plan)

RFC 9457 Problem Details everywhere, `Content-Type: application/problem+json`.

- `spring.mvc.problemdetails.enabled: true` (framework exceptions → ProblemDetail).
- `dev.taskflow.common.ApiExceptionHandler`: `@RestControllerAdvice` extending
  `ResponseEntityExceptionHandler`.
- One `@ExceptionHandler(DomainException.class)` with an exhaustive switch on the sealed type:
  `NotFoundException → 404`, `ConflictException → 409`, `BusinessRuleException → 422`
  (`HttpStatus.UNPROCESSABLE_CONTENT`; `UNPROCESSABLE_ENTITY` is the old name).
- `type`: `https://taskflow.dev/problems/<code>` (e.g. `…/problems/task-done`), `title` a short
  human phrase, `detail` the exception message, extra property `code`.
- Validation (`MethodArgumentNotValidException`, override `handleMethodArgumentNotValid`): 400,
  `type …/problems/validation`, property `errors: [{ "field": "code", "message": "…" }]`.
- `ObjectOptimisticLockingFailureException` → 409 `…/problems/concurrent-update`;
  `DataIntegrityViolationException` → 409 `…/problems/conflict` (no SQL in the detail).
- A catch-all `Exception` handler → 500 with a generic detail, logged once. Remember (content
  guide): a catch-all also catches `@ResponseStatus` exceptions, and `ProblemDetail.instance` is
  no longer filled in 7.1 (set it from the request if wanted).
- Show the step 5 HTTP calls again with their new answers.

## 8. Auth plan (step 8)

JWT **resource server** with **self-issued** tokens (no external IdP):

- Dependencies: see §1. V2 migration: `password_hash`, `role` (see §3). `User` gets
  `passwordHash` and `role` fields plus a constructor/`changePassword`; `CreateUserRequest` gets
  `@NotBlank @Size(min = 12, max = 128) String password`; `UserResponse` must **not** expose the hash.
- Registration stays `POST /api/users` (public). Login: `POST /api/auth/token` with
  `{ "email", "password" }` → `200 { "accessToken", "tokenType": "Bearer", "expiresIn": 3600 }`;
  wrong credentials → 401 Problem Details.
- Signing: HS256 with a secret from configuration (`taskflow.jwt.secret`, at least 32 bytes, from
  an env var `TASKFLOW_JWT_SECRET`; a dev default only in a `dev` profile or `.env`). Beans:
  `JwtEncoder` = `new NimbusJwtEncoder(new ImmutableSecret<>(key))`, `JwtDecoder` =
  `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build()`.
  Claims: `iss` `taskflow`, `sub` = user id, `email`, `scope` (`"USER"` or `"USER ADMIN"`), `exp` 1 h.
- `SecurityFilterChain`: stateless, CSRF off (no cookies), `permitAll` for `POST /api/users`,
  `POST /api/auth/token`, `GET /actuator/health`; `DELETE /api/projects/**` requires `SCOPE_ADMIN`;
  everything else authenticated; `oauth2ResourceServer(o -> o.jwt(...))`; 401/403 as Problem Details.
- Passwords: `PasswordEncoderFactories.createDelegatingPasswordEncoder()` (bcrypt).
- Add `GET /api/users/me` (current user from `@AuthenticationPrincipal Jwt`), optionally
  `GET /api/users/me/tasks` (needs a new derived query in `TaskRepository`).
- Name clash: our `dev.taskflow.user.User` vs Spring Security's
  `org.springframework.security.core.userdetails.User`; with a resource server you rarely need the
  latter. If you do, use its fully qualified name.
- Tests: `@WebMvcTest` + `spring-security-test` `jwt()` post-processor; existing web tests from
  step 7 must then send a JWT (update them in step 8 and show the new versions).

## 9. Tests plan (step 7)

Already present: `TaskflowApplicationTests` (context loads, Testcontainers), `TaskRepositoryTest`
(step 3), `TaskTest` (step 4). Step 7 adds, in `src/test/java/dev/taskflow/...`:

- `task/TaskServiceTest`: plain JUnit + Mockito (`@ExtendWith(MockitoExtension.class)`), a real
  `Clock.fixed(Instant.parse("2026-11-28T09:00:00Z"), ZoneOffset.UTC)`; due date in the past,
  default priority, unknown project → `NotFoundException`.
- `task/TaskControllerTest`: `@WebMvcTest(TaskController.class)` (package
  `org.springframework.boot.webmvc.test.autoconfigure`) + `@MockitoBean TaskService`
  (`org.springframework.test.context.bean.override.mockito`), with `MockMvcTester`; checks status
  codes, `Location`, JSON, Problem Details from step 6.
- `project/ProjectRepositoryTest`: `@DataJpaTest` (`org.springframework.boot.data.jpa.test.autoconfigure`)
  + `@Import(TestcontainersConfiguration.class)` for `findSummaries()` counts.
- An end-to-end `@SpringBootTest(webEnvironment = RANDOM_PORT)` with `RestTestClient` or MockMvc
  against Testcontainers: create user → project → task → done → reassign = 409.

Facts: `TestEntityManager` is `org.springframework.boot.jpa.test.autoconfigure.TestEntityManager`;
`@AutoConfigureTestDatabase` defaults to `Replace.NON_TEST`, so a `@ServiceConnection` container is
used by `@DataJpaTest` without `replace = NONE`. Docker Compose support is disabled in tests by
default (`spring.docker.compose.skip.in-tests`), so tests always use Testcontainers. Test class
names must differ from main class names (one compile tree in the verifier).

## 10. Ship it (step 10 plan)

`./gradlew bootJar` → `build/libs/taskflow-0.0.1-SNAPSHOT.jar`; image with `./gradlew bootBuildImage`
or a multi-stage Dockerfile (Temurin 21 JRE); config by env vars (`SPRING_DATASOURCE_URL`,
`SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `TASKFLOW_JWT_SECRET`); health probes
`/actuator/health/liveness` and `/readiness` (the health groups already show
`{"groups":["liveness","readiness"],"status":"UP"}` in step 1); behind a proxy
`server.request.header.forwarded.strategy=framework` so `Location` headers use the public host;
graceful shutdown is on by default. `spring-boot-docker-compose` is `developmentOnly`, so it is
not in the jar.

## 11. Lesson conventions used in steps 1–5

- `level: 'intermediate'`; each lesson ends with a `tip` callout titled **You built / Next** (what
  was built, the `git commit` line, a link to the next step) and has numbered "Check it works"
  lists or `bash`/`http` blocks whose `output` is the expected answer.
- HTTP examples use `lang: 'http'` with the response in `output` (status line, key headers, JSON
  formatted for reading), port 8080.
- The demo data of step 5, which step 6 replays: users 1 `amal@taskflow.dev` "Amal Idrissi" and
  2 `karim@taskflow.dev` "Karim Benali"; project 1 `WEB` "Website relaunch"; tasks 1 "Write the
  pricing page" (HIGH, due 2026-12-15, Amal), 2 "Choose the hero image" (MEDIUM, unassigned),
  3 "Fix the footer links" (Karim, deleted at the end). Failing calls shown in step 5:
  `POST /api/projects {"code":"x","name":""}` (400), `PATCH /api/tasks/2/status {"status":"FINISHED"}`
  (400), `PUT /api/tasks/1/assignee {"userId":2}` while task 1 is DONE (500 → 409 in step 6),
  `GET /api/projects/999` (500 → 404), past due date `2026-01-01` (500 → 422), duplicate code
  `WEB` (500 → 409).
- Step 4 contains a checked pitfall: without `@Transactional` on a write method, `create` fails
  with `cannot execute INSERT in a read-only transaction` and `update` returns the new data but
  writes nothing. Step 7 can turn that into a test that reads the row back.

## 12. How steps 1–5 were checked

The cumulative code was built as a real Initializr project (Boot 4.2.0, Gradle 9.9.2) and run with
`./gradlew bootRun` against a real PostgreSQL 16 (Docker is not available on the authoring
machine, so Compose was disabled and `SPRING_DATASOURCE_*` pointed to a local server). Flyway V1,
`ddl-auto: validate`, every HTTP example and response in step 5, the SQL in step 3, `TaskTest` and
`TaskRepositoryTest` (with the datasource pointed at that server instead of a container) ran for real.

## 13. Steps 6–10 as built

All code below ran in the scratch app (Boot 4.2.0, Gradle 9.9.2, PostgreSQL 16 instead of a container,
JVM with `-Duser.language=en`); `./gradlew test` = 21 tests green at the end of step 10. Lesson code is
generated from those files, so lessons and the run code are identical (except the scratch-only
`TestcontainersConfiguration`). Docker was not available: Testcontainers, the image and Compose were not run.

- **Step 6** adds `common/ApiExceptionHandler` (package-private, extends `ResponseEntityExceptionHandler`):
  sealed `switch` → 404 `Resource not found` / 409 `Conflict with the current state` / 422 `Business rule
  violated`; overrides `handleMethodArgumentNotValid` (400 `validation`, `errors[{field,message}]` sorted) and
  `handleHttpMessageNotReadable` (400 `malformed-body`, field + enum values from Jackson 3
  `MismatchedInputException`); `OptimisticLockingFailureException` → 409 `concurrent-update` (INFO log),
  `DataIntegrityViolationException` → 409 `conflict` (WARN log), catch-all → 500 `internal` (ERROR log).
  **No** `spring.mvc.problemdetails.enabled` (Boot's handler backs off when you declare your own subclass).
  Framework errors (405, 400 type mismatch, 404 no resource) have no `type` member (= `about:blank`).
  Checked races: 20 parallel duplicate POSTs → 1×201, 19×409 (some `conflict`); 20 parallel PUTs → some 409
  `concurrent-update`.
- **Step 7** adds `task/TaskServiceTest` (Mockito, `Clock.fixed`), `task/TaskControllerTest` (`@WebMvcTest`,
  `@MockitoBean`, `MockMvcTester`; asserts field names, not localised messages), `project/ProjectRepositoryTest`
  (`findSummaries` + unique constraint), `TaskflowApiTest` (`RANDOM_PORT`, `@AutoConfigureRestTestClient`,
  `truncate … restart identity` in `@BeforeEach`, read-back after PATCH). `build.gradle` gets
  `testLogging { events 'passed', 'skipped', 'failed' }`. Removing `@Transactional` from `changeStatus`
  makes the e2e test fail with `expected: DONE but was: TODO`.
- **Step 8** (deviations from §8): tokens carry `roles: ["USER"|"ADMIN"]` (not `scope`), mapped to `ROLE_`
  by a public static `SecurityConfig.jwtAuthenticationConverter()`; `sub` = user id, claims `iss=taskflow`,
  `email`, 1 h TTL; `NimbusJwtEncoder.withSecretKey(...)` builder (adds a `kid` header). Projects get an
  owner: `V2__add_passwords_roles_and_owners.sql` adds `users.password_hash` (nullable), `users.role`
  (default USER, check), `projects.owner_id` (FK, nullable) + index. `User` and `Project` keep their old
  constructors (no password / no owner) plus new ones; `Role` enum; `UserResponse` + `role`,
  `ProjectResponse` + `ownerId`; `CreateUserRequest` + `password` `@Size(min = 12, max = 72)` and a
  password-masking `toString()`; `UserService` rejects > 72 UTF-8 bytes (422 `password-too-long`).
  Package `security`: `JwtConfig` (secret base64 ≥ 32 bytes from `taskflow.jwt.secret`), `TokenService`
  (login with dummy-hash timing equalisation, `BadCredentialsException`), `AuthController`
  (`POST /api/auth/token`, local handler → 401 `bad-credentials`), `SecurityConfig` (public,
  `@EnableMethodSecurity`, stateless, CSRF off, permit POST users/token + GET health), 
  `ProblemDetailsSecurityHandler` (delegates to the Bearer entry point/denied handler for the header, then
  writes Problem Details). `common/Problems.of(...)` is the shared builder; `ApiExceptionHandler` rethrows
  `AccessDeniedException`/`AuthenticationException`. `project/ProjectAccess` (`@projectAccess.isOwner`) +
  `ProjectRepository.findOwnerId`; `ProjectService.update/delete` are
  `@PreAuthorize("hasRole('ADMIN') or @projectAccess.isOwner(#id, authentication)")`; task endpoints are for
  any authenticated user. `GET /api/users/me`. `application.yml` imports `optional:file:.env[.properties]`
  and sets `taskflow.jwt.secret: ${TASKFLOW_JWT_SECRET}` (no default). Test secret in
  `src/test/resources/config/application.yml` (a root `application.yml` in test resources hides the main
  one: checked). Tests: `TaskControllerTest` + `@Import(SecurityConfig.class)`, `@MockitoBean JwtDecoder`,
  `.with(jwt())`, 401 test; `TaskflowApiTest` registers/logs in, owner test (403), wrong password (401).
- **Step 9**: `task/TaskFilter` (record, `@ParameterObject` added in step 10), `task/TaskSpecifications`
  (`Specification.allOf`), `TaskRepository extends JpaSpecificationExecutor<Task>` with
  `@EntityGraph("assignee")` on `findAll(Specification, Pageable)`; **`findAllByProjectIdWithAssignee` and
  `TaskService.listByProject` are removed**, replaced by `TaskService.search(projectId, filter, pageable)`
  (appends `id` to the sort). `TaskController` returns `PagedModel<TaskResponse>`, sort whitelist
  `createdAt, dueDate, title, id` → `common/InvalidRequestException` (an `ErrorResponseException`, 400
  `invalid-sort`). `priority` is not sortable (text: HIGH, LOW, MEDIUM). `application.yml`:
  `spring.data.web.pageable.max-page-size: 100`, `serialization-mode: via-dto`. `ApiExceptionHandler`
  maps binding failures to "has an invalid value". `V3__task_list_indexes.sql`: `(project_id, created_at,
  id)`, `(project_id, status, created_at, id)`, drops `ix_tasks_project_id`. `TaskRepositoryTest` rewritten
  (2 statements for a page + count; filters), new `TaskListControllerTest`.
- **Step 10**: springdoc `3.2.1`, `springBoot { buildInfo() }`, `common/OpenApiConfig` (bearer scheme),
  `@ParameterObject` on the list parameters, `SecurityConfig` permits docs + `/actuator/info`, `/actuator/**`
  for ADMIN. `application.yml`: `spring.lifecycle.timeout-per-shutdown-phase: 20s`, exposure
  `health, info, metrics`. `application-prod.yml`: ECS console logs, `server.request.header.forwarded.strategy:
  framework`, springdoc disabled. Root files: `Dockerfile` (multi-stage, layered, uid 10001),
  `.dockerignore` (includes `.env`), `compose.prod.yaml` (postgres:18-alpine with the volume at
  `/var/lib/postgresql`, api with readiness healthcheck via curl, `stop_grace_period: 30s`).

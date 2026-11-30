import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'responses-and-status-codes',
  title: 'Responses and status codes',
  summary: 'What a handler can return, how to set status codes and headers with ResponseEntity, which status code fits which situation, and how Jackson 3 writes records and dates.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Choose between returning a body, `@ResponseStatus` and `ResponseEntity`',
    'Return `201 Created` with a correct `Location` header built by `ServletUriComponentsBuilder`',
    'Pick the right status code for success, client errors and conflicts, and defend the choice',
    'Understand content negotiation and how Jackson 3 serialises records, enums and `java.time`',
  ],
  prerequisites: ['spring/rest-controllers', 'spring/request-data'],
  sections: [
    {
      id: 'return-values',
      title: 'What a handler can return',
      blocks: [
        {
          type: 'p',
          text: 'In a `@RestController`, the return value becomes the body and the status is **200 OK** unless you say otherwise. That default differs from NestJS, where a `@Post()` handler answers 201 by default. A NestJS developer who moves to Spring and forgets this ships a `POST` that returns 200: not broken, but wrong, and interviewers notice.',
        },
        {
          type: 'compare',
          title: 'Status codes: the defaults are not the same',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Controller('api/projects/:projectId/tasks')
export class TasksController {
  @Post()              // 201 by default
  create(@Body() dto: CreateTaskDto) {
    return this.tasks.create(dto);
  }

  @Delete(':id')
  @HttpCode(204)       // otherwise 200
  remove(@Param('id') id: string) {
    return this.tasks.remove(+id);
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'TaskController.java',
            code: `package com.taskflow.tasks;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/tasks")
class TaskController {

    private final TaskService tasks;

    TaskController(TaskService tasks) {
        this.tasks = tasks;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)      // 200 without it
    TaskResponse create(@PathVariable long projectId, @RequestBody CreateTaskRequest request) {
        return tasks.create(projectId, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long projectId, @PathVariable long id) {
        tasks.delete(projectId, id);
    }
}`,
          },
          note: '`@ResponseStatus` is the Spring `@HttpCode`. It is static: the same status for every successful call of that method.',
        },
        {
          type: 'table',
          head: ['Return type', 'Response'],
          rows: [
            ['a record or a `List`', '200 with a JSON body'],
            ['`void`, or `null`', '200 with an empty body (add `@ResponseStatus(NO_CONTENT)` for 204)'],
            ['`String`', '200 `text/plain`: the string converter wins, it is **not** a JSON string'],
            ['`ResponseEntity<T>`', 'status, headers and body chosen at runtime'],
            ['`ProblemDetail`', 'an RFC 9457 error body with its own status (see [Error handling](/spring/error-handling/))'],
            ['`Optional<T>`', '200 with the value, or 200 with the body `null`: Spring does **not** turn empty into 404'],
          ],
          caption: 'Checked against Spring Framework 7.1 with Jackson 3.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import org.springframework.stereotype.Service;

enum TaskStatus { TODO, IN_PROGRESS, DONE }

record CreateTaskRequest(String title, LocalDate dueDate) {}

record TaskResponse(long id, long projectId, String title, TaskStatus status,
                    LocalDate dueDate, Instant createdAt, long version) {}

@Service
class TaskService {

    TaskResponse create(long projectId, CreateTaskRequest request) {
        return new TaskResponse(43, projectId, request.title(), TaskStatus.TODO,
                request.dueDate(), Instant.parse("2026-11-28T09:15:00Z"), 0);
    }

    Optional<TaskResponse> find(long projectId, long id) {
        return id == 43 ? Optional.of(create(projectId, new CreateTaskRequest("Ship v2", null)))
                        : Optional.empty();
    }

    void delete(long projectId, long id) {
    }

    String startExport(long projectId) {
        return "exp-2026-001";
    }
}`,
          caption: 'The service the examples in this lesson call.',
        },
      ],
    },
    {
      id: 'response-entity',
      title: 'ResponseEntity: status and headers at runtime',
      blocks: [
        {
          type: 'p',
          text: '`ResponseEntity<T>` is the whole response as a value: status, headers and body. Use it when the status depends on the outcome or when you need headers. Its static builders read like the HTTP spec: `ok()`, `created(uri)`, `accepted()`, `noContent()`, `notFound()`, `status(...)`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskResourceController.java',
          code: `package com.taskflow.tasks;

import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/v2/projects/{projectId}/tasks")
class TaskResourceController {

    private final TaskService tasks;

    TaskResourceController(TaskService tasks) {
        this.tasks = tasks;
    }

    @PostMapping
    ResponseEntity<TaskResponse> create(@PathVariable long projectId,
                                        @RequestBody CreateTaskRequest request) {
        TaskResponse task = tasks.create(projectId, request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(task.id())
                .toUri();
        return ResponseEntity.created(location).body(task);
    }

    @GetMapping("/{id}")
    ResponseEntity<TaskResponse> get(@PathVariable long projectId, @PathVariable long id) {
        return tasks.find(projectId, id)
                .map(task -> ResponseEntity.ok().eTag(Long.toString(task.version())).body(task))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/exports")
    ResponseEntity<Void> export(@PathVariable long projectId) {
        String jobId = tasks.startExport(projectId);
        URI status = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/exports/{jobId}")
                .buildAndExpand(jobId)
                .toUri();
        return ResponseEntity.accepted().location(status).build();
    }
}`,
          highlight: [27, 28, 29, 30, 31, 36, 37, 38, 48],
          output: `POST /api/v2/projects/7/tasks
201 Created
Location: http://localhost/api/v2/projects/7/tasks/43

GET /api/v2/projects/7/tasks/43
200 OK
ETag: "0"

POST /api/v2/projects/7/tasks/exports
202 Accepted
Location: http://localhost/api/exports/exp-2026-001`,
          caption: '`fromCurrentRequest()` starts from the request URL, `fromCurrentContextPath()` from the application root. `eTag` adds the quotes for you.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Optional to 404 in one call',
          text: '`ResponseEntity.of(optional)` returns 200 with the value or 404 with no body, which is shorter than the `map`/`orElseGet` above when you don\'t need headers. Most teams go further and let the service throw a `TaskNotFoundException` that an exception handler maps to 404, so controllers return plain records.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Location behind a proxy',
          text: 'Behind a load balancer the request URL is the internal one (`http://10.0.3.7:8080`). Set `server.request.header.forwarded.strategy=framework` (or `web-server`) so Spring honours `X-Forwarded-Proto` and `X-Forwarded-Host`, and `Location` headers point at the public host. Boot 4.2 renamed this from `server.forward-headers-strategy`, which still works but is deprecated.',
        },
      ],
    },
    {
      id: 'choosing-status-codes',
      title: 'Choosing status codes',
      blocks: [
        {
          type: 'p',
          text: 'Status codes are part of your API contract: clients branch on them, gateways retry on them, dashboards alert on them. A small, consistent set beats a creative one.',
        },
        {
          type: 'table',
          head: ['Code', 'Meaning', 'TaskFlow example'],
          rows: [
            ['**200 OK**', 'success with a body', '`GET /tasks/42`, `PUT /tasks/42` returning the updated task'],
            ['**201 Created**', 'a resource was created; send `Location`', '`POST /projects/7/tasks`'],
            ['**202 Accepted**', 'work was queued, not done yet', '`POST /projects/7/exports` (CSV export runs in the background)'],
            ['**204 No Content**', 'success, nothing to return', '`DELETE /tasks/42`'],
            ['**400 Bad Request**', 'malformed or invalid input', 'unparseable JSON, `title` blank, `size=abc`'],
            ['**401 Unauthorized**', 'not authenticated (missing or bad token)', 'no `Authorization` header'],
            ['**403 Forbidden**', 'authenticated but not allowed', 'Karim tries to delete a task in Amal\'s project'],
            ['**404 Not Found**', 'no such resource (or you must not know it exists)', 'task 999 does not exist'],
            ['**409 Conflict**', 'request conflicts with current state', 'project key `WEB` already taken; stale version on update'],
            ['**422 Unprocessable Content**', 'well-formed but semantically invalid', 'due date before the project start date (if your team uses 422)'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: '400 or 422?',
          text: 'Spring returns 400 for every validation failure out of the box. Some APIs reserve 422 for "the JSON parsed fine but the values break a rule". Both are defensible; inconsistency is not. Pick one, document it in your OpenAPI spec, and implement it in one `@RestControllerAdvice`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '401 is about identity, 403 about permission',
          text: 'The name "Unauthorized" is historical: 401 means "I don\'t know who you are" and should carry a `WWW-Authenticate` header; 403 means "I know who you are, and no". Spring Security produces both correctly if you let its filters handle authentication failures instead of catching them yourself. For private resources, answering 404 instead of 403 avoids confirming that the resource exists.',
        },
      ],
    },
    {
      id: 'content-negotiation',
      title: 'Content negotiation',
      blocks: [
        {
          type: 'p',
          text: 'The client says what it can read with `Accept`; your mapping says what it can produce with `produces`; Spring picks a message converter that satisfies both. With only Jackson on the classpath, a Boot API speaks JSON, and a client asking for `application/xml` gets **406 Not Acceptable**. Adding `jackson-dataformat-xml` would make the same controllers speak XML, with no code change.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET /api/projects/7/tasks/42
Accept: application/json        → 200, Content-Type: application/json

GET /api/projects/7/tasks/42
Accept: application/xml         → 406 Not Acceptable (no XML converter)

GET /api/projects/7/tasks/42
Accept: */*                     → 200, JSON (first converter that can write the type)

GET /api/projects/7/tasks/42    (any Accept) and the task is missing, with Problem Details on
                                → 404, Content-Type: application/problem+json`,
        },
        {
          type: 'p',
          text: 'Use `produces` on a mapping when the same path offers several representations, for example `produces = "text/csv"` for an export next to the JSON endpoint. For a JSON-only API you can leave it out.',
        },
      ],
    },
    {
      id: 'jackson-serialisation',
      title: 'How Jackson 3 writes your records',
      blocks: [
        {
          type: 'p',
          text: 'Jackson reads record components through their accessors, so JSON property names are the component names. Since Jackson 3, `java.time` support is built into `jackson-databind` (no more `jackson-datatype-jsr310` module) and Boot writes dates as **ISO-8601 strings**, not numeric timestamps. Enums are written with `toString()` (the constant name, unless you override it: don\'t, for enums that travel as JSON), `null` components are written as `null`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskView.java',
          code: `package com.taskflow.tasks;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.time.LocalDate;
import tools.jackson.databind.json.JsonMapper;

@JsonInclude(JsonInclude.Include.NON_NULL)
record TaskView(
        String id,
        String title,
        TaskStatus status,
        LocalDate dueDate,
        Instant createdAt,
        @JsonProperty("assignee_name") String assigneeName,
        @JsonFormat(pattern = "dd/MM/yyyy") LocalDate reminderOn) {

    public static void main(String[] args) {
        var view = new TaskView("42", "Prepare the demo for Sara", TaskStatus.IN_PROGRESS,
                LocalDate.of(2026, 12, 15), Instant.parse("2026-11-28T09:15:00Z"),
                null, LocalDate.of(2026, 12, 14));
        System.out.println(JsonMapper.builder().build().writeValueAsString(view));
    }
}`,
          highlight: [3, 4, 5, 8, 10, 17, 18],
          output: `{"id":"42","title":"Prepare the demo for Sara","status":"IN_PROGRESS","dueDate":"2026-12-15","createdAt":"2026-11-28T09:15:00Z","reminderOn":"14/12/2026"}`,
          caption: 'Annotations still come from `com.fasterxml.jackson.annotation`; the mapper lives in `tools.jackson`. `assigneeName` is `null`, so `NON_NULL` leaves it out.',
        },
        {
          type: 'code',
          lang: 'yaml',
          code: `spring:
  jackson:
    default-property-inclusion: non_null   # drop nulls everywhere
    property-naming-strategy: SNAKE_CASE   # dueDate -> due_date (decide once, early)
    time-zone: UTC`,
          caption: 'Global settings in `application.yml`. For anything the properties don\'t cover, declare a `JsonMapperBuilderCustomizer` bean.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Long ids and JavaScript clients',
          text: 'A Java `long` goes up to 2^63, but a JavaScript `number` is exact only up to 2^53. Database sequences rarely get there, but snowflake-style ids do, and a React client silently rounds `1859345201938473011` to a different id. If ids can be that large, send them as strings (or use UUIDs), as `TaskView.id` does.',
        },
      ],
    },
  ],
  takeaways: [
    'Spring answers 200 unless told otherwise, including for `POST`: use `@ResponseStatus(CREATED)` or `ResponseEntity.created(...)`.',
    'Use `ResponseEntity` when the status or headers depend on the outcome; return plain records otherwise.',
    'Build `Location` headers with `ServletUriComponentsBuilder`, and configure forwarded headers behind a proxy.',
    'Keep a small, documented set of status codes: 200, 201, 202, 204, 400, 401, 403, 404, 409 (and 422 if you choose it).',
    'Jackson 3 writes records by component name and `java.time` as ISO-8601 strings; tune it with `spring.jackson.*` or Jackson annotations.',
  ],
  interview: [
    {
      q: 'When do you return `ResponseEntity` instead of the object itself?',
      a: 'When the status or headers are decided at runtime: `201` with a `Location` header after a create, `202` with a job URL, an `ETag`, or a 404 versus 200 decision. If the status is always the same, I return the record and use `@ResponseStatus` for non-200 codes, which keeps the signature readable. For errors I prefer exceptions mapped in a `@RestControllerAdvice` over returning error `ResponseEntity`s from every method.',
    },
    {
      q: 'What should a `POST` that creates a resource return?',
      a: '`201 Created`, a `Location` header with the URL of the new resource, and usually the created representation in the body so the client gets the generated id and defaults without a second call. In Spring that is `ResponseEntity.created(location).body(dto)`, with the URI built from the current request using `ServletUriComponentsBuilder`.',
      code: {
        lang: 'java',
        verify: 'spring',
        file: 'Locations.java',
        code: `package com.taskflow.tasks;

import java.net.URI;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

final class Locations {

    private Locations() {
    }

    static URI childOfCurrentRequest(Object id) {
        return ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(id)
                .toUri();
    }
}`,
      },
    },
    {
      q: 'What is the difference between 401 and 403, and between 400 and 409?',
      a: '401 means the request is not authenticated, so the client should log in or refresh its token; 403 means it is authenticated but lacks permission, so retrying with the same identity will not help. 400 means the request itself is malformed or invalid regardless of server state, while 409 means a valid request conflicts with the current state, such as a duplicate unique key or an outdated version number in optimistic locking.',
    },
  ],
  quiz: [
    {
      q: 'A Spring handler is `@PostMapping TaskResponse create(...)` with no other annotation. What status does a successful call return?',
      options: ['201 Created', '200 OK', '204 No Content', 'It depends on whether the body is empty'],
      answer: 1,
      explain: 'Spring MVC defaults to 200 for every method. The 201 default for POST is a NestJS convention, not an HTTP or Spring rule.',
    },
    {
      q: 'A handler returns `Optional<TaskResponse>` and the optional is empty. What does the client get?',
      options: [
        '404 Not Found',
        '204 No Content',
        '200 OK with the body `null`',
        '500, because `Optional` cannot be serialised',
      ],
      answer: 2,
      explain: 'Jackson writes an empty `Optional` as `null` and the status stays 200. Use `ResponseEntity.of(optional)` or throw a not-found exception to get a 404.',
    },
    {
      q: 'Your API only has Jackson JSON on the classpath. A client sends `Accept: application/xml`. What happens?',
      options: [
        'JSON is returned anyway',
        '406 Not Acceptable',
        '415 Unsupported Media Type',
        'Spring generates XML with JAXB',
      ],
      answer: 1,
      explain: 'No converter can produce the requested type, so content negotiation fails with 406. 415 is about the request `Content-Type`, not `Accept`.',
    },
    {
      q: 'How does Jackson 3 in Spring Boot 4 serialise `LocalDate.of(2026, 12, 15)` by default?',
      options: ['`[2026,12,15]`', '`1797292800000`', '`"2026-12-15"`', '`"15/12/2026"`'],
      answer: 2,
      explain: 'Boot writes dates as ISO-8601 strings. The array form was the Jackson 2 default without Boot\'s configuration; a custom pattern needs `@JsonFormat`.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: ResponseEntity',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html',
    },
    {
      title: 'Spring Framework reference: Handler Methods, Return Values',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/return-types.html',
    },
    {
      title: 'Spring Framework reference: URI Links (ServletUriComponentsBuilder)',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-uri-building.html',
    },
    { title: 'RFC 9110: HTTP Semantics, Status Codes', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#name-status-codes' },
  ],
  related: ['spring/rest-controllers', 'spring/error-handling', 'spring/dtos-and-mapping', 'spring/openapi'],
  glossary: [
    {
      term: 'ResponseEntity',
      definition: 'A Spring type that represents a whole HTTP response (status, headers and body) returned from a handler.',
    },
    {
      term: 'Content negotiation',
      definition: 'Choosing the response format from the client\'s `Accept` header, the handler\'s `produces` and the available message converters.',
    },
  ],
};

export default lesson;

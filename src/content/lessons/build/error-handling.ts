import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'error-handling',
  title: '6 · Error handling',
  summary: 'Give every TaskFlow failure a precise, consistent answer: one `@RestControllerAdvice` that maps the sealed domain exceptions, validation errors, unreadable JSON, unique-key races and optimistic-locking conflicts to RFC 9457 Problem Details, then the failing calls of step 5 replayed with their new responses.',
  level: 'intermediate',
  minutes: 16,
  objectives: [
    'Choose one error format for the whole API: RFC 9457 Problem Details with a stable `type` and a machine-readable `code`',
    'Write one `@RestControllerAdvice` that extends `ResponseEntityExceptionHandler` and maps the sealed `DomainException` family with an exhaustive `switch`',
    'Return field-level errors for Bean Validation failures and unreadable JSON',
    'Turn the races that only the database can see (duplicate keys, concurrent updates) into `409`s, and unexpected failures into a `500` that leaks nothing',
  ],
  prerequisites: ['build/controllers-and-validation', 'spring/error-handling'],
  sections: [
    {
      id: 'one-format',
      title: 'One error format for the whole API',
      blocks: [
        {
          type: 'p',
          text: 'At the end of step 5 the rules worked but the answers were wrong: a typo in a field and a server crash looked the same to a client, and every domain exception was a `500` with a stack trace in the log. Fix it in one place. TaskFlow answers every error with **Problem Details** (RFC 9457, media type `application/problem+json`), the format Spring MVC already uses for its own exceptions. The concepts are in [Error handling](/spring/error-handling/#problem-details); here you apply them.',
        },
        {
          type: 'code',
          lang: 'json',
          code: `{
  "type": "https://taskflow.dev/problems/task-done",
  "title": "Conflict with the current state",
  "status": 409,
  "detail": "Task 1 is done; reopen it before changing the assignee",
  "code": "task-done"
}`,
          caption: '`type` identifies the kind of problem (a URI, ideally one that documents it), `title` is a short summary that never changes for that type, `detail` explains this occurrence, `code` is TaskFlow\'s own extra member.',
        },
        {
          type: 'p',
          text: 'The `code` is the `DomainException.code()` of step 4, so clients branch on `"task-done"` or `"project-code-taken"` instead of parsing English text. It duplicates the end of `type` on purpose: a short string is easier to switch on in a front end than a URI. The mapping, decided once:',
        },
        {
          type: 'table',
          head: ['Exception', 'Status', '`type` / `code`'],
          rows: [
            ['`NotFoundException`', '`404 Not Found`', '`not-found`'],
            ['`ConflictException`', '`409 Conflict`', 'its own code: `task-done`, `project-code-taken`, `email-taken`'],
            ['`BusinessRuleException`', '`422 Unprocessable Content`', 'its own code: `due-date-in-past`'],
            ['`MethodArgumentNotValidException` (Bean Validation)', '`400 Bad Request`', '`validation`, plus `errors: [{field, message}]`'],
            ['`HttpMessageNotReadableException` (bad JSON, unknown enum value)', '`400 Bad Request`', '`malformed-body`'],
            ['`DataIntegrityViolationException` (unique key race)', '`409 Conflict`', '`conflict`'],
            ['`OptimisticLockingFailureException` (`@Version` clash)', '`409 Conflict`', '`concurrent-update`'],
            ['anything else', '`500 Internal Server Error`', '`internal`, generic detail, logged once'],
          ],
          caption: '`422` is for a request that is well-formed and valid but breaks a rule; `409` is for a request that clashes with the current state. Pick a rule like this once and apply it everywhere.',
        },
      ],
    },
    {
      id: 'the-handler',
      title: 'The exception handler',
      blocks: [
        {
          type: 'p',
          text: 'Create `src/main/java/dev/taskflow/common/ApiExceptionHandler.java`. It lives in `common` next to the exceptions it maps, and it is package-private like the controllers: Spring finds it by scanning, nobody calls it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ApiExceptionHandler.java',
          code: `package dev.taskflow.common;

import java.net.URI;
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
    private static final String PROBLEMS = "https://taskflow.dev/problems/";

    /** One entry of the {@code errors} list of a 400. */
    record InvalidField(String field, String message) {
    }

    @ExceptionHandler
    ProblemDetail domain(DomainException ex) {
        return switch (ex) {
            case NotFoundException e ->
                    problem(HttpStatus.NOT_FOUND, e.code(), "Resource not found", e.getMessage());
            case ConflictException e ->
                    problem(HttpStatus.CONFLICT, e.code(), "Conflict with the current state", e.getMessage());
            case BusinessRuleException e ->
                    problem(HttpStatus.UNPROCESSABLE_CONTENT, e.code(), "Business rule violated", e.getMessage());
        };
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var errors = ex.getBindingResult().getFieldErrors().stream()
                .map(error -> new InvalidField(error.getField(), error.getDefaultMessage()))
                .sorted(Comparator.comparing(InvalidField::field).thenComparing(InvalidField::message))
                .toList();
        var body = problem(HttpStatus.BAD_REQUEST, "validation", "Invalid request",
                "The request has " + errors.size() + " invalid field(s)");
        body.setProperty("errors", errors);
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var body = problem(HttpStatus.BAD_REQUEST, "malformed-body", "Malformed request body",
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
        return problem(HttpStatus.CONFLICT, "concurrent-update", "Concurrent update",
                "The resource was changed by another request; reload it and try again");
    }

    @ExceptionHandler
    ProblemDetail integrity(DataIntegrityViolationException ex) {
        log.warn("Integrity violation: {}", ex.getMostSpecificCause().getMessage());
        return problem(HttpStatus.CONFLICT, "conflict", "Conflict with existing data",
                "The request conflicts with data that already exists");
    }

    @ExceptionHandler
    ProblemDetail unexpected(Exception ex, HttpServletRequest request) {
        log.error("Unexpected error on {} {}", request.getMethod(), request.getRequestURI(), ex);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "internal", "Internal error",
                "Something went wrong on our side");
    }

    private static ProblemDetail problem(HttpStatus status, String code, String title, String detail) {
        var problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setType(URI.create(PROBLEMS + code));
        problem.setTitle(title);
        problem.setProperty("code", code);
        return problem;
    }
}`,
          highlight: [30, 31, 41, 42, 43, 45, 47, 53, 66, 86, 93, 100],
          caption: '`common/ApiExceptionHandler.java`. `UNPROCESSABLE_CONTENT` is the RFC 9110 name of `422`; the older `UNPROCESSABLE_ENTITY` constant is deprecated.',
        },
        {
          type: 'list',
          items: [
            '**`@RestControllerAdvice`** applies the `@ExceptionHandler` methods to every controller, and writes their return value as the body, like a NestJS global exception filter. Spring picks the handler whose exception type is **closest** to the thrown one, so `NotFoundException` goes to `domain(...)` and never to the catch-all `unexpected(...)`.',
            '**`extends ResponseEntityExceptionHandler`** keeps Spring MVC\'s own mappings (`405`, `415`, `400` for a bad path variable...) as Problem Details. You override two of its protected methods to add detail, and keep the rest.',
            '**The `switch` on the sealed type has no `default`.** Java 21 checks that the cases cover every permitted subclass of `DomainException`. Add a fourth subtype in a year and this file stops compiling until someone decides its status: the compiler enforces the mapping table.',
            '**`handleExceptionInternal(...)`** is the base class\'s single exit; going through it keeps headers and logging consistent with Spring\'s own errors.',
          ],
        },
        {
          type: 'compare',
          title: 'The same idea in both frameworks',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter {
  catch(error: DomainError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status = error instanceof NotFoundError ? 404
      : error instanceof ConflictError ? 409 : 422;
    res.status(status).type('application/problem+json').json({
      type: \`https://taskflow.dev/problems/\${error.code}\`,
      status, detail: error.message, code: error.code,
    });
  }
}
// main.ts: app.useGlobalFilters(new DomainErrorFilter());`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    @ExceptionHandler
    ProblemDetail domain(DomainException ex) {
        return switch (ex) {               // exhaustive: sealed type
            case NotFoundException e -> problem(HttpStatus.NOT_FOUND, ...);
            case ConflictException e -> problem(HttpStatus.CONFLICT, ...);
            case BusinessRuleException e -> problem(HttpStatus.UNPROCESSABLE_CONTENT, ...);
        };
    }
}`,
          },
          note: 'In TypeScript the `instanceof` chain silently falls through to `422` when a new error class appears; the sealed `switch` refuses to compile. `ProblemDetail` also sets `Content-Type: application/problem+json` for you.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'No `spring.mvc.problemdetails.enabled` needed',
          text: 'That property registers Boot\'s own `ResponseEntityExceptionHandler` advice so Spring\'s exceptions become Problem Details. It backs off as soon as the application declares its own subclass, which is what `ApiExceptionHandler` is, so `application.yml` stays unchanged in this step.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The catch-all catches more than you think',
          text: '`@ExceptionHandler(Exception.class)` also catches exceptions annotated `@ResponseStatus`, turning their `404` into a `500`, and in step 8 it would catch Spring Security\'s `AccessDeniedException` before Security can answer `403`. TaskFlow has no `@ResponseStatus` exceptions, and step 8 adds an explicit rule for the security ones. Also, Spring Framework 7.1 no longer fills `ProblemDetail.instance` with the request path; set it yourself if your clients want it.',
        },
      ],
    },
    {
      id: 'replay',
      title: 'Check it works: replay the failing calls of step 5',
      blocks: [
        {
          type: 'p',
          text: 'Restart the app (`./gradlew bootRun`) and recreate the data of step 5 if you deleted it: Amal (user 1), Karim (user 2), project 1 `WEB`, task 1 assigned to Amal and `DONE`, task 2 unassigned. Then send the same bad requests as before. All responses below are real, with `Content-Type: application/problem+json` and the JSON formatted for reading.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST http://localhost:8080/api/projects
Content-Type: application/json

{"code": "x", "name": ""}`,
          output: `HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "The request has 2 invalid field(s)",
  "status": 400,
  "title": "Invalid request",
  "type": "https://taskflow.dev/problems/validation",
  "code": "validation",
  "errors": [
    { "field": "code", "message": "must be 2 to 10 letters or digits, starting with a letter" },
    { "field": "name", "message": "must not be blank" }
  ]
}`,
          caption: 'Before: `400` with no details. The messages come from Hibernate Validator in the JVM\'s language; the `@Pattern` one is the custom message of step 5.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `PATCH http://localhost:8080/api/tasks/2/status
Content-Type: application/json

{"status": "FINISHED"}`,
          output: `HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Field 'status' must be one of [TODO, IN_PROGRESS, DONE]",
  "status": 400,
  "title": "Malformed request body",
  "type": "https://taskflow.dev/problems/malformed-body",
  "code": "malformed-body",
  "errors": [ { "field": "status", "message": "must be one of [TODO, IN_PROGRESS, DONE]" } ]
}`,
          caption: 'Jackson fails before validation runs; the override reads the field path from Jackson 3\'s `MismatchedInputException`. A body that is not JSON at all (`{not json`) gets the same `type` with "The body is not valid JSON for this endpoint" and no `errors`.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `PUT http://localhost:8080/api/tasks/1/assignee
Content-Type: application/json

{"userId": 2}

###

GET http://localhost:8080/api/projects/999`,
          output: `HTTP/1.1 409
Content-Type: application/problem+json

{ "detail": "Task 1 is done; reopen it before changing the assignee", "status": 409,
  "title": "Conflict with the current state",
  "type": "https://taskflow.dev/problems/task-done", "code": "task-done" }

HTTP/1.1 404
Content-Type: application/problem+json

{ "detail": "Project 999 not found", "status": 404, "title": "Resource not found",
  "type": "https://taskflow.dev/problems/not-found", "code": "not-found" }`,
          caption: 'Before: two `500`s and two stack traces. Now the log stays quiet: these are expected outcomes, not bugs.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST http://localhost:8080/api/projects/1/tasks
Content-Type: application/json

{"title": "Plan the launch", "dueDate": "2026-01-01"}

###

POST http://localhost:8080/api/projects
Content-Type: application/json

{"code": "WEB", "name": "Another website"}`,
          output: `HTTP/1.1 422
Content-Type: application/problem+json

{ "detail": "Due date 2026-01-01 is in the past", "status": 422, "title": "Business rule violated",
  "type": "https://taskflow.dev/problems/due-date-in-past", "code": "due-date-in-past" }

HTTP/1.1 409
Content-Type: application/problem+json

{ "detail": "Project code WEB is already used", "status": 409,
  "title": "Conflict with the current state",
  "type": "https://taskflow.dev/problems/project-code-taken", "code": "project-code-taken" }`,
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/api/tasks/abc

###

DELETE http://localhost:8080/api/projects

###

GET http://localhost:8080/api/nope`,
          output: `HTTP/1.1 400
{"detail":"Failed to convert 'id' with value: 'abc'","status":400,"title":"Bad Request"}

HTTP/1.1 405
Allow: POST, GET
{"detail":"Method 'DELETE' is not supported.","status":405,"title":"Method Not Allowed"}

HTTP/1.1 404
{"detail":"No static resource api/nope.","status":404,"title":"Not Found"}`,
          caption: 'Spring\'s own errors, rendered by the base class. They have no `type` member: RFC 9457 says a missing `type` means `about:blank`, "nothing more than the status".',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Check it works:** each of the six calls of step 5 now answers `400`, `400`, `409`, `404`, `422` and `409` with a body that names the problem.',
            'The log shows no ERROR lines for them: grep the console for `ERROR` after the calls.',
            'Every error response has `Content-Type: application/problem+json`, including Spring\'s own `405`.',
          ],
        },
      ],
    },
    {
      id: 'races',
      title: 'Races: the database has the last word',
      blocks: [
        {
          type: 'p',
          text: 'Two failures can\'t be checked by the service, only by PostgreSQL. `existsByCode("MOB")` and the `insert` are two statements, so two requests can both see "free" and both insert; the unique constraint `uq_projects_code` rejects the second one. And two updates of the same task can both read version 3; the second `update … where id = ? and version = 3` changes no row. Provoke both with twenty parallel requests:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `seq 1 20 | xargs -P 20 -I{} curl -s -o /dev/null -w "%{http_code}\\n" \\
  -X POST localhost:8080/api/projects -H 'Content-Type: application/json' \\
  -d '{"code": "MOB", "name": "Mobile app"}' | sort | uniq -c

seq 1 20 | xargs -P 20 -I{} curl -s -o /dev/null -w "%{http_code}\\n" \\
  -X PUT localhost:8080/api/tasks/2 -H 'Content-Type: application/json' \\
  -d '{"title": "Choose the hero image v{}", "priority": "LOW"}' | sort | uniq -c`,
          output: `   1 201
  19 409

   7 200
  13 409`,
          caption: 'Real counts from one run; yours will differ. One project was created; seven task updates won and thirteen arrived with a stale version.',
        },
        {
          type: 'p',
          text: 'Among the nineteen `409`s for `MOB`, most were caught by the service check (`"code": "project-code-taken"`), and a few (six in this run) passed the check at the same moment and hit the constraint (`"code": "conflict"`). The client gets a `409` either way, and the log explains which:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `WARN  o.hibernate.orm.jdbc.error : ERROR: duplicate key value violates unique constraint "uq_projects_code"
WARN  d.t.common.ApiExceptionHandler : Integrity violation: ERROR: duplicate key value violates unique constraint "uq_projects_code"
INFO  d.t.common.ApiExceptionHandler : Concurrent update rejected: Unexpected row count (expected row count 1 but was 0)
      [update tasks set assignee_id=?,completed_at=?,description=?,due_date=?,priority=?,status=?,title=?,updated_at=?,version=?
       where id=? and version=?] for entity [dev.taskflow.task.Task with id '2']`,
          caption: 'Trimmed. The SQL and the constraint name stay in the log; the response says only "The request conflicts with data that already exists" or "The resource was changed by another request; reload it and try again".',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Check in the service, guarantee in the database',
          text: 'The `exists…` check gives a precise message in the normal case; the constraint guarantees correctness in the rare race. Keep both, and map the database exception too. The same goes for `@Version`: without it, the thirteen losing updates above would have silently overwritten each other (last write wins).',
        },
      ],
    },
    {
      id: 'unexpected',
      title: 'The 500 that tells nothing, on purpose',
      blocks: [
        {
          type: 'p',
          text: 'Everything else is a bug or an outage, and the client can\'t fix it. Stop PostgreSQL while the app runs and call any endpoint: Hikari waits for a connection for 30 seconds (`connectionTimeout`), then the catch-all answers.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/api/users`,
          output: `HTTP/1.1 500
Content-Type: application/problem+json

{"detail":"Something went wrong on our side","status":500,"title":"Internal error",
 "type":"https://taskflow.dev/problems/internal","code":"internal"}`,
        },
        {
          type: 'code',
          lang: 'text',
          code: `ERROR 84658 --- [taskflow] [nio-8080-exec-6] d.taskflow.common.ApiExceptionHandler : Unexpected error on GET /api/users

org.springframework.transaction.CannotCreateTransactionException: Could not open JPA EntityManager for transaction
	at org.springframework.orm.jpa.JpaTransactionManager.doBegin(JpaTransactionManager.java:457)
	...
Caused by: org.hibernate.exception.JDBCConnectionException: Unable to acquire JDBC Connection [HikariPool-1 - Connection is not available, request timed out after 30011ms ...]
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct ...`,
          caption: 'Trimmed. One ERROR line with the method, the path and the full stack trace: the server keeps everything, the client gets nothing it could misuse.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Never echo an unexpected exception',
          text: '`ex.getMessage()` of an unknown exception can contain SQL, table and column names, file paths or someone else\'s data. The domain exceptions are safe to show because you wrote their messages; nothing else is. Step 10 adds structured logs, so the ERROR line becomes a searchable JSON event.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** one error contract for the whole API: Problem Details with stable `type`s and `code`s, field errors for bad input, `404`/`409`/`422` for broken rules, `409` for races only the database can see, and a silent `500` with a loud log. Commit: `git add . && git commit -m "Map errors to Problem Details"`. **Next**, in [Tests](/build/tests/), you lock all of this in with unit, slice and end-to-end tests.',
        },
      ],
    },
  ],
  takeaways: [
    'One `@RestControllerAdvice` extending `ResponseEntityExceptionHandler` gives the whole API one error format: RFC 9457 Problem Details.',
    'A stable `type` URI and a short `code` per problem let clients branch without parsing `detail`.',
    'An exhaustive `switch` over the sealed `DomainException` makes the compiler enforce the exception-to-status mapping.',
    'Override `handleMethodArgumentNotValid` and `handleHttpMessageNotReadable` to tell clients which fields are wrong.',
    'Map `DataIntegrityViolationException` and `OptimisticLockingFailureException` to `409`: the service check is a courtesy, the database is the guarantee.',
    'The catch-all logs the full stack trace once and returns a generic `500`; never send an unexpected exception\'s message to the client.',
  ],
  interview: [
    {
      q: 'How do you handle errors consistently in a Spring Boot REST API?',
      a: 'I keep domain exceptions free of HTTP and map them in one `@RestControllerAdvice` that extends `ResponseEntityExceptionHandler`, so Spring\'s own exceptions and mine share the RFC 9457 Problem Details format. Each problem has a stable `type` URI and a short code clients can switch on; validation errors carry a list of field errors. Unexpected exceptions go to a catch-all that logs the stack trace and returns a generic `500`, so nothing internal leaks.',
    },
    {
      q: 'You check `existsByCode` before inserting. Why can you still get a duplicate key error, and what do you do about it?',
      a: 'The check and the insert are separate statements, so two concurrent requests can both see the code as free and both insert; under the default READ COMMITTED isolation nothing prevents that. The unique constraint makes the second insert fail with a `DataIntegrityViolationException`, which I map to `409` without exposing the SQL. The check stays for the precise message in the common case; the constraint is the guarantee.',
    },
    {
      q: 'What happens when two users update the same entity at the same time with `@Version`?',
      a: 'Both read the same version. The first commit runs `update … where id = ? and version = ?` and increments the version; the second finds zero rows to update, so Hibernate throws and Spring translates it into `ObjectOptimisticLockingFailureException`, an `OptimisticLockingFailureException`. I return `409` asking the client to reload, or `412` if the API uses ETags with `If-Match`. Without `@Version` the second write would silently overwrite the first.',
    },
    {
      q: 'Why would you use a sealed class hierarchy for domain exceptions?',
      a: 'Because the set of error kinds is part of the API contract and should be closed. With `sealed … permits`, a pattern-matching `switch` in the exception handler can be exhaustive without a `default`, so adding a new kind is a compile error until someone maps it to a status. It also documents in one place which kinds exist. The subclasses still carry a specific code, so the hierarchy stays small.',
    },
  ],
  quiz: [
    {
      q: '`ApiExceptionHandler` has `@ExceptionHandler` methods for `DomainException` and for `Exception`. A service throws `NotFoundException`. Which method handles it?',
      options: [
        'The first one declared in the class',
        '`domain(...)`, because `DomainException` is the closest matching type',
        '`unexpected(...)`, because `Exception` matches everything',
        'Both, in order',
      ],
      answer: 1,
      explain: 'Spring sorts the matching handlers by how close their declared exception type is to the thrown one in the class hierarchy and picks the closest. Declaration order doesn\'t matter, and only one handler runs.',
    },
    {
      q: 'You add `final class ForbiddenException extends DomainException` to the `permits` list and change nothing else. What happens?',
      options: [
        'It is mapped to `500` by the catch-all',
        'It is mapped to `422` like the last case',
        '`ApiExceptionHandler` no longer compiles: the `switch` is not exhaustive',
        'It is mapped to `403` automatically from its name',
      ],
      answer: 2,
      explain: 'A `switch` over a sealed type without `default` must cover every permitted subtype. The compiler reports the missing case, which forces a decision about its status. That is the point of not writing `default`.',
    },
    {
      q: 'Twenty parallel `POST /api/projects` with the same new code. Which answers are possible after this step?',
      options: [
        'Twenty `201`s: the service checks for duplicates',
        'One `201`, the rest `409`, some with `code` `project-code-taken` and some with `conflict`',
        'One `201` and nineteen `500`s',
        'One `201`, the rest `422`',
      ],
      answer: 1,
      explain: 'Most requests see the existing row in `existsByCode` and get `project-code-taken`; requests that ran the check at the same time as the winner hit the unique constraint, and `DataIntegrityViolationException` is mapped to `409` `conflict`. Without that mapping they would have been `500`s.',
    },
    {
      q: 'Why does the catch-all return "Something went wrong on our side" instead of `ex.getMessage()`?',
      options: [
        'RFC 9457 forbids a `detail` on `500`',
        'An unexpected exception\'s message can expose SQL, internal names or data, and the client can\'t act on it anyway',
        'Jackson can\'t serialise exception messages',
        'To make the response smaller',
      ],
      answer: 1,
      explain: 'You control the messages of your domain exceptions, so they are safe to show. Messages of unknown exceptions come from drivers and libraries; they belong in the log, next to the stack trace.',
    },
  ],
  sources: [
    { title: 'RFC 9457: Problem Details for HTTP APIs', url: 'https://www.rfc-editor.org/rfc/rfc9457' },
    {
      title: 'Spring Framework reference: Error Responses',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html',
    },
    {
      title: 'Spring Framework reference: Exceptions (@ExceptionHandler)',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-exceptionhandler.html',
    },
    { title: 'JEP 441: Pattern Matching for switch', url: 'https://openjdk.org/jeps/441' },
  ],
  related: ['spring/error-handling', 'spring/validation', 'spring/transactions', 'java/sealed-and-pattern-matching'],
  glossary: [
    {
      term: 'Problem Details',
      definition: 'The RFC 9457 JSON format for HTTP API errors (`type`, `title`, `status`, `detail`, `instance`, plus extension members), served as `application/problem+json`.',
    },
    {
      term: 'Optimistic locking',
      definition: 'Detecting concurrent updates with a version column checked in the `update … where version = ?` statement, instead of holding database locks while a user edits.',
    },
  ],
};

export default lesson;

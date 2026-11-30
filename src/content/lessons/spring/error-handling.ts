import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'error-handling',
  title: 'Error handling',
  summary: 'Turn exceptions into consistent RFC 9457 Problem Details responses with @RestControllerAdvice, map domain exceptions to 404 and 409, return field errors for validation failures, and never leak internals.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Trace what Spring does with an exception thrown from a controller, from resolvers to Boot\'s `/error`',
    'Map domain exceptions to status codes in one `@RestControllerAdvice` instead of in every controller',
    'Produce RFC 9457 Problem Details with `ProblemDetail`, `ErrorResponseException` and `ResponseEntityExceptionHandler`',
    'Return a field-errors body for both `MethodArgumentNotValidException` and `HandlerMethodValidationException`',
    'Avoid leaking stack traces and swallowing Spring Security exceptions',
  ],
  prerequisites: ['spring/responses-and-status-codes', 'spring/validation'],
  sections: [
    {
      id: 'what-happens',
      title: 'What happens to an exception',
      blocks: [
        {
          type: 'p',
          text: 'When a controller method throws, the `DispatcherServlet` asks its **`HandlerExceptionResolver`s**, in order, to turn the exception into a response. The three that matter are: `ExceptionHandlerExceptionResolver` (your `@ExceptionHandler` methods), `ResponseStatusExceptionResolver` (exceptions annotated with `@ResponseStatus` or extending `ResponseStatusException`) and `DefaultHandlerExceptionResolver` (Spring\'s own exceptions: 400 for type mismatches, 405, 415...). If none handles it, the servlet container forwards to Boot\'s `/error` endpoint, which answers **500**.',
        },
        {
          type: 'code',
          lang: 'json',
          code: `// GET /api/tasks/999, the service throws an unhandled TaskNotFoundException
// Boot's default body: no message, no stack trace, status 500
{
  "timestamp": "2026-11-28T09:15:00.000+00:00",
  "status": 500,
  "error": "Internal Server Error",
  "path": "/api/tasks/999"
}`,
          caption: 'Safe, but wrong: a missing task is a 404, and the client learns nothing useful.',
        },
        {
          type: 'p',
          text: 'Boot\'s defaults are deliberately quiet: `spring.web.error.include-stacktrace`, `include-message` and `include-binding-errors` all default to `never` (Boot 4 renamed them from `server.error.*`). Keep them that way in production. The goal of this lesson is to answer with the *right* status and a *useful* body, without loosening those defaults.',
        },
      ],
    },
    {
      id: 'domain-exceptions',
      title: 'Domain exceptions and @ResponseStatus',
      blocks: [
        {
          type: 'p',
          text: 'Services should throw exceptions that say what went wrong in business terms: a task was not found, a project key is taken. They should not know about HTTP. Unchecked exceptions (extending `RuntimeException`) are the norm in Spring, so they pass through layers without `throws` clauses and still roll back a `@Transactional` method.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ResourceNotFoundException.java',
          code: `package com.taskflow.errors;

/** Base for "the thing you asked for does not exist". */
public class ResourceNotFoundException extends RuntimeException {

    private final String resource;
    private final Object id;

    public ResourceNotFoundException(String resource, Object id) {
        super(resource + " " + id + " not found");
        this.resource = resource;
        this.id = id;
    }

    public String resource() { return resource; }
    public Object id() { return id; }
}

/** A request that is valid on its own but conflicts with the current state. */
class ProjectKeyTakenException extends RuntimeException {

    private final String key;

    ProjectKeyTakenException(String key) {
        super("Project key " + key + " is already used");
        this.key = key;
    }

    String key() { return key; }
}`,
        },
        {
          type: 'p',
          text: 'The quickest mapping is `@ResponseStatus` on the exception class: `ResponseStatusExceptionResolver` uses it when nothing else handles the exception. For a one-off, `throw new ResponseStatusException(HttpStatus.NOT_FOUND, "...")` works without a custom class. Both put HTTP knowledge in code that should not have it, and give you little control over the body, so most teams use them only in small apps. There is also an ordering trap: `@ExceptionHandler` methods are consulted *before* `@ResponseStatus`, so a catch-all `@ExceptionHandler(Exception.class)` turns an `@ResponseStatus(NOT_FOUND)` exception into a 500.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'QuickMapping.java',
          code: `package com.taskflow.errors;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.server.ResponseStatusException;

@ResponseStatus(HttpStatus.NOT_FOUND)
class AttachmentNotFoundException extends RuntimeException {
    AttachmentNotFoundException(long id) {
        super("Attachment " + id + " not found");
    }
}

class QuickMapping {
    static ResponseStatusException archivedProject(long projectId) {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Project " + projectId + " is archived");
    }
}`,
        },
      ],
    },
    {
      id: 'controller-advice',
      title: '@RestControllerAdvice: the exception filter of Spring',
      blocks: [
        {
          type: 'p',
          text: 'An `@ExceptionHandler` method handles exceptions of the given types. Declared in a controller, it applies to that controller only. Declared in a **`@RestControllerAdvice`** class, it applies to all controllers: that is the equivalent of a global NestJS exception filter. Within one class, Spring picks the handler whose exception type is closest to the thrown one. Across several advices, order comes first: the first advice (by `@Order`) that has *any* matching handler wins, even if a later advice has a closer match. A handler in the controller itself wins over every advice.',
        },
        {
          type: 'compare',
          title: 'Mapping "not found" globally',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Catch(ResourceNotFoundError)
export class NotFoundFilter implements ExceptionFilter {
  catch(error: ResourceNotFoundError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    res.status(404).json({
      statusCode: 404,
      message: error.message,
    });
  }
}

// main.ts
app.useGlobalFilters(new NotFoundFilter());`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'NotFoundAdvice.java',
            code: `package com.taskflow.errors;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
class NotFoundAdvice {

    @ExceptionHandler
    ProblemDetail handle(ResourceNotFoundException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    }
}`,
          },
          note: 'No registration step: the advice is a bean found by component scanning. The exception type comes from the parameter when `@ExceptionHandler` has no value.',
        },
        {
          type: 'p',
          text: 'Handlers can return a `ProblemDetail`, a `ResponseEntity`, or any object (written as JSON). Like controller methods, they can also take the `HttpServletRequest`, `WebRequest`, `Locale` or `Principal` as parameters.',
        },
      ],
    },
    {
      id: 'problem-details',
      title: 'RFC 9457 Problem Details',
      blocks: [
        {
          type: 'p',
          text: '**RFC 9457** (which replaced RFC 7807) defines a standard JSON error body with the media type `application/problem+json`: `type` (a URI identifying the kind of problem, `about:blank` by default), `title` (a short, stable summary), `status`, `detail` (this occurrence, human readable) and `instance` (a URI for this occurrence). You may add your own members, such as `errors` or `traceId`. A standard shape means clients and gateways can handle every error the same way.',
        },
        {
          type: 'list',
          items: [
            '`ProblemDetail`: the body. Create with `ProblemDetail.forStatus(...)` or `forStatusAndDetail(...)`; extra members with `setProperty(name, value)`, which Jackson writes at the top level.',
            '`ErrorResponse`: an interface for exceptions that carry status, headers and a `ProblemDetail`. All of Spring MVC\'s own exceptions implement it.',
            '`ErrorResponseException`: a convenient base class for your own `ErrorResponse` exceptions.',
            '`ResponseEntityExceptionHandler`: a base class for an advice that already maps every Spring MVC exception to Problem Details, with protected methods you can override.',
          ],
        },
        {
          type: 'code',
          lang: 'properties',
          code: `# Boot registers its own ResponseEntityExceptionHandler advice (order 0).
# It backs off as soon as you declare your own subclass, as below.
spring.mvc.problemdetails.enabled=true`,
          caption: 'The quick switch: Spring\'s own exceptions (400, 405, 415...) become Problem Details. Your domain exceptions still need handlers.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ApiExceptionHandler.java',
          code: `package com.taskflow.errors;

import java.net.URI;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);
    private static final String PROBLEMS = "https://taskflow.example/problems/";

    @ExceptionHandler
    ProblemDetail notFound(ResourceNotFoundException ex) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        problem.setType(URI.create(PROBLEMS + "not-found"));
        problem.setTitle("Resource not found");
        problem.setProperty("resource", ex.resource());
        return problem;
    }

    @ExceptionHandler
    ProblemDetail keyTaken(ProjectKeyTakenException ex) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        problem.setType(URI.create(PROBLEMS + "project-key-taken"));
        problem.setTitle("Project key already used");
        problem.setProperty("key", ex.key());
        return problem;
    }

    @ExceptionHandler
    ProblemDetail staleVersion(OptimisticLockingFailureException ex) {
        log.info("Concurrent update rejected: {}", ex.getMessage());
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
                "The resource was changed by someone else. Reload it and try again.");
        problem.setType(URI.create(PROBLEMS + "stale-version"));
        problem.setTitle("Concurrent modification");
        return problem;
    }
}`,
          highlight: [14, 19, 22, 23, 24],
          output: `GET /api/tasks/999
404 Not Found
Content-Type: application/problem+json

{"detail":"Task 999 not found","status":404,"title":"Resource not found",
 "type":"https://taskflow.example/problems/not-found","resource":"Task"}`,
          caption: 'Extending `ResponseEntityExceptionHandler` keeps Spring\'s built-in mappings (405, 415, 400 for bad JSON...) and adds yours. A stable `type` URI lets clients branch on the kind of error without parsing `detail`.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'instance in Spring Framework 7.1',
          text: 'Earlier versions filled `instance` with the request path. Since Framework 7.1 it is left empty, because RFC 9457 means it to identify the specific occurrence. If you want it, set it yourself, for example to a URN containing the trace id.',
        },
        {
          type: 'p',
          text: 'The alternative to an advice is to make the exception itself an `ErrorResponse` by extending `ErrorResponseException`. `ResponseEntityExceptionHandler` (and Boot\'s problem-details handler) render it with no extra handler method. The cost is that your domain or service layer now depends on `spring-web`. A reasonable rule: use `ErrorResponseException` for exceptions that are web concerns already (a bad `If-Match` header), plain exceptions plus an advice for domain rules.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PreconditionFailedException.java',
          code: `package com.taskflow.errors;

import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;

class PreconditionFailedException extends ErrorResponseException {

    PreconditionFailedException(String expectedEtag, String actualEtag) {
        super(HttpStatus.PRECONDITION_FAILED, problem(expectedEtag, actualEtag), null);
    }

    private static ProblemDetail problem(String expected, String actual) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.PRECONDITION_FAILED,
                "If-Match " + expected + " does not match the current version " + actual);
        problem.setType(URI.create("https://taskflow.example/problems/precondition-failed"));
        return problem;
    }
}`,
        },
      ],
    },
    {
      id: 'validation-errors',
      title: 'Field errors for validation failures',
      blocks: [
        {
          type: 'p',
          text: 'A client needs to know *which* fields are wrong. Override the two protected methods of `ResponseEntityExceptionHandler` that handle validation and add an `errors` member. Handle both exceptions: `MethodArgumentNotValidException` for a lone `@Valid` body, `HandlerMethodValidationException` when constraints sit on parameters (see [Validation](/spring/validation/#method-validation)).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ValidationErrorsHandler.java',
          code: `package com.taskflow.errors;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.validation.method.ParameterValidationResult;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
@Order(-1)
class ValidationErrorsHandler extends ResponseEntityExceptionHandler {

    record FieldProblem(String field, String message) {}

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        var errors = ex.getBindingResult().getFieldErrors().stream()
                .map(e -> new FieldProblem(e.getField(), e.getDefaultMessage()))
                .toList();
        return body(ex, errors, headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException ex, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        var errors = new ArrayList<FieldProblem>();
        for (ParameterValidationResult result : ex.getParameterValidationResults()) {
            if (result instanceof ParameterErrors bean) {          // a @Valid object
                for (FieldError e : bean.getFieldErrors()) {
                    errors.add(new FieldProblem(e.getField(), e.getDefaultMessage()));
                }
            } else {                                               // @PathVariable, @RequestParam...
                String name = result.getMethodParameter().getParameterName();
                for (MessageSourceResolvable e : result.getResolvableErrors()) {
                    errors.add(new FieldProblem(name, e.getDefaultMessage()));
                }
            }
        }
        return body(ex, errors, headers, status, request);
    }

    private ResponseEntity<Object> body(Exception ex, List<FieldProblem> errors, HttpHeaders headers,
                                        HttpStatusCode status, WebRequest request) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, "The request has invalid fields.");
        problem.setTitle("Validation failed");
        problem.setProperty("errors", errors.stream()
                .sorted(Comparator.comparing(FieldProblem::field))
                .toList());
        return handleExceptionInternal(ex, problem, headers, status, request);
    }
}`,
          highlight: [31, 32, 33, 42, 43, 44, 45, 48, 49, 50, 51, 61],
          output: `POST /api/projects/0/tasks   {"title": " ", "estimateHours": -2}
400 Bad Request
Content-Type: application/problem+json

{"detail":"The request has invalid fields.","status":400,"title":"Validation failed",
 "errors":[{"field":"estimateHours","message":"must be greater than 0"},
           {"field":"projectId","message":"must be greater than 0"},
           {"field":"title","message":"must not be blank"}]}`,
          caption: 'Shown as a separate advice for readability; in a real app these two overrides live in the same `ApiExceptionHandler`. Two `ResponseEntityExceptionHandler` subclasses would both claim the same exceptions, so the one with the higher priority (`@Order(-1)`) wins.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: '`getDefaultMessage()` is already localised by the validator for the request locale. For full control over messages, resolve each error through Spring\'s `MessageSource` instead, with codes such as `NotBlank.createTaskRequest.title` that Spring generates for each field error.',
        },
      ],
    },
    {
      id: 'no-leaks',
      title: 'The catch-all, and what not to leak',
      blocks: [
        {
          type: 'p',
          text: 'Unknown exceptions should give the client a generic 500 and give *you* everything: the stack trace in the logs, tied to a trace id the client can quote. Never put `ex.getMessage()` of an unexpected exception in the body: it may contain SQL, table names, file paths or a customer\'s data.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'FallbackHandler.java',
          code: `package com.taskflow.errors;

import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(Ordered.LOWEST_PRECEDENCE)
class FallbackHandler {

    private static final Logger log = LoggerFactory.getLogger(FallbackHandler.class);

    // Let Spring Security turn these into 401/403: rethrowing means "not handled here".
    @ExceptionHandler({AccessDeniedException.class, AuthenticationException.class})
    void securityExceptions(RuntimeException ex) {
        throw ex;
    }

    @ExceptionHandler
    ProblemDetail unexpected(Exception ex) {
        String errorId = UUID.randomUUID().toString();
        log.error("Unexpected error {}", errorId, ex);              // full stack trace, server side
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
                "Something went wrong. Quote error id " + errorId + " if you contact support.");
        problem.setProperty("errorId", errorId);
        return problem;
    }
}`,
          highlight: [16, 22, 23, 24, 30],
          caption: 'Lowest precedence, but an advice without `@Order` is lowest precedence too, and then registration order decides. Give the specific advices a higher priority (for example `@Order(0)` on `ApiExceptionHandler`), or put the catch-all in the same class as the specific handlers, where the closest type wins. Use your tracing id (Micrometer Tracing) instead of a random UUID when you have one.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The catch-all that turns 403 into 500',
          text: 'With `@PreAuthorize` on a controller or service method, an `AccessDeniedException` is thrown *inside* Spring MVC. An `@ExceptionHandler(Exception.class)` catches it before Spring Security\'s filter can answer 403, and users without permission get a 500. Rethrowing the exception in its original form tells Spring to continue as if the handler had not matched.',
        },
        {
          type: 'table',
          head: ['Domain situation', 'Exception', 'Status'],
          rows: [
            ['Task, project or user does not exist', '`ResourceNotFoundException`', '404'],
            ['Unique key taken (project key, email)', '`ProjectKeyTakenException`, `DataIntegrityViolationException`', '409'],
            ['Stale version on update', '`OptimisticLockingFailureException`', '409 (or 412 with `If-Match`)'],
            ['Business rule broken (task in an archived project)', 'a specific domain exception', '409 or 422, consistently'],
            ['Bad input shape', 'validation and conversion exceptions', '400'],
            ['Not logged in / not allowed', 'Spring Security exceptions', '401 / 403 (let Security handle them)'],
            ['Anything else', 'any other `Exception`', '500, generic body, logged'],
          ],
        },
      ],
    },
  ],
  takeaways: [
    'Unhandled exceptions end in Boot\'s `/error` as a 500 with no details; map the expected ones yourself.',
    'Services throw domain exceptions; one `@RestControllerAdvice` maps them to statuses, like a global NestJS exception filter.',
    'Use RFC 9457 Problem Details (`ProblemDetail`) with a stable `type` URI and extra members such as `errors`.',
    'Extend `ResponseEntityExceptionHandler` to keep Spring\'s built-in mappings, and override both validation handlers to return field errors.',
    'A catch-all returns a generic 500 with an error id and logs the stack trace; it must rethrow Spring Security exceptions.',
  ],
  interview: [
    {
      q: 'How do you implement global error handling in a Spring Boot REST API?',
      a: 'I let services throw domain exceptions such as `ResourceNotFoundException` and map them in a single `@RestControllerAdvice` that extends `ResponseEntityExceptionHandler`, so Spring\'s own exceptions are already covered. Each `@ExceptionHandler` returns an RFC 9457 `ProblemDetail` with a stable `type` URI, a title and a detail. I override the validation handlers to add field errors, and add a lowest-precedence catch-all that logs the stack trace and returns a generic 500 with an error id.',
    },
    {
      q: 'What is Problem Details and how does Spring support it?',
      a: 'RFC 9457 defines a standard error body served as `application/problem+json`, with `type`, `title`, `status`, `detail` and `instance`, plus custom members. Spring has `ProblemDetail` for the body, the `ErrorResponse` interface implemented by all Spring MVC exceptions, `ErrorResponseException` as a base class for your own, and `ResponseEntityExceptionHandler` to render them. In Boot, `spring.mvc.problemdetails.enabled=true` registers that handler for you.',
    },
    {
      q: 'Why might a user without permission get a 500 instead of a 403?',
      a: 'Because an `@ExceptionHandler(Exception.class)` in a controller advice caught the `AccessDeniedException` thrown by method security inside the MVC layer, before Spring Security\'s `ExceptionTranslationFilter` could turn it into a 403. The fix is a more specific handler for `AccessDeniedException` and `AuthenticationException` that rethrows them, which Spring treats as "not handled", or not having a broad catch-all at all.',
    },
    {
      q: '`@ResponseStatus` on an exception or a `@ControllerAdvice`: which do you prefer?',
      a: '`@ResponseStatus` is quick but puts HTTP status codes into domain code and gives no control over the body beyond a reason. A controller advice keeps the domain HTTP-free and lets me build a consistent Problem Details body, add properties and log appropriately. I use the advice for anything beyond a prototype.',
    },
  ],
  quiz: [
    {
      q: 'A service throws a custom `TaskNotFoundException extends RuntimeException` and no handler exists for it. What does the client get from Spring Boot?',
      options: [
        '404 Not Found, Spring infers it from the name',
        '500 Internal Server Error from Boot\'s `/error`, without a stack trace',
        '400 Bad Request',
        '500 with the full stack trace in the body',
      ],
      answer: 1,
      explain: 'Spring does not guess statuses from names. Unhandled exceptions become 500, and Boot\'s default error attributes leave out the message and the stack trace.',
    },
    {
      q: 'Your controller has an `@ExceptionHandler(IllegalStateException.class)`, and a `@RestControllerAdvice` has one for the same type. Which runs for an exception thrown by that controller?',
      options: [
        'The advice, because it is global',
        'The one in the controller',
        'Both, in order',
        'Startup fails with an ambiguity error',
      ],
      answer: 1,
      explain: 'Local `@ExceptionHandler` methods in the controller are checked before any advice. Advices apply to exceptions the controller does not handle itself.',
    },
    {
      q: 'You enabled `spring.mvc.problemdetails.enabled=true` and also declared your own `ResponseEntityExceptionHandler` subclass. What happens?',
      options: [
        'Both handle every exception',
        'Boot\'s handler backs off, and yours handles Spring MVC exceptions',
        'Startup fails',
        'Your class is ignored',
      ],
      answer: 1,
      explain: 'Boot\'s auto-configured handler is conditional on there being no other `ResponseEntityExceptionHandler` bean. Yours takes over, so it must keep the built-in behaviour (which it inherits).',
    },
    {
      q: '`AttachmentNotFoundException` is annotated `@ResponseStatus(HttpStatus.NOT_FOUND)`, and an advice has `@ExceptionHandler(Exception.class)` returning a 500. What does the client get when the exception is thrown?',
      options: [
        '404, because `@ResponseStatus` is more specific',
        '500, because `@ExceptionHandler` methods are resolved before `@ResponseStatus` annotations',
        'Both handlers run and the last status wins',
        'Startup fails because the two mappings conflict',
      ],
      answer: 1,
      explain: '`ExceptionHandlerExceptionResolver` runs before `ResponseStatusExceptionResolver`, and `Exception.class` matches everything. Map the exception in an `@ExceptionHandler` too, or avoid a catch-all that swallows it.',
    },
    {
      q: 'Which status best fits "create a project with a key that already exists"?',
      options: ['400 Bad Request', '404 Not Found', '409 Conflict', '500 Internal Server Error'],
      answer: 2,
      explain: 'The request is well-formed and valid on its own; it conflicts with existing state. 400 suggests the client sent malformed input, which is not the case.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: Error Responses (RFC 9457)',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html',
    },
    {
      title: 'Spring Framework reference: Exceptions (@ExceptionHandler)',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-exceptionhandler.html',
    },
    {
      title: 'Spring Boot reference: Servlet Web Applications, Error Handling',
      url: 'https://docs.spring.io/spring-boot/reference/web/servlet.html',
    },
    { title: 'RFC 9457: Problem Details for HTTP APIs', url: 'https://www.rfc-editor.org/rfc/rfc9457' },
  ],
  related: ['spring/validation', 'spring/responses-and-status-codes', 'spring/method-security', 'spring/logging', 'build/error-handling'],
  glossary: [
    {
      term: 'Problem Details',
      definition: 'The RFC 9457 standard error body (`application/problem+json`) with `type`, `title`, `status`, `detail` and `instance` members.',
    },
    {
      term: '@RestControllerAdvice',
      definition: 'A Spring bean whose `@ExceptionHandler` (and other) methods apply to all controllers; the global error handler of a REST API.',
    },
    {
      term: 'HandlerExceptionResolver',
      definition: 'A Spring MVC strategy that turns an exception thrown during request handling into a response; `@ExceptionHandler` support is one of them.',
    },
  ],
};

export default lesson;

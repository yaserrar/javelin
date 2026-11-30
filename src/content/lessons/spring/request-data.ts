import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'request-data',
  title: 'Reading request data',
  summary: 'Path variables, query parameters, JSON bodies, headers and cookies: how Spring binds each one to a typed argument, and what happens when it cannot.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Read path variables, query parameters, bodies, headers and cookies with the right annotation',
    'Control required parameters, defaults and multi-value parameters without surprises',
    'Bind a whole query string to a record, the Spring version of a NestJS `@Query()` DTO',
    'Know how type conversion works, how to extend it, and which error each failure produces',
  ],
  prerequisites: ['spring/rest-controllers', 'java/records'],
  sections: [
    {
      id: 'path-and-query',
      title: 'Path variables and query parameters',
      blocks: [
        {
          type: 'p',
          text: 'A **path variable** identifies a resource (`/projects/7/tasks/42`); a **query parameter** filters, sorts or pages a collection (`?status=DONE&size=50`). Spring reads them with `@PathVariable` and `@RequestParam`, and converts the text to the parameter type before your method runs. There is no pipe to remember: declaring `long` is the `ParseIntPipe`.',
        },
        {
          type: 'compare',
          title: 'Path and query in both frameworks',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Controller('api/projects/:projectId/tasks')
export class TasksController {
  @Get()
  list(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Query('status', new DefaultValuePipe('TODO')) status: TaskStatus,
    @Query('assignee') assignee?: string,
    @Query('size', new DefaultValuePipe(20), ParseIntPipe) size?: number,
  ) {
    return this.tasks.list(projectId, status, assignee, size);
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'TaskController.java',
            code: `package com.taskflow.tasks;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/tasks")
class TaskController {

    private final TaskService tasks;

    TaskController(TaskService tasks) {
        this.tasks = tasks;
    }

    @GetMapping
    List<TaskResponse> list(@PathVariable long projectId,
                            @RequestParam(defaultValue = "TODO") TaskStatus status,
                            @RequestParam(required = false) String assignee,
                            @RequestParam(defaultValue = "20") int size) {
        return tasks.list(projectId, status, assignee, size);
    }

    @GetMapping("/{taskId}")
    TaskResponse get(@PathVariable long projectId, @PathVariable long taskId) {
        return tasks.get(projectId, taskId);
    }
}`,
          },
          note: 'The parameter names come from the Java code. Boot\'s Gradle and Maven plugins compile with `-parameters`, which keeps them in the bytecode; without it you must write `@PathVariable("projectId")`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;

enum TaskStatus { TODO, IN_PROGRESS, DONE }

record TaskResponse(long id, long projectId, String title, TaskStatus status, LocalDate dueDate) {}

@Service
class TaskService {

    List<TaskResponse> list(long projectId, TaskStatus status, String assignee, int size) {
        return List.of(new TaskResponse(42, projectId, "Write the release notes", status, null));
    }

    List<TaskResponse> search(long projectId, TaskSearch search) {
        return List.of();
    }

    TaskResponse get(long projectId, long taskId) {
        return new TaskResponse(taskId, projectId, "Write the release notes", TaskStatus.TODO, null);
    }

    TaskResponse create(long projectId, CreateTaskRequest request) {
        return new TaskResponse(43, projectId, request.title(), TaskStatus.TODO, request.dueDate());
    }
}`,
          caption: 'The service the examples call. It is a stub; the point here is the controller side.',
        },
        {
          type: 'table',
          head: ['Declaration', 'Request', 'Result'],
          rows: [
            ['`@RequestParam String q`', 'no `q`', '400 "Required parameter \'q\' is not present."'],
            ['`@RequestParam String q`', '`?q=`', 'runs with `""`: present but empty is not missing'],
            ['`@RequestParam(required = false) String q`', 'no `q`', 'runs with `null`'],
            ['`@RequestParam(defaultValue = "20") int size`', 'no `size`', 'runs with `20` (a default implies not required)'],
            ['`@RequestParam(required = false) int page`', 'no `page`', '**500**: `null` cannot go into an `int`'],
            ['`@RequestParam TaskStatus status`', '`?status=done`', '400: enum conversion is case-sensitive'],
            ['`@PathVariable long projectId`', '`/projects/abc/...`', '400 "Failed to convert \'projectId\' with value: \'abc\'"'],
          ],
          caption: 'Checked against Spring Framework 7.1. The 500 row is the one that hurts in production: use `Integer` or a `defaultValue` for optional numbers.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Optional primitives',
          text: 'A primitive cannot be `null`. `@RequestParam(required = false) int page` fails with an `IllegalStateException` (a 500, not a 400) whenever the client omits `page`. Give it a `defaultValue`, or declare `Integer page` and handle `null`. `Optional<Integer>` is also accepted, but a default is clearer.',
        },
      ],
    },
    {
      id: 'multi-value',
      title: 'Lists and maps of parameters',
      blocks: [
        {
          type: 'p',
          text: 'Declare a `List` to accept repeated parameters. Spring accepts both `?tag=backend&tag=urgent` and the comma form `?tag=backend,urgent`. Mixing them is a trap: when the parameter is repeated, each value is kept as-is, so `?tag=a,b&tag=c` gives `["a,b", "c"]`, not three tags.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskTagController.java',
          code: `package com.taskflow.tasks;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TaskTagController {

    // GET /api/tasks/by-tag?tag=backend&tag=urgent  -> [backend, urgent]
    // GET /api/tasks/by-tag?tag=backend,urgent      -> [backend, urgent]
    // GET /api/tasks/by-tag                         -> []
    @GetMapping("/api/tasks/by-tag")
    List<String> byTag(@RequestParam(name = "tag", required = false) List<String> tags) {
        return tags == null ? List.of() : tags;
    }

    // Every query parameter, first value of each. Useful for pass-through filters, rarely otherwise.
    @GetMapping("/api/tasks/debug-params")
    Map<String, String> params(@RequestParam Map<String, String> all) {
        return new TreeMap<>(all);
    }
}`,
          highlight: [17],
          caption: '`name = "tag"` keeps the URL singular while the Java name is plural. Use `MultiValueMap<String, String>` if you need every value of every parameter.',
        },
      ],
    },
    {
      id: 'request-body',
      title: 'The request body',
      blocks: [
        {
          type: 'p',
          text: '`@RequestBody` hands the body to the `HttpMessageConverter` that supports the request `Content-Type`. For `application/json` that is Jackson 3, which binds JSON to a record through its canonical constructor. A body can be read only once per request, so a method has at most one `@RequestBody`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateTaskRequest.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;

public record CreateTaskRequest(
        String title,
        String description,
        Integer estimateHours,   // wrapper: may be absent
        LocalDate dueDate) {     // ISO-8601 in JSON: "2026-12-15"
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCommandController.java',
          code: `package com.taskflow.tasks;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TaskCommandController {

    private final TaskService tasks;

    TaskCommandController(TaskService tasks) {
        this.tasks = tasks;
    }

    @PostMapping("/api/projects/{projectId}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    TaskResponse create(@PathVariable long projectId, @RequestBody CreateTaskRequest request) {
        return tasks.create(projectId, request);
    }
}`,
        },
        {
          type: 'table',
          head: ['What the client sends', 'What Spring Boot 4 does'],
          rows: [
            ['`Content-Type: text/plain`', '415 Unsupported Media Type'],
            ['Malformed JSON, or `"dueDate": "next week"`', '400 "Failed to read request" (`HttpMessageNotReadableException`)'],
            ['An unknown field such as `"priority": 1`', 'ignored: Jackson 3 and Boot both disable `FAIL_ON_UNKNOWN_PROPERTIES`'],
            ['A missing field mapped to `String` or `Integer`', '`null` in the record'],
            ['A missing field mapped to `int` or `long`', '400: Jackson 3 enables `FAIL_ON_NULL_FOR_PRIMITIVES` by default'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Jackson 3 changed a default',
          text: 'With Jackson 2, a missing `int` field silently became `0`. Jackson 3 (Boot 4) rejects it, so a record that used `int estimateHours` for an optional field starts returning 400 after an upgrade. Use wrapper types for optional numbers, and validate required ones with `@NotNull` (see [Validation](/spring/validation/)). `spring.jackson.use-jackson2-defaults=true` restores the old Boot defaults if you need time to migrate.',
        },
        {
          type: 'p',
          text: 'Unknown fields being ignored is usually what you want (old clients keep working when you remove a field), but it also hides typos: a client sending `"dueDat"` gets a task with no due date and a 201. Set `spring.jackson.deserialization.fail-on-unknown-properties=true` if you prefer strictness. NestJS developers know this choice as `ValidationPipe({ whitelist, forbidNonWhitelisted })`.',
        },
      ],
    },
    {
      id: 'headers-cookies-context',
      title: 'Headers, cookies and other arguments',
      blocks: [
        {
          type: 'p',
          text: '`@RequestHeader` and `@CookieValue` work like `@RequestParam`: required by default, with `required = false` and `defaultValue`. Spring also injects a set of arguments by type, without any annotation, which covers what you would read from `req` in Express.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DashboardController.java',
          code: `package com.taskflow.tasks;

import java.security.Principal;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.time.LocalDate;
import java.util.Locale;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
class DashboardController {

    record Dashboard(String user, String theme, String today, String requestId) {}

    @GetMapping("/api/me/dashboard")
    Dashboard dashboard(@RequestHeader(name = "X-Request-Id", required = false) String requestId,
                        @CookieValue(name = "tf_theme", defaultValue = "light") String theme,
                        @RequestHeader HttpHeaders headers,
                        Locale locale,
                        Principal principal) {
        String user = principal != null ? principal.getName() : "anonymous";
        String today = LocalDate.of(2026, 11, 28)
                .format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(locale));
        return new Dashboard(user, theme, today, requestId);
    }
}`,
          highlight: [20, 21, 22, 23, 24],
          caption: '`Locale` comes from `Accept-Language` (via the `LocaleResolver`); with `fr-MA` the date prints as "28 novembre 2026". `Principal` is `null` until Spring Security authenticates the request.',
        },
        {
          type: 'table',
          head: ['Argument type', 'What you get'],
          rows: [
            ['`Locale`, `TimeZone`/`ZoneId`', 'resolved from the request (`Accept-Language` by default)'],
            ['`Principal`', 'the authenticated user; with Spring Security, prefer `@AuthenticationPrincipal Jwt jwt` or similar'],
            ['`HttpServletRequest`, `HttpServletResponse`', 'the raw servlet objects; a sign the logic may belong in a filter'],
            ['`@RequestHeader HttpHeaders`', 'all headers, case-insensitive'],
            ['`HttpEntity<T>` / `RequestEntity<T>`', 'headers and converted body together'],
            ['`UriComponentsBuilder`', 'a builder pre-filled with the current host, for `Location` headers'],
          ],
        },
      ],
    },
    {
      id: 'query-objects',
      title: 'Binding a query string to a record',
      blocks: [
        {
          type: 'p',
          text: 'When an endpoint has five filters, five `@RequestParam`s become noise. Group them in a record and Spring binds the query string to it with **data binding**: each parameter is matched to a constructor argument by name and converted. The annotation is `@ModelAttribute`, and it is also the default for a non-simple type with no annotation; writing it makes the intent explicit. This is the Spring version of `@Query() filters: ListTasksDto`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskSearch.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;

public record TaskSearch(
        TaskStatus status,
        String assignee,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueBefore,
        List<String> tag,
        Integer page,
        Integer size) {

    public TaskSearch {
        tag = tag == null ? List.of() : List.copyOf(tag);
        page = page == null ? 0 : page;
        size = size == null ? 20 : Math.min(size, 100);
    }
}`,
          highlight: [10, 15, 16, 17, 18],
          caption: 'Defaults and limits in the compact constructor: no `TaskSearch` with `size = 10000` can exist.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskSearchController.java',
          code: `package com.taskflow.tasks;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TaskSearchController {

    private final TaskService tasks;

    TaskSearchController(TaskService tasks) {
        this.tasks = tasks;
    }

    // GET /api/projects/7/tasks/search?status=DONE&dueBefore=2026-12-31&tag=backend,urgent&page=1
    @GetMapping("/api/projects/{projectId}/tasks/search")
    List<TaskResponse> search(@PathVariable long projectId, @ModelAttribute TaskSearch search) {
        return tasks.search(projectId, search);
    }
}`,
        },
        {
          type: 'callout',
          kind: 'tip',
          title: '@RequestBody or @ModelAttribute?',
          text: '`@RequestBody` reads the **body** through a message converter (JSON). `@ModelAttribute` binds **request parameters** (query string or form fields) through data binding and the conversion service. Putting `@RequestBody` on a GET filter object is a common mistake: GET requests have no body, so the client gets a 400.',
        },
      ],
    },
    {
      id: 'type-conversion',
      title: 'Type conversion and custom converters',
      blocks: [
        {
          type: 'p',
          text: 'Path variables, query parameters, headers and `@ModelAttribute` fields are strings on the wire. Spring converts them with its **`ConversionService`**: numbers, booleans, enums (by exact name), `UUID`, `java.time` types, lists. Bodies are different: they are converted by Jackson, not by the conversion service, so a converter you register does not affect JSON.',
        },
        {
          type: 'p',
          text: 'To accept `?status=done` as well as `?status=DONE`, add a `Converter`. In Spring Boot any `Converter`, `GenericConverter` or `Formatter` bean is registered with Spring MVC automatically.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'StringToTaskStatusConverter.java',
          code: `package com.taskflow.tasks;

import java.util.Locale;
import org.springframework.core.convert.converter.Converter;
import org.springframework.stereotype.Component;

@Component
class StringToTaskStatusConverter implements Converter<String, TaskStatus> {

    @Override
    public TaskStatus convert(String source) {
        // "done", "Done", " in-progress " -> DONE, IN_PROGRESS
        String normalised = source.trim().replace('-', '_').toUpperCase(Locale.ROOT);
        return TaskStatus.valueOf(normalised);
    }
}`,
          caption: 'An `IllegalArgumentException` thrown here still becomes a 400 `MethodArgumentTypeMismatchException`, not a 500.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Dates in query parameters',
          text: 'Without `@DateTimeFormat`, a `LocalDate` parameter is parsed with the locale\'s short style and falls back to ISO, so `12/1/26` and `2026-12-01` both work for an en-US request, and the result depends on the request locale (`Accept-Language`): a French client\'s `12/1/26` fails. Put `@DateTimeFormat(iso = ISO.DATE)` on the parameter or record component, or set `spring.mvc.format.date=iso` once for the application.',
        },
      ],
    },
  ],
  takeaways: [
    '`@PathVariable` identifies a resource, `@RequestParam` filters it; both are converted to the declared type before your method runs.',
    'Parameters are required by default; `defaultValue` makes them optional. Never use a primitive for an optional parameter.',
    '`@RequestBody` goes through Jackson 3: unknown fields are ignored, missing primitives are a 400, use wrapper types for optional numbers.',
    'Group many filters into a record bound with `@ModelAttribute`, and put defaults and limits in its compact constructor.',
    'Register a `Converter` bean to extend parameter conversion; it does not affect JSON bodies.',
  ],
  interview: [
    {
      q: 'When do you use `@PathVariable` and when `@RequestParam`?',
      a: 'A path variable is part of the resource\'s identity, like the project and task ids in `/projects/7/tasks/42`. Query parameters are optional modifiers of a collection: filters, sorting, paging. If removing the value would make the URL point at a different resource, it belongs in the path; if it only narrows or shapes the result, it is a query parameter.',
    },
    {
      q: 'How does Spring bind a query string to an object, and how is that different from `@RequestBody`?',
      a: 'For a `@ModelAttribute` parameter, Spring creates the object through data binding: it matches request parameter names to constructor arguments or setters and converts each value with the `ConversionService`. `@RequestBody` instead passes the whole body to an `HttpMessageConverter`, usually Jackson, based on the `Content-Type`. So query objects use converters and `@DateTimeFormat`, while JSON bodies use Jackson annotations and settings.',
    },
    {
      q: 'What happens if a client sends `abc` for a `long` path variable?',
      a: 'Conversion fails before the controller method runs and Spring throws a `MethodArgumentTypeMismatchException`, which the default exception handling turns into a 400 Bad Request. The method is never called, so I don\'t need defensive parsing in the controller. I usually customise the error body in a `@RestControllerAdvice` so clients get a consistent Problem Details response.',
    },
  ],
  quiz: [
    {
      q: 'A method declares `@RequestParam(name = "tag") List<String> tags`. What does `?tag=a,b&tag=c` bind?',
      options: ['`["a", "b", "c"]`', '`["a,b", "c"]`', '`["c"]`', 'A 400 error'],
      answer: 1,
      explain: 'Comma splitting only happens for a single value. With repeated parameters, each value is kept as it is. Clients should use one style, usually repeated parameters.',
    },
    {
      q: 'The client omits `page`, and the method declares `@RequestParam(required = false) int page`. What happens?',
      options: [
        '`page` is `0`',
        'A 400 Bad Request',
        'An `IllegalStateException` and a 500, because `null` cannot be assigned to an `int`',
        'Spring uses `defaultValue` from the OpenAPI spec',
      ],
      answer: 2,
      explain: 'Java primitives have no `null`, and Spring does not invent a `0`. Use `@RequestParam(defaultValue = "0") int page` or an `Integer`.',
    },
    {
      q: 'A record body has `int estimateHours`, and a client posts JSON without that field to a Spring Boot 4 app. What happens?',
      options: [
        'The record gets `estimateHours = 0`',
        'The record gets `null`',
        'A 400, because Jackson 3 fails on null for primitives by default',
        'The field is ignored and the method is not called',
      ],
      answer: 2,
      explain: 'Jackson 2 used to put `0` there silently. Jackson 3 enables `FAIL_ON_NULL_FOR_PRIMITIVES`, and Boot 4 keeps that default, so the request fails with "Failed to read request".',
    },
    {
      q: 'You register a `Converter<String, TaskStatus>` bean. Which inputs does it affect?',
      options: [
        'Only JSON request bodies',
        'Query parameters, path variables, headers and `@ModelAttribute` fields, but not JSON bodies',
        'Everything, including JSON bodies and responses',
        'Nothing until you annotate the parameter with `@Convert`',
      ],
      answer: 1,
      explain: 'Converters belong to the `ConversionService` used for string-based request data. JSON bodies are read by Jackson, which has its own deserialisers.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: Handler Methods, Method Arguments',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/arguments.html',
    },
    {
      title: 'Spring Framework reference: @RequestParam',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestparam.html',
    },
    {
      title: 'Spring Framework reference: @ModelAttribute',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/modelattrib-method-args.html',
    },
    {
      title: 'Spring Boot reference: Spring MVC auto-configuration (converters, Jackson)',
      url: 'https://docs.spring.io/spring-boot/reference/web/servlet.html',
    },
  ],
  related: ['spring/rest-controllers', 'spring/validation', 'spring/dtos-and-mapping', 'spring/pagination-and-sorting'],
  glossary: [
    {
      term: 'Data binding',
      definition: 'Spring\'s mechanism for creating or filling an object from request parameters by name, converting each value with the `ConversionService`.',
    },
    {
      term: 'ConversionService',
      definition: 'The Spring service that converts strings from paths, query parameters and headers into typed values, extensible with `Converter` beans.',
    },
  ],
};

export default lesson;

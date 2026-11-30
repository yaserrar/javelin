import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'rest-controllers',
  title: 'REST controllers',
  summary: 'How Spring MVC turns an HTTP request into a method call and a return value into JSON, and how to keep controllers thin.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Explain the difference between `@Controller`, `@ResponseBody` and `@RestController`',
    'Map requests with `@RequestMapping` and the `@GetMapping` family, including class-level prefixes',
    'Walk through a request: `DispatcherServlet`, handler mapping, argument resolution, message converters',
    'Write thin controllers that delegate to services through constructor injection',
  ],
  prerequisites: ['spring/spring-for-nestjs-developers', 'spring/ioc-and-dependency-injection'],
  sections: [
    {
      id: 'rest-controller',
      title: '@RestController is @Controller plus @ResponseBody',
      blocks: [
        {
          type: 'p',
          text: 'In NestJS, `@Controller(\'projects\')` marks a class whose methods handle routes, and whatever a method returns is serialised to JSON. Spring MVC has the same idea with one twist: Spring MVC was born for server-rendered HTML, so a plain `@Controller` method returns the **name of a view** (a template) by default, not a response body.',
        },
        {
          type: 'p',
          text: '`@ResponseBody` on a method (or on the class) tells Spring "write the return value into the HTTP response body". `@RestController` is a **composed annotation**: it is annotated with `@Controller` and `@ResponseBody`, so every method of the class writes its return value as the body. For a JSON API you always want `@RestController`.',
        },
        {
          type: 'compare',
          title: 'The same endpoint in NestJS and in Spring Boot',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Controller('api/projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.projects.findOne(id);
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'ProjectController.java',
            code: `package com.taskflow.projects;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects")
class ProjectController {

    private final ProjectService projects;

    ProjectController(ProjectService projects) {
        this.projects = projects;
    }

    @GetMapping("/{id}")
    ProjectResponse findOne(@PathVariable long id) {
        return projects.findOne(id);
    }
}`,
          },
          note: 'Same shape: a class-level path, a constructor-injected service, a method per route. The `long id` is converted from the path for you; a value like `abc` becomes a 400 before your method runs, no `ParseIntPipe` needed.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectViewController.java',
          code: `package com.taskflow.projects;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.ResponseBody;

@Controller
class ProjectViewController {

    private final ProjectService projects;

    ProjectViewController(ProjectService projects) {
        this.projects = projects;
    }

    // Without @ResponseBody, "project-details" would be treated as a template name.
    @GetMapping("/projects/{id}")
    String page(@PathVariable long id) {
        return "project-details";
    }

    // With @ResponseBody, the record is written as JSON, exactly like in a @RestController.
    @GetMapping("/projects/{id}/summary")
    @ResponseBody
    ProjectResponse summary(@PathVariable long id) {
        return projects.findOne(id);
    }
}`,
          highlight: [18, 19, 20, 24, 25],
          caption: '`@Controller` is for HTML pages (Thymeleaf, JSP). Mixing both styles in one class works but is rarely a good idea.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A JSON endpoint that answers with an error page',
          text: 'Annotating an API class with `@Controller` instead of `@RestController` is a classic first-week bug. The method runs, then Spring tries to resolve the returned value as a view name, finds no template engine or no template, and the client gets an error instead of JSON. If an endpoint "works in the debugger but fails in the response", check the annotation.',
        },
      ],
    },
    {
      id: 'request-mapping',
      title: 'Mapping requests',
      blocks: [
        {
          type: 'p',
          text: '`@RequestMapping` maps requests to a class or a method. On the class it sets a shared prefix; on a method it narrows by path, HTTP method, headers, query parameters and media types. The shortcut annotations `@GetMapping`, `@PostMapping`, `@PutMapping`, `@PatchMapping` and `@DeleteMapping` are `@RequestMapping` with the method already set, and they are what you use on methods.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectController.java',
          code: `package com.taskflow.projects;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(path = "/api/projects", produces = MediaType.APPLICATION_JSON_VALUE)
class ProjectController {

    private final ProjectService projects;

    ProjectController(ProjectService projects) {
        this.projects = projects;
    }

    @GetMapping
    List<ProjectResponse> list() {
        return projects.findAll();
    }

    @GetMapping("/{id:\\\\d+}")
    ProjectResponse get(@PathVariable long id) {
        return projects.findOne(id);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    ProjectResponse create(@RequestBody CreateProjectRequest request) {
        return projects.create(request);
    }

    @PutMapping("/{id}")
    ProjectResponse rename(@PathVariable long id, @RequestBody CreateProjectRequest request) {
        return projects.rename(id, request.name());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id) {
        projects.delete(id);
    }
}`,
          highlight: [17, 31, 36, 37],
          caption: 'The class-level `produces` applies to every method. `{id:\\d+}` only matches digits, so `/api/projects/archive` would not hit this method.',
        },
        {
          type: 'table',
          head: ['Attribute', 'What it narrows', 'If the request does not match'],
          rows: [
            ['`path` / `value`', 'URL pattern: `/{id}`, `/{id:\\d+}`, `/files/**`', '404 (no handler)'],
            ['`method` (or the shortcut)', 'HTTP verb', '405 Method Not Allowed'],
            ['`consumes`', 'request `Content-Type`', '415 Unsupported Media Type'],
            ['`produces`', 'response type, matched against `Accept`', '406 Not Acceptable'],
            ['`params` / `headers`', 'presence or value of a query parameter or header', '400 or no match'],
            ['`version` (Framework 7)', 'API version resolved from a header, path or query', '400 for an unsupported version'],
          ],
          caption: 'Spring picks the most specific match. Two methods that match equally well cause an "ambiguous mapping" error at startup, which is better than at runtime.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Trailing slashes',
          text: 'Since Spring Framework 6, `/api/projects/` no longer matches `/api/projects`. NestJS (Express) is lenient by default. If a client relies on the trailing slash, fix the client or map both paths explicitly.',
        },
      ],
    },
    {
      id: 'request-flow',
      title: 'How a request flows through Spring MVC',
      blocks: [
        {
          type: 'p',
          text: 'Spring MVC is built around one servlet, the **`DispatcherServlet`**, which Boot registers on `/`. It is a *front controller*: every request goes through it, and it delegates each step to pluggable components. Knowing the steps is how you answer "where would you put this?" in an interview.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `HTTP request
  → Tomcat (one thread per request)
  → servlet Filters            (Spring Security, CORS, request logging)
  → DispatcherServlet
      1. HandlerMapping        finds the @GetMapping method for path + verb
      2. HandlerInterceptor    preHandle()
      3. HandlerAdapter        resolves each argument
                                 @PathVariable, @RequestParam → type conversion
                                 @RequestBody → HttpMessageConverter (Jackson) → record
                                 @Valid → Bean Validation
      4. your controller method runs
      5. return value          → HttpMessageConverter (Jackson) → JSON body
      6. HandlerInterceptor    postHandle() / afterCompletion()
      on exception             → HandlerExceptionResolver → @ExceptionHandler
  → response`,
          caption: 'The main steps, simplified. Filters run outside Spring MVC; interceptors run inside it and know which handler was chosen.',
        },
        {
          type: 'p',
          text: 'An **`HttpMessageConverter`** reads a request body into an object and writes an object into a response body. The one for JSON is backed by **Jackson 3** in Boot 4 (classes in `tools.jackson.*`, while the annotations such as `@JsonProperty` stay in `com.fasterxml.jackson.annotation`). The converter is chosen by the request\'s `Content-Type` when reading and by its `Accept` header when writing the response, which is why a `String` return value goes out as `text/plain` while a record goes out as `application/json`.',
        },
        {
          type: 'table',
          head: ['NestJS', 'Spring MVC', 'Typical use'],
          rows: [
            ['Middleware', 'Servlet `Filter` (`OncePerRequestFilter`)', 'Security, CORS, correlation ids'],
            ['Guard', 'Spring Security filter chain, `@PreAuthorize`', 'Authentication and authorization'],
            ['Interceptor', '`HandlerInterceptor`, `ResponseBodyAdvice`', 'Timing, auditing, wrapping responses'],
            ['Pipe', 'Argument resolvers, `Converter`, `@Valid`', 'Conversion and validation of inputs'],
            ['Exception filter', '`@ExceptionHandler` in a `@RestControllerAdvice`', 'Turning exceptions into error responses'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'RequestTimingInterceptor.java',
          code: `package com.taskflow.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

class RequestTimingInterceptor implements HandlerInterceptor {

    private static final Logger log = LoggerFactory.getLogger(RequestTimingInterceptor.class);
    private static final String START = RequestTimingInterceptor.class.getName() + ".start";

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        request.setAttribute(START, System.nanoTime());
        return true; // false would stop the request here
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        long tookMs = (System.nanoTime() - (long) request.getAttribute(START)) / 1_000_000;
        String target = handler instanceof HandlerMethod m ? m.getShortLogMessage() : handler.toString();
        log.info("{} {} -> {} in {} ms ({})", request.getMethod(), request.getRequestURI(),
                response.getStatus(), tookMs, target);
    }
}

@Configuration
class WebConfig implements WebMvcConfigurer {

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new RequestTimingInterceptor()).addPathPatterns("/api/**");
    }
}`,
          highlight: [20, 21, 28, 39],
          caption: 'Like a NestJS interceptor, it sees which handler method was chosen. State per request goes in request attributes, never in fields.',
        },
      ],
    },
    {
      id: 'thin-controllers',
      title: 'Thin controllers, real services',
      blocks: [
        {
          type: 'p',
          text: 'A controller is an **adapter**: it translates HTTP into a method call and the result back into HTTP. Business rules (a project name must be unique per owner, an archived project rejects new tasks), transactions and persistence belong in a `@Service`. The test is simple: could you call this logic from a scheduled job or a message listener without HTTP? If yes, it does not belong in the controller.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectService.java',
          code: `package com.taskflow.projects;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;

record CreateProjectRequest(String name) {}

record ProjectResponse(long id, String name) {}

@Service
class ProjectService {

    // In-memory for the example; a real service uses a repository and @Transactional.
    private final Map<Long, ProjectResponse> store = new ConcurrentHashMap<>();
    private final AtomicLong ids = new AtomicLong();

    List<ProjectResponse> findAll() {
        return store.values().stream()
                .sorted((a, b) -> Long.compare(a.id(), b.id()))
                .toList();
    }

    ProjectResponse findOne(long id) {
        var project = store.get(id);
        if (project == null) {
            throw new NoSuchElementException("Project " + id + " not found");
        }
        return project;
    }

    ProjectResponse create(CreateProjectRequest request) {
        boolean taken = store.values().stream()
                .anyMatch(p -> p.name().equalsIgnoreCase(request.name()));
        if (taken) {
            throw new IllegalStateException("A project named " + request.name() + " already exists");
        }
        var project = new ProjectResponse(ids.incrementAndGet(), request.name().trim());
        store.put(project.id(), project);
        return project;
    }

    ProjectResponse rename(long id, String name) {
        var renamed = new ProjectResponse(findOne(id).id(), name.trim());
        store.put(id, renamed);
        return renamed;
    }

    void delete(long id) {
        store.remove(id);
    }
}`,
          caption: 'The rule "names are unique" lives here, so every entry point (REST, a CSV import, a job) enforces it. How those exceptions become 404 and 409 is the topic of [Error handling](/spring/error-handling/).',
        },
        {
          type: 'p',
          text: 'Notice the controllers above have **one constructor and no `@Autowired`**. When a bean has a single constructor, Spring uses it for injection automatically. Fields are `final`, so the dependency is set once and can never be `null`, and a unit test can call `new ProjectController(fakeService)` without any Spring at all. This is the same as NestJS `constructor(private readonly projects: ProjectsService)`.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Constructor injection, always',
          text: 'Field injection (`@Autowired private ProjectService projects;`) hides dependencies, prevents `final`, needs reflection to test, and lets a class quietly grow ten dependencies. Constructor injection makes a class with too many dependencies look as painful as it is. Lombok\'s `@RequiredArgsConstructor` generates the constructor if your team uses Lombok; it is the same injection style.',
        },
      ],
    },
    {
      id: 'singletons-and-threads',
      title: 'One controller, many threads',
      blocks: [
        {
          type: 'p',
          text: 'A controller is a **singleton** bean: one instance serves every request. Spring MVC on Tomcat uses a thread per request (200 threads by default), so many threads run the same controller methods at the same time. Node runs your NestJS code on one event loop, so a field on a controller is never touched by two requests at once there. In Java it is.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCounterController.java',
          code: `package com.taskflow.projects;

import java.util.concurrent.atomic.AtomicLong;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class TaskCounterController {

    private long unsafeCount;                         // shared by all request threads: a race
    private final AtomicLong safeCount = new AtomicLong(); // thread-safe, but still global state

    @PostMapping("/api/stats/hits")
    long hit() {
        unsafeCount++;                // read-modify-write: two threads can lose an update
        return safeCount.incrementAndGet();
    }
}`,
          highlight: [10, 15],
          caption: 'Keep controllers stateless: dependencies in `final` fields, everything else in local variables or the database.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Virtual threads',
          text: 'With Java 21, `spring.threads.virtual.enabled=true` makes Tomcat run each request on a virtual thread, so blocking calls (JDBC, HTTP clients) no longer tie up a scarce platform thread. The programming model stays the same blocking, readable code. The thread-safety rules do not change.',
        },
      ],
    },
    {
      id: 'first-test',
      title: 'A first controller test',
      blocks: [
        {
          type: 'p',
          text: '`@WebMvcTest` starts only the web layer (controllers, advice, converters, filters) for one controller, and you replace the service with a Mockito mock. It runs in a second or two and checks what the client actually sees: the path, the status and the JSON. [Web layer tests](/spring/web-layer-tests/) covers it in depth.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectControllerTest.java',
          code: `package com.taskflow.projects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@WebMvcTest(ProjectController.class)
class ProjectControllerTest {

    @Autowired
    MockMvcTester mvc;

    @MockitoBean
    ProjectService projects;

    @Test
    void returnsTheProjectAsJson() {
        given(projects.findOne(42)).willReturn(new ProjectResponse(42, "Website relaunch"));

        assertThat(mvc.get().uri("/api/projects/{id}", 42))
                .hasStatus(HttpStatus.OK)
                .bodyJson()
                .extractingPath("$.name")
                .isEqualTo("Website relaunch");
    }

    @Test
    void rejectsANonNumericId() {
        assertThat(mvc.get().uri("/api/projects/abc")).hasStatus(HttpStatus.NOT_FOUND);
    }
}`,
          caption: 'The second test fails to match `{id:\\d+}`, so no handler is found: 404, not 400. Boot 4 moved the annotation to `org.springframework.boot.webmvc.test.autoconfigure`.',
        },
      ],
    },
  ],
  takeaways: [
    '`@RestController` = `@Controller` + `@ResponseBody`: return values are written to the body by an `HttpMessageConverter` (Jackson 3 for JSON).',
    'Put a shared prefix on the class with `@RequestMapping`, and use `@GetMapping`, `@PostMapping` and friends on methods.',
    'Every request goes through the `DispatcherServlet`: handler mapping, argument resolution, your method, return value conversion, exception resolvers.',
    'Controllers translate HTTP; services own rules and transactions. Inject through a single constructor with `final` fields.',
    'Controllers are singletons called by many threads at once: keep them stateless.',
  ],
  interview: [
    {
      q: 'What is the difference between `@Controller` and `@RestController`?',
      a: '`@RestController` is a composed annotation that combines `@Controller` and `@ResponseBody`. With plain `@Controller`, a handler\'s return value is interpreted as a view name and rendered by a template engine, unless the method has `@ResponseBody`. With `@RestController`, every return value is serialised into the response body by a message converter, usually Jackson to JSON. For REST APIs I always use `@RestController`.',
    },
    {
      q: 'Walk me through what happens when a request hits a Spring MVC application.',
      a: 'Tomcat accepts the connection and runs the servlet filter chain, which includes Spring Security. The `DispatcherServlet` then asks its handler mappings which controller method matches the path and verb, runs interceptors\' `preHandle`, and the handler adapter resolves the method arguments: path variables and query parameters through type conversion, the body through an `HttpMessageConverter`, plus validation if `@Valid` is present. The method runs, the return value is written by a message converter chosen through content negotiation, and if anything throws, the exception resolvers look for a matching `@ExceptionHandler`.',
    },
    {
      q: 'Are Spring controllers thread-safe?',
      a: 'A controller is a singleton, and Tomcat calls it from many threads concurrently, so it is only thread-safe if it has no mutable state. In practice that means dependencies in `final` fields set by the constructor, and per-request data in parameters and local variables. A counter or a cache in a plain field is a race condition; if global state is really needed it goes in a thread-safe structure or, better, in the database or a cache.',
    },
    {
      q: 'Why do you prefer constructor injection?',
      a: 'The dependencies are explicit and can be `final`, so the object is never half-initialised, and a test can construct it with plain `new` and fakes, without a Spring context or reflection. It also makes a class with too many collaborators visible, which is a design signal. Since Spring 4.3 a single constructor needs no `@Autowired`.',
    },
  ],
  quiz: [
    {
      q: 'A class is annotated with `@Controller` (not `@RestController`) and its method returns a `TaskResponse` record without `@ResponseBody`. What happens?',
      options: [
        'The record is serialised to JSON as usual',
        'Spring treats the return value as model data for a view and tries to resolve a view, which fails without a template',
        'It does not compile',
        'Spring returns 204 No Content',
      ],
      answer: 1,
      explain: 'Without `@ResponseBody`, Spring MVC uses view resolution. JSON is written only when `@ResponseBody` is present, which `@RestController` adds to every method.',
    },
    {
      q: 'Which component chooses the controller method for an incoming request?',
      options: ['The `HttpMessageConverter`', 'A `HandlerMapping`', 'The Jackson `JsonMapper`', 'A servlet `Filter`'],
      answer: 1,
      explain: '`RequestMappingHandlerMapping` matches the path, verb and other conditions against your `@RequestMapping` metadata. Message converters only read and write bodies, and filters run before the `DispatcherServlet`.',
    },
    {
      q: 'A method has `@PostMapping(consumes = "application/json")` and a client sends `Content-Type: text/plain`. What status does the client get?',
      options: ['400 Bad Request', '404 Not Found', '415 Unsupported Media Type', '406 Not Acceptable'],
      answer: 2,
      explain: '`consumes` is matched against the request `Content-Type`; a mismatch is 415. 406 is for `produces` versus the `Accept` header.',
    },
    {
      q: 'What is wrong with this controller?',
      code: {
        lang: 'java',
        verify: 'spring',
        file: 'CurrentProjectController.java',
        code: `package com.taskflow.projects;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class CurrentProjectController {

    private final ProjectService projects;
    private ProjectResponse current;

    CurrentProjectController(ProjectService projects) {
        this.projects = projects;
    }

    @GetMapping("/api/projects/{id}/open")
    ProjectResponse open(@PathVariable long id) {
        current = projects.findOne(id);
        return current;
    }
}`,
      },
      options: [
        'Nothing: each request gets its own controller instance',
        'The constructor needs `@Autowired`',
        '`current` is shared by all concurrent requests, so one user can see another user\'s project',
        '`@PathVariable` needs an explicit name',
      ],
      answer: 2,
      explain: 'Controllers are singletons, not per-request objects as some expect from other frameworks. A mutable field is shared across threads and users. A single constructor needs no `@Autowired`, and Boot compiles with `-parameters`, so the path variable name is found.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: DispatcherServlet',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html',
    },
    {
      title: 'Spring Framework reference: Mapping Requests',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html',
    },
    {
      title: 'Spring Boot reference: Servlet Web Applications',
      url: 'https://docs.spring.io/spring-boot/reference/web/servlet.html',
    },
    {
      title: 'Spring Boot reference: Testing Spring Boot Applications (@WebMvcTest)',
      url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html',
    },
  ],
  related: ['spring/request-data', 'spring/responses-and-status-codes', 'spring/error-handling', 'spring/web-layer-tests', 'spring/beans-and-scopes'],
  glossary: [
    {
      term: 'DispatcherServlet',
      definition: 'The front controller of Spring MVC: the single servlet that receives every request and delegates mapping, argument resolution, invocation and error handling.',
    },
    {
      term: 'HttpMessageConverter',
      definition: 'A Spring component that reads an HTTP body into an object or writes an object into a body, for a given media type such as JSON.',
    },
    {
      term: 'HandlerInterceptor',
      definition: 'A Spring MVC hook that runs before and after a controller method, aware of which handler was selected.',
    },
  ],
};

export default lesson;

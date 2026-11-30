import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'spring-for-nestjs-developers',
  title: 'Spring for NestJS developers',
  summary: 'Map everything you know from NestJS onto Spring Boot: modules, providers, controllers, pipes, guards, interceptors, filters, config, ORM and tests, then the places where the analogy breaks, starting with threads.',
  level: 'core',
  minutes: 14,
  objectives: [
    'Translate each NestJS building block to its Spring Boot counterpart, and say what is different about it',
    'Describe the Spring MVC request pipeline (filters, interceptors, argument resolution, advice) next to the NestJS one',
    'Explain thread-per-request, why singleton beans must be stateless, and what virtual threads change',
    'Name the NestJS habits that cause bugs in Spring: module exports, decorators that run code, `async` everywhere',
  ],
  prerequisites: ['java/java-for-ts-devs', 'java/classes-and-objects'],
  sections: [
    {
      id: 'same-family',
      title: 'Same family, different runtime',
      blocks: [
        {
          type: 'p',
          text: 'NestJS took its architecture from Angular, and Angular took dependency injection from the Java world, Spring included. So most of what you know transfers: a container builds your objects and hands them their dependencies, controllers are thin classes with route annotations, cross-cutting concerns sit in a pipeline around the handler. The vocabulary changes, and the runtime underneath is very different.',
        },
        {
          type: 'table',
          head: ['NestJS', 'Spring Boot', 'What changes'],
          rows: [
            ['`@Module` (imports, providers, exports)', 'Java packages + `@Configuration` classes', 'No `exports`: one container, every bean visible to every other bean'],
            ['Provider', 'Bean', 'Same idea: an object the container creates and manages'],
            ['`@Injectable()`', '`@Service`, `@Component`, `@Repository`', 'Found by **component scanning**, not listed in a module'],
            ['`useFactory` / `useValue` provider', '`@Bean` method in a `@Configuration` class', 'Plain Java method returning the object'],
            ['`@Controller` + `@Get()`', '`@RestController` + `@GetMapping`', 'Return values become JSON through Jackson'],
            ['`ValidationPipe` + class-validator', '`@Valid` + Jakarta Bean Validation', 'Opt-in per parameter, no global pipe'],
            ['`ParseIntPipe`, transform pipes', 'Type conversion (`Converter`, `@PathVariable long id`)', 'Automatic from the parameter type'],
            ['Guards', 'Spring Security filter chain, `@PreAuthorize`', 'Security runs *before* MVC, as servlet filters'],
            ['Interceptors', '`HandlerInterceptor`, `ResponseBodyAdvice`, AOP `@Around`', 'Split across three tools, by what you need to touch'],
            ['Exception filters', '`@RestControllerAdvice` + `@ExceptionHandler`', 'RFC 9457 Problem Details built in'],
            ['Middleware', 'Servlet `Filter` (`OncePerRequestFilter`)', 'Runs around the whole Spring MVC dispatch'],
            ['`ConfigModule`, `.env`', '`application.yml`, env vars, `@ConfigurationProperties`', 'Type-safe binding and validation at startup'],
            ['TypeORM / Prisma', 'JPA (Hibernate) + Spring Data JPA', 'Repositories are interfaces; entities are tracked and dirty-checked'],
            ['Jest + `@nestjs/testing`', 'JUnit 6 + Mockito + AssertJ, `@SpringBootTest`, `@WebMvcTest`', 'Test slices start only part of the context'],
            ['Single-threaded event loop', 'Thread per request (or a virtual thread per request)', 'Blocking code is normal; shared state needs care'],
          ],
          caption: 'Keep this table open for the first weeks. The rest of the lesson explains the rows that hide a trap.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Annotations are labels, not code',
          text: 'A TypeScript decorator is a function that runs when the class is defined. A Java annotation does nothing by itself: it is metadata. At startup the Spring container reads the annotations through reflection and decides what to build, what to wrap in a proxy and what to register. When "the annotation did not work", ask which part of Spring is supposed to read it, and whether it ever saw your object.',
        },
      ],
    },
    {
      id: 'modules-and-beans',
      title: 'Modules, providers and beans',
      blocks: [
        {
          type: 'p',
          text: 'In NestJS you list every provider in a module and export what other modules may inject. Spring Boot has no such list. `@SpringBootApplication` turns on **component scanning** of its own package and every sub-package: each class annotated `@Component` (or `@Service`, `@Repository`, `@Controller`, which are specialised `@Component`s) becomes a **bean**, a single instance created and wired by the `ApplicationContext`, Spring\'s container.',
        },
        {
          type: 'compare',
          title: 'A service and a controller that uses it',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class TaskService {
  constructor(private readonly tasks: TaskRepository) {}

  findOne(id: number): Promise<Task> {
    return this.tasks.findOneOrFail(id);
  }
}

@Controller('tasks')
export class TaskController {
  constructor(private readonly service: TaskService) {}

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }
}

@Module({
  controllers: [TaskController],
  providers: [TaskService, TaskRepository],
  exports: [TaskService],
})
export class TasksModule {}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'TaskController.java',
            code: `package com.taskflow.tasks;

import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

record TaskResponse(long id, String title) {}

interface TaskStore {
    TaskResponse findById(long id);
}

@Service
class TaskService {
    private final TaskStore tasks;

    TaskService(TaskStore tasks) {
        this.tasks = tasks;
    }

    TaskResponse findOne(long id) {
        return tasks.findById(id);
    }
}

@RestController
@RequestMapping("/api/tasks")
public class TaskController {
    private final TaskService service;

    public TaskController(TaskService service) {
        this.service = service;
    }

    @GetMapping("/{id}")
    TaskResponse findOne(@PathVariable long id) {
        return service.findOne(id);
    }
}`,
          },
          note: 'No module file: the classes sit in the `com.taskflow.tasks` package under the main class, so scanning finds them. `@PathVariable long id` converts the path segment to a `long` (a bad value is a 400), which is what `ParseIntPipe` did for you. The method returns a plain object, not a promise.',
        },
        {
          type: 'p',
          text: 'Constructor injection works the same way in both frameworks: declare what you need as constructor parameters and the container passes it in. Spring needs no `@Autowired` when a class has a single constructor. The details, and why field injection is a bad idea, are in [IoC and dependency injection](/spring/ioc-and-dependency-injection/). A `useFactory` provider becomes a `@Bean` method, covered in [Beans, scopes and lifecycle](/spring/beans-and-scopes/).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'There are no exports',
          text: 'A NestJS module hides every provider it does not export. In Spring, any bean can inject any other bean in the context, across "features". The only encapsulation tools are Java\'s own: make classes **package-private** (no `public`), as `TaskService` is above, so code in other packages cannot even name them. For enforced module boundaries, look at Spring Modulith, mentioned in [Project structure](/spring/project-structure/).',
        },
      ],
    },
    {
      id: 'request-pipeline',
      title: 'The request pipeline',
      blocks: [
        {
          type: 'p',
          text: 'NestJS runs a request through middleware, guards, interceptors, pipes, the handler, interceptors again and, on error, exception filters. Spring MVC has the same stages, built on the Servlet API that Tomcat implements:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Servlet filters** wrap everything, like Express middleware. Spring Security is a chain of filters here, so authentication happens before Spring MVC even picks a controller.',
            'The **`DispatcherServlet`** (Spring MVC\'s front controller) finds the handler method for the URL and HTTP method.',
            '**`HandlerInterceptor.preHandle`** runs; returning `false` stops the request.',
            '**Argument resolution**: path variables and query parameters are converted to the parameter types, the body is read by Jackson, `@Valid` triggers Bean Validation. This is the job of NestJS pipes.',
            'The **handler** runs and returns a value, which Jackson writes as JSON (a `ResponseBodyAdvice` can still change it).',
            '**`postHandle`** runs (skipped if the handler threw). If anything threw, **`HandlerExceptionResolver`s** turn the exception into a response, including your `@RestControllerAdvice`. **`afterCompletion`** runs last, in every case.',
          ],
        },
        {
          type: 'compare',
          title: 'Timing every request',
          left: {
            label: 'NestJS interceptor',
            lang: 'ts',
            code: `@Injectable()
export class TimingInterceptor implements NestInterceptor {
  private readonly log = new Logger('http');

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    const start = Date.now();
    return next.handle().pipe(
      tap(() => this.log.log(\`\${req.method} \${req.url} in \${Date.now() - start} ms\`)),
    );
  }
}

// main.ts
app.useGlobalInterceptors(new TimingInterceptor());`,
          },
          right: {
            label: 'Spring HandlerInterceptor',
            lang: 'java',
            verify: 'spring',
            file: 'WebConfig.java',
            code: `package com.taskflow.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

class TimingInterceptor implements HandlerInterceptor {
    private static final Logger log = LoggerFactory.getLogger("http");

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        request.setAttribute("startNanos", System.nanoTime());
        return true; // false would stop the request here
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        long start = (long) request.getAttribute("startNanos");
        log.info("{} {} -> {} in {} ms", request.getMethod(), request.getRequestURI(),
                response.getStatus(), (System.nanoTime() - start) / 1_000_000);
    }
}

@Configuration
public class WebConfig implements WebMvcConfigurer {
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new TimingInterceptor()).addPathPatterns("/api/**");
    }
}`,
          },
          note: 'A `HandlerInterceptor` sees the request and response but **not the handler\'s return value**, so it cannot map the body the way an RxJS `map()` can. To wrap a response body, use `ResponseBodyAdvice`; to wrap service methods (timing, retries, auditing), use an AOP `@Around` aspect.',
        },
        {
          type: 'p',
          text: 'Guards split in two. Route-level rules ("`/api/admin/**` needs the ADMIN role") live in a `SecurityFilterChain` bean and run as filters. Method-level rules that need the arguments ("only the project owner may archive it") are `@PreAuthorize` annotations, the closest thing to a guard that knows the handler. Both are covered in [How Spring Security works](/spring/security-architecture/) and [Authorization and method security](/spring/method-security/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package com.taskflow.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health").permitAll()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()));
        return http.build();
    }
}`,
          caption: 'The equivalent of a global `AuthGuard(\'jwt\')` plus a `RolesGuard`, declared once instead of per controller.',
        },
        {
          type: 'p',
          text: 'Exception filters map directly to `@RestControllerAdvice` classes with `@ExceptionHandler` methods, which can return RFC 9457 `ProblemDetail` bodies. That is the whole subject of [Error handling](/spring/error-handling/).',
        },
      ],
    },
    {
      id: 'config-data-tests',
      title: 'Configuration, data access and tests',
      blocks: [
        {
          type: 'p',
          text: '**Configuration.** `ConfigModule` reads `.env` and you call `configService.get(\'JWT_SECRET\')`. Spring Boot reads `application.yml` (or `.properties`), environment variables and command-line arguments into one `Environment`, then binds groups of keys to a typed record annotated `@ConfigurationProperties`. An env var `TASKFLOW_JWT_SECRET` overrides `taskflow.jwt.secret` from the file. See [Configuration and profiles](/spring/configuration-and-profiles/).',
        },
        {
          type: 'p',
          text: '**Data access.** Prisma generates a client; TypeORM gives you repositories. Spring Data JPA asks you to *declare* a repository interface and generates the implementation at startup, from method names or `@Query`. The bigger change is underneath: JPA (implemented by Hibernate) tracks loaded entities in a **persistence context** and writes changes at commit without a `save()` call. See [JPA entities](/spring/jpa-entities/) and [Spring Data repositories](/spring/spring-data-repositories/).',
        },
        {
          type: 'compare',
          title: 'A query by status',
          left: {
            label: 'Prisma',
            lang: 'ts',
            code: `const open = await prisma.task.findMany({
  where: { projectId, status: 'OPEN' },
  orderBy: { dueDate: 'asc' },
});`,
          },
          right: {
            label: 'Spring Data JPA',
            lang: 'java',
            verify: 'spring',
            file: 'TaskRepository.java',
            code: `package com.taskflow.data;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

enum TaskStatus { OPEN, DONE }

@Entity
class Task {
    @Id @GeneratedValue Long id;
    long projectId;
    String title;
    @Enumerated(EnumType.STRING) TaskStatus status;
    LocalDate dueDate;

    protected Task() {}
}

public interface TaskRepository extends JpaRepository<Task, Long> {
    List<Task> findByProjectIdAndStatusOrderByDueDateAsc(long projectId, TaskStatus status);
}`,
          },
          note: 'The method name *is* the query: Spring Data parses it at startup and fails fast if a property does not exist.',
        },
        {
          type: 'p',
          text: '**Tests.** Jest is replaced by three libraries that work together: JUnit (the runner and `@Test`), Mockito (mocks, the `jest.fn()` of Java) and AssertJ (fluent `assertThat`). `Test.createTestingModule` becomes `@SpringBootTest` for the whole context, or a **slice** such as `@WebMvcTest` that starts only the web layer. Most service tests need no Spring at all: you call the constructor with mocks.',
        },
        {
          type: 'compare',
          title: 'A unit test with a mocked dependency',
          left: {
            label: 'Jest',
            lang: 'ts',
            code: `it('finds a task', async () => {
  const repo = { findOneOrFail: jest.fn().mockResolvedValue({ id: 7, title: 'Ship v1' }) };
  const service = new TaskService(repo as any);

  await expect(service.findOne(7)).resolves.toEqual({ id: 7, title: 'Ship v1' });
});`,
          },
          right: {
            label: 'JUnit + Mockito + AssertJ',
            lang: 'java',
            verify: 'spring',
            file: 'TaskServiceTest.java',
            code: `package com.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;

class TaskServiceTest {

    @Test
    void findsATask() {
        TaskStore store = mock(TaskStore.class);
        when(store.findById(7)).thenReturn(new TaskResponse(7, "Ship v1"));
        var service = new TaskService(store);

        assertThat(service.findOne(7)).isEqualTo(new TaskResponse(7, "Ship v1"));
    }
}`,
          },
          note: 'Records give you `equals` for free, so `isEqualTo` compares the data like `toEqual`. See [Mockito and AssertJ](/java/mockito-and-assertj/).',
        },
      ],
    },
    {
      id: 'threads',
      title: 'Event loop versus thread per request',
      blocks: [
        {
          type: 'p',
          text: 'This is the deepest difference. Node runs your JavaScript on **one thread**; concurrency comes from never blocking it, hence `async`/`await` everywhere. Spring MVC on Tomcat takes a thread from a pool for each request (200 threads by default, `server.tomcat.threads.max`) and runs your whole handler on it. Blocking is normal: a JDBC query simply waits, and the thread waits with it.',
        },
        {
          type: 'table',
          head: ['', 'NestJS (Node)', 'Spring MVC'],
          rows: [
            ['Threads running your code', 'One, plus a libuv pool for I/O', 'One per in-flight request'],
            ['Waiting on the database', '`await`, the thread serves others', 'The thread blocks (or the virtual thread unmounts)'],
            ['Return type of a handler', '`Promise<T>` or `Observable<T>`', '`T` or `ResponseEntity<T>`'],
            ['Request context', '`AsyncLocalStorage`, REQUEST-scoped providers', '`ThreadLocal`: security context, transaction, MDC'],
            ['Shared mutable state in a provider', 'Safe between `await`s (one thread)', 'A race condition: many threads use the same bean'],
            ['A CPU-heavy loop', 'Freezes every request', 'Slows one request'],
          ],
        },
        {
          type: 'p',
          text: 'Beans are singletons by default in both frameworks, but in Spring that singleton is called by 200 threads at once. A field that changes per call is a data race. Keep services **stateless**: dependencies in `final` fields, per-request data in local variables and parameters.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ImportService.java',
          code: `package com.taskflow.imports;

import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;

@Service
public class ImportService {

    // BUG in Spring (fine in Node): every request shares this field.
    private List<String> currentRows;

    // OK: thread-safe counter for a metric shared on purpose.
    private final AtomicLong imported = new AtomicLong();

    public int importBroken(List<String> rows) {
        currentRows = rows;              // another thread may overwrite it here
        return currentRows.size();
    }

    public int importSafe(List<String> rows) {
        var valid = rows.stream().filter(r -> !r.isBlank()).toList(); // local: one per call
        imported.addAndGet(valid.size());
        return valid.size();
    }
}`,
          highlight: [11, 17],
          caption: 'The first method returns another user\'s row count under load, and no test with one request will ever catch it.',
        },
        {
          type: 'p',
          text: 'Since Java 21, **virtual threads** remove the main cost of this model: they are cheap enough to have one per request, and a blocked virtual thread frees its carrier thread, much like `await` frees the event loop. In Spring Boot it is one property, and your code stays blocking and simple. WebFlux, Spring\'s reactive stack, is the event-loop design; most Spring jobs use MVC. See [Virtual threads](/java/virtual-threads/).',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  threads:
    virtual:
      enabled: true   # Tomcat and @Async run each task on a new virtual thread`,
        },
      ],
    },
    {
      id: 'where-it-breaks',
      title: 'Where the analogy breaks',
      blocks: [
        {
          type: 'list',
          items: [
            '**Proxies, not decorators.** `@Transactional`, `@Cacheable`, `@Async` and `@PreAuthorize` work because Spring wraps the bean in a proxy. A call from one method to another *inside the same class* skips the proxy, so the annotation silently does nothing. This self-invocation trap is a classic interview question; see [Beans, scopes and lifecycle](/spring/beans-and-scopes/#proxies).',
            '**Validation is opt-in.** There is no global `ValidationPipe`. A request body is validated only if the parameter has `@Valid`. See [Validation](/spring/validation/).',
            '**Unknown JSON fields are ignored**, not rejected (`forbidNonWhitelisted` has no default equivalent). Use DTO records that simply do not have the fields a client must not set; see [DTOs and mapping](/spring/dtos-and-mapping/).',
            '**Errors surface at startup.** A missing bean, an ambiguous dependency, a bad repository method name or an invalid configuration property stops the application before it serves a request. Read the "APPLICATION FAILED TO START" report: it usually names the fix.',
            '**Request scope is rare.** NestJS REQUEST-scoped providers bubble up the injection chain. In Spring you keep beans singletons and reach per-request data through parameters or the thread-bound context (`SecurityContextHolder`).',
            '**Compile step and build tool.** Gradle or Maven replaces `npm`, the compiler catches type errors before tests run, and dependencies are managed by the Spring Boot BOM. See [Build tools](/java/build-tools-maven-gradle/).',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Learn the container, not the annotations',
          text: 'Interviewers rarely ask what an annotation is called. They ask what happens at startup, how a bean gets its dependencies, why `@Transactional` did not roll back, and what is shared between requests. The next five lessons answer those questions; the web, data and security modules build on them.',
        },
      ],
    },
  ],
  takeaways: [
    'NestJS and Spring share the same architecture: a DI container, thin controllers, and a pipeline of cross-cutting concerns around the handler.',
    'Spring has no module exports: component scanning puts every bean in one `ApplicationContext`; use package-private classes (and Spring Modulith) for boundaries.',
    'Pipes become type conversion plus `@Valid`, guards become Spring Security, interceptors become `HandlerInterceptor`, `ResponseBodyAdvice` or AOP, exception filters become `@RestControllerAdvice`.',
    'Annotations are metadata read at startup; behaviour like transactions comes from proxies, which internal calls bypass.',
    'Spring MVC runs each request on its own thread: blocking is normal, and singleton beans must hold no per-request state. Virtual threads make one thread per request cheap.',
  ],
  interview: [
    {
      q: 'You know NestJS. How would you explain Spring Boot\'s architecture in its terms?',
      a: 'Both are DI containers with an MVC layer on top. A Nest provider is a Spring bean; `@Injectable` becomes `@Service` or `@Component`, discovered by component scanning instead of being listed in a module. The request pipeline maps to servlet filters (where Spring Security lives), `HandlerInterceptor`s, argument resolution with validation, and `@RestControllerAdvice` for errors. The big runtime difference is that Spring MVC uses a thread per request with blocking I/O, while Node uses one event loop with async I/O.',
    },
    {
      q: 'Walk me through what happens when an HTTP request reaches a Spring MVC application.',
      a: 'Tomcat accepts the connection and assigns a worker thread. The request passes through the servlet filter chain, including Spring Security\'s filters, which authenticate it. The `DispatcherServlet` finds the matching handler method, runs interceptors\' `preHandle`, resolves the arguments (conversion, Jackson for the body, `@Valid` validation) and calls the controller. The return value is written by an `HttpMessageConverter`, usually as JSON; if anything throws, the exception resolvers, including `@RestControllerAdvice`, produce the error response.',
    },
    {
      q: 'Why must singleton beans be stateless, and what would you do with a counter that really must be shared?',
      a: 'There is one instance of a singleton bean and Tomcat calls it from many threads at the same time, so any field written during a request is a data race. Dependencies go in `final` fields set by the constructor; per-request data stays in parameters and local variables. A value that is shared on purpose, like a metric, uses a thread-safe type such as `AtomicLong` or `ConcurrentHashMap`, or better, an external store or Micrometer.',
    },
    {
      q: 'Does Spring have an equivalent of NestJS module encapsulation?',
      a: 'Not in core Spring. All scanned beans live in one application context and any bean can inject any other. Encapsulation comes from Java access modifiers, mainly package-private classes inside a feature package, and from tools like Spring Modulith or ArchUnit that verify dependencies between packages in a test.',
    },
  ],
  quiz: [
    {
      q: 'Which Spring mechanism plays the role of a NestJS `ValidationPipe`?',
      options: [
        'A `HandlerInterceptor` that validates every request',
        '`@Valid` on the parameter, with Jakarta Bean Validation constraints on the DTO',
        'A global `@RestControllerAdvice`',
        'Spring Security',
      ],
      answer: 1,
      explain: 'Validation happens during argument resolution, when the parameter is marked `@Valid` (or `@Validated`). An interceptor runs before the body is even read, and an advice only handles the exception after validation fails.',
    },
    {
      q: 'A NestJS developer writes `private lastUser: string;` in a Spring `@Service` and sets it at the start of each request. What happens under load?',
      options: [
        'Nothing: each request gets its own service instance',
        'Requests on different threads overwrite each other\'s value',
        'Spring throws an exception at startup',
        'The field is reset after each request',
      ],
      answer: 1,
      explain: 'The service is a singleton shared by all request threads. In Node this pattern survives between `await`s because there is one thread; in Spring it is a race condition. Beans are not created per request unless you ask for request scope.',
    },
    {
      q: 'Which is true about the order of Spring Security and Spring MVC?',
      options: [
        'Security runs after the controller method',
        'Security runs as servlet filters, before the `DispatcherServlet` picks a handler',
        'Security is a `HandlerInterceptor`',
        'Security runs only when a controller is annotated `@Secured`',
      ],
      answer: 1,
      explain: 'Spring Security is a chain of servlet filters in front of Spring MVC, so unauthenticated requests are rejected before any controller code. Method security (`@PreAuthorize`) adds checks later, on the method itself.',
    },
    {
      q: 'You want to log every request with its status and duration. Which tool is the closest match to a NestJS interceptor for that job?',
      options: [
        'A `@RestControllerAdvice`',
        'A `HandlerInterceptor` registered in a `WebMvcConfigurer`',
        'A `@Bean` method in the main class',
        'A Bean Validation constraint',
      ],
      answer: 1,
      explain: '`preHandle` and `afterCompletion` run around every handler and see the request and response, which is all a timing log needs. An `@ExceptionHandler` in an advice only runs on exceptions.',
    },
  ],
  sources: [
    { title: 'Spring Framework reference: DispatcherServlet', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html' },
    { title: 'Spring Framework reference: Interceptors (MVC config)', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/interceptors.html' },
    { title: 'Spring Boot reference: Spring Beans and Dependency Injection', url: 'https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html' },
    { title: 'Spring Boot reference: Task Execution and Scheduling (virtual threads)', url: 'https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html' },
    { title: 'NestJS documentation: Providers', url: 'https://docs.nestjs.com/providers' },
  ],
  related: ['spring/ioc-and-dependency-injection', 'spring/rest-controllers', 'spring/error-handling', 'java/virtual-threads'],
  glossary: [
    {
      term: 'ApplicationContext',
      definition: 'Spring\'s container: it creates the beans, injects their dependencies, applies proxies and manages their lifecycle.',
    },
    {
      term: 'Thread per request',
      definition: 'The servlet model in which each HTTP request runs from start to finish on one thread, so blocking calls are normal and shared state must be thread-safe.',
    },
    {
      term: 'HandlerInterceptor',
      definition: 'A Spring MVC hook with `preHandle`, `postHandle` and `afterCompletion` callbacks that run around controller methods.',
    },
  ],
};

export default lesson;

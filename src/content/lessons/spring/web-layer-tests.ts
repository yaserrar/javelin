import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'web-layer-tests',
  title: 'Web layer tests',
  summary: 'Test controllers with the @WebMvcTest slice: MockMvcTester (AssertJ style) and classic MockMvc, @MockitoBean services, status codes, JSON bodies, validation errors and Problem Details, and security with @WithMockUser and the jwt() post-processor, compared with supertest.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Set up a `@WebMvcTest` for one controller with `@MockitoBean` for its service',
    'Write requests and assertions with `MockMvcTester`, and read the classic `MockMvc` style in existing code',
    'Assert status codes, headers, JSON bodies, validation errors and Problem Details',
    'Test 401 and 403 with your real `SecurityConfig`, `@WithMockUser` and `jwt()`, and avoid the default-authorities trap',
  ],
  prerequisites: ['spring/testing-strategy', 'spring/error-handling', 'spring/method-security'],
  sections: [
    {
      id: 'the-slice',
      title: 'What @WebMvcTest starts',
      blocks: [
        {
          type: 'p',
          text: 'A controller test should answer: does `POST /api/projects/7/tasks` with this JSON give a 201 and a `Location` header? Does a blank title give a 400 with field errors? Does a viewer get a 403? None of that is visible in a unit test that calls `controller.create(...)` directly, because request mapping, JSON binding, validation, exception handlers and security all happen *around* the method. `@WebMvcTest` starts exactly that machinery, without a server and without your services or database.',
        },
        {
          type: 'compare',
          title: 'The same HTTP-level test',
          left: {
            label: 'NestJS + supertest',
            lang: 'ts',
            code: `beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    controllers: [TasksController],
    providers: [{ provide: TasksService, useValue: tasksService }],
  }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
});

it('returns the task', async () => {
  tasksService.find.mockResolvedValue({ id: 42, title: 'Fix login' });
  await request(app.getHttpServer())
    .get('/api/tasks/42')
    .set('Authorization', \`Bearer \${token}\`)
    .expect(200)
    .expect((res) => expect(res.body.title).toBe('Fix login'));
});`,
          },
          right: {
            label: 'Spring MockMvc',
            lang: 'java',
            verify: 'spring',
            file: 'TaskControllerMockMvcTest.java',
            code: `package com.taskflow.tasks;

import static org.mockito.BDDMockito.given;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.taskflow.security.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(TaskController.class)
@Import(SecurityConfig.class)
class TaskControllerMockMvcTest {

    @Autowired MockMvc mockMvc;
    @MockitoBean TaskService service;
    @MockitoBean JwtDecoder jwtDecoder;

    @Test
    void returnsTheTask() throws Exception {
        given(service.find(42L)).willReturn(new TaskResponse(42L, "TF", "Fix login", "TODO", "amal", null));

        mockMvc.perform(get("/api/tasks/42").with(jwt()))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.title").value("Fix login"))
                .andExpect(jsonPath("$.assignee").value("amal"));
    }
}`,
          },
          note: 'This is the classic `MockMvc` style you will find in most existing code bases: static imports, `perform(...)`, then `andExpect(...)` matchers. No port is opened; the request goes straight into the `DispatcherServlet` with a mock request and response.',
        },
        {
          type: 'list',
          items: [
            '`@WebMvcTest(TaskController.class)` loads only that controller (without a class, all controllers), plus every `@ControllerAdvice`, `Filter`, `WebMvcConfigurer`, converter, Jackson, and Spring Security\'s defaults.',
            'Services, repositories and other `@Component` beans are **not** loaded. Each dependency of the controller must be provided, usually with `@MockitoBean` (from `org.springframework.test.context.bean.override.mockito`; Boot\'s `@MockBean` is gone in Boot 4).',
            '`@Configuration` classes such as your `SecurityConfig` are not scanned either: `@Import` them when the test is about them.',
            'Boot 4 puts the annotation in `org.springframework.boot.webmvc.test.autoconfigure`, from `spring-boot-starter-webmvc-test`. The slice applies Spring Security only when `spring-boot-starter-security-test` (or the resource server\'s `-test` starter) is on the test classpath: that module contributes the security auto-configuration to MockMvc.',
          ],
        },
        {
          type: 'p',
          text: 'The code under test, for reference: a controller that delegates to a `TaskService` interface, with DTO records and an exception handler built as in [Error handling](/spring/error-handling/#validation-errors).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.taskflow.tasks;

import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class TaskController {

    private final TaskService service;

    TaskController(TaskService service) {
        this.service = service;
    }

    @GetMapping("/tasks/{id}")
    TaskResponse find(@PathVariable long id) {
        return service.find(id);
    }

    @PostMapping("/projects/{projectId}/tasks")
    @PreAuthorize("hasAnyRole('MEMBER', 'ADMIN')")
    ResponseEntity<TaskResponse> create(@PathVariable long projectId,
                                        @Valid @RequestBody CreateTaskRequest request) {
        TaskResponse created = service.create(projectId, request);
        return ResponseEntity.created(URI.create("/api/tasks/" + created.id())).body(created);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

/** Implemented by JpaTaskService; the web layer only sees this interface. */
public interface TaskService {

    class TaskNotFoundException extends RuntimeException {
        public TaskNotFoundException(long id) { super("Task " + id + " not found"); }
    }

    TaskResponse find(long id);

    TaskResponse create(long projectId, CreateTaskRequest request);
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskResponse.java',
          code: `package com.taskflow.tasks;

import java.time.LocalDate;

public record TaskResponse(long id, String projectKey, String title, String status,
                           String assignee, LocalDate dueDate) {}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateTaskRequest.java',
          code: `package com.taskflow.tasks;

import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreateTaskRequest(
        @NotBlank @Size(max = 120) String title,
        @Size(max = 120) String assignee,
        @FutureOrPresent LocalDate dueDate) {}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ApiExceptionHandler.java',
          code: `package com.taskflow.tasks;

import java.util.Comparator;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    record FieldProblem(String field, String message) {}

    @ExceptionHandler
    ProblemDetail notFound(TaskService.TaskNotFoundException ex) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        problem.setTitle("Task not found");
        return problem;
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var problem = ProblemDetail.forStatusAndDetail(status, "The request has invalid fields.");
        problem.setTitle("Validation failed");
        problem.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .map(e -> new FieldProblem(e.getField(), e.getDefaultMessage()))
                .sorted(Comparator.comparing(FieldProblem::field))
                .toList());
        return handleExceptionInternal(ex, problem, headers, status, request);
    }
}`,
        },
      ],
    },
    {
      id: 'mockmvctester',
      title: 'MockMvcTester: requests and assertions in AssertJ style',
      blocks: [
        {
          type: 'p',
          text: 'Spring Framework 6.2 added **`MockMvcTester`**, an AssertJ front end for MockMvc, and Boot auto-configures one in every `@WebMvcTest` when AssertJ is on the classpath. Requests are built fluently (`mvc.get().uri(...)`), the result goes into `assertThat(...)`, and checked exceptions disappear. It reads like the rest of your AssertJ tests ([Mockito and AssertJ](/java/mockito-and-assertj/#assertj)), and failures print the whole response.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskControllerTest.java',
          code: `package com.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

import com.taskflow.security.SecurityConfig;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@WebMvcTest(TaskController.class)
@Import(SecurityConfig.class)
class TaskControllerTest {

    @Autowired MockMvcTester mvc;
    @MockitoBean TaskService service;
    @MockitoBean JwtDecoder jwtDecoder;     // never called: jwt() bypasses decoding

    @Test
    void returnsTheTaskAsJson() {
        given(service.find(42L)).willReturn(
                new TaskResponse(42L, "TF", "Fix login", "TODO", "amal", LocalDate.of(2026, 12, 1)));

        assertThat(mvc.get().uri("/api/tasks/{id}", 42).with(jwt()))
                .hasStatusOk()
                .hasContentType(MediaType.APPLICATION_JSON)
                .bodyJson().isLenientlyEqualTo("""
                        {"id": 42, "title": "Fix login", "status": "TODO", "dueDate": "2026-12-01"}
                        """);
    }

    @Test
    void unknownTaskIsA404ProblemDetail() {
        given(service.find(99L)).willThrow(new TaskService.TaskNotFoundException(99L));

        assertThat(mvc.get().uri("/api/tasks/99").with(jwt()))
                .hasStatus(HttpStatus.NOT_FOUND)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().extractingPath("$.detail").isEqualTo("Task 99 not found");
    }

    @Test
    void blankTitleIsRejectedWithFieldErrors() {
        assertThat(mvc.post().uri("/api/projects/7/tasks")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_MEMBER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title": "  ", "dueDate": "2020-01-01"}
                                """))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().isLenientlyEqualTo("""
                        {"title": "Validation failed",
                         "errors": [{"field": "dueDate", "message": "must be a date in the present or in the future"},
                                    {"field": "title", "message": "must not be blank"}]}
                        """);
        verifyNoInteractions(service);
    }

    @Test
    void createReturns201WithLocation() {
        given(service.create(eq(7L), any())).willReturn(
                new TaskResponse(43L, "TF", "Write tests", "TODO", null, null));

        assertThat(mvc.post().uri("/api/projects/7/tasks")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_MEMBER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title": "Write tests"}
                                """))
                .hasStatus(HttpStatus.CREATED)
                .headers().hasValue("Location", "/api/tasks/43");
    }
}`,
          highlight: [23, 24, 27, 28, 29, 36, 39, 51, 63, 68, 83],
          caption: 'All four tests pass on Boot 4.2. `isLenientlyEqualTo` checks the listed fields and ignores extra ones (`projectKey`, `assignee`); `isStrictlyEqualTo` demands the exact document.',
        },
        {
          type: 'table',
          head: ['Want to check', 'MockMvcTester', 'Classic MockMvc'],
          rows: [
            ['status', '`.hasStatusOk()`, `.hasStatus(HttpStatus.CREATED)`, `.hasStatus4xxClientError()`', '`status().isOk()`'],
            ['content type', '`.hasContentType(MediaType.APPLICATION_PROBLEM_JSON)`', '`content().contentType(...)`'],
            ['one JSON field', '`.bodyJson().extractingPath("$.title").isEqualTo("Fix login")`', '`jsonPath("$.title").value("Fix login")`'],
            ['a JSON document', '`.bodyJson().isLenientlyEqualTo("""...""")`', '`content().json("...")`'],
            ['JSON into a DTO', '`.bodyJson().convertTo(TaskResponse.class).satisfies(...)`', '`objectMapper.readValue(...)` by hand'],
            ['a header', '`.headers().hasValue("Location", "/api/tasks/43")`', '`header().string("Location", ...)`'],
            ['an unhandled exception', '`.hasFailed().failure().isInstanceOf(...)`', '`assertThrows(ServletException.class, ...)`'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Verify the mock less, the response more',
          text: 'The response is the contract the front end depends on, so assert status, body and headers first. `verifyNoInteractions(service)` in the validation test is the one interaction worth checking: it proves invalid input never reached the service.',
        },
      ],
    },
    {
      id: 'errors-and-problem-details',
      title: 'Validation errors and Problem Details',
      blocks: [
        {
          type: 'p',
          text: 'Error responses are part of the API, and they are produced by code you don\'t call directly: `@Valid`, `MethodArgumentNotValidException`, your `@RestControllerAdvice`. Those are exactly what a web slice runs. The two error tests above produce these responses:',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET /api/tasks/99
404 Not Found
Content-Type: application/problem+json
{"detail":"Task 99 not found","status":404,"title":"Task not found"}

POST /api/projects/7/tasks   {"title": "  ", "dueDate": "2020-01-01"}
400 Bad Request
Content-Type: application/problem+json
{"detail":"The request has invalid fields.","status":400,"title":"Validation failed",
 "errors":[{"field":"dueDate","message":"must be a date in the present or in the future"},
           {"field":"title","message":"must not be blank"}]}`,
          caption: 'Without the `handleMethodArgumentNotValid` override, `ResponseEntityExceptionHandler` answers `{"detail":"Invalid request content.","status":400,"title":"Bad Request"}`, with no field list. A test is how you notice.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Default messages depend on the locale',
          text: '"must not be blank" is Hibernate Validator\'s English message; on a machine with a French default locale the same test reads "ne doit pas être vide" and fails on CI or a colleague\'s laptop. Pin the locale in the build (`-Duser.language=en`), send `Accept-Language` in the test, or assert only the field names.',
        },
      ],
    },
    {
      id: 'testing-security',
      title: 'Testing security: @WithMockUser and jwt()',
      blocks: [
        {
          type: 'p',
          text: 'Security is part of the web contract, and it is the part that breaks silently. Test it with your real rules: `@Import(SecurityConfig.class)`. That configuration needs a `JwtDecoder` bean (normally from `JwtConfig` or Boot properties, neither of which the slice loads), so the tests provide a `@MockitoBean JwtDecoder`; without it the context fails with "No qualifying bean of type JwtDecoder".',
        },
        {
          type: 'table',
          head: ['Without `@Import(SecurityConfig.class)`', 'With it'],
          rows: [
            ['Boot\'s default chain: HTTP Basic, sessions, **CSRF on**', 'your stateless JWT chain, CSRF off'],
            ['anonymous request → 401 `WWW-Authenticate: Basic realm="Realm"`', 'anonymous request → 401 `WWW-Authenticate: Bearer ...`'],
            ['`@WithMockUser` + `POST` → **403** (no CSRF token)', '`@WithMockUser(roles = "MEMBER")` + `POST` → reaches the controller'],
            ['`@PreAuthorize` ignored (no `@EnableMethodSecurity`)', 'method rules applied'],
          ],
          caption: 'Observed with Boot 4.2 and Security 7.2. A green test against the wrong chain proves nothing about production.',
        },
        {
          type: 'p',
          text: '`spring-security-test` gives two ways to put a user in the request. `@WithMockUser(username = "amal", roles = "MEMBER")` on a test method fills the `SecurityContext` with a `UsernamePasswordAuthenticationToken`. The request post-processors from `SecurityMockMvcRequestPostProcessors` act per request: `user("amal").roles("MEMBER")`, `jwt()`, `csrf()` for apps that keep CSRF on. `jwt()` builds a `JwtAuthenticationToken` around a fake token, so the decoder is never called.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskControllerSecurityTest.java',
          code: `package com.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

import com.taskflow.security.SecurityConfig;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@WebMvcTest(TaskController.class)
@Import(SecurityConfig.class)
class TaskControllerSecurityTest {

    @Autowired MockMvcTester mvc;
    @MockitoBean TaskService service;
    @MockitoBean JwtDecoder jwtDecoder;

    @Test
    void anonymousCallerGets401() {
        assertThat(mvc.get().uri("/api/tasks/42")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    @WithMockUser(roles = "VIEWER")
    void viewerCannotCreateTasks() {
        assertThat(mvc.post().uri("/api/projects/7/tasks")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\\"title\\": \\"Ship v1\\"}"))
                .hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void rolesClaimNeedsTheRealConverter() {
        given(service.create(anyLong(), any())).willReturn(new TaskResponse(1L, "TF", "Ship v1", "TODO", null, null));
        var memberToken = jwt().jwt(token -> token.subject("amal@taskflow.ma").claim("roles", List.of("MEMBER")));

        // jwt() does not run your JwtAuthenticationConverter: the authorities are SCOPE_read
        assertThat(mvc.post().uri("/api/projects/7/tasks").with(memberToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\\"title\\": \\"Ship v1\\"}"))
                .hasStatus(HttpStatus.FORBIDDEN);

        // apply the production converter to the fake token's claims
        assertThat(mvc.post().uri("/api/projects/7/tasks")
                        .with(memberToken.authorities(token -> SecurityConfig.jwtAuthenticationConverter().convert(token).getAuthorities()))
                        .contentType(MediaType.APPLICATION_JSON).content("{\\"title\\": \\"Ship v1\\"}"))
                .hasStatus(HttpStatus.CREATED);
    }
}`,
          highlight: [23, 28, 32, 36, 47, 50, 56],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'jwt() ignores your JwtAuthenticationConverter',
          text: 'By default `jwt()` grants only `SCOPE_read`, whatever claims you add: a token with `"roles": ["MEMBER"]` still gets a 403 from `hasAnyRole(\'MEMBER\', \'ADMIN\')`. Either set authorities directly (`jwt().authorities(new SimpleGrantedAuthority("ROLE_MEMBER"))`) or pass the production converter as in the last test, which also tests the claim mapping itself.',
        },
        {
          type: 'p',
          text: 'The production configuration under test is the one from [JWT and the resource server](/spring/jwt-resource-server/), with `jwtAuthenticationConverter()` made `public static` so tests can reuse it:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package com.taskflow.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health").permitAll()
                .requestMatchers(HttpMethod.DELETE, "/api/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())
            .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter())));
        return http.build();
    }

    public static JwtAuthenticationConverter jwtAuthenticationConverter() {
        var authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName("roles");
        authorities.setAuthorityPrefix("ROLE_");
        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }
}`,
        },
      ],
    },
  ],
  takeaways: [
    '`@WebMvcTest(TaskController.class)` starts MVC, advices, filters, Jackson and security defaults, with no server and no services; mock the service with `@MockitoBean`.',
    '`MockMvcTester` (AssertJ) is the modern style: `assertThat(mvc.get().uri(...)).hasStatusOk().bodyJson()...`; classic `perform(...).andExpect(...)` is what older code uses.',
    'Test the error contract: 404 and 400 Problem Details, field errors, `verifyNoInteractions` for rejected input.',
    'Import your `SecurityConfig` (and mock `JwtDecoder`) or you are testing Boot\'s default chain, with CSRF on.',
    '`@WithMockUser` and `jwt()` fake the user; `jwt()` grants `SCOPE_read` unless you set authorities or apply your converter.',
  ],
  interview: [
    {
      q: 'How do you test a REST controller in Spring Boot?',
      a: 'With a `@WebMvcTest` slice for that controller. The service is a `@MockitoBean`, and I send requests through `MockMvcTester` or `MockMvc`, asserting status, headers and JSON. That exercises routing, JSON binding, `@Valid`, the controller advice and security, without starting a server or touching the database. I import the real `SecurityConfig` so the rules are the production ones, and test both the happy path and the error responses.',
    },
    {
      q: 'What is the difference between `MockMvc` and a test with `RANDOM_PORT`?',
      a: '`MockMvc` calls the `DispatcherServlet` directly with mock request and response objects: fast, no network, and it works in a slice or in `@SpringBootTest` with `@AutoConfigureMockMvc`. `RANDOM_PORT` starts a real embedded Tomcat and you call it over HTTP with `RestTestClient`, which also covers the servlet container, real filters ordering and serialization over the wire, at a higher cost. I use MockMvc for most web tests and a real port for a few end-to-end tests.',
    },
    {
      q: 'How do you test endpoints protected by JWT?',
      a: 'In a `@WebMvcTest` with the real `SecurityConfig` imported and a mocked `JwtDecoder`, I use `spring-security-test`. No authentication checks the 401; `jwt().authorities(...)` or `@WithMockUser(roles = ...)` simulate an authenticated user for the 200 and 403 cases. Because `jwt()` doesn\'t apply my `JwtAuthenticationConverter`, I pass the converter explicitly in one test to verify that a `roles` claim becomes `ROLE_` authorities. In one integration test I also send a real signed token end to end.',
    },
    {
      q: '`@MockBean` doesn\'t compile in your Boot 4 project. What replaced it?',
      a: '`@MockitoBean` and `@MockitoSpyBean` from Spring Framework\'s test module, package `org.springframework.test.context.bean.override.mockito`. Boot\'s `@MockBean` was deprecated in 3.4 and removed in 4.0. Usage is the same: annotate a field in the test class and the bean of that type in the context is replaced by a Mockito mock, reset after each test.',
    },
  ],
  quiz: [
    {
      q: 'A `@WebMvcTest(TaskController.class)` fails to start with "No qualifying bean of type TaskService". Why?',
      options: [
        'The controller should use field injection',
        'Slices don\'t load `@Service` beans; declare `@MockitoBean TaskService service`',
        '`@WebMvcTest` needs a running database',
        'The test must be annotated `@SpringBootTest` as well',
      ],
      answer: 1,
      explain: 'The slice includes controllers and web infrastructure only. Every collaborator of the controller must come from the test, usually as a Mockito mock.',
    },
    {
      q: 'Without `@Import(SecurityConfig.class)`, a test with `@WithMockUser` sends a `POST` and gets 403. What is the cause?',
      options: [
        '`@WithMockUser` users have no roles',
        'Boot\'s default security chain is active, and it requires a CSRF token',
        'POST requests are never allowed in `@WebMvcTest`',
        'The controller is not loaded',
      ],
      answer: 1,
      explain: 'Your `@Configuration` isn\'t part of the slice, so the default chain applies, with CSRF protection. Import your configuration (CSRF off for a token API), or add `.with(csrf())` if your app really uses CSRF.',
    },
    {
      q: 'The rule is `hasRole(\'ADMIN\')`. Which request passes in a test?',
      options: [
        '`.with(jwt().jwt(j -> j.claim("roles", List.of("ADMIN"))))`',
        '`.with(jwt())`',
        '`.with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))`',
        '`.with(jwt().authorities(new SimpleGrantedAuthority("ADMIN")))`',
      ],
      answer: 2,
      explain: '`jwt()` grants `SCOPE_read` by default and doesn\'t run your converter, so a `roles` claim alone changes nothing. `hasRole(\'ADMIN\')` needs the authority `ROLE_ADMIN`.',
    },
    {
      q: 'What does `bodyJson().isLenientlyEqualTo("{\\"title\\": \\"Fix login\\"}")` accept?',
      options: [
        'Only a body that is exactly `{"title": "Fix login"}`',
        'Any body containing at least a `title` equal to "Fix login", extra fields allowed',
        'Any body, it only checks the content type',
        'A body where `title` contains "Fix"',
      ],
      answer: 1,
      explain: 'Lenient comparison allows extra fields (and any array order); strict comparison requires the same fields. Lenient checks survive adding a field to the DTO, which is usually what you want.',
    },
  ],
  sources: [
    { title: 'Spring Framework reference: MockMvc AssertJ integration (MockMvcTester)', url: 'https://docs.spring.io/spring-framework/reference/testing/mockmvc/assertj.html' },
    { title: 'Spring Boot reference: Testing Spring Boot Applications (auto-configured Spring MVC tests)', url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html' },
    { title: 'Spring Security reference: Testing OAuth 2.0 with MockMvc (jwt())', url: 'https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/oauth2.html' },
    { title: 'Spring Security reference: Testing Method Security (@WithMockUser)', url: 'https://docs.spring.io/spring-security/reference/servlet/test/method.html' },
  ],
  related: ['spring/testing-strategy', 'spring/error-handling', 'spring/method-security', 'spring/integration-tests-testcontainers', 'java/mockito-and-assertj'],
  glossary: [
    {
      term: 'MockMvc',
      definition: 'Spring\'s server-side test client that sends mock requests through the `DispatcherServlet` without starting a server.',
    },
    {
      term: 'MockMvcTester',
      definition: 'The AssertJ-based front end to MockMvc (Spring Framework 6.2+): fluent requests and `assertThat(result)` assertions.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'method-security',
  title: 'Authorization and method security',
  summary: 'Authorize on methods with @EnableMethodSecurity and @PreAuthorize, use SpEL with method arguments and your own authorization beans for per-project rules, avoid the ROLE_ prefix trap, and return 401 and 403 as Problem Details with an AuthenticationEntryPoint and an AccessDeniedHandler.',
  level: 'advanced',
  minutes: 13,
  objectives: [
    'Enable method security and protect service methods with `@PreAuthorize` and `@PostAuthorize`',
    'Write SpEL rules that use method arguments (`#projectId`) and delegate to a custom bean (`@projectAccess.canEdit(...)`)',
    'Explain roles versus authorities and the `ROLE_` prefix, and spot the three common mistakes',
    'Tell 401 from 403, and customise both as RFC 9457 Problem Details',
    'Know the proxy limits of method security (self-invocation, `final`, `-parameters`)',
  ],
  prerequisites: ['spring/security-architecture', 'spring/jwt-resource-server'],
  sections: [
    {
      id: 'url-or-method',
      title: 'URL rules or method rules',
      blocks: [
        {
          type: 'p',
          text: 'The `authorizeHttpRequests` rules from [How Spring Security works](/spring/security-architecture/#your-filter-chain) decide from the URL and the HTTP method. That is perfect for coarse rules ("everything under `/api/admin` needs ADMIN", "health is public"), but it can\'t answer "is Amal a member of project 7?". That question needs the project id and a database lookup, so it belongs next to the code that acts on the project: on a **method**.',
        },
        {
          type: 'compare',
          title: 'Role checks per handler',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Roles('ADMIN')                       // custom decorator
@UseGuards(JwtAuthGuard, RolesGuard)  // guard reads the metadata
@Delete(':id')
archive(@Param('id') id: number) {
  return this.projects.archive(id);
}

// per-resource rules: usually hand-written in the service
if (!(await this.members.canEdit(projectId, user.id))) {
  throw new ForbiddenException();
}`,
          },
          right: {
            label: 'Spring Security',
            lang: 'java',
            verify: 'spring',
            file: 'MethodSecurityConfig.java',
            code: `package com.taskflow.projects;

import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;

@Configuration
@EnableMethodSecurity   // @PreAuthorize, @PostAuthorize, @PreFilter, @PostFilter
class MethodSecurityConfig {
}`,
          },
          note: 'Spring ships the "roles guard": `@EnableMethodSecurity` wraps beans whose methods carry security annotations in a proxy that evaluates the rule before (or after) the call. `securedEnabled = true` and `jsr250Enabled = true` also enable `@Secured` and `@RolesAllowed`.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Use both layers',
          text: 'URL rules are the safety net (authenticated by default, admin paths closed). Method rules on **services** express business permissions, and protect the operation whichever controller, scheduled job or message listener calls it.',
        },
      ],
    },
    {
      id: 'preauthorize',
      title: '@PreAuthorize, @PostAuthorize and SpEL',
      blocks: [
        {
          type: 'p',
          text: 'The annotations take a **SpEL** expression (Spring Expression Language) that must evaluate to `true`. Inside it you have `authentication`, `principal`, helper methods (`hasRole`, `hasAnyRole`, `hasAuthority`, `isAuthenticated()`), method arguments by name with `#`, other beans with `@`, and in `@PostAuthorize` the return value as `returnObject`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectService.java',
          code: `package com.taskflow.projects;

import org.springframework.security.access.prepost.PostAuthorize;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;

@Service
public class ProjectService {

    public record ProjectView(long id, String name, String ownerEmail) {}
    public record TaskView(long id, long projectId, String title) {}

    @PreAuthorize("hasRole('ADMIN')")
    public void archive(long projectId) {
        // ...
    }

    @PreAuthorize("@projectAccess.canEdit(#projectId, authentication)")
    public TaskView addTask(long projectId, String title) {
        return new TaskView(101, projectId, title);
    }

    @PostAuthorize("returnObject.ownerEmail() == authentication.name or hasRole('ADMIN')")
    public ProjectView find(long projectId) {
        return new ProjectView(projectId, "Website redesign", "sara@taskflow.ma");
    }

    public void archiveAll(long... projectIds) {
        for (long id : projectIds) {
            archive(id);            // self-invocation: no proxy, no check
        }
    }
}`,
          highlight: [13, 18, 23, 30],
          output: `amal (MEMBER, editor of project 7)  addTask(7, ...)   → ok
amal                                addTask(8, ...)   → AuthorizationDeniedException: Access Denied
amal                                archive(7)        → AuthorizationDeniedException
amal                                archiveAll(7, 8)  → ok   (!)
amal                                find(7)           → AuthorizationDeniedException (Sara owns it)
karim (ADMIN)                       archive(7)        → ok
no authentication at all            archive(7)        → AuthenticationCredentialsNotFoundException`,
          caption: 'Checked by calling the proxied bean with different users in the `SecurityContextHolder`. `AuthorizationDeniedException` (Security 6.3+) extends `AccessDeniedException`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The same proxy rules as @Transactional',
          text: 'Method security is applied by a Spring proxy, so it has the limits you know from [Transactions](/spring/transactions/#proxies-and-self-invocation): a call from inside the same class (`archiveAll` → `archive`) skips the check, and `final` or `private` methods can\'t be intercepted. For self-calls, move the protected method to another bean or annotate the public entry point.',
        },
        {
          type: 'p',
          text: '`#projectId` works because the compiler kept parameter names (`javac -parameters`). Spring Boot\'s Gradle plugin and Maven parent POM turn the flag on for you; in a custom build without it, `#projectId` is `null` and the rule breaks (an evaluation error, or a check run against `null`) instead of checking the real project. `@P("projectId")` from `org.springframework.security.core.parameters` names a parameter explicitly. `@PostAuthorize` runs the method first and checks the result: fine for reads, never for methods with side effects.',
        },
      ],
    },
    {
      id: 'authorization-beans',
      title: 'Custom authorization beans',
      blocks: [
        {
          type: 'p',
          text: 'Long SpEL strings are hard to read, impossible to unit test and fail only at runtime. Keep the expression a one-liner that calls a bean, and put the rule in plain Java. In `@projectAccess.canEdit(...)`, `@projectAccess` is the bean named `projectAccess`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectMembers.java',
          code: `package com.taskflow.projects;

import java.util.Optional;

/** Backed by a project_members table in the real app. */
public interface ProjectMembers {

    enum ProjectRole { VIEWER, EDITOR, OWNER }

    Optional<ProjectRole> roleOf(long projectId, String email);
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectAccess.java',
          code: `package com.taskflow.projects;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

@Component("projectAccess")              // the name used in SpEL: @projectAccess
public class ProjectAccess {

    private final ProjectMembers members;

    ProjectAccess(ProjectMembers members) {
        this.members = members;
    }

    public boolean canView(long projectId, Authentication authentication) {
        return members.roleOf(projectId, authentication.getName()).isPresent();
    }

    public boolean canEdit(long projectId, Authentication authentication) {
        return members.roleOf(projectId, authentication.getName())
                .map(role -> role != ProjectMembers.ProjectRole.VIEWER)
                .orElse(false);
    }
}`,
          caption: 'A plain class: test it with a fake `ProjectMembers` and a hand-made `Authentication`, no Spring context needed.',
        },
        {
          type: 'table',
          head: ['Rule', 'Where it lives'],
          rows: [
            ['Only authenticated users, admin area', '`authorizeHttpRequests` URL rules'],
            ['Global role ("only admins archive projects")', '`@PreAuthorize("hasRole(\'ADMIN\')")` on the service method'],
            ['Per resource ("editors of this project")', '`@PreAuthorize("@projectAccess.canEdit(#projectId, authentication)")`'],
            ['Filtering ("only the tasks you may see")', 'a query with `where member = :email`, not `@PostFilter` on a big list'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Prefer returning **404 instead of 403** for resources the user may not even know exist (another company\'s project): answering 403 confirms the id is real. Do it by scoping the query to the user and throwing your not-found exception.',
        },
      ],
    },
    {
      id: 'roles-vs-authorities',
      title: 'Roles vs authorities: the ROLE_ prefix',
      blocks: [
        {
          type: 'p',
          text: 'Spring Security only knows **authorities**: strings on the `Authentication`. A **role** is a convention: an authority whose name starts with `ROLE_`. The helper methods hide or add the prefix, and that is where most authorization bugs come from.',
        },
        {
          type: 'table',
          head: ['Code', 'Checks or stores', 'Notes'],
          rows: [
            ['`hasRole(\'ADMIN\')`', 'authority `ROLE_ADMIN`', 'the prefix is added'],
            ['`hasAuthority(\'ADMIN\')`', 'authority `ADMIN`', 'no prefix: `false` for a user with `ROLE_ADMIN`'],
            ['`hasAuthority(\'SCOPE_tasks:write\')`', 'authority `SCOPE_tasks:write`', 'OAuth2 scopes from a JWT'],
            ['`User.withUsername(...).roles("ADMIN")`', 'stores `ROLE_ADMIN`', '`roles("ROLE_ADMIN")` throws `IllegalArgumentException`'],
            ['`.requestMatchers(...).hasRole("ROLE_ADMIN")`', 'nothing', 'throws at startup: "ROLE_ADMIN should not start with ROLE_ since ROLE_ is automatically prepended..."'],
            ['`@PreAuthorize("hasRole(\'ROLE_ADMIN\')")`', 'authority `ROLE_ADMIN`', 'tolerated in SpEL: an existing prefix is not doubled'],
          ],
          caption: 'All six checked against Spring Security 7.2.',
        },
        {
          type: 'p',
          text: 'The three classic mistakes: the JWT converter doesn\'t add `ROLE_` (so `hasRole` never matches a `roles` claim, see [JWT and the resource server](/spring/jwt-resource-server/#claims-and-principal)); the database stores `ROLE_ADMIN` and the code calls `roles(...)` with it; and `hasAuthority(\'ADMIN\')` is used for users built with `roles("ADMIN")`. Pick one convention: roles for coarse groups (`MEMBER`, `ADMIN`), fine-grained authorities for permissions (`tasks:write`), and say which in code review.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Role hierarchies',
          text: 'If ADMIN should imply MEMBER, declare a `RoleHierarchy` bean (`RoleHierarchyImpl.fromHierarchy("ROLE_ADMIN > ROLE_MEMBER")`); both URL rules and method security pick it up. It saves `hasAnyRole(\'MEMBER\', \'ADMIN\')` everywhere.',
        },
      ],
    },
    {
      id: '401-and-403',
      title: '401 vs 403, as Problem Details',
      blocks: [
        {
          type: 'list',
          items: [
            '**401 Unauthorized** really means *unauthenticated*: no credentials, or invalid ones (malformed or expired token). Spring calls the **`AuthenticationEntryPoint`**. The response should include `WWW-Authenticate`.',
            '**403 Forbidden** means *authenticated but not allowed*. Spring calls the **`AccessDeniedHandler`**. Logging in again won\'t help.',
            'Both are triggered by exceptions that reach `ExceptionTranslationFilter`: `AuthenticationException` and `AccessDeniedException`. An anonymous user who hits a rule gets the entry point (401), not the denied handler.',
          ],
        },
        {
          type: 'p',
          text: 'The resource server\'s defaults answer with headers only. To give API clients the same RFC 9457 body as your other errors ([Error handling](/spring/error-handling/#problem-details)), implement both interfaces. Boot\'s auto-configured Jackson 3 `JsonMapper` serialises `ProblemDetail` with its extra properties at the top level.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProblemDetailsAuthenticationEntryPoint.java',
          code: `package com.taskflow.projects;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
class ProblemDetailsAuthenticationEntryPoint implements AuthenticationEntryPoint {

    private final JsonMapper json;

    ProblemDetailsAuthenticationEntryPoint(JsonMapper json) {
        this.json = json;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException ex) throws IOException {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED,
                "A valid bearer token is required.");
        problem.setTitle("Unauthorized");
        problem.setProperty("code", "AUTH_REQUIRED");
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setHeader("WWW-Authenticate", "Bearer");
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), problem);
    }
}`,
          caption: 'Don\'t put `ex.getMessage()` in the body: it says *why* a token failed ("Jwt expired at...", "The iss claim is not valid"), which helps an attacker more than a client. Log it at debug level instead.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProblemDetailsAccessDeniedHandler.java',
          code: `package com.taskflow.projects;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
class ProblemDetailsAccessDeniedHandler implements AccessDeniedHandler {

    private final JsonMapper json;

    ProblemDetailsAccessDeniedHandler(JsonMapper json) {
        this.json = json;
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException ex) throws IOException {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN,
                "You are not allowed to do this.");
        problem.setTitle("Forbidden");
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), problem);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package com.taskflow.projects;

import static org.springframework.security.config.Customizer.withDefaults;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http,
                            ProblemDetailsAuthenticationEntryPoint entryPoint,
                            ProblemDetailsAccessDeniedHandler accessDenied) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())
            .oauth2ResourceServer(oauth -> oauth
                .jwt(withDefaults())
                .authenticationEntryPoint(entryPoint)     // invalid or expired tokens
                .accessDeniedHandler(accessDenied))
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint(entryPoint)     // no token at all
                .accessDeniedHandler(accessDenied));      // URL rules and @PreAuthorize
        return http.build();
    }
}`,
          highlight: [23, 24, 26, 27, 28],
          output: `GET /api/me                        (no token)       → 401 application/problem+json
{"detail":"A valid bearer token is required.","status":401,"title":"Unauthorized","code":"AUTH_REQUIRED"}

PUT /api/projects/8/title          (Amal, not editor) → 403 application/problem+json
{"detail":"You are not allowed to do this.","status":403,"title":"Forbidden"}`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Configure the entry point in both places',
          text: 'With only `exceptionHandling(...)` configured, a request without a token gets your JSON 401, but a request with an *invalid* token still gets the resource server\'s bodyless 401 (`WWW-Authenticate: Bearer error="invalid_token"...`): `BearerTokenAuthenticationFilter` reports failures to its own entry point. Set it on `oauth2ResourceServer(...)` too, as above. And remember the catch-all trap from [Error handling](/spring/error-handling/#no-leaks): an `@ExceptionHandler(Exception.class)` must rethrow `AccessDeniedException`, or `@PreAuthorize` denials become 500s.',
        },
      ],
    },
  ],
  takeaways: [
    '`@EnableMethodSecurity` turns on `@PreAuthorize`/`@PostAuthorize`; put business permissions on service methods, keep URL rules as the safety net.',
    'SpEL rules can use arguments (`#projectId`, which needs `-parameters`) and beans (`@projectAccess.canEdit(...)`); keep the logic in a testable Java bean.',
    'Method security is proxy-based: self-invocation and `final` methods bypass it, exactly like `@Transactional`.',
    '`hasRole(\'X\')` means authority `ROLE_X`; `roles("ROLE_X")` and `requestMatchers(...).hasRole("ROLE_X")` throw; `hasAuthority(\'X\')` doesn\'t add the prefix.',
    '401 comes from the `AuthenticationEntryPoint`, 403 from the `AccessDeniedHandler`; for Problem Details set both on `oauth2ResourceServer` and `exceptionHandling`.',
  ],
  interview: [
    {
      q: 'What is the difference between `hasRole` and `hasAuthority`?',
      a: 'Both check the authorities of the current `Authentication`. `hasRole(\'ADMIN\')` prepends the role prefix and checks `ROLE_ADMIN`; `hasAuthority(\'ADMIN\')` checks the exact string `ADMIN`. A role is just an authority following the `ROLE_` convention. Mixing them up, or storing `ROLE_ADMIN` and then adding the prefix again, is the most common authorization bug, along with a JWT converter that produces `SCOPE_` authorities when the code expects roles.',
    },
    {
      q: 'How would you implement "only editors of a project can add tasks to it"?',
      a: 'A URL rule can\'t express it, so I put `@PreAuthorize("@projectAccess.canEdit(#projectId, authentication)")` on the service method, with method security enabled. `ProjectAccess` is a bean that looks up the user\'s membership role for that project, so the rule is plain Java that I unit test. For list endpoints I don\'t filter afterwards; I scope the query to projects the user belongs to. For a project the user shouldn\'t know about, I return 404 rather than 403.',
    },
    {
      q: 'When do you get a 401 and when a 403 from Spring Security?',
      a: '401 when the request is not authenticated: no credentials, or credentials that fail, like an expired JWT. `ExceptionTranslationFilter` (or the bearer token filter) calls the `AuthenticationEntryPoint`. 403 when the user is authenticated but a URL rule or a `@PreAuthorize` denies them; the `AccessDeniedHandler` answers. An anonymous user who hits an authorization rule gets 401, because authenticating could still help.',
    },
    {
      q: 'Why might `@PreAuthorize` not be applied?',
      a: 'Method security uses proxies, so the annotation is ignored when the method is called from within the same class, when the method is `final` or private, or when the object isn\'t a Spring bean. It also needs `@EnableMethodSecurity`. If the rule refers to `#param`, the code must be compiled with `-parameters`, which Boot\'s build plugins do by default. And a global exception handler can turn the resulting denial into a 500 if it catches `Exception` without rethrowing security exceptions.',
    },
  ],
  quiz: [
    {
      q: 'A user has the authority `ROLE_ADMIN`. Which expression is `false`?',
      options: ['`hasRole(\'ADMIN\')`', '`hasAnyRole(\'MEMBER\', \'ADMIN\')`', '`hasAuthority(\'ADMIN\')`', '`hasAuthority(\'ROLE_ADMIN\')`'],
      answer: 2,
      explain: '`hasAuthority` compares the exact string, and the user has `ROLE_ADMIN`, not `ADMIN`. The role methods add the prefix.',
    },
    {
      q: '`archiveAll()` loops and calls `this.archive(id)`, which has `@PreAuthorize("hasRole(\'ADMIN\')")`. A MEMBER calls `archiveAll()` through the bean. What happens?',
      options: [
        'Access denied on the first call to `archive`',
        'The projects are archived: the internal call doesn\'t go through the proxy',
        'Startup fails',
        'Spring detects the self-call and applies the rule anyway',
      ],
      answer: 1,
      explain: 'The security interceptor sits in the proxy around the bean. `this.archive(...)` calls the real object directly, so no check runs. Annotate `archiveAll` too, or call `archive` through another bean.',
    },
    {
      q: 'A request carries an expired JWT. You configured a JSON entry point only in `exceptionHandling(...)`. What does the client get?',
      options: [
        'Your JSON 401',
        'A bodyless 401 with `WWW-Authenticate: Bearer error="invalid_token"`',
        '403',
        '500',
      ],
      answer: 1,
      explain: 'Bearer token failures are handled by the resource server\'s own entry point. Set your entry point on `oauth2ResourceServer(...)` as well to get the same body for every 401.',
    },
    {
      q: 'Which annotation runs the method and then decides whether the caller may see the result?',
      options: ['`@PreAuthorize`', '`@PostAuthorize`', '`@Secured`', '`@PreFilter`'],
      answer: 1,
      explain: '`@PostAuthorize` evaluates its expression after the call, with `returnObject` available. Because the method has already run, use it only for reads.',
    },
  ],
  sources: [
    { title: 'Spring Security reference: Method Security', url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html' },
    { title: 'Spring Security reference: Authorization Architecture (authorities, role hierarchy)', url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/architecture.html' },
    { title: 'Spring Security reference: Handling Security Exceptions (ExceptionTranslationFilter)', url: 'https://docs.spring.io/spring-security/reference/servlet/architecture.html' },
    { title: 'Spring Security 6.5 reference: Preparing for 7.0, authorization (compile with -parameters)', url: 'https://docs.spring.io/spring-security/reference/6.5/migration-7/authorization.html' },
  ],
  related: ['spring/security-architecture', 'spring/jwt-resource-server', 'spring/error-handling', 'spring/transactions', 'spring/web-layer-tests'],
  glossary: [
    {
      term: 'Authority',
      definition: 'A permission string held by an `Authentication` (`GrantedAuthority`); a role is an authority whose name starts with `ROLE_`.',
    },
    {
      term: 'Method security',
      definition: 'Authorization checks on bean methods (`@PreAuthorize`, `@PostAuthorize`) applied by a Spring proxy, enabled with `@EnableMethodSecurity`.',
    },
    {
      term: 'AuthenticationEntryPoint',
      definition: 'The Spring Security strategy that starts authentication when it is missing or failed; for APIs it writes the 401 response.',
    },
  ],
};

export default lesson;

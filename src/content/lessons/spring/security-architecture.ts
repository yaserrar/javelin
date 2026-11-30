import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'security-architecture',
  title: 'How Spring Security works',
  summary: 'The servlet filter chain under Spring Security 7: DelegatingFilterProxy, FilterChainProxy and SecurityFilterChain beans, the filters in order, SecurityContextHolder, what Boot configures for you, and a stateless API configuration with CSRF and CORS done deliberately.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Trace a request through `DelegatingFilterProxy`, `FilterChainProxy` and a `SecurityFilterChain`, and name the main filters in order',
    'Explain `SecurityContextHolder`, `SecurityContext` and `Authentication`, and why they are thread-bound',
    'Predict what Spring Boot secures by default, and what makes that default back off',
    'Write a `SecurityFilterChain` with the Security 7 lambda DSL: `authorizeHttpRequests`, `requestMatchers`, a stateless session policy',
    'Decide when to disable CSRF and how to configure CORS for a token-based API',
  ],
  prerequisites: ['spring/auto-configuration-and-starters', 'spring/rest-controllers'],
  sections: [
    {
      id: 'filter-chain',
      title: 'Security is a chain of servlet filters',
      blocks: [
        {
          type: 'p',
          text: 'In NestJS, authentication usually lives in a **guard**: Nest routes the request to a controller method, then runs the guards attached to it, and Passport puts the user on `req.user`. Spring Security works one level lower. It is a set of **servlet filters** that run *before* the request reaches Spring MVC\'s `DispatcherServlet`, so it can reject a request before any controller is even chosen.',
        },
        {
          type: 'p',
          text: 'A servlet container such as Tomcat knows nothing about Spring beans. Three pieces connect the two worlds:',
        },
        {
          type: 'table',
          head: ['Piece', 'What it is', 'Who creates it'],
          rows: [
            ['`DelegatingFilterProxy`', 'A plain servlet filter registered with Tomcat that looks up a Spring bean and delegates to it', 'Boot (`SecurityFilterAutoConfiguration`), at order `-100` (`spring.security.filter.order`)'],
            ['`FilterChainProxy`', 'The bean named `springSecurityFilterChain`. It picks the first `SecurityFilterChain` whose matcher fits the request and runs its filters', 'Spring Security (`@EnableWebSecurity`, applied by Boot)'],
            ['`SecurityFilterChain`', 'A request matcher plus an ordered list of security filters', 'You, as `@Bean` methods built from `HttpSecurity`'],
          ],
        },
        {
          type: 'compare',
          title: 'Where the check happens',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `// Runs after routing, per controller or handler
@UseGuards(AuthGuard('jwt'))
@Controller('projects')
export class ProjectsController {
  @Get()
  findAll(@Req() req) {
    return this.projects.findFor(req.user.id);
  }
}`,
          },
          right: {
            label: 'Spring Security',
            lang: 'text',
            code: `Tomcat
 └─ DelegatingFilterProxy ("springSecurityFilterChain")
     └─ FilterChainProxy
         ├─ SecurityFilterChain #1  securityMatcher /actuator/**
         └─ SecurityFilterChain #2  any request
              ├─ SecurityContextHolderFilter
              ├─ ... authentication filters ...
              ├─ ExceptionTranslationFilter
              └─ AuthorizationFilter
 └─ DispatcherServlet → @RestController`,
          },
          note: 'Spring Security decides before routing, from the URL and method. It can also check again later, on methods, with `@PreAuthorize` (see [Authorization and method security](/spring/method-security/)).',
        },
        {
          type: 'p',
          text: 'Your own filter goes into a chain with `addFilterBefore`, `addFilterAfter` or `addFilterAt`, relative to a known filter class. Extend `OncePerRequestFilter` so it runs once per request even when the request is forwarded or dispatched again.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ClientVersionFilter.java',
          code: `package com.taskflow.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.web.filter.OncePerRequestFilter;

/** Rejects mobile clients older than the minimum supported version. Not a @Component, on purpose. */
public class ClientVersionFilter extends OncePerRequestFilter {

    private final int minimumVersion;

    public ClientVersionFilter(int minimumVersion) {
        this.minimumVersion = minimumVersion;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("X-Client-Version");
        if (header != null && header.matches("\\\\d+") && Integer.parseInt(header) < minimumVersion) {
            response.sendError(426, "Please update the TaskFlow app");   // 426 Upgrade Required
            return;                                                     // stop the chain
        }
        chain.doFilter(request, response);
    }
}`,
          highlight: [21, 24, 26],
          caption: 'Added with `http.addFilterBefore(new ClientVersionFilter(42), AuthorizationFilter.class)` in the chain shown later.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A filter bean runs twice',
          text: 'Boot registers every `Filter` bean with the servlet container automatically. If you annotate a security filter with `@Component` *and* add it to the chain, it runs twice, once outside Spring Security and once inside, in a different order. Create it with `new` in the configuration (as here), or keep the bean and add a `FilterRegistrationBean` with `setEnabled(false)`.',
        },
      ],
    },
    {
      id: 'filters-in-order',
      title: 'The filters, in order',
      blocks: [
        {
          type: 'p',
          text: 'Each feature you enable on `HttpSecurity` adds one or more filters at a fixed position. Authentication filters come before the authorization filter, and `ExceptionTranslationFilter` sits just before `AuthorizationFilter` so it can turn a denial into a 401 or a 403. You can print a chain from the `FilterChainProxy` bean:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PrintSecurityFilters.java',
          code: `package com.taskflow.security;

import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.web.FilterChainProxy;

@Configuration
@Profile("dev")
class PrintSecurityFilters {

    @Bean
    ApplicationRunner printFilters(FilterChainProxy filterChainProxy) {
        return args -> filterChainProxy.getFilterChains().forEach(chain ->
                System.out.println(chain.getFilters().stream()
                        .map(filter -> filter.getClass().getSimpleName())
                        .toList()));
    }
}`,
          output: `// Boot's default chain (no configuration of your own), Spring Security 7.2:
[DisableEncodeUrlFilter, WebAsyncManagerIntegrationFilter, SecurityContextHolderFilter,
 HeaderWriterFilter, PreFlightRequestFilter, CsrfFilter, LogoutFilter,
 UsernamePasswordAuthenticationFilter, DefaultResourcesFilter, DefaultLoginPageGeneratingFilter,
 DefaultLogoutPageGeneratingFilter, BasicAuthenticationFilter, RequestCacheAwareFilter,
 SecurityContextHolderAwareRequestFilter, AnonymousAuthenticationFilter,
 ExceptionTranslationFilter, AuthorizationFilter]

// A stateless JWT API (CSRF off, CORS on, oauth2ResourceServer):
[DisableEncodeUrlFilter, WebAsyncManagerIntegrationFilter, SecurityContextHolderFilter,
 HeaderWriterFilter, CorsFilter, LogoutFilter, OAuth2ProtectedResourceMetadataFilter,
 BearerTokenAuthenticationFilter, RequestCacheAwareFilter, SecurityContextHolderAwareRequestFilter,
 AnonymousAuthenticationFilter, SessionManagementFilter, ExceptionTranslationFilter,
 AuthorizationFilter]`,
          caption: 'Setting `logging.level.org.springframework.security=DEBUG` logs the same list at startup ("Will secure any request with [...]"), and `TRACE` logs each filter as a request passes through it.',
        },
        {
          type: 'table',
          head: ['Filter', 'Job'],
          rows: [
            ['`SecurityContextHolderFilter`', 'Loads the `SecurityContext` for this request (from the session, if there is one) and clears it afterwards'],
            ['`HeaderWriterFilter`', 'Adds security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, cache control, HSTS on HTTPS'],
            ['`CorsFilter`', 'Answers CORS preflight requests and rejects disallowed origins, before authentication'],
            ['`CsrfFilter`', 'Rejects state-changing requests without a valid CSRF token'],
            ['`BasicAuthenticationFilter`, `BearerTokenAuthenticationFilter`, `UsernamePasswordAuthenticationFilter`', 'Read credentials from the request, authenticate them, store the result in the `SecurityContext`'],
            ['`AnonymousAuthenticationFilter`', 'If nobody authenticated, puts an `AnonymousAuthenticationToken` in the context'],
            ['`ExceptionTranslationFilter`', 'Catches `AuthenticationException` (→ `AuthenticationEntryPoint`, 401) and `AccessDeniedException` (→ `AccessDeniedHandler`, 403)'],
            ['`AuthorizationFilter`', 'Checks the `authorizeHttpRequests` rules for this request and throws `AccessDeniedException` if they fail'],
          ],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'New in Security 7',
          text: 'Two filters in these lists are recent: `PreFlightRequestFilter` (a Spring Framework filter that Security 7.1 adds when you don\'t call `.cors(...)`) lets Spring MVC\'s own CORS configuration answer preflight requests before authentication, and `OAuth2ProtectedResourceMetadataFilter` serves RFC 9728 metadata at `/.well-known/oauth-protected-resource` for resource servers. You don\'t configure either directly; they are worth recognising in a log.',
        },
      ],
    },
    {
      id: 'security-context',
      title: 'SecurityContextHolder and Authentication',
      blocks: [
        {
          type: 'p',
          text: 'An **`Authentication`** represents either a login attempt (credentials not checked yet) or an authenticated user. It carries a **principal** (who: a `UserDetails`, a `Jwt`, or a name), **credentials** (a password, erased after login), and **authorities** (what they may do, as `GrantedAuthority` strings such as `ROLE_ADMIN`). The authenticated one lives in a **`SecurityContext`**, held by **`SecurityContextHolder`**.',
        },
        {
          type: 'p',
          text: 'By default the holder uses a `ThreadLocal`, exactly like a request-scoped value: the request thread sees it anywhere, from a controller to a service three calls deep, without passing it around. `SecurityContextHolderFilter` clears it when the request ends, so a pooled thread never leaks one user into the next request.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectQueryController.java',
          code: `package com.taskflow.security;

import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ProjectQueryController {

    record Me(String name, List<String> authorities) {}

    // Preferred: let Spring MVC resolve the current Authentication as a parameter
    @GetMapping("/api/me")
    Me me(Authentication authentication) {
        var authorities = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .toList();
        return new Me(authentication.getName(), authorities);
    }

    // Possible anywhere on the request thread, but hides a dependency: use sparingly
    static String currentUserName() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "anonymous" : auth.getName();
    }
}`,
          output: `GET /api/me   (HTTP Basic, user amal with role MEMBER)
{"name":"amal","authorities":["ROLE_MEMBER","FACTOR_PASSWORD"]}`,
          caption: 'Spring Security 7 adds a **factor authority** (`FACTOR_PASSWORD`, `FACTOR_BEARER`...) for the way the user authenticated; it is the base of the new multi-factor authentication support. Don\'t copy all authorities into a token or a response blindly.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Other threads don\'t see it',
          text: 'Work started with `@Async`, a plain `ExecutorService` or `CompletableFuture.supplyAsync` runs on another thread, where `SecurityContextHolder` is empty. Wrap the executor in `DelegatingSecurityContextAsyncTaskExecutor` (or `DelegatingSecurityContextExecutorService`) to copy the context, or better, pass the user id explicitly to background work.',
        },
      ],
    },
    {
      id: 'boot-defaults',
      title: 'What Boot does with no configuration',
      blocks: [
        {
          type: 'p',
          text: 'Add `spring-boot-starter-security` to an app and restart it. Every endpoint now requires authentication, including Boot\'s `/error`, and the log shows a generated password:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `WARN  .s.a.UserDetailsServiceAutoConfiguration :
Using generated security password: 358e2376-2e2b-4aab-b9ce-ca628194b2f0

This generated password is for development use only. Your security configuration must be updated before running your application in production.`,
          caption: 'The user is `user`; change it with `spring.security.user.name` and `spring.security.user.password` (for a demo, never for production).',
        },
        {
          type: 'list',
          items: [
            'A request with `Accept: application/json` (or no `Accept`) gets **401** with `WWW-Authenticate: Basic realm="Realm"`; a browser asking for `text/html` gets a **302** to a generated `/login` page. Boot chooses between HTTP Basic and form login by content negotiation.',
            'Sessions are created (`JSESSIONID`), CSRF protection is on, and the security headers are written.',
            'Defining any `SecurityFilterChain` bean switches off this default web configuration completely (including the default rules for Actuator).',
            'Defining a `UserDetailsService`, `AuthenticationProvider` or `AuthenticationManager` bean removes the generated user. So does having `spring-security-oauth2-resource-server` (or the OAuth2 client, or SAML) on the classpath: a resource server app logs no generated password at all.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Secure by default, then open up',
          text: 'Spring Security starts closed and you list what is public. The NestJS habit is the opposite: routes are open until you add a guard (or you write a global guard plus a `@Public()` decorator). With Spring, forgetting a rule fails safe, as a 401.',
        },
      ],
    },
    {
      id: 'your-filter-chain',
      title: 'Your own SecurityFilterChain',
      blocks: [
        {
          type: 'p',
          text: 'Configuration is one or more `@Bean` methods that receive an `HttpSecurity` builder and return `http.build()`. Since Spring Security 7 this **lambda DSL** is the only style: `.and()` is removed, `authorizeRequests` is removed in favour of `authorizeHttpRequests`, and `WebSecurityConfigurerAdapter` disappeared back in 6.0. Old tutorials that extend the adapter or chain `.and()` don\'t compile any more.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package com.taskflow.security;

import static org.springframework.security.config.Customizer.withDefaults;

import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;

@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers("/actuator/health", "/api/public/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/projects/**").hasAnyRole("MEMBER", "ADMIN")
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .httpBasic(withDefaults())          // replaced by a JWT resource server later
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())       // no cookies, no CSRF: see below
            .addFilterBefore(new ClientVersionFilter(42), AuthorizationFilter.class);
        return http.build();
    }

    @Bean
    UserDetailsService users() {                // development only; real users come from the database
        var amal = User.withUsername("amal").password("{noop}dev-only").roles("MEMBER").build();
        var karim = User.withUsername("karim").password("{noop}dev-only").roles("ADMIN").build();
        return new InMemoryUserDetailsManager(amal, karim);
    }
}`,
          highlight: [23, 24, 25, 26, 27, 28, 30],
          output: `GET /api/projects           (no credentials)  → 401
GET /api/projects           (amal, MEMBER)    → 200
GET /api/admin/stats        (amal, MEMBER)    → 403
GET /api/admin/stats        (karim, ADMIN)    → 200
GET /api/public/boom        (throws)          → 500, and 401 without the ERROR rule`,
        },
        {
          type: 'list',
          items: [
            '**Rules are checked top to bottom; the first match wins.** Put specific matchers first and `anyRequest()` last (Security refuses to build a chain with rules after `anyRequest()`).',
            '`requestMatchers("/api/projects/**")` uses Spring\'s `PathPatternRequestMatcher`. Security 7 removed `AntPathRequestMatcher` and `MvcRequestMatcher`; `PathPatternRequestMatcher.withDefaults().matcher(...)` builds one explicitly.',
            '`hasRole("ADMIN")` checks the authority `ROLE_ADMIN`; `hasAuthority("tasks:write")` checks a string as is. Passing `"ROLE_ADMIN"` to `hasRole` throws at startup. Roles are covered in [method security](/spring/method-security/#roles-vs-authorities).',
            'Without the `DispatcherType.ERROR` rule, a public endpoint that throws is forwarded to `/error`, that second dispatch is secured too, and an anonymous caller gets a confusing 401 instead of the 500.',
          ],
        },
        {
          type: 'p',
          text: 'Several chains are possible. Give each a `securityMatcher` and an `@Order`; `FilterChainProxy` uses the first chain whose matcher fits, and only that one. A typical split is Actuator on one chain (HTTP Basic for a monitoring user) and the API on another (JWT).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ActuatorSecurityConfig.java',
          code: `package com.taskflow.security;

import static org.springframework.security.config.Customizer.withDefaults;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class ActuatorSecurityConfig {

    @Bean
    @Order(1)                                   // checked before the API chain (default order is last)
    SecurityFilterChain actuatorSecurity(HttpSecurity http) throws Exception {
        http
            .securityMatcher("/actuator/**")    // this chain only sees /actuator requests
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health/**").permitAll()
                .anyRequest().hasRole("OPS"))
            .httpBasic(withDefaults());
        return http.build();
    }
}`,
          caption: '`securityMatcher` picks the chain; `requestMatchers` inside `authorizeHttpRequests` picks the rule within it. Mixing the two up is a classic bug.',
        },
      ],
    },
    {
      id: 'stateless-csrf-cors',
      title: 'Stateless APIs, CSRF and CORS',
      blocks: [
        {
          type: 'p',
          text: '`SessionCreationPolicy.STATELESS` tells Spring Security never to create an `HttpSession` or read the security context from one. Each request must authenticate itself, usually with an `Authorization: Bearer` token. That is what a REST API consumed by a SPA or a mobile app wants: no sticky sessions, any instance can serve any request.',
        },
        {
          type: 'p',
          text: '**CSRF** (cross-site request forgery) exists because browsers attach cookies automatically: a malicious page can submit a form to `taskflow.ma` and the user\'s session cookie goes with it. The CSRF token is a value the attacker\'s page cannot read, which the real front end must send back. If your API authenticates **only** with a token in the `Authorization` header and sets no auth cookie, a forged request carries no credentials, so CSRF protection adds nothing and you can disable it. Keep it on whenever a cookie authenticates the user (form login, a session cookie, a token stored in a cookie).',
        },
        {
          type: 'table',
          head: ['How the browser authenticates', 'CSRF', 'Configuration'],
          rows: [
            ['`Authorization: Bearer` header, token kept in memory', 'Not needed', '`csrf(csrf -> csrf.disable())`'],
            ['Session cookie, server-rendered pages', 'Required', 'defaults (token in a hidden form field)'],
            ['Session or token cookie, SPA front end', 'Required', '`csrf(csrf -> csrf.spa())` (Security 7): token in an `XSRF-TOKEN` cookie, sent back in the `X-XSRF-TOKEN` header'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '"Disable CSRF" is not a fix for 403s',
          text: 'With CSRF on, a `POST` without a token is rejected before it reaches your controller, which looks like a mysterious 401 or 403 in Postman. Disabling CSRF is right for a bearer-token API, and wrong for an app that logs in with a cookie. Decide from how the browser authenticates, not from the error.',
        },
        {
          type: 'p',
          text: '**CORS** is the opposite problem: the browser *blocks* your own front end at `https://app.taskflow.ma` from calling `https://api.taskflow.ma` until the API says the origin is allowed. Declare a `CorsConfigurationSource` bean and enable `.cors(withDefaults())`, which puts `CorsFilter` early in the chain, so preflight `OPTIONS` requests are answered before authentication (a preflight never carries the token).',
        },
        {
          type: 'compare',
          title: 'Allowing the TaskFlow front end',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `// main.ts
app.enableCors({
  origin: ['https://app.taskflow.ma'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  maxAge: 3600,
});`,
          },
          right: {
            label: 'Spring Security',
            lang: 'java',
            verify: 'spring',
            file: 'CorsConfig.java',
            code: `package com.taskflow.security;

import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
class CorsConfig {

    @Bean
    CorsConfigurationSource corsConfigurationSource() {
        var config = new CorsConfiguration();
        config.setAllowedOrigins(List.of("https://app.taskflow.ma"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        config.setMaxAge(3600L);
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}`,
          },
          note: 'Plus `.cors(withDefaults())` in the `SecurityFilterChain`. A preflight from `https://app.taskflow.ma` gets 200 with `Access-Control-Allow-Origin`; one from another origin gets **403 "Invalid CORS request"**.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Configure CORS in one place. With a `CorsConfigurationSource` bean *and* `@CrossOrigin` annotations or `WebMvcConfigurer.addCorsMappings`, it becomes hard to tell which one answered a preflight. And `allowedOrigins("*")` cannot be combined with `setAllowCredentials(true)`: Spring rejects it, because browsers do too; list the origins, or use `setAllowedOriginPatterns`.',
        },
      ],
    },
  ],
  takeaways: [
    'Spring Security is a chain of servlet filters that runs before `DispatcherServlet`: `DelegatingFilterProxy` → `FilterChainProxy` → the first matching `SecurityFilterChain`.',
    'Authentication filters fill the `SecurityContext`; `AuthorizationFilter` checks the rules; `ExceptionTranslationFilter` turns failures into 401 or 403.',
    '`SecurityContextHolder` is thread-bound by default; inject `Authentication` in controllers and pass user ids to background work.',
    'Any `SecurityFilterChain` bean replaces Boot\'s default; Security 7 accepts only the lambda DSL, with rules checked top to bottom.',
    'A bearer-token API is `STATELESS` with CSRF disabled; anything authenticated by a cookie keeps CSRF on. Configure CORS once, through a `CorsConfigurationSource`.',
  ],
  interview: [
    {
      q: 'What happens when a request hits a Spring Boot app secured with Spring Security?',
      a: 'Tomcat calls `DelegatingFilterProxy`, which delegates to the `FilterChainProxy` bean. It picks the first `SecurityFilterChain` whose matcher fits and runs its filters: the security context is loaded, CORS and CSRF are checked, an authentication filter (Basic, bearer token, form login) turns credentials into an `Authentication` in the `SecurityContextHolder`, and `AuthorizationFilter` checks the URL rules. If authentication is missing or a rule fails, `ExceptionTranslationFilter` calls the entry point (401) or the access denied handler (403). Only then does the request reach `DispatcherServlet` and the controller.',
    },
    {
      q: 'How do you configure Spring Security now that `WebSecurityConfigurerAdapter` is gone?',
      a: 'With `@Bean` methods that take `HttpSecurity` and return a `SecurityFilterChain`, using the lambda DSL: `authorizeHttpRequests(auth -> ...)`, `sessionManagement(...)`, `csrf(...)`. In Security 7 that is the only style, `.and()` and `authorizeRequests` are removed. Users come from a `UserDetailsService` bean and encoding from a `PasswordEncoder` bean instead of overriding `configure(AuthenticationManagerBuilder)`.',
    },
    {
      q: 'When is it safe to disable CSRF protection?',
      a: 'When no credential is sent automatically by the browser. CSRF abuses the fact that cookies travel with every request to a site. If the API authenticates only with an `Authorization: Bearer` header that the front end sets explicitly, a forged cross-site request carries no credentials and CSRF protection is redundant. If a session or token cookie authenticates the user, I keep CSRF on, with `csrf.spa()` for a single-page app.',
    },
    {
      q: 'How is Spring Security different from NestJS guards?',
      a: 'Nest guards run after routing, attached to controllers or handlers, and routes are open unless guarded. Spring Security filters run before the `DispatcherServlet`, match on URL and method, and deny by default: everything requires authentication until a rule permits it. Both can then check again at method level, `@PreAuthorize` in Spring and a roles guard in Nest. The user is in `SecurityContextHolder` (thread-bound) rather than on `req.user`.',
    },
  ],
  quiz: [
    {
      q: 'You add `spring-boot-starter-security` and `spring-boot-starter-security-oauth2-resource-server` but no configuration. What do you see at startup?',
      options: [
        'The "Using generated security password" warning',
        'No generated password: the default user backs off when the resource server is on the classpath',
        'Startup fails until you define a `SecurityFilterChain`',
        'All endpoints are public until you add rules',
      ],
      answer: 1,
      explain: 'Boot\'s `UserDetailsService` auto-configuration backs off when the OAuth2 resource server (or client, or SAML) module is present. Endpoints are still secured; a request without a token is rejected.',
    },
    {
      q: 'A rules block lists `.requestMatchers("/api/**").authenticated()` first and `.requestMatchers("/api/public/**").permitAll()` second. What happens to an anonymous `GET /api/public/status`?',
      options: [
        '200: the more specific rule wins',
        '401: the first matching rule wins, and `/api/**` matches first',
        '403: anonymous users are forbidden everywhere',
        'Startup fails with a conflict',
      ],
      answer: 1,
      explain: 'Rules are evaluated in declaration order and the first match decides. Put specific paths first. Security only refuses rules declared after `anyRequest()`.',
    },
    {
      q: 'Where does a 403 for a logged-in user without the right role come from?',
      options: [
        '`AuthorizationFilter` throws `AccessDeniedException`, `ExceptionTranslationFilter` passes it to the `AccessDeniedHandler`',
        'The `DispatcherServlet` returns 403 when no handler matches',
        '`CsrfFilter` always answers 403',
        'Tomcat rejects the request before Spring sees it',
      ],
      answer: 0,
      explain: 'Authorization failures are exceptions inside the chain; `ExceptionTranslationFilter` maps an authenticated user\'s `AccessDeniedException` to the access denied handler (403), and a missing or invalid authentication to the entry point (401).',
    },
    {
      q: 'A `@Service` method run with `@Async` calls `SecurityContextHolder.getContext().getAuthentication()`. What does it get by default?',
      options: [
        'The caller\'s authentication',
        '`null`, because the context is held in a `ThreadLocal` of the request thread',
        'An anonymous authentication',
        'It throws `IllegalStateException`',
      ],
      answer: 1,
      explain: 'The default strategy is `ThreadLocalSecurityContextHolderStrategy`, so a new thread starts with an empty context. Use a `DelegatingSecurityContext...Executor` or pass the user id explicitly.',
    },
    {
      q: 'Your API authenticates with `Authorization: Bearer` tokens kept in memory by the SPA. What is the right CSRF setting?',
      options: [
        'Keep the defaults: CSRF must always be on',
        'Disable it: no credential is attached automatically, so a forged request is anonymous',
        'Use `csrf.spa()` so the token is in a cookie',
        'Disable CORS instead',
      ],
      answer: 1,
      explain: 'CSRF protects cookie-based authentication. With header tokens there is nothing for a cross-site page to ride on. `csrf.spa()` is for SPAs that do authenticate with a cookie.',
    },
  ],
  sources: [
    { title: 'Spring Security reference: Architecture (servlet)', url: 'https://docs.spring.io/spring-security/reference/servlet/architecture.html' },
    { title: 'Spring Security reference: Authorize HttpServletRequests', url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html' },
    { title: 'Spring Security reference: What\'s new in Spring Security 7.0', url: 'https://docs.spring.io/spring-security/reference/7.0/whats-new.html' },
    { title: 'Spring Security reference: Cross Site Request Forgery (CSRF)', url: 'https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html' },
    { title: 'Spring Boot reference: Spring Security', url: 'https://docs.spring.io/spring-boot/reference/web/spring-security.html' },
  ],
  related: ['spring/authentication-and-passwords', 'spring/jwt-resource-server', 'spring/method-security', 'spring/error-handling'],
  glossary: [
    {
      term: 'SecurityFilterChain',
      definition: 'A request matcher plus an ordered list of Spring Security filters, declared as a bean built from `HttpSecurity`.',
    },
    {
      term: 'FilterChainProxy',
      definition: 'The Spring Security bean behind `DelegatingFilterProxy` that picks the first matching `SecurityFilterChain` and runs its filters.',
    },
    {
      term: 'SecurityContextHolder',
      definition: 'Holds the current `SecurityContext` (and its `Authentication`), by default in a `ThreadLocal` of the request thread.',
    },
    {
      term: 'CSRF',
      definition: 'Cross-site request forgery: a malicious page making the browser send an authenticated request using the victim\'s cookies.',
    },
  ],
};

export default lesson;

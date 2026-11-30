# Writing Javelin lessons

Read this, `src/content/schema.ts` (the contract) and the reference lesson
`src/content/lessons/java/records.ts` before writing. Match the reference's depth, tone and
structure. The spec is `../docs/specs/12-javelin-java-spring-learning.md`.

## The reader

A senior TypeScript developer and engineering manager (React, Next.js, **NestJS**, Prisma,
PostgreSQL) learning Java and Spring Boot to get hired into Java/Spring roles in Morocco and
Europe. Smart, short on time, will be interviewed on this. Wants to understand *why*, not
memorise annotations. After the platform they must be able to build a Spring API alone.

## Each lesson

- One file `src/content/lessons/<track>/<slug>.ts`, `import type { Lesson } from '../../schema';`,
  `const lesson: Lesson = {...}; export default lesson;`. **Only `import type`** (the checker runs
  the file with Node's type stripping). `track`, `slug` and `title` must match
  `src/content/curriculum.ts` exactly.
- 8–15 minutes of reading (`minutes`), roughly 1,200–2,400 words of prose plus code.
- 4–7 sections. Each section teaches one idea and has at least one code, compare, table or list
  block; most lessons have 5–10 Java snippets.
- `objectives` 3–5, `takeaways` 3–6, `interview` 2–5 (strong, specific answers, 2–6 sentences,
  the way a senior candidate would say them), `quiz` 3–5 (one clearly correct option, plausible
  distractors that reflect real misconceptions, `explain` says why the wrong favourite is wrong).
- `sources`: official docs first (docs.oracle.com JLS/JDK 21 API and guides, openjdk.org JEPs,
  docs.spring.io reference for Spring Boot 4.x / Framework 7.x / Security 7.x / Data, hibernate.org,
  junit.org, testcontainers.com). Use 2–5 real URLs you have checked (WebFetch or WebSearch);
  never invent a URL.
- `glossary`: 1–4 terms the lesson introduces, one-sentence definitions.
- `related` and `prerequisites`: refs that exist in the curriculum (`java/records`, ...).

## Teaching style

- Plain, direct English. Short sentences. Explain a term the first time it appears. No hype, no
  "simply", no "in this lesson we will", no emoji.
- Start from what the reader knows: where it helps, a `compare` block (TypeScript or NestJS on the
  left, Java or Spring on the right) and the trap that the TS habit causes. Don't force it.
- Always the *why*: the principle, the trade-off, when not to use it. Use `callout` kinds:
  `principle` (the idea to remember), `pitfall` (a real bug or interview trap), `tip`, `note`.
- Realistic examples, not foo/bar: tasks, projects, orders, invoices, payments, users, bookings.
  The capstone domain is **TaskFlow** (projects and tasks); reuse it in Spring lessons when natural.
  Moroccan names are welcome (Amal, Karim, Sara, Youssef), MAD as a currency.
- Modern Java 21 style: `var` where the type is obvious, records for data, switch expressions,
  `List.of`, text blocks, `Optional` only as a return type, constructor injection in Spring
  (never field `@Autowired`), no Lombok (mention it exists where relevant), no deprecated APIs.
- Interview angle: in each lesson, cover the questions this topic actually gets asked in Java/Spring
  interviews, and the classic traps (`==` vs `equals`, `HashMap` internals, checked exceptions,
  `@Transactional` self-invocation, N+1, bean scopes, ...).
- Internal links: `[label](/<track>/<slug>/)` only to lessons in the curriculum.

## Code and verification (non-negotiable)

- Every `lang: 'java'` snippet has `verify`:
  - `run`: a complete program with `main` (any class name; set `file` to `<Class>.java`), stdout
    must equal `output` exactly. Deterministic only: no random, no time, no thread interleaving,
    no `HashMap`/`HashSet` iteration order you didn't control (use `TreeMap`, `LinkedHashMap`,
    `List`, sorted output). Locale is en-US and TZ is UTC when it runs.
  - `compile`: complete source with imports, JDK only. All `compile` snippets of a lesson compile
    together, so they can reference each other. Two versions of the same type ("before"/"after")
    are fine: the checker compiles them in separate rounds.
  - `spring`: complete source with imports and a `package` line, compiled against the Spring Boot
    4.2 test classpath (see versions below). Tests (`@WebMvcTest`, `@DataJpaTest`, Mockito,
    AssertJ, Testcontainers) compile too.
  - `fragment`: an excerpt that can't compile alone. Keep it under ~20% of a lesson's Java snippets.
- Non-Java code (`yaml`, `properties`, `sql`, `bash`, `http`, `json`, `gradle`, `xml`, `dockerfile`,
  `ts`) is not verified: be precise anyway (real property names, real Gradle coordinates).
- Run `npm run registry` once after creating files, then
  `npm run verify:snippets -- --lesson <track>/<slug>` until it passes. Then
  `sh scripts/check-lesson-types.sh <your lesson files>` for the schema. Fix the code, never the checker.
  Don't edit `scripts/`, `schema.ts`, `curriculum.ts`, other agents' lessons or any UI code.

## Versions (verified on the classpath, 2026-11-28)

Java 21 (LTS; Java 25 is the newest LTS, mention its features only as notes). Spring Boot 4.2.0,
Spring Framework 7.1, Spring Security 7.2, Spring Data 4.2 (JPA), Hibernate ORM 7.4, Hibernate
Validator 9.1 / Jakarta Validation 3.1, Jakarta Persistence 3.2, Jakarta Servlet (Tomcat 11),
Jackson **3.1** (package `tools.jackson.*`; annotations still `com.fasterxml.jackson.annotation`),
Flyway 12, Micrometer 1.18, JUnit **6.1** (Jupiter API package unchanged: `org.junit.jupiter.api`),
Mockito 5.24, AssertJ 3.27, Testcontainers **2.0**, springdoc-openapi 3.2, SLF4J 2 + Logback 1.6.
Boot 4 uses modular starters: `spring-boot-starter-webmvc` (was `-web`),
`spring-boot-starter-security-oauth2-resource-server`, `spring-boot-starter-webmvc-test`, ...
When unsure of an API in these versions, check the docs or let the compiler tell you.

## Known Boot 4.2 / Framework 7.1 facts (found by earlier lessons; reuse, don't contradict)

- `RestTemplate` is `@Deprecated(since = "7.1", forRemoval = true)`; use `RestClient` (or HTTP interface clients).
- Jackson 3 defaults in Boot 4: a missing primitive (`int`/`long`) in a JSON body → 400 (`FAIL_ON_NULL_FOR_PRIMITIVES` on); unknown properties are ignored; `java.time` is written as ISO-8601; `spring.jackson.use-jackson2-defaults=true` restores Jackson 2 behaviour.
- Renamed properties: `server.error.*` → `spring.web.error.*`; `server.forward-headers-strategy` → `server.request.header.forwarded.strategy` (4.2).
- Hibernate Validator 9.1: write `List<@Valid Item>` (container element), not `@Valid List<Item>` (deprecated, HV000271).
- `ProblemDetail.instance` is no longer filled with the request path in 7.1.
- A catch-all `@ExceptionHandler(Exception.class)` also catches exceptions annotated `@ResponseStatus`, turning a 404 into a 500.
- springdoc 3.2.1 produces OpenAPI 3.1 by default.
- A `public` top-level type must match the snippet's `file` name.
- `spring` snippets are compiled, not run: if you show their output or behaviour, check it yourself (a scratch program against `verify/classpath.txt`), or describe it in prose.
- Spring lessons already written: `spring/` web module (rest-controllers, request-data, responses-and-status-codes, dtos-and-mapping, validation, error-handling, openapi, http-clients). Java track lessons exist for most topics; link to them instead of re-teaching.
- Jackson 3 reads and writes enums with `toString()` by default (was `name()` in Jackson 2); don't override `toString()` on enums that travel as JSON (FasterXML "Migrating to Jackson 3" guide).
- Spring Boot proxies beans with CGLIB class-based proxies by default (`spring.aop.proxy-target-class=true`), so `final` classes/methods can't be proxied (`@Transactional`, `@Cacheable` silently don't apply on final methods).
- Hibernate 7: `Session.save/update/saveOrUpdate/load` and `@Proxy` are gone; fetch joins de-duplicate roots (no `distinct` needed); 7.4 paginates collection fetch joins in SQL (subquery) — `HHH90003004` in-memory pagination is from older versions; bound parameters log under `org.hibernate.orm.jdbc.bind`.
- Jackson 3 + entity cycles fails with `StreamConstraintsException` (nesting depth 500), not "Infinite recursion".
- Spring Data 4: `PropertyReferenceException` is in `org.springframework.data.core`; `SimpleJpaRepository` is `@Transactional(readOnly = true)`; `spring.data.web.pageable.serialization-mode` still defaults to `direct` (warns) — recommend `via-dto`.
- Framework 7: `@Retryable` / `@EnableResilientMethods` are in `org.springframework.resilience.annotation`; `spring.jpa.open-in-view` still defaults to `true` (with a warning).
- Flyway: Boot 4 needs `spring-boot-starter-flyway` (`flyway-core` alone no longer runs migrations).
- To *run* a Spring snippet as a scratch Boot app (to check output), add `hibernate-models` to `verify/classpath.txt`'s classpath; an extractor is at `/private/tmp/claude-502/-Users-user-Desktop-Projects-asrar/61bb20b3-44ed-4c21-aac5-2a8614f6a017/scratchpad/tools/extract.mjs`.
- Boot 4 auto-configurations live in per-technology modules (e.g. `org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration`); registration is still `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`; `@ConditionalOnBooleanProperty` exists.
- Defaults: `spring.main.allow-circular-references=false`, `spring.threads.virtual.enabled=false`, `server.tomcat.threads.max=200`; Actuator `show-values` for env/configprops = `never`.
- A `.env` file imported via `spring.config.import` gets no relaxed binding (use `${...}` placeholders); real env vars do.
- `@ConfigurationProperties` records print secrets in `toString`: override it.
- Framework 7.1 API versioning: `version = "2.0+"` is a baseline; versions parse as semver; missing/unsupported version → 400.
- Initializr (Boot 4.2.0) defaults to Java 17 — tell readers to pick 21; ships the Gradle 9.9 wrapper; `.gitignore` has no `.env` entry.
- Actuator in Boot 4: `HealthIndicator`/`Health` are in `org.springframework.boot.health.contributor`; liveness/readiness groups exist by default; with Spring Security and no custom chain, every endpoint except `health` is secured; `EndpointRequest` is in `org.springframework.boot.security.autoconfigure.actuate.web.servlet`.
- `spring-boot-starter-aop` → `spring-boot-starter-aspectj`; `@Observed`/`@Timed`/`@Counted` need `management.observations.annotations.enabled=true`; tracing starters `spring-boot-starter-opentelemetry` / `-zipkin`, default sampling 10%.
- Graceful shutdown is the default (`server.shutdown=graceful`); default task executor: 8 core threads, unbounded queue; scheduler: 1 thread; `@Cacheable(sync = true)` can't be combined with `unless`.
- Gradle `bootJar` → boot jar only; `java -Djarmode=tools -jar app.jar extract --layers`; Boot docs recommend CDS on Java 21, the AOT cache on Java 25+.
- Boot 4.2 testing: `TestRestTemplate` is deprecated for removal → `RestTestClient` + `@AutoConfigureRestTestClient`; test slice packages moved (`org.springframework.boot.webmvc.test.autoconfigure`, `...data.jpa.test.autoconfigure`, `...jdbc.test.autoconfigure`); `@WebMvcTest` doesn't load your `SecurityFilterChain` config; `jwt()` ignores your converter.
- Security 7.2: factor authorities (`FACTOR_PASSWORD`/`FACTOR_BEARER`) on every `Authentication`; set the entry point on `oauth2ResourceServer(...)` too; BCrypt rejects > 72-byte passwords.
- Scratch runs on this Mac: default locale is French — pass `-Duser.language=en`.
- Boot 4: `RestClient.Builder` needs `spring-boot-starter-restclient` (webmvc doesn't bring it); `WebClient` needs `spring-boot-starter-webclient`.
- `@ControllerAdvice` ordering: the first advice (by `@Order`; no `@Order` = lowest precedence) with *any* matching handler wins, not the closest exception type across advices.

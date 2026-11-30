import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'integration-tests-testcontainers',
  title: 'Integration tests and Testcontainers',
  summary: 'Test the whole TaskFlow API over real HTTP with @SpringBootTest(RANDOM_PORT) and RestTestClient, against a real PostgreSQL started by Testcontainers 2.0 and wired with @ServiceConnection; keep containers shared across tests, avoid the rollback trap, and reuse the same setup to run the app locally.',
  level: 'advanced',
  minutes: 14,
  objectives: [
    'Write an end-to-end test with `@SpringBootTest(webEnvironment = RANDOM_PORT)` and `RestTestClient`, and know what Boot 4.2 offers instead of `TestRestTemplate`',
    'Start PostgreSQL with Testcontainers 2.0 and connect the app to it with `@ServiceConnection`',
    'Explain why `@Transactional` doesn\'t roll back a `RANDOM_PORT` test, and clean data reliably instead',
    'Share one container across test classes (container beans, context caching, singletons, reuse)',
    'Run the application locally against containers with `SpringApplication.from(...).with(...)`',
  ],
  prerequisites: ['spring/testing-strategy', 'spring/web-layer-tests', 'spring/data-layer-tests'],
  sections: [
    {
      id: 'full-stack',
      title: 'The whole app, over HTTP',
      blocks: [
        {
          type: 'p',
          text: 'Unit and slice tests each mock something. A handful of tests should mock nothing: the real security chain validating a real signed token, the real controller, service, transaction and repository, Flyway\'s migrations on the real database engine. That is the NestJS e2e test with supertest, and in Spring it is `@SpringBootTest(webEnvironment = RANDOM_PORT)`: Boot starts the full context with an embedded Tomcat on a free port.',
        },
        {
          type: 'table',
          head: ['Client (Boot 4.2)', 'Enable with', 'Notes'],
          rows: [
            ['`RestTestClient`', '`@AutoConfigureRestTestClient`', 'Spring Framework 7\'s test client, the blocking twin of `WebTestClient`. Bound to the running server with `RANDOM_PORT`, or to MockMvc in a mock environment. The recommended choice.'],
            ['`MockMvcTester` / `MockMvc`', '`@AutoConfigureMockMvc`', 'No real server (`webEnvironment = MOCK`, the default). Fast, same API as in [Web layer tests](/spring/web-layer-tests/).'],
            ['`WebTestClient`', '`@AutoConfigureWebTestClient`', 'Needs `spring-webflux` on the classpath.'],
            ['`TestRestTemplate`', '`@AutoConfigureTestRestTemplate`', '**Deprecated for removal since Boot 4.2**, like `RestTemplate` itself. Existing tests still work; write new ones with `RestTestClient`.'],
          ],
          caption: 'Boot 4 moved these into the `spring-boot-resttestclient`, `spring-boot-webmvc-test` and `spring-boot-webtestclient` modules; `TestRestTemplate` is now `org.springframework.boot.resttestclient.TestRestTemplate` and is no longer auto-configured without its annotation.',
        },
        {
          type: 'compare',
          title: 'An e2e request',
          left: {
            label: 'NestJS + supertest',
            lang: 'ts',
            code: `const res = await request(app.getHttpServer())
  .post(\`/api/projects/\${projectId}/tasks\`)
  .set('Authorization', \`Bearer \${token}\`)
  .send({ title: 'Ship v1', assignee: 'amal' })
  .expect(201);

expect(res.headers.location).toBeDefined();
expect(res.body.status).toBe('TODO');`,
          },
          right: {
            label: 'Spring RestTestClient',
            lang: 'java',
            verify: 'fragment',
            code: `TaskJson created = client.post().uri("/api/projects/{id}/tasks", projectId)
        .headers(h -> h.setBearerAuth(token))
        .contentType(MediaType.APPLICATION_JSON)
        .body("""
                {"title": "Ship v1", "assignee": "amal"}
                """)
        .exchange()
        .expectStatus().isCreated()
        .expectHeader().exists("Location")
        .expectBody(TaskJson.class)
        .returnResult().getResponseBody();`,
          },
          note: 'An excerpt of `TaskApiIT` below. `expectBody(Class)` deserialises with the app\'s Jackson configuration; `expectBody().jsonPath(...)` asserts on raw JSON.',
        },
      ],
    },
    {
      id: 'testcontainers',
      title: 'Testcontainers 2.0 and @ServiceConnection',
      blocks: [
        {
          type: 'p',
          text: '**Testcontainers** is a Java library that starts throwaway Docker containers from test code and removes them afterwards (a helper container named Ryuk cleans up even if the JVM crashes). It needs a Docker-compatible engine on the machine running the tests: Docker Desktop, OrbStack, Colima, Podman with its Docker socket, or a CI runner with Docker (GitHub Actions\' Ubuntu runners have it). Without one, the test can\'t start.',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `dependencies {
    runtimeOnly 'org.postgresql:postgresql'
    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
    testImplementation 'org.springframework.boot:spring-boot-testcontainers'
    testImplementation 'org.testcontainers:testcontainers-junit-jupiter'   // was org.testcontainers:junit-jupiter
    testImplementation 'org.testcontainers:testcontainers-postgresql'      // was org.testcontainers:postgresql
}`,
          caption: 'Testcontainers 2.0 prefixed every module with `testcontainers-`, moved each container class into its module\'s package and dropped JUnit 4 support. Versions come from Boot\'s dependency management.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TestcontainersConfiguration.java',
          code: `package com.taskflow;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgresContainer() {
        return new PostgreSQLContainer(DockerImageName.parse("postgres:18-alpine"));
    }
}`,
          caption: 'What start.spring.io generates for Boot 4.2 with PostgreSQL and Testcontainers (it uses `postgres:latest`; pin the major version you run in production).',
        },
        {
          type: 'list',
          items: [
            'The container is a **Spring bean**: Boot starts it before the beans that need it and stops it after them, so the connection pool never outlives its database.',
            '`@ServiceConnection` makes Boot create `JdbcConnectionDetails` (and `FlywayConnectionDetails`, plus `R2dbcConnectionDetails` when R2DBC is on the classpath) from the container: the URL, user and password the container got at startup. They take precedence over `spring.datasource.*` properties, so there is nothing to configure.',
            'Testcontainers 2 uses `org.testcontainers.postgresql.PostgreSQLContainer`, no longer generic. The old `org.testcontainers.containers.PostgreSQLContainer<?>` still exists in 2.0 but is deprecated; old tutorials use it.',
            'Before service connections, tests used `@DynamicPropertySource` to copy `getJdbcUrl()` into `spring.datasource.url`. It still works and is what you use for a container Boot has no connection details for.',
          ],
        },
      ],
    },
    {
      id: 'the-test',
      title: 'A TaskFlow integration test',
      blocks: [
        {
          type: 'p',
          text: 'The test signs a real JWT with the test secret, so the request goes through the production `JwtDecoder`, `JwtAuthenticationConverter` and URL rules. It treats the app as a black box: it arranges and checks data with plain SQL through `JdbcClient` and talks to the API over HTTP.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TestTokens.java',
          code: `package com.taskflow;

import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/** Signs real tokens with the test secret, so requests go through the real JwtDecoder. */
@TestComponent
public class TestTokens {

    private final JwtEncoder encoder;

    TestTokens(@Value("\${taskflow.jwt.secret}") String base64Secret) {
        var key = new SecretKeySpec(Base64.getDecoder().decode(base64Secret), "HmacSHA256");
        this.encoder = NimbusJwtEncoder.withSecretKey(key).algorithm(MacAlgorithm.HS256).build();
    }

    public String forUser(String email, String... roles) {
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder()
                .issuer("https://api.taskflow.ma")
                .subject(email)
                .issuedAt(now)
                .expiresAt(now.plus(Duration.ofMinutes(5)))
                .claim("roles", List.of(roles))
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }
}`,
          caption: '`@TestComponent` keeps it out of component scanning; tests `@Import` it. The secret is a test-only value set in the test\'s properties.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskApiIT.java',
          code: `package com.taskflow;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "taskflow.jwt.secret=dGVzdC1vbmx5LXNlY3JldC10ZXN0LW9ubHktc2VjcmV0IQ==")
@AutoConfigureRestTestClient
@Import({TestcontainersConfiguration.class, TestTokens.class})
@Tag("integration")
class TaskApiIT {

    record TaskJson(long id, String projectKey, String title, String status) {}

    @Autowired RestTestClient client;
    @Autowired TestTokens tokens;
    @Autowired JdbcClient jdbc;

    long projectId;

    @BeforeEach
    void resetDatabase() {
        jdbc.sql("delete from tasks").update();
        jdbc.sql("delete from projects").update();
        jdbc.sql("insert into projects (project_key, name) values ('TF', 'TaskFlow')").update();
        projectId = jdbc.sql("select id from projects where project_key = 'TF'").query(Long.class).single();
    }

    @Test
    void memberCreatesATaskAndReadsItBack() {
        String token = tokens.forUser("amal@taskflow.ma", "MEMBER");

        TaskJson created = client.post().uri("/api/projects/{id}/tasks", projectId)
                .headers(h -> h.setBearerAuth(token))
                .contentType(MediaType.APPLICATION_JSON)
                .body("""
                        {"title": "Ship v1", "assignee": "amal"}
                        """)
                .exchange()
                .expectStatus().isCreated()
                .expectHeader().exists("Location")
                .expectBody(TaskJson.class)
                .returnResult().getResponseBody();

        assertThat(created).isNotNull();
        assertThat(created.status()).isEqualTo("TODO");

        client.get().uri("/api/tasks/{id}", created.id())
                .headers(h -> h.setBearerAuth(token))
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.title").isEqualTo("Ship v1")
                .jsonPath("$.projectKey").isEqualTo("TF");

        Integer rows = jdbc.sql("select count(*) from tasks where title = 'Ship v1'").query(Integer.class).single();
        assertThat(rows).isEqualTo(1);                       // committed for real
    }

    @Test
    void requestWithoutTokenIsRejected() {
        client.get().uri("/api/tasks/1")
                .exchange()
                .expectStatus().isEqualTo(HttpStatus.UNAUTHORIZED);
    }
}`,
          highlight: [17, 19, 20, 32, 45, 51, 54, 64, 68, 75],
          caption: 'Both tests pass on Boot 4.2; this machine has no Docker, so they ran with the container configuration swapped for the embedded database. With Docker they run unchanged against PostgreSQL 18.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApplication.java',
          code: `package com.taskflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class TaskflowApplication {
    public static void main(String[] args) {
        SpringApplication.run(TaskflowApplication.class, args);
    }
}`,
          caption: '`@SpringBootTest` finds this class by searching up the packages from the test.',
        },
      ],
    },
    {
      id: 'rollback-trap',
      title: 'The rollback trap',
      blocks: [
        {
          type: 'p',
          text: 'In `@DataJpaTest`, each test is rolled back. It is tempting to add `@Transactional` to a `RANDOM_PORT` test for the same effect. It doesn\'t work: the request is handled by a Tomcat thread, with its own transaction that **commits**. The test\'s transaction lives on the JUnit thread and only covers what the test itself does. In a quick experiment, a task created through the API in a `@Transactional` test class was still in the table in the next test.',
        },
        {
          type: 'table',
          head: ['Setup', 'Server work rolled back by `@Transactional` on the test?'],
          rows: [
            ['`@DataJpaTest`, or `@SpringBootTest` (MOCK) + MockMvc', 'Yes: the request runs on the test thread, inside the test transaction'],
            ['`@SpringBootTest(RANDOM_PORT)` + `RestTestClient`', 'No: the server thread commits'],
          ],
        },
        {
          type: 'p',
          text: 'Clean up explicitly instead: delete or `truncate ... restart identity cascade` the tables in `@BeforeEach` (as in `TaskApiIT`), use `@Sql("/sql/reset.sql")` before each test, or make each test create its own uniquely named data and never assume an empty table. Cleaning *before* rather than after means a failed test leaves its data for you to inspect.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Rollback also hides bugs',
          text: 'Even where rollback works, it hides commit-time behaviour: constraint checks deferred to commit, `@TransactionalEventListener(phase = AFTER_COMMIT)` listeners, and `LazyInitializationException` after the transaction ends. Those are exactly what a real-HTTP integration test with committed transactions catches.',
        },
      ],
    },
    {
      id: 'sharing-containers',
      title: 'Sharing containers across tests',
      blocks: [
        {
          type: 'p',
          text: 'Starting PostgreSQL takes a few seconds, so you want one container for the whole suite, not one per class. With the bean approach this comes for free: the container belongs to the application context, and the context is cached and reused by every test class with the same configuration ([context caching](/spring/testing-strategy/#context-caching)). Keep integration tests on one shared configuration and you get one context and one database.',
        },
        {
          type: 'p',
          text: 'The other style, found in many projects, is Testcontainers\' JUnit extension: `@Testcontainers` on the class, `@Container` on a `static` field. The extension starts the container before the class and stops it after.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskApiContainerFieldIT.java',
          code: `package com.taskflow;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** The JUnit-extension style: Testcontainers starts the container before the class, stops it after. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "taskflow.jwt.secret=dGVzdC1vbmx5LXNlY3JldC10ZXN0LW9ubHktc2VjcmV0IQ==")
@AutoConfigureRestTestClient
@Tag("integration")
class TaskApiContainerFieldIT {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    @Autowired RestTestClient client;

    @Test
    void healthIsPublic() {
        client.get().uri("/actuator/health").exchange().expectStatus().isOk();
    }
}`,
          caption: '`disabledWithoutDocker = true` skips the class instead of failing it when no Docker is available (checked: the class is reported as skipped).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Static containers and cached contexts',
          text: 'The Spring Boot reference warns about this style: the extension stops the container after the class, but Spring may keep the context cached and hand it to a later test class with the same configuration, whose connection pool now points at a dead database. Prefer container beans (or `@ImportTestcontainers`) when the context outlives a class.',
        },
        {
          type: 'list',
          items: [
            '**Singleton pattern**: a `static` container started once in a static initializer of an abstract base class, never stopped explicitly; Ryuk removes it at the end of the run. Works with any framework.',
            '**Reusable containers** (experimental): `.withReuse(true)` plus `testcontainers.reuse.enable=true` in `~/.testcontainers.properties` keeps the container running *between* runs, so the next `./gradlew test` skips startup. For local development only, never CI, and your tests must clean data since it persists.',
            '**Several containers** (PostgreSQL, Redis, Kafka) as beans start one after another; `spring.testcontainers.beans.startup=parallel` starts them in parallel.',
          ],
        },
      ],
    },
    {
      id: 'local-dev',
      title: 'Running the app locally with containers',
      blocks: [
        {
          type: 'p',
          text: 'The same `TestcontainersConfiguration` can start the application for development: no local PostgreSQL to install, no `docker compose up` to remember. Put a second `main` class in `src/test/java` that launches the real application *with* the test configuration added, using `SpringApplication.from(...)`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TestTaskflowApplication.java',
          code: `package com.taskflow;

import org.springframework.boot.SpringApplication;

/** Run from the IDE or with ./gradlew bootTestRun: the app plus a throwaway PostgreSQL. */
public class TestTaskflowApplication {

    public static void main(String[] args) {
        SpringApplication.from(TaskflowApplication::main)
                .with(TestcontainersConfiguration.class)
                .run(args);
    }
}`,
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew bootTestRun          # Gradle: runs TestTaskflowApplication on the test classpath
./mvnw spring-boot:test-run    # Maven equivalent`,
          caption: 'The database is fresh on every start (Flyway migrates it), unless you opt in to reusable containers. Docker is required here too.',
        },
        {
          type: 'p',
          text: 'Boot\'s alternative is `spring-boot-docker-compose`: with a `compose.yaml` in the project, Boot runs `docker compose up` at startup and creates the same service connections. Teams that already have a compose file use that; teams that prefer everything in Java use the Testcontainers launcher. Either way, the configuration of the database is no longer a wiki page.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'When Docker is missing',
          text: 'Without a Docker engine, startup fails with Boot\'s failure analysis: "Could not find a valid Docker environment for Testcontainers. Ensure a Docker-compatible container engine is installed and running." On a Mac, check that Docker Desktop, OrbStack or Colima is running; in CI, that the job has access to the Docker socket.',
        },
      ],
    },
  ],
  takeaways: [
    '`@SpringBootTest(webEnvironment = RANDOM_PORT)` + `@AutoConfigureRestTestClient` tests the real app over HTTP; `TestRestTemplate` is deprecated for removal in Boot 4.2.',
    'Testcontainers 2.0: `testcontainers-postgresql`, `org.testcontainers.postgresql.PostgreSQLContainer`; declare it as a `@Bean @ServiceConnection` and Boot wires the `DataSource` and Flyway to it.',
    '`@Transactional` on a `RANDOM_PORT` test doesn\'t roll back server work; clean tables in `@BeforeEach` or with `@Sql`.',
    'Container beans live as long as the cached context, so one shared configuration means one database for the suite; static `@Container` fields stop after each class.',
    '`SpringApplication.from(App::main).with(TestcontainersConfiguration.class)` runs the app locally on containers (`./gradlew bootTestRun`). Docker is required for all of it.',
  ],
  interview: [
    {
      q: 'How do you write integration tests against a real database in Spring Boot?',
      a: 'With Testcontainers. I declare a `PostgreSQLContainer` as a `@Bean` annotated `@ServiceConnection` in a `@TestConfiguration`, and import it into `@SpringBootTest` and `@DataJpaTest` tests. Boot derives the connection details from the container, Flyway migrates it, and because the container is part of the cached application context, the whole suite shares one database. The tests run the same engine and version as production, which an in-memory database can\'t guarantee.',
    },
    {
      q: 'What does `@ServiceConnection` do?',
      a: 'It tells Spring Boot to create `ConnectionDetails` beans from a container: for a PostgreSQL container, `JdbcConnectionDetails` and `FlywayConnectionDetails` (plus `R2dbcConnectionDetails` in a reactive app) with the host, mapped port, database, user and password. Auto-configuration uses them in preference to `spring.datasource.*` properties. It replaces the older pattern of copying `getJdbcUrl()` into properties with `@DynamicPropertySource`.',
    },
    {
      q: 'Your `RANDOM_PORT` tests leak data between tests even though the class is `@Transactional`. Why?',
      a: 'The test transaction is bound to the JUnit thread, but the HTTP request is handled on a Tomcat worker thread with its own transaction that commits normally. So rollback only covers what the test does directly. I reset the tables before each test, with a delete or truncate script via `@Sql` or `JdbcClient`, or design tests to use their own data. With MockMvc in a mock environment the request runs on the test thread and rollback does apply.',
    },
    {
      q: 'How do you keep Testcontainers-based suites fast?',
      a: 'Share containers: declare them as beans in one shared configuration so they live with the cached context, or use a singleton container in a base class. Keep the number of distinct Spring contexts low, since each one may start its own containers. Pin a small image like `postgres:18-alpine` so pulls are cached, start several containers in parallel with `spring.testcontainers.beans.startup=parallel`, and locally enable reusable containers. And keep most tests below this level, as unit and slice tests.',
    },
  ],
  quiz: [
    {
      q: 'Which Testcontainers 2.0 class do you use for PostgreSQL?',
      options: [
        '`org.testcontainers.containers.PostgreSQLContainer<?>`',
        '`org.testcontainers.postgresql.PostgreSQLContainer`',
        '`org.springframework.boot.testcontainers.PostgresContainer`',
        '`org.testcontainers.jdbc.PostgresContainer`',
      ],
      answer: 1,
      explain: 'Testcontainers 2 moved container classes into module packages and removed the self-referencing generic. The old class in `org.testcontainers.containers` remains in 2.0 only as a deprecated bridge.',
    },
    {
      q: 'In Boot 4.2, which client should a new `RANDOM_PORT` test use?',
      options: [
        '`TestRestTemplate`',
        '`RestTestClient` with `@AutoConfigureRestTestClient`',
        '`RestTemplate` built by hand',
        '`HttpURLConnection`',
      ],
      answer: 1,
      explain: '`RestTestClient` is the Framework 7 test client with fluent expectations, auto-configured against the running server. `TestRestTemplate` is deprecated for removal in Boot 4.2, following `RestTemplate`.',
    },
    {
      q: 'A test class uses `@Testcontainers` with a `static @Container` field. Another class with the same Spring configuration runs later and fails with connection errors. What happened?',
      options: [
        'Docker ran out of memory',
        'The extension stopped the container after the first class, but Spring reused the cached context whose pool still pointed at it',
        'Flyway locked the database',
        '`@ServiceConnection` only works once per JVM',
      ],
      answer: 1,
      explain: 'Container lifecycle (per class) and context lifecycle (cached across classes) don\'t match. Declare containers as beans so they live exactly as long as the context, as the Boot reference recommends.',
    },
    {
      q: 'What does `SpringApplication.from(TaskflowApplication::main).with(TestcontainersConfiguration.class).run(args)` do?',
      options: [
        'Runs all integration tests',
        'Starts the real application with the test configuration added, so its containers start and service connections replace the database settings',
        'Builds a Docker image of the application',
        'Starts only the containers, not the application',
      ],
      answer: 1,
      explain: 'It is the development launcher in `src/test/java`: the normal app plus the extra configuration, run with `./gradlew bootTestRun` or from the IDE.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Testcontainers', url: 'https://docs.spring.io/spring-boot/reference/testing/testcontainers.html' },
    { title: 'Spring Boot reference: Testing Spring Boot Applications (RestTestClient, random port)', url: 'https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html' },
    { title: 'Spring Boot reference: Development-time services (Testcontainers at development time)', url: 'https://docs.spring.io/spring-boot/reference/features/dev-services.html' },
    { title: 'Testcontainers for Java: Postgres module', url: 'https://java.testcontainers.org/modules/databases/postgres/' },
    { title: 'Testcontainers for Java: Reusable containers', url: 'https://java.testcontainers.org/features/reuse/' },
  ],
  related: ['spring/testing-strategy', 'spring/data-layer-tests', 'spring/web-layer-tests', 'spring/jwt-resource-server', 'build/tests'],
  glossary: [
    {
      term: 'Testcontainers',
      definition: 'A Java library that starts throwaway Docker containers (databases, brokers) from tests and removes them afterwards.',
    },
    {
      term: '@ServiceConnection',
      definition: 'A Spring Boot annotation on a container field or bean that turns the container into connection details (URL, credentials) for auto-configuration.',
    },
    {
      term: 'RestTestClient',
      definition: 'Spring Framework 7\'s blocking test client with fluent request and expectation APIs, usable against a running server or MockMvc.',
    },
  ],
};

export default lesson;

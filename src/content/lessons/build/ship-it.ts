import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'ship-it',
  title: '10 · Ship it',
  summary: 'Make TaskFlow ready to run somewhere else: OpenAPI docs with springdoc, Actuator health probes, build info and metrics, JSON logs and environment-based configuration in a `prod` profile, a layered multi-stage Dockerfile and a Compose file for the app and PostgreSQL, graceful shutdown, a production checklist, and where to go next.',
  level: 'intermediate',
  minutes: 18,
  objectives: [
    'Publish an OpenAPI 3.1 document and Swagger UI with springdoc, including the bearer-token scheme',
    'Expose health probes, build info and metrics with Actuator, and protect what must not be public',
    'Run one artifact everywhere: a `prod` profile with JSON logs, and every secret and URL from environment variables',
    'Package the app as a layered, non-root Docker image and run it with PostgreSQL in Compose, with graceful shutdown',
    'Check a service against a production checklist, and choose your next project',
  ],
  prerequisites: ['build/pagination-and-filtering', 'spring/docker-packaging', 'spring/actuator-and-observability'],
  sections: [
    {
      id: 'docs',
      title: 'API documentation with springdoc',
      blocks: [
        {
          type: 'p',
          text: 'A client team shouldn\'t have to read your controllers. **springdoc-openapi** scans them at startup and serves an OpenAPI document plus Swagger UI, like `@nestjs/swagger` without the `SwaggerModule.setup` call. springdoc 3.x is the line for Boot 4. Add it, and `buildInfo()` for the next section. This is the final `build.gradle`:',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `plugins {
	id 'java'
	id 'org.springframework.boot' version '4.2.0'
	id 'io.spring.dependency-management' version '1.1.7'
}

group = 'dev.taskflow'
version = '0.0.1-SNAPSHOT'

java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(21)
	}
}

springBoot {
	buildInfo() // writes META-INF/build-info.properties: /actuator/info shows the version
}

repositories {
	mavenCentral()
}

dependencies {
	implementation 'org.springframework.boot:spring-boot-starter-actuator'
	implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
	implementation 'org.springframework.boot:spring-boot-starter-flyway'
	implementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server'
	implementation 'org.springframework.boot:spring-boot-starter-validation'
	implementation 'org.springframework.boot:spring-boot-starter-webmvc'
	implementation 'org.springdoc:springdoc-openapi-starter-webmvc-ui:3.2.1'
	implementation 'org.flywaydb:flyway-database-postgresql'
	developmentOnly 'org.springframework.boot:spring-boot-docker-compose'
	runtimeOnly 'org.postgresql:postgresql'
	testImplementation 'org.springframework.boot:spring-boot-starter-actuator-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-data-jpa-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-flyway-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-validation-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
	testImplementation 'org.springframework.boot:spring-boot-testcontainers'
	testImplementation 'org.testcontainers:testcontainers-junit-jupiter'
	testImplementation 'org.testcontainers:testcontainers-postgresql'
	testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
	useJUnitPlatform()
	testLogging {
		events 'passed', 'skipped', 'failed'
	}
}`,
          highlight: [16, 17, 18, 31],
        },
        {
          type: 'p',
          text: 'springdoc infers paths, parameters and schemas, constraints included (`"password": {"minLength": 12, "maxLength": 72}`). Tell it two things it can\'t infer: what the API is, and that it uses bearer tokens, so Swagger UI shows an **Authorize** button. See [API info, security schemes and groups](/spring/openapi/#global-config).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'OpenApiConfig.java',
          code: `package dev.taskflow.common;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;

@Configuration(proxyBeanMethods = false)
class OpenApiConfig {

    @Bean
    OpenAPI taskflowOpenApi() {
        var bearer = new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT");
        return new OpenAPI()
                .info(new Info().title("TaskFlow API").version("v1")
                        .description("Projects and tasks. Get a token from POST /api/auth/token."))
                .components(new Components().addSecuritySchemes("bearer", bearer))
                .addSecurityItem(new SecurityRequirement().addList("bearer")); // the "Authorize" button
    }
}`,
          caption: '`common/OpenApiConfig.java`.',
        },
        {
          type: 'p',
          text: 'One controller change: without help, springdoc documents the task-list filter and the `Pageable` as two opaque object parameters named `filter` and `pageable`. `@ParameterObject` expands them into the real query parameters:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package dev.taskflow.task;

import java.util.Set;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.data.web.PagedModel;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import dev.taskflow.common.InvalidRequestException;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api")
class TaskController {

    private static final Set<String> SORTABLE = Set.of("createdAt", "dueDate", "title", "id");

    private final TaskService tasks;

    TaskController(TaskService tasks) {
        this.tasks = tasks;
    }

    @PostMapping("/projects/{projectId}/tasks")
    ResponseEntity<TaskResponse> create(@PathVariable Long projectId,
                                        @Valid @RequestBody CreateTaskRequest request) {
        var task = tasks.create(projectId, request);
        var location = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/tasks/{id}").buildAndExpand(task.id()).toUri();
        return ResponseEntity.created(location).body(task);
    }

    @GetMapping("/projects/{projectId}/tasks")
    PagedModel<TaskResponse> search(@PathVariable Long projectId, @Valid @ParameterObject TaskFilter filter,
                                    @ParameterObject @PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
        for (Sort.Order order : pageable.getSort()) {
            if (!SORTABLE.contains(order.getProperty())) {
                throw new InvalidRequestException("invalid-sort", "Cannot sort by '" + order.getProperty()
                        + "'; use one of " + SORTABLE.stream().sorted().toList());
            }
        }
        return new PagedModel<>(tasks.search(projectId, filter, pageable));
    }

    @GetMapping("/tasks/{id}")
    TaskResponse get(@PathVariable Long id) {
        return tasks.get(id);
    }

    @PutMapping("/tasks/{id}")
    TaskResponse update(@PathVariable Long id, @Valid @RequestBody UpdateTaskRequest request) {
        return tasks.update(id, request);
    }

    @PatchMapping("/tasks/{id}/status")
    TaskResponse changeStatus(@PathVariable Long id, @Valid @RequestBody ChangeStatusRequest request) {
        return tasks.changeStatus(id, request.status());
    }

    @PutMapping("/tasks/{id}/assignee")
    TaskResponse assign(@PathVariable Long id, @Valid @RequestBody AssignTaskRequest request) {
        return tasks.assign(id, request.userId());
    }

    @DeleteMapping("/tasks/{id}/assignee")
    TaskResponse unassign(@PathVariable Long id) {
        return tasks.unassign(id);
    }

    @DeleteMapping("/tasks/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id) {
        tasks.delete(id);
    }
}`,
          highlight: [49, 50],
          caption: 'Now documented as `status` (enum `TODO, IN_PROGRESS, DONE`), `assigneeId` (`exclusiveMinimum: 0`), `dueBefore` (`format: date`), `page`, `size` (default 20) and `sort` (default `createdAt,ASC`), returning `PagedModelTaskResponse`.',
        },
        {
          type: 'p',
          text: 'With Spring Security on, the docs need a token like everything else. Open them, and use the same edit to put the Actuator rules in place (next section):',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package dev.taskflow.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http, JsonMapper json) throws Exception {
        var problems = new ProblemDetailsSecurityHandler(json);
        return http
                .csrf(AbstractHttpConfigurer::disable) // no cookies: a token in a header can't be forged by another site
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/users", "/api/auth/token").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**",
                                "/actuator/info").permitAll()
                        .requestMatchers("/actuator/**").hasRole("ADMIN")
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth -> oauth
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
                        .authenticationEntryPoint(problems)   // bad or expired token
                        .accessDeniedHandler(problems))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(problems)   // no token at all
                        .accessDeniedHandler(problems))       // @PreAuthorize said no
                .build();
    }

    /** "roles": ["ADMIN"] in the token becomes the authority ROLE_ADMIN, so hasRole('ADMIN') works. */
    public static JwtAuthenticationConverter jwtAuthenticationConverter() {
        var authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName("roles");
        authorities.setAuthorityPrefix("ROLE_");
        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder(); // bcrypt, with an {id} prefix
    }
}`,
          highlight: [30, 31, 32, 33],
          caption: '`security/SecurityConfig.java`. Order matters: the specific `health` and `info` rule comes before the `/actuator/**` catch-all for admins.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/swagger-ui.html`,
          output: `HTTP/1.1 302
Location: /swagger-ui/index.html`,
          caption: 'The UI; the document itself is at `/v3/api-docs` (`"openapi": "3.1.0"`, `"info": {"title": "TaskFlow API", "version": "v1"}`). At startup springdoc warns that both are enabled by default and suggests disabling them in production, which the `prod` profile below does.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'What the generated document still gets wrong',
          text: 'Read it as a client would. Every `POST` is documented as `200`, not `201`; no error response is listed; operation ids are `get_1`, `update_1`... Fix what your clients use with `@Operation`, `@ApiResponse` and `@Tag`, sparingly: see [Annotations, used sparingly](/spring/openapi/#annotations). Generating a TypeScript client from `/v3/api-docs` is a quick way to see the gaps.',
        },
      ],
    },
    {
      id: 'actuator',
      title: 'Health, info and metrics',
      blocks: [
        {
          type: 'p',
          text: 'Actuator has been on the classpath since step 1, exposing only `health`. A platform needs three things from it: **probes** to know when to send traffic and when to restart, **info** to know which version runs, and **metrics** to see how it behaves. The final shared `application.yml`:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  application:
    name: taskflow
  config:
    import: optional:file:.env[.properties]
  data:
    web:
      pageable:
        max-page-size: 100
        serialization-mode: via-dto
  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate
  lifecycle:
    timeout-per-shutdown-phase: 20s

management:
  endpoints:
    web:
      exposure:
        include: health, info, metrics

taskflow:
  jwt:
    secret: \${TASKFLOW_JWT_SECRET}`,
          highlight: [15, 16, 18, 19, 20, 21, 22],
          caption: 'Exposing an endpoint over HTTP and allowing access to it are separate: exposure is here, access is in `SecurityConfig` (`health` and `info` public, the rest for `ADMIN`).',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `curl localhost:8080/actuator/health/liveness
curl localhost:8080/actuator/health/readiness
curl localhost:8080/actuator/info
curl -i localhost:8080/actuator/metrics`,
          output: `{"status":"UP"}
{"status":"UP"}
{"build":{"artifact":"taskflow","name":"taskflow","time":"2026-11-28T23:34:18.818Z","version":"0.0.1-SNAPSHOT","group":"dev.taskflow"}}
HTTP/1.1 401
Content-Type: application/problem+json
{"detail":"A valid bearer token is required","status":401,"title":"Authentication required", ...}`,
          caption: 'Real output from the packaged jar. `build` comes from the `build-info.properties` that `buildInfo()` writes into the jar.',
        },
        {
          type: 'list',
          items: [
            '**Liveness** answers "is the process healthy, or should it be restarted?". It must not check the database: a database outage would restart every instance and make things worse.',
            '**Readiness** answers "may I receive traffic?". It turns `OUT_OF_SERVICE` during startup and shutdown, so the load balancer drains the instance first. Point the platform\'s probes at `/actuator/health/liveness` and `/actuator/health/readiness`; see [Health, groups and Kubernetes probes](/spring/actuator-and-observability/#health-and-probes).',
            '**Metrics**: Micrometer records `http.server.requests`, `hikaricp.connections.*`, `jvm.*` and more. With an admin token, `GET /actuator/metrics/http.server.requests?tag=uri:/api/projects&tag=status:409` returned `"COUNT", "value": 19.0` after the duplicate-code race of step 6. In production you export them to Prometheus or OpenTelemetry rather than reading this endpoint.',
          ],
        },
      ],
    },
    {
      id: 'config',
      title: 'One artifact, configuration per environment',
      blocks: [
        {
          type: 'p',
          text: 'Build the jar once and promote the same artifact from test to production; only configuration changes. `application.yml` holds what is true everywhere, a **`prod` profile** what differs in production, and **environment variables** everything secret or machine-specific. Boot\'s relaxed binding maps `SPRING_DATASOURCE_URL` to `spring.datasource.url`.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application-prod.yml',
          code: `# Production: activated with SPRING_PROFILES_ACTIVE=prod. Everything secret comes from env vars.
logging:
  structured:
    format:
      console: ecs

server:
  request:
    header:
      forwarded:
        strategy: framework # behind a reverse proxy: build Location headers from X-Forwarded-*

springdoc:
  api-docs:
    enabled: false
  swagger-ui:
    enabled: false`,
          caption: '`src/main/resources/application-prod.yml`, read on top of `application.yml` when `SPRING_PROFILES_ACTIVE=prod`.',
        },
        {
          type: 'table',
          head: ['Variable', 'Sets', 'Example'],
          rows: [
            ['`SPRING_PROFILES_ACTIVE`', 'active profiles', '`prod`'],
            ['`SPRING_DATASOURCE_URL`', '`spring.datasource.url`', '`jdbc:postgresql://db:5432/taskflow`'],
            ['`SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`', 'database credentials', 'from the platform\'s secret store'],
            ['`TASKFLOW_JWT_SECRET`', '`taskflow.jwt.secret` (step 8)', '`openssl rand -base64 32`, one per environment'],
            ['`SERVER_PORT`', '`server.port`', 'rarely needed: `8080` inside a container'],
          ],
          caption: 'Docker Compose support needs nothing here: `spring-boot-docker-compose` is `developmentOnly`, so it is not in the jar.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew bootJar
SPRING_PROFILES_ACTIVE=prod \\
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/taskflow \\
SPRING_DATASOURCE_USERNAME=taskflow SPRING_DATASOURCE_PASSWORD=secret \\
TASKFLOW_JWT_SECRET=$(openssl rand -base64 32) \\
java -jar build/libs/taskflow-0.0.1-SNAPSHOT.jar`,
          output: `{"@timestamp":"2026-11-28T23:34:37.529460Z","log":{"level":"INFO","logger":"dev.taskflow.TaskflowApplication"},"process":{"pid":53902,"thread":{"name":"main"}},"service":{"name":"taskflow","version":"0.0.1-SNAPSHOT"},"message":"The following 1 profile is active: \\"prod\\"","tags":["COMMONS-LOGGING"],"ecs":{"version":"8.11"}}
{"@timestamp":"2026-11-28T23:34:38.493Z", ... "message":"Migrating schema \\"public\\" to version \\"3 - task list indexes\\"" ...}
{"@timestamp":"2026-11-28T23:34:40.186805Z", ... "message":"Started TaskflowApplication in 2.846 seconds (process running for 3.127)" ...}`,
          caption: 'Real output (trimmed). One JSON object per line in Elastic Common Schema: a log platform can filter on `log.level` or `service.version` (filled from the build info) without parsing text. See [Structured JSON logs](/spring/logging/#structured-logging).',
        },
        {
          type: 'code',
          lang: 'json',
          code: `{"@timestamp":"2026-11-28T23:34:57.936410Z","log":{"level":"WARN","logger":"dev.taskflow.common.ApiExceptionHandler"},"process":{"pid":53902,"thread":{"name":"http-nio-8080-exec-12"}},"service":{"name":"taskflow","version":"0.0.1-SNAPSHOT"},"message":"Integrity violation: ERROR: duplicate key value violates unique constraint \\"uq_projects_code\\"\\n  Detail: Key (code)=(MOB) already exists.","ecs":{"version":"8.11"}}`,
          caption: 'The duplicate-code race of step 6, in production format. Note the `Detail` line: PostgreSQL quotes the offending value. For `uq_users_email` that is an email address in your logs; decide whether your log retention allows it, or log only the constraint name.',
        },
        {
          type: 'p',
          text: 'Behind a reverse proxy or load balancer that terminates HTTPS, the app sees `http://10.0.3.7:8080` and would build `Location` headers with it. `server.request.header.forwarded.strategy: framework` makes Spring use the `X-Forwarded-*` headers the proxy adds (only enable it behind a proxy you control, which overwrites them). Checked: a `POST /api/users` with `X-Forwarded-Proto: https` and `X-Forwarded-Host: api.taskflow.dev` answered `Location: https://api.taskflow.dev/api/users/1`.',
        },
      ],
    },
    {
      id: 'docker',
      title: 'A Docker image, and Compose for app and database',
      blocks: [
        {
          type: 'p',
          text: 'The image follows the layered Dockerfile of the Spring Boot reference with a build stage added, the version explained line by line in [A production Dockerfile](/spring/docker-packaging/#dockerfile): build with the JDK, run on the JRE as a non-root user, copy the jar\'s layers from least to most often changed, and start `java` in exec form so it receives `SIGTERM`. Save it as `Dockerfile` at the project root:',
        },
        {
          type: 'code',
          lang: 'dockerfile',
          file: 'Dockerfile',
          code: `# syntax=docker/dockerfile:1

# ---- 1. Build: JDK + Gradle wrapper, then split the jar into layers
FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
RUN ./gradlew dependencies --no-daemon > /dev/null
COPY src src
RUN ./gradlew bootJar --no-daemon \\
 && cp build/libs/taskflow-*.jar application.jar \\
 && java -Djarmode=tools -jar application.jar extract --layers --destination extracted

# ---- 2. Run: JRE only, non-root, one COPY per layer (least to most often changed)
FROM eclipse-temurin:21-jre
RUN groupadd --system --gid 10001 taskflow \\
 && useradd --system --uid 10001 --gid taskflow --no-create-home taskflow
WORKDIR /app
COPY --from=build /workspace/extracted/dependencies/ ./
COPY --from=build /workspace/extracted/spring-boot-loader/ ./
COPY --from=build /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build /workspace/extracted/application/ ./
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-XX:+ExitOnOutOfMemoryError", "-jar", "application.jar"]`,
          caption: 'Not built on the authoring machine (no Docker there). The layer commands were run for real: `extract --layers` produced `dependencies/lib/` (62 MB), `application/application.jar` (72 KB) and two empty layers, and `java -jar application.jar` from the merged directory started TaskFlow with readiness `UP`.',
        },
        {
          type: 'code',
          lang: 'text',
          file: '.dockerignore',
          code: `build/
.gradle/
.git/
.idea/
.env
*.log`,
          caption: '`.env` matters most: `application.yml` imports `optional:file:.env`, so a copied `.env` would ship your development secret inside the image.',
        },
        {
          type: 'p',
          text: 'For a production-like run on your machine, a second Compose file starts PostgreSQL and the image. It is separate from the `compose.yaml` of step 1, which Boot uses during `bootRun` and which must keep only the database.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'compose.prod.yaml',
          code: `# Production-like run on your machine: docker compose -f compose.prod.yaml up --build
services:
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_DB: taskflow
      POSTGRES_USER: taskflow
      POSTGRES_PASSWORD: \${DB_PASSWORD:?set DB_PASSWORD}
    volumes:
      - taskflow-data:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U taskflow -d taskflow"]
      interval: 5s
      retries: 10

  api:
    build: .
    image: taskflow:0.0.1
    depends_on:
      db:
        condition: service_healthy
    environment:
      SPRING_PROFILES_ACTIVE: prod
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/taskflow
      SPRING_DATASOURCE_USERNAME: taskflow
      SPRING_DATASOURCE_PASSWORD: \${DB_PASSWORD}
      TASKFLOW_JWT_SECRET: \${TASKFLOW_JWT_SECRET:?set TASKFLOW_JWT_SECRET}
    ports:
      - "8080:8080"
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://localhost:8080/actuator/health/readiness"]
      interval: 10s
      start_period: 30s
    stop_grace_period: 30s
    mem_limit: 768m

volumes:
  taskflow-data:`,
          caption: 'In `postgres:18` images the data directory moved: mount the volume at `/var/lib/postgresql`, not `/var/lib/postgresql/data` as for older versions. `curl` is installed in the `eclipse-temurin` images; `${VAR:?message}` makes Compose refuse to start without the secrets.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `export DB_PASSWORD=$(openssl rand -base64 24) TASKFLOW_JWT_SECRET=$(openssl rand -base64 32)
docker compose -f compose.prod.yaml up --build -d
docker compose -f compose.prod.yaml ps
curl localhost:8080/actuator/health/readiness
docker compose -f compose.prod.yaml logs api | head -3
docker compose -f compose.prod.yaml down`,
          caption: 'Expect both services `healthy` after about 30 seconds, `{"status":"UP"}`, and JSON log lines. `down` keeps the `taskflow-data` volume; `down -v` deletes it. Alternatively, `./gradlew bootBuildImage` builds an image with Buildpacks and no Dockerfile.',
        },
      ],
    },
    {
      id: 'shutdown',
      title: 'Graceful shutdown',
      blocks: [
        {
          type: 'p',
          text: 'Deploys stop instances all the time. On `SIGTERM`, Boot (graceful by default) sets readiness to refusing traffic, stops accepting connections, lets in-flight requests finish for up to `spring.lifecycle.timeout-per-shutdown-phase` (20 s in TaskFlow, 30 s by default), then closes the connection pool. Sent to the running jar:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `kill -TERM <pid>      # what docker stop and Kubernetes send`,
          output: `23:35:05.373 INFO GracefulShutdown : Commencing graceful shutdown. Waiting for active requests to complete
23:35:05.376 INFO GracefulShutdown : Graceful shutdown complete
23:35:05.380 INFO LocalContainerEntityManagerFactoryBean : Closing JPA EntityManagerFactory for persistence unit 'default'
23:35:05.381 INFO HikariDataSource : HikariPool-1 - Shutdown initiated...
23:35:05.383 INFO HikariDataSource : HikariPool-1 - Shutdown completed.`,
          caption: 'The JSON lines, condensed to time, level, logger and message. No request was in flight, so the wait took 3 ms.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The platform must wait longer than Spring',
          text: 'The orchestrator kills the container when *its* grace period ends: 10 s by default in Docker Compose, 30 s in Kubernetes. Spring\'s 20 s must fit inside it, which is why `compose.prod.yaml` sets `stop_grace_period: 30s`. A shell-form `ENTRYPOINT` (`java -jar …` without the brackets) breaks all of it: `/bin/sh` receives the signal and doesn\'t forward it.',
        },
      ],
    },
    {
      id: 'checklist',
      title: 'Production checklist',
      blocks: [
        {
          type: 'p',
          text: 'Before the first deploy, walk through this list. Most items are already done in TaskFlow; the others are the next things a reviewer will ask about.',
        },
        {
          type: 'table',
          head: ['Area', 'Check', 'TaskFlow'],
          rows: [
            ['Configuration', 'No secret in git or in the image; every secret from the environment; the app fails to start without one', 'done (steps 8, 10)'],
            ['Database', 'Schema only through Flyway, `ddl-auto: validate`, migrations tested on a copy of production data', 'done; test V2 and V3 on a dump'],
            ['Database', 'Connection pool sized for the database\'s `max_connections` across all instances', 'Hikari default 10 per instance'],
            ['Security', 'HTTPS at the proxy, stateless JWT, short token lifetime, CORS only for known origins if a browser app calls the API', 'CORS not configured yet'],
            ['Security', 'Login rate limiting or lockout; dependency vulnerability scanning in CI', 'to do'],
            ['Errors', 'One error format, no stack traces or SQL in responses', 'done (step 6)'],
            ['Observability', 'JSON logs, health probes, metrics exported, a trace id in logs', 'export and tracing to do'],
            ['Operations', 'Graceful shutdown within the platform\'s grace period; memory limit with `MaxRAMPercentage`', 'done'],
            ['API', 'OpenAPI published or disabled on purpose; list endpoints paged with a maximum size', 'done (steps 9, 10)'],
            ['Tests', 'Full suite in CI on every push, against the same PostgreSQL version as production', 'add a CI workflow running `./gradlew test` (Docker is available on GitHub Actions runners)'],
          ],
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Check it works:** `./gradlew test` still passes (21 tests) and `./gradlew bootJar` builds `build/libs/taskflow-0.0.1-SNAPSHOT.jar`.',
            'With `SPRING_PROFILES_ACTIVE=prod`, the jar logs JSON, `/actuator/health/readiness` and `/actuator/info` answer without a token, `/actuator/metrics` answers `401`, and `/v3/api-docs` answers `404`.',
            'In development (`./gradlew bootRun`), `/swagger-ui.html` opens Swagger UI; **Authorize** with a token from `POST /api/auth/token` and try `GET /api/users/me`.',
            'With Docker: `docker compose -f compose.prod.yaml up --build` brings both services to `healthy`.',
          ],
        },
      ],
    },
    {
      id: 'next',
      title: 'Where to go next',
      blocks: [
        {
          type: 'p',
          text: 'You started from an empty folder and now have a Spring Boot 4.2 API with a real schema and migrations, a layered design, Problem Details errors, 21 tests across four levels, JWT security with ownership rules, paged and filtered lists, docs, probes, JSON logs and a container image. That is the shape of most Java backend services in production. The fastest way to make it yours is to build a second one **alone**, without this track open.',
        },
        {
          type: 'list',
          items: [
            '**A small bank ledger API.** Accounts in MAD, transfers between accounts, an immutable `ledger_entries` table where every transfer writes two rows that sum to zero. You will meet `BigDecimal` and money rounding, pessimistic locking (`select … for update`) or optimistic retries, isolation levels, idempotency keys on `POST /transfers`, and a monthly statement endpoint with keyset pagination. It is the classic interview domain for a reason.',
            '**A booking API** (rooms, doctors, tables): overlapping time ranges, PostgreSQL exclusion constraints, time zones done right with `Instant` and `ZoneId`, and scheduled jobs that release unconfirmed bookings ([Async work and scheduling](/spring/async-and-scheduling/)).',
            '**TaskFlow v2**: project members with roles instead of a single owner, comments, an audit log with Hibernate Envers, caching of project summaries ([Caching](/spring/caching/)), and a CI pipeline that builds and pushes the image.',
          ],
        },
        {
          type: 'table',
          head: ['Topic for the next stage', 'Why it matters', 'Start with'],
          rows: [
            ['**Kafka** and messaging', 'Services that react to events ("task completed") instead of calling each other; at-least-once delivery, idempotent consumers, the outbox pattern', 'Spring for Apache Kafka, and Testcontainers\' Kafka module'],
            ['**Microservices**', 'Split only along real boundaries; you pay with network failures, distributed data and tracing', '[Calling other APIs](/spring/http-clients/) with timeouts and retries, then OpenTelemetry tracing'],
            ['**Kubernetes**', 'Where most Spring services run: Deployments, probes, ConfigMaps, Secrets, resource limits', 'deploy this image with the liveness and readiness probes of this step'],
            ['**Java 25**', 'The newest LTS: the AOT cache for faster startup, newer language features', 'rebuild TaskFlow on 25 and compare startup times'],
          ],
          caption: 'These are the planned topics of a second Javelin track. Each builds on what TaskFlow already has.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** TaskFlow, a tested, secured, documented and containerised Spring Boot API, and you can explain every line of it. Commit: `git add . && git commit -m "Docs, probes, JSON logs and Docker image"`, then push it to a public repository with a README that shows how to run it: it is a portfolio piece. **Next**: rehearse the questions in the [interview bank](/interview/), then start the ledger API on your own.',
        },
      ],
    },
  ],
  takeaways: [
    'springdoc generates OpenAPI 3.1 and Swagger UI from your controllers; add API info, the bearer scheme and `@ParameterObject`, then read the result as a client would.',
    'Liveness says "restart me", readiness says "send me traffic"; neither should be confused with "is the database up".',
    'Expose Actuator endpoints deliberately and secure them: health and info public, metrics and the rest for operators.',
    'One jar or image for every environment: a `prod` profile for differences, environment variables for secrets and URLs, JSON logs in production.',
    'A good image is multi-stage, layered, non-root and starts `java` in exec form; keep Spring\'s shutdown timeout inside the platform\'s grace period.',
    'The best next step is a second service built alone, such as a ledger API with money, locking and idempotency.',
  ],
  interview: [
    {
      q: 'How do you configure a Spring Boot application differently for each environment?',
      a: 'Shared defaults go in `application.yml`, differences in profile files such as `application-prod.yml` activated with `SPRING_PROFILES_ACTIVE`, and anything secret or machine-specific in environment variables, which relaxed binding maps onto properties (`SPRING_DATASOURCE_URL` to `spring.datasource.url`). The same artifact runs everywhere; the platform injects configuration and secrets, for example from Kubernetes Secrets or a vault. Required values have no default, so a missing secret fails at startup instead of falling back to something insecure.',
    },
    {
      q: 'What is the difference between the liveness and readiness probes?',
      a: 'Liveness tells the platform whether the process is broken beyond repair; if it fails, the container is restarted. Readiness tells it whether to route traffic to the instance; it is down during startup, during graceful shutdown, or when the app decides it can\'t serve. I don\'t put external dependencies like the database in liveness, because an outage would then restart every instance at once. Boot exposes both as health groups at `/actuator/health/liveness` and `/readiness`.',
    },
    {
      q: 'What would you check before putting a new Spring Boot service into production?',
      a: 'Secrets only from the environment and none in the image or repository; Flyway migrations with `ddl-auto: validate`; a consistent error format that leaks nothing; authentication, authorization and CORS; structured logs with a trace id, metrics exported, health probes wired; graceful shutdown that fits the platform\'s grace period and a heap sized to the container limit; paged list endpoints; and the full test suite running in CI against the production database version. Then I watch the first deploys closely with dashboards and alerts.',
    },
    {
      q: 'Why use structured JSON logs in production?',
      a: 'Because logs are read by machines first: a log platform can index fields like level, logger, service version, trace id and custom keys, and filter or aggregate on them without fragile text parsing. Multi-line stack traces stay in one event instead of being split. Since Boot 3.4, `logging.structured.format.console=ecs` (or `logstash`, `gelf`) does it with no extra library; I keep human-readable text in development.',
    },
  ],
  quiz: [
    {
      q: 'TaskFlow\'s `management.endpoints.web.exposure.include` is `health, info, metrics`. Who can read `/actuator/metrics`?',
      options: [
        'Anyone: exposed means public',
        'Only callers with an `ADMIN` token, because `SecurityConfig` requires the role for `/actuator/**`',
        'Nobody: metrics are JMX only',
        'Any authenticated user',
      ],
      answer: 1,
      explain: 'Exposure makes the endpoint exist over HTTP; Spring Security decides who may call it. `health` and `info` are permitted explicitly, and the `/actuator/**` rule that follows requires `ROLE_ADMIN`.',
    },
    {
      q: 'Why is `.env` in `.dockerignore`?',
      options: [
        'Docker can\'t read dot files',
        '`application.yml` imports `optional:file:.env`, so a copied file would put the development secret into the image, where it would even be used',
        'It makes the build faster',
        'Compose needs it outside the image',
      ],
      answer: 1,
      explain: 'Anything in the build context can end up in an image layer, and images are shared and kept. Secrets must come from the runtime environment.',
    },
    {
      q: 'Which `ENTRYPOINT` lets the JVM receive `SIGTERM` for graceful shutdown?',
      options: [
        '`ENTRYPOINT java -jar application.jar`',
        '`ENTRYPOINT ["java", "-jar", "application.jar"]`',
        '`CMD java -jar application.jar`',
        'All of them',
      ],
      answer: 1,
      explain: 'The exec form starts `java` as process 1, which receives the signal. The shell forms start `/bin/sh -c`, which doesn\'t forward signals, so the app is killed at the end of the grace period.',
    },
    {
      q: 'Kubernetes sends `SIGTERM` and waits 30 seconds. Spring\'s `timeout-per-shutdown-phase` is 45 seconds. What happens to a 40-second request?',
      options: [
        'It completes: Spring waits 45 seconds',
        'It is cut off: the container is killed after 30 seconds, whatever Spring wanted',
        'Kubernetes extends its grace period to match Spring',
        'Spring rejects it with `503`',
      ],
      answer: 1,
      explain: 'The platform\'s grace period wins. Keep Spring\'s timeout shorter than the platform\'s, as TaskFlow does with 20 s inside Compose\'s 30 s.',
    },
  ],
  sources: [
    { title: 'springdoc-openapi documentation', url: 'https://springdoc.org/' },
    { title: 'Spring Boot reference: Actuator endpoints', url: 'https://docs.spring.io/spring-boot/reference/actuator/endpoints.html' },
    { title: 'Spring Boot reference: Logging (structured logging)', url: 'https://docs.spring.io/spring-boot/reference/features/logging.html' },
    { title: 'Spring Boot reference: Dockerfiles', url: 'https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html' },
    { title: 'Spring Boot reference: Graceful shutdown', url: 'https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html' },
    { title: 'Docker Official Image: postgres', url: 'https://hub.docker.com/_/postgres' },
  ],
  related: ['spring/openapi', 'spring/actuator-and-observability', 'spring/logging', 'spring/docker-packaging', 'spring/configuration-and-profiles'],
  glossary: [
    {
      term: 'Readiness probe',
      definition: 'A health check the platform calls to decide whether an instance should receive traffic; in Boot, `/actuator/health/readiness`.',
    },
    {
      term: 'Liveness probe',
      definition: 'A health check the platform calls to decide whether to restart an instance; in Boot, `/actuator/health/liveness`.',
    },
    {
      term: 'Multi-stage build',
      definition: 'A Dockerfile with several `FROM` stages, where the final image copies only the build output from earlier stages, leaving compilers and sources behind.',
    },
  ],
};

export default lesson;

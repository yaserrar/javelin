import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'openapi',
  title: 'OpenAPI documentation',
  summary: 'Generate an OpenAPI 3.1 spec and Swagger UI from your controllers with springdoc-openapi 3, add annotations only where inference falls short, and keep the docs secure.',
  level: 'core',
  minutes: 11,
  objectives: [
    'Add springdoc-openapi 3 to a Spring Boot 4 project and find `/v3/api-docs` and `/swagger-ui.html`',
    'Know what springdoc infers on its own: paths, parameters, schemas, Bean Validation constraints',
    'Use `@Tag`, `@Operation`, `@ApiResponse` and `@Schema` sparingly, where they add information',
    'Configure API info, JWT security schemes and groups, and decide who can see the docs',
    'Explain code-first versus contract-first, and when each fits',
  ],
  prerequisites: ['spring/rest-controllers', 'spring/validation'],
  sections: [
    {
      id: 'setup',
      title: 'One dependency, two URLs',
      blocks: [
        {
          type: 'p',
          text: 'Spring does not ship an OpenAPI generator; the de facto standard is **springdoc-openapi**, a community project. Its version lines follow Spring Boot: **springdoc 3.x for Boot 4**, 2.x for Boot 3. (Springfox, which older tutorials use, is dead and does not work with modern Spring.) With the dependency on the classpath, springdoc scans your controllers at startup and serves the spec. There is no `SwaggerModule.setup(...)` call to write.',
        },
        {
          type: 'code',
          lang: 'gradle',
          code: `dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    implementation 'org.springframework.boot:spring-boot-starter-validation'
    implementation 'org.springdoc:springdoc-openapi-starter-webmvc-ui:3.2.1'
}`,
          caption: 'The `-ui` starter includes the spec endpoints and Swagger UI. Use `springdoc-openapi-starter-webmvc-api` for the spec only.',
        },
        {
          type: 'table',
          head: ['URL', 'Serves'],
          rows: [
            ['`/v3/api-docs`', 'the OpenAPI document as JSON (OpenAPI **3.1** by default in springdoc 3)'],
            ['`/v3/api-docs.yaml`', 'the same document as YAML'],
            ['`/swagger-ui.html`', 'a redirect to `/swagger-ui/index.html`, the interactive UI'],
          ],
          caption: 'Change them with `springdoc.api-docs.path` and `springdoc.swagger-ui.path`.',
        },
        {
          type: 'code',
          lang: 'json',
          code: `{
  "openapi": "3.1.0",
  "info": { "title": "OpenAPI definition", "version": "v0" },
  "paths": {
    "/api/projects/{projectId}/tasks": {
      "post": {
        "tags": ["task-controller"],
        "operationId": "create",
        "parameters": [
          { "name": "projectId", "in": "path", "required": true,
            "schema": { "type": "integer", "format": "int64" } }
        ],
        "requestBody": { "required": true, "content": { "application/json": {
          "schema": { "$ref": "#/components/schemas/CreateTaskRequest" } } } },
        "responses": { "200": { "description": "OK" } }
      }
    }
  },
  "components": { "schemas": { "CreateTaskRequest": {
    "type": "object",
    "properties": {
      "title":         { "type": "string", "maxLength": 120, "minLength": 0 },
      "estimateHours": { "type": "integer", "format": "int32", "exclusiveMinimum": 0 },
      "watcherEmail":  { "type": "string", "format": "email" }
    },
    "required": ["title"]
  } } }
}`,
          caption: 'Generated from an *unannotated* controller and `record CreateTaskRequest(@NotBlank @Size(max = 120) String title, @Positive Integer estimateHours, @Email String watcherEmail)` (trimmed). Note the default tag, the `200` for a create, and the constraints in the schema.',
        },
      ],
    },
    {
      id: 'what-it-infers',
      title: 'What springdoc infers, and what it can\'t',
      blocks: [
        {
          type: 'p',
          text: 'springdoc reads the same metadata Spring MVC uses: mappings, `@PathVariable` and `@RequestParam` (with `required` and `defaultValue`), `@RequestBody` types, return types including generics such as `ResponseEntity<List<TaskResponse>>`, enums, and Bean Validation constraints (`@NotBlank` makes a property required, `@Size` becomes `minLength`/`maxLength`, `@Positive` becomes `exclusiveMinimum`, `@Email` becomes `format: email`). It also adds the error responses of your `@RestControllerAdvice` handlers that declare `@ResponseStatus` to every operation.',
        },
        {
          type: 'p',
          text: 'That is a real advantage over `@nestjs/swagger`, where TypeScript types vanish at runtime and you need `@ApiProperty` on every field or the CLI plugin. In Java the types survive compilation, so the generated schema is accurate by default.',
        },
        {
          type: 'list',
          items: [
            '**Status codes it cannot guess.** A `@ResponseStatus(CREATED)` is read, but a `ResponseEntity.created(...)` is not: the spec says 200 unless you declare 201.',
            '**Intent.** Summaries, descriptions, examples, and which errors an endpoint really returns.',
            '**Names.** Tags default to `task-controller` and operation ids to method names (`create`, `get`), which generated clients turn into `create()`, `create1()`... when names repeat.',
            '**Security.** That an endpoint needs a bearer token is unknown until you declare a security scheme.',
          ],
        },
      ],
    },
    {
      id: 'annotations',
      title: 'Annotations, used sparingly',
      blocks: [
        {
          type: 'p',
          text: 'The annotations come from Swagger (`io.swagger.v3.oas.annotations`). Add them where they carry information a reader of the spec needs; an `@Operation(summary = "Get task")` on `getTask` only repeats the method name and adds noise to every controller.',
        },
        {
          type: 'compare',
          title: 'Documenting the same endpoint',
          left: {
            label: 'NestJS (@nestjs/swagger)',
            lang: 'ts',
            code: `@ApiTags('Tasks')
@ApiBearerAuth()
@Controller('api/projects/:projectId/tasks')
export class TasksController {
  @Post()
  @ApiOperation({ summary: 'Create a task in a project' })
  @ApiCreatedResponse({ type: TaskResponseDto })
  @ApiNotFoundResponse({ description: 'No such project' })
  create(@Param('projectId') projectId: string,
         @Body() dto: CreateTaskDto) { /* ... */ }
}`,
          },
          right: {
            label: 'Spring Boot (springdoc)',
            lang: 'java',
            verify: 'spring',
            file: 'TaskController.java',
            code: `package com.taskflow.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Tasks", description = "Tasks inside a project")
@SecurityRequirement(name = "bearer-jwt")
@RestController
@RequestMapping("/api/projects/{projectId}/tasks")
class TaskController {

    private final TaskService tasks;

    TaskController(TaskService tasks) {
        this.tasks = tasks;
    }

    @Operation(summary = "Create a task in a project",
            description = "The task starts in TODO. The caller becomes its owner.")
    @ApiResponse(responseCode = "201", description = "Task created")
    @ApiResponse(responseCode = "404", description = "No such project",
            content = @Content(mediaType = "application/problem+json",
                    schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TaskResponse create(@PathVariable long projectId, @Valid @RequestBody CreateTaskRequest request) {
        return tasks.create(projectId, request);
    }

    @GetMapping
    List<TaskResponse> search(@PathVariable long projectId, @ParameterObject TaskSearch search) {
        return tasks.search(projectId, search);
    }
}`,
            highlight: [22, 23, 34, 35, 36, 37, 38, 39, 40, 41, 47],
          },
          note: '`@ApiResponse` is repeatable, so no wrapper is needed. `@ParameterObject` documents each component of `TaskSearch` as a separate query parameter instead of one opaque object.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskDtos.java',
          code: `package com.taskflow.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;

enum TaskStatus { TODO, IN_PROGRESS, DONE }

record CreateTaskRequest(
        @Schema(example = "Prepare the sprint demo") @NotBlank @Size(max = 120) String title,
        @Schema(description = "Rough effort, whole hours", example = "3") @Positive Integer estimateHours,
        @Schema(description = "ISO-8601 date; today or later", example = "2026-12-15") LocalDate dueDate) {}

record TaskResponse(
        @Schema(accessMode = Schema.AccessMode.READ_ONLY, example = "42") long id,
        String title,
        TaskStatus status,
        LocalDate dueDate) {}

record TaskSearch(
        @Schema(description = "Filter by status") TaskStatus status,
        @Schema(description = "Tasks due on or before this date") LocalDate dueBefore,
        @Schema(defaultValue = "20", maximum = "100") Integer size) {}

@Service
class TaskService {

    TaskResponse create(long projectId, CreateTaskRequest request) {
        return new TaskResponse(42, request.title(), TaskStatus.TODO, request.dueDate());
    }

    List<TaskResponse> search(long projectId, TaskSearch search) {
        return List.of();
    }
}`,
          caption: 'Examples make Swagger UI\'s "Try it out" useful. Descriptions only where the name and type are not enough.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Hide what is not public',
          text: '`@Hidden` (on a controller, a method or an advice handler) removes it from the spec, for internal endpoints such as a webhook from a payment provider. It does not secure anything: hidden endpoints are still reachable.',
        },
      ],
    },
    {
      id: 'global-config',
      title: 'API info, security schemes and groups',
      blocks: [
        {
          type: 'p',
          text: 'Document-level information comes from an `OpenAPI` bean. Declare the JWT bearer scheme once in its components; endpoints refer to it by name with `@SecurityRequirement` (as `TaskController` does), or add it globally to every operation. `GroupedOpenApi` beans split one application into several specs, for example a public API and an admin API, each selectable in Swagger UI.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'OpenApiConfig.java',
          code: `package com.taskflow.api;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class OpenApiConfig {

    @Bean
    OpenAPI taskflowOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("TaskFlow API")
                        .version("1.4.0")
                        .description("Projects, tasks and comments.")
                        .contact(new Contact().name("TaskFlow team").email("api@taskflow.example")))
                .components(new Components()
                        .addSecuritySchemes("bearer-jwt", new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")));
    }

    @Bean
    GroupedOpenApi publicApi() {
        return GroupedOpenApi.builder()
                .group("public")
                .pathsToMatch("/api/**")
                .pathsToExclude("/api/admin/**")
                .build();
    }

    @Bean
    GroupedOpenApi adminApi() {
        return GroupedOpenApi.builder()
                .group("admin")
                .pathsToMatch("/api/admin/**")
                .build();
    }
}`,
          highlight: [23, 24, 25, 26, 27],
          caption: 'Models come from `io.swagger.v3.oas.models` (code), annotations from `io.swagger.v3.oas.annotations`. With groups, each spec is served at `/v3/api-docs/{group}`.',
        },
      ],
    },
    {
      id: 'securing-docs',
      title: 'Who can see the docs',
      blocks: [
        {
          type: 'p',
          text: 'The spec is a map of your API: every endpoint, parameter and error. springdoc enables it by default and logs a startup warning saying so, suggesting `springdoc.api-docs.enabled=false` for production. Decide per environment: public APIs often publish their spec on purpose; internal APIs usually expose it only in development and staging.',
        },
        {
          type: 'code',
          lang: 'yaml',
          code: `# application-prod.yml
springdoc:
  api-docs:
    enabled: false
  swagger-ui:
    enabled: false`,
          caption: 'Turning off the spec also makes Swagger UI useless; disable both explicitly so nobody is surprised.',
        },
        {
          type: 'p',
          text: 'With Spring Security on the classpath, every path requires authentication by default, including the docs. Where the docs should be reachable, permit their paths explicitly in the security filter chain; [How Spring Security works](/spring/security-architecture/) explains the chain itself.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package com.taskflow.api;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        return http
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/v3/api-docs/**", "/v3/api-docs.yaml",
                                "/swagger-ui.html", "/swagger-ui/**").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
                .build();
    }
}`,
          highlight: [16, 17],
          caption: 'The UI loads its config from `/v3/api-docs/swagger-config`, hence the `/**`. In prod, springdoc is disabled anyway, so these paths answer 404.',
        },
      ],
    },
    {
      id: 'code-first-contract-first',
      title: 'Code-first or contract-first',
      blocks: [
        {
          type: 'table',
          head: ['', 'Code-first (springdoc)', 'Contract-first (OpenAPI Generator)'],
          rows: [
            ['Source of truth', 'the Java controllers and DTOs', 'a hand-written `openapi.yaml`'],
            ['Workflow', 'write code, the spec is generated', 'agree on the spec, generate interfaces and DTOs, implement them'],
            ['Strengths', 'fast, the spec never drifts from the code', 'teams agree before coding; front end and back end work in parallel'],
            ['Weaknesses', 'the API design emerges from the implementation', 'generated code to live with; spec changes need regeneration'],
            ['Fits', 'one team owning the API and its client', 'public APIs, several consuming teams, API-first organisations'],
          ],
        },
        {
          type: 'p',
          text: 'In contract-first Spring projects, the OpenAPI Generator Gradle or Maven plugin (`org.openapi.generator`, generator `spring`) turns `openapi.yaml` into interfaces such as `TasksApi` with all the mapping annotations, and your controller implements them. Code-first teams often add the reverse safety net: export the generated spec in CI (springdoc has a Gradle plugin for that) and diff it against the previous release to catch breaking changes.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Typed clients for your React front end',
          text: 'The spec is what connects a Spring back end to a TypeScript front end. `npx openapi-typescript http://localhost:8080/v3/api-docs -o src/api/schema.d.ts` generates types for every path and schema, so a renamed field breaks the front-end build instead of production. This is where clean operation ids and accurate status codes pay off.',
        },
      ],
    },
  ],
  takeaways: [
    'springdoc-openapi 3.x is the OpenAPI generator for Spring Boot 4: add `springdoc-openapi-starter-webmvc-ui` and open `/swagger-ui.html`.',
    'Because Java types survive compilation, springdoc infers paths, parameters, schemas and validation constraints with no annotations.',
    'Annotate only what inference misses: summaries that add information, real status codes, examples, security requirements.',
    'Declare API info, the bearer JWT scheme and groups in `OpenAPI` and `GroupedOpenApi` beans.',
    'Decide per environment who sees the docs: disable springdoc in production or permit its paths deliberately.',
  ],
  interview: [
    {
      q: 'How do you document a Spring Boot REST API?',
      a: 'With springdoc-openapi, which generates an OpenAPI 3.1 document and Swagger UI from the controllers at runtime; for Boot 4 that is the 3.x line with the `springdoc-openapi-starter-webmvc-ui` starter. It infers paths, parameters and schemas, including Bean Validation constraints, so I only add `@Operation`, `@ApiResponse` and `@Schema` where they carry information, such as actual status codes, error responses and examples. Document-level info and the JWT security scheme go in an `OpenAPI` bean.',
    },
    {
      q: 'Code-first or contract-first: which do you prefer?',
      a: 'It depends on who consumes the API. For an API owned by one team with its own front end, code-first with springdoc is fast and the spec cannot drift from the code. For public APIs or several consuming teams, contract-first lets everyone review the design before implementation, and OpenAPI Generator produces Spring interfaces to implement. In both cases I check the spec into CI and diff it between releases to catch breaking changes.',
    },
    {
      q: 'Is it safe to expose Swagger UI in production?',
      a: 'It reveals the full map of the API, so for internal APIs I disable `springdoc.api-docs.enabled` and `springdoc.swagger-ui.enabled` in the production profile; springdoc even logs a warning recommending it. For public APIs the spec is often published on purpose, ideally as a static, reviewed document. Either way the docs are not a security control: hidden or undocumented endpoints must still be protected by Spring Security.',
    },
  ],
  quiz: [
    {
      q: 'Which springdoc line matches Spring Boot 4?',
      options: ['springdoc 1.x', 'springdoc 2.x', 'springdoc 3.x', 'Springfox 3'],
      answer: 2,
      explain: 'springdoc 3.x targets Boot 4, 2.x targets Boot 3, 1.x was for Boot 2. Springfox is no longer maintained and does not work with current Spring.',
    },
    {
      q: 'A record component is `@NotBlank @Size(max = 120) String title` and you add no OpenAPI annotation. What does the generated schema contain?',
      options: [
        'Only `type: string`',
        '`title` in `required` and `maxLength: 120`',
        'Nothing: records are not supported',
        'An error, because `@Schema` is mandatory',
      ],
      answer: 1,
      explain: 'springdoc reads Bean Validation constraints: `@NotBlank` makes the property required and `@Size` becomes length limits. This is the main difference from `@nestjs/swagger` without its CLI plugin.',
    },
    {
      q: 'A create endpoint returns `ResponseEntity.created(location).body(task)`. What response code does the generated spec show if you add nothing?',
      options: ['201', '200', 'Both 200 and 201', 'None'],
      answer: 1,
      explain: 'The status is decided at runtime inside the method, which springdoc cannot see. Declare it with `@ApiResponse(responseCode = "201")` or use `@ResponseStatus(CREATED)`, which springdoc reads.',
    },
    {
      q: 'You put `@Hidden` on an internal admin controller. What does it do?',
      options: [
        'Makes the endpoints return 404',
        'Removes the endpoints from the OpenAPI document; they are still reachable',
        'Requires the ADMIN role',
        'Disables Swagger UI',
      ],
      answer: 1,
      explain: '`@Hidden` only affects documentation. Access control belongs in Spring Security.',
    },
  ],
  sources: [
    { title: 'springdoc-openapi documentation', url: 'https://springdoc.org/' },
    { title: 'springdoc-openapi on GitHub', url: 'https://github.com/springdoc/springdoc-openapi' },
    { title: 'OpenAPI Specification 3.1', url: 'https://spec.openapis.org/oas/v3.1.0.html' },
    {
      title: 'Swagger annotations (swagger-core) wiki',
      url: 'https://github.com/swagger-api/swagger-core/wiki/Swagger-2.X---Annotations',
    },
  ],
  related: ['spring/rest-controllers', 'spring/validation', 'spring/error-handling', 'spring/security-architecture', 'spring/jwt-resource-server'],
  glossary: [
    {
      term: 'OpenAPI',
      definition: 'A standard, language-neutral description of an HTTP API (paths, parameters, schemas, security) in JSON or YAML, formerly known as Swagger.',
    },
    {
      term: 'springdoc-openapi',
      definition: 'The library that generates an OpenAPI document and Swagger UI from Spring MVC or WebFlux controllers at runtime.',
    },
    {
      term: 'Contract-first',
      definition: 'An API workflow where the OpenAPI document is written and agreed first, and server and client code are generated from it.',
    },
  ],
};

export default lesson;

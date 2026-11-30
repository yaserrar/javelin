import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'project-structure',
  title: 'Project structure',
  summary: 'Generate a Spring Boot 4 project with Initializr, read the layout it creates, place the main class so scanning works, organise TaskFlow by feature instead of by layer, and run, test and package it with Gradle.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Generate a project with Spring Initializr and recognise every file it creates',
    'Explain why the main class sits in the root package, and what happens to classes outside it',
    'Compare package-by-layer and package-by-feature, and organise TaskFlow by feature with package-private classes',
    'Decide where entities, repositories, services, DTOs and configuration live',
    'Run, test and package the application with the Gradle wrapper',
  ],
  prerequisites: ['spring/auto-configuration-and-starters', 'java/build-tools-maven-gradle', 'java/packages-and-access'],
  sections: [
    {
      id: 'initializr',
      title: 'Spring Initializr',
      blocks: [
        {
          type: 'p',
          text: 'Nobody writes a Spring Boot build from scratch. **Spring Initializr** (start.spring.io, also built into IntelliJ IDEA and VS Code) generates a project from a few choices: build tool, Java version, Boot version, coordinates and dependencies. It plays the role of `nest new`, except that you pick the starters up front.',
        },
        {
          type: 'table',
          head: ['Choice', 'TaskFlow', 'Notes'],
          rows: [
            ['Project', 'Gradle - Groovy', 'Gradle Kotlin DSL and Maven are equally valid; teams pick one'],
            ['Spring Boot', '4.2.0', 'Avoid `SNAPSHOT` versions'],
            ['Group / Artifact', '`com.taskflow` / `taskflow-api`', 'The group becomes the root package'],
            ['Packaging', 'Jar', 'An executable jar with Tomcat inside; War is for external servers'],
            ['Java', '21', 'The LTS this course targets'],
            ['Dependencies', 'Spring Web, Validation, Spring Data JPA, Flyway, PostgreSQL Driver, Security, Actuator, Testcontainers', 'Each one adds a starter and its test starter'],
          ],
        },
        {
          type: 'code',
          lang: 'bash',
          code: `curl https://start.spring.io/starter.zip \\
  -d type=gradle-project -d bootVersion=4.2.0 -d javaVersion=21 \\
  -d groupId=com.taskflow -d artifactId=taskflow-api -d packageName=com.taskflow \\
  -d dependencies=web,validation,data-jpa,flyway,postgresql,security,actuator,testcontainers \\
  -o taskflow-api.zip`,
          caption: 'The same thing from a terminal. "Spring Web" (`web`) generates `spring-boot-starter-webmvc` in Boot 4.',
        },
      ],
    },
    {
      id: 'layout',
      title: 'The generated layout',
      blocks: [
        {
          type: 'code',
          lang: 'text',
          code: `taskflow-api/
├── build.gradle                  dependencies and plugins
├── settings.gradle               rootProject.name = 'taskflow-api'
├── gradlew, gradlew.bat          the Gradle wrapper: always use it
├── gradle/wrapper/               pins the Gradle version for everyone
├── HELP.md, .gitignore, .gitattributes
└── src/
    ├── main/
    │   ├── java/com/taskflow/
    │   │   └── TaskflowApiApplication.java
    │   └── resources/
    │       ├── application.properties
    │       ├── db/migration/     Flyway migrations (V1__init.sql, ...)
    │       ├── static/           static web files (unused by a JSON API)
    │       └── templates/        server-side templates (unused by a JSON API)
    └── test/
        └── java/com/taskflow/
            ├── TaskflowApiApplicationTests.java
            ├── TestcontainersConfiguration.java
            └── TestTaskflowApiApplication.java`,
          caption: 'What start.spring.io generated for the choices above (Boot 4.2.0).',
        },
        {
          type: 'p',
          text: 'This is the standard Maven layout that Gradle also follows: production code in `src/main/java`, files copied to the classpath in `src/main/resources`, tests in `src/test/java`, and build output in `build/` (git-ignored). The `build.gradle` lists one starter per dependency you picked, a test starter for each, and no versions: the Boot plugin manages them. See [Build tools](/java/build-tools-maven-gradle/) for how the build itself works.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApiApplicationTests.java',
          code: `package com.taskflow;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class TaskflowApiApplicationTests {

    @Test
    void contextLoads() {
    }
}`,
          caption: 'The generated smoke test: it fails if the context cannot start (a missing bean, a bad property). Initializr adds `@Import(TestcontainersConfiguration.class)` when Testcontainers is selected, so the test gets a real PostgreSQL in Docker.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Switch to YAML on day one',
          text: 'Initializr creates `application.properties`. Renaming it to `application.yml` is common and fine; just don\'t keep both. Add `.env` to the generated `.gitignore`, which doesn\'t include it.',
        },
      ],
    },
    {
      id: 'main-class',
      title: 'The main class and component scanning',
      blocks: [
        {
          type: 'p',
          text: 'The class annotated `@SpringBootApplication` must sit in the **root package**, above all your other code. Component scanning starts from its package and covers the sub-packages; so do the defaults for JPA entity scanning and Spring Data repositories. A class outside that tree is invisible.',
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
          caption: 'Scans `com.taskflow`, `com.taskflow.task`, `com.taskflow.project`... but not `com.acme.shared`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '"Consider defining a bean of type ..."',
          text: 'If you move the main class into `com.taskflow.app`, beans in `com.taskflow.task` are no longer scanned, and startup fails with `Parameter 0 of constructor in ... required a bean of type \'...\' that could not be found`. Move the main class back up rather than adding `scanBasePackages`. And never use the default package (no `package` line): Boot would scan every jar on the classpath.',
        },
      ],
    },
    {
      id: 'by-feature',
      title: 'Package by layer or by feature',
      blocks: [
        {
          type: 'p',
          text: 'Tutorials usually package **by layer**: one package for controllers, one for services, one for repositories. It is easy to start with. As the app grows, every feature is spread across five packages, every class must be `public` so the layers can see each other, and nothing stops the invoices code from calling a tasks repository directly.',
        },
        {
          type: 'compare',
          title: 'The same TaskFlow code, two ways',
          left: {
            label: 'By layer',
            lang: 'text',
            code: `com.taskflow
├── controller
│   ├── ProjectController
│   └── TaskController
├── service
│   ├── ProjectService
│   └── TaskService
├── repository
│   ├── ProjectRepository
│   └── TaskRepository
├── entity
│   ├── Project
│   └── Task
└── dto
    ├── CreateTaskRequest
    └── TaskResponse`,
          },
          right: {
            label: 'By feature',
            lang: 'text',
            code: `com.taskflow
├── TaskflowApplication
├── project
│   ├── ProjectController
│   ├── ProjectService
│   ├── ProjectRepository
│   ├── Project
│   └── ProjectResponse
├── task
│   ├── TaskController
│   ├── TaskService
│   ├── TaskQueries        (public API)
│   ├── TaskRepository
│   ├── Task
│   └── CreateTaskRequest, TaskResponse
└── shared
    ├── config
    ├── errors
    └── security`,
          },
          note: 'By feature, a change to tasks touches one package, and most classes can be package-private. NestJS modules push you towards the right-hand shape; Spring does not, so you choose it.',
        },
        {
          type: 'p',
          text: 'Inside a feature package, only what other features need is `public`. Everything else is package-private, so the compiler enforces the boundary:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskQueries.java',
          code: `package com.taskflow.task;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;

@Entity
class Task {                                   // package-private entity
    @Id @GeneratedValue Long id;
    long projectId;
    boolean done;

    protected Task() {}
}

interface TaskRepository extends JpaRepository<Task, Long> { // package-private
    long countByProjectIdAndDoneFalse(long projectId);
}

@Service
public class TaskQueries {                     // the one public entry point for other features
    private final TaskRepository tasks;

    TaskQueries(TaskRepository tasks) {
        this.tasks = tasks;
    }

    public long openTaskCount(long projectId) {
        return tasks.countByProjectIdAndDoneFalse(projectId);
    }
}`,
          highlight: [10, 18, 23],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectService.java',
          code: `package com.taskflow.project;

import com.taskflow.task.TaskQueries;
import org.springframework.stereotype.Service;

@Service
class ProjectService {
    private final TaskQueries tasks;  // TaskRepository is not even visible from here

    ProjectService(TaskQueries tasks) {
        this.tasks = tasks;
    }

    boolean canArchive(long projectId) {
        return tasks.openTaskCount(projectId) == 0;
    }
}`,
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Spring Modulith',
          text: '**Spring Modulith** turns this convention into a checked rule. Each direct sub-package of the main package (`task`, `project`) is an *application module*; a test calling `ApplicationModules.of(TaskflowApplication.class).verify()` fails if one module reaches into another\'s internals or if modules depend on each other in a cycle. It also documents the modules and supports event-based communication between them. It is the closest thing to NestJS modules in the Spring world, and a good answer to "how do you keep a monolith modular?".',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          file: 'ModularityTests.java',
          code: `package com.taskflow;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModularityTests {

    @Test
    void modulesRespectTheirBoundaries() {
        ApplicationModules.of(TaskflowApplication.class).verify();
    }
}`,
          caption: 'Needs `spring-modulith-starter-test` (Initializr\'s "Spring Modulith" dependency adds it, with the Modulith BOM). Not on this course\'s verification classpath, so shown as an excerpt.',
        },
      ],
    },
    {
      id: 'where-things-live',
      title: 'Where entities, DTOs and services live',
      blocks: [
        {
          type: 'table',
          head: ['Kind of class', 'Where', 'Visibility'],
          rows: [
            ['Entity (`Task`)', 'Its feature package', 'Package-private when no other feature needs it'],
            ['Repository (`TaskRepository`)', 'Its feature package', 'Package-private: other features go through a service'],
            ['Service (`TaskService`, `TaskQueries`)', 'Its feature package', 'Public only for the methods other features call'],
            ['Controller', 'Its feature package (or a `web` sub-package if it grows)', 'Package-private is fine: Spring MVC finds it'],
            ['Request and response DTOs (records)', 'Next to the controller that uses them', 'Package-private unless shared'],
            ['Cross-cutting: error handling, security, Jackson and web config', '`shared` (or `common`, `config`)', 'Public where needed'],
            ['Flyway migrations', '`src/main/resources/db/migration`', 'Not Java'],
          ],
          caption: 'A good default. The layering rules themselves are in [Layered architecture](/principles/layered-architecture/).',
        },
        {
          type: 'p',
          text: 'Two rules keep this honest. DTOs never leak into the repository layer and entities never leave through the controller (see [DTOs and mapping](/spring/dtos-and-mapping/)). And a feature talks to another feature through its public service or through events, never through its repository. If you later want the domain isolated from Spring and JPA entirely, that is [Hexagonal architecture](/principles/hexagonal-architecture/).',
        },
      ],
    },
    {
      id: 'running',
      title: 'Running, testing and packaging',
      blocks: [
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew bootRun                          # compile and start the app
./gradlew bootRun --args='--spring.profiles.active=dev'
./gradlew test                             # run all tests
./gradlew bootTestRun                      # start TestTaskflowApiApplication (Testcontainers)
./gradlew bootJar                          # build/libs/taskflow-api-0.0.1-SNAPSHOT.jar
java -jar build/libs/taskflow-api-0.0.1-SNAPSHOT.jar`,
          caption: 'Use `./gradlew`, not a globally installed `gradle`: the wrapper guarantees the same Gradle version on every machine and in CI.',
        },
        {
          type: 'code',
          lang: 'text',
          code: ` :: Spring Boot ::                (v4.2.0)

INFO 4242 --- [taskflow-api] [main] com.taskflow.TaskflowApiApplication : Starting TaskflowApiApplication using Java 21.0.9 with PID 4242
INFO 4242 --- [taskflow-api] [main] com.taskflow.TaskflowApiApplication : The following 1 profile is active: "dev"
INFO 4242 --- [taskflow-api] [main] o.s.boot.tomcat.TomcatWebServer   : Tomcat initialized with port 8080 (http)
INFO 4242 --- [taskflow-api] [main] o.apache.catalina.core.StandardEngine : Starting Servlet engine: [Apache Tomcat/11.0.27]
INFO 4242 --- [taskflow-api] [main] o.f.core.internal.command.DbMigrate : Successfully applied 1 migration to schema "public", now at version v1 (execution time 00:00.012s)
INFO 4242 --- [taskflow-api] [main] o.s.boot.tomcat.TomcatWebServer   : Tomcat started on port 8080 (http) with context path '/'
INFO 4242 --- [taskflow-api] [main] com.taskflow.TaskflowApiApplication : Started TaskflowApiApplication in 2.1 seconds (process running for 2.4)`,
          caption: 'Illustrative startup log, shortened (timestamps removed, Hibernate and Hikari lines omitted). The Tomcat and "Started" lines have the exact Boot 4.2 wording; the app name in brackets comes from `spring.application.name`.',
        },
        {
          type: 'p',
          text: 'Two optional development helpers: `spring-boot-devtools` restarts the app when classes change (a `nest start --watch` equivalent), and `spring-boot-docker-compose` starts the services in your `compose.yaml` (PostgreSQL, for example) when the app starts and connects to them. Packaging the jar into an image is covered in [Packaging and Docker](/spring/docker-packaging/), and the full TaskFlow setup in [Create the project](/build/project-setup/).',
        },
      ],
    },
  ],
  takeaways: [
    'Generate projects with Spring Initializr; in Boot 4 each chosen dependency becomes a starter plus a test starter, with versions managed by the Boot plugin.',
    'Code in `src/main/java`, classpath files in `src/main/resources`, tests in `src/test/java`; always use the Gradle wrapper.',
    'Put the `@SpringBootApplication` class in the root package: scanning, entity scanning and repositories start from there.',
    'Package by feature and make most classes package-private; expose a small public service per feature. Spring Modulith can verify the boundaries.',
    '`./gradlew bootRun` runs, `test` tests, `bootJar` builds an executable jar you start with `java -jar`.',
  ],
  interview: [
    {
      q: 'How do you structure the packages of a Spring Boot application, and why?',
      a: 'By feature: a package per business capability such as `task` and `project`, containing its controller, service, repository, entity and DTOs, plus a small `shared` package for cross-cutting configuration. That keeps related code together, lets most classes be package-private so the compiler enforces boundaries, and makes a feature easy to extract later. Package by layer is fine for small apps, but it forces everything public and lets any feature call any repository. For larger monoliths I would add Spring Modulith to verify module dependencies in a test.',
    },
    {
      q: 'Why must the main application class be in the root package?',
      a: '`@SpringBootApplication` includes `@ComponentScan` with no base package, so scanning starts at the main class\'s package and covers its sub-packages. Auto-configured JPA entity scanning and Spring Data repository detection use the same base package. A component in a sibling or parent package is not found, which shows up as "required a bean of type ... that could not be found".',
    },
    {
      q: 'What does Spring Initializr generate, and what do you change first?',
      a: 'A Gradle or Maven build with the Boot plugin and one starter plus test starter per chosen dependency, the wrapper scripts, the main class, an `application.properties`, and a `contextLoads` test, plus Testcontainers wiring if selected. I usually switch to `application.yml`, add `.env` to `.gitignore`, create the feature packages, and add the first Flyway migration under `db/migration`.',
    },
  ],
  quiz: [
    {
      q: 'The main class is `com.taskflow.app.TaskflowApplication` and the service is `com.taskflow.task.TaskService`. What happens at startup?',
      options: [
        'It works: Spring scans the whole `com.taskflow` tree',
        '`TaskService` is not found, because scanning starts at `com.taskflow.app`',
        'Spring scans every package on the classpath',
        'It works only with Maven',
      ],
      answer: 1,
      explain: 'Scanning starts at the main class\'s package. `com.taskflow.task` is a sibling of `com.taskflow.app`, not a sub-package, so its beans are never registered.',
    },
    {
      q: 'What is the main benefit of packaging by feature in Spring?',
      options: [
        'Faster startup',
        'Related code stays together and most classes can be package-private, so boundaries are enforced by the compiler',
        'Spring requires it for component scanning',
        'It removes the need for services',
      ],
      answer: 1,
      explain: 'Scanning works with any structure under the root package. The gain is cohesion and encapsulation: package-private classes are invisible to other features.',
    },
    {
      q: 'Which command builds the executable jar with the Gradle wrapper?',
      options: ['`gradle build-jar`', '`./gradlew bootJar`', '`npm run build`', '`./gradlew run`'],
      answer: 1,
      explain: '`bootJar` (also run by `build`) creates a self-contained jar with the embedded Tomcat in `build/libs`. A system-wide `gradle` may be a different version than the one the project pins.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Structuring Your Code', url: 'https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html' },
    { title: 'Spring Initializr', url: 'https://start.spring.io' },
    { title: 'Spring Boot Gradle Plugin: Running your Application', url: 'https://docs.spring.io/spring-boot/gradle-plugin/running.html' },
    { title: 'Spring Modulith reference: Fundamentals', url: 'https://docs.spring.io/spring-modulith/reference/fundamentals.html' },
    { title: 'Spring Boot reference: Development-time Services (Docker Compose, Testcontainers)', url: 'https://docs.spring.io/spring-boot/reference/features/dev-services.html' },
  ],
  related: ['build/project-setup', 'principles/layered-architecture', 'java/packages-and-access', 'spring/docker-packaging'],
  glossary: [
    {
      term: 'Spring Initializr',
      definition: 'The project generator at start.spring.io (and in IDEs) that creates a Spring Boot build, main class and test from chosen options.',
    },
    {
      term: 'Package by feature',
      definition: 'Organising code into one package per business capability, each holding its own controller, service, repository and DTOs, instead of one package per technical layer.',
    },
    {
      term: 'Spring Modulith',
      definition: 'A Spring project that treats the main package\'s direct sub-packages as application modules and verifies their dependencies in tests.',
    },
  ],
};

export default lesson;

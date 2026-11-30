import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'project-setup',
  title: '1 · Create the project',
  summary: 'Install the tools, generate TaskFlow with Spring Initializr (Boot 4.2, Java 21, Gradle), start PostgreSQL with Docker Compose, run the empty API and get a first green health check.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Install a JDK 21, an IDE and Docker, and check each one from the terminal',
    'Generate a Spring Boot 4.2 project with the exact Initializr options TaskFlow uses, and know why each dependency is there',
    'Read every generated file, including the Testcontainers test setup',
    'Run PostgreSQL through `compose.yaml` and Spring Boot\'s Docker Compose support, then start the app with `./gradlew bootRun`',
    'Check the app with `/actuator/health` and make the first commit',
  ],
  prerequisites: ['spring/project-structure', 'java/build-tools-maven-gradle'],
  sections: [
    {
      id: 'what-you-build',
      title: 'What you will build',
      blocks: [
        {
          type: 'p',
          text: '**TaskFlow** is a small project tracker: users, projects, and tasks that belong to a project and can be assigned to a user. Over ten steps you take it from an empty folder to an API that is tested, secured with JWTs and packaged for production. The Spring lessons taught the concepts one at a time; here you apply them together, the way you would on day one of a new job.',
        },
        {
          type: 'table',
          head: ['Step', 'You add', 'You can then…'],
          rows: [
            ['1 · Create the project', 'Gradle build, PostgreSQL in Docker, `application.yml`', 'start the app and see it healthy'],
            ['2 · Domain model and migrations', 'entities, the first Flyway migration', 'see Hibernate validate your schema'],
            ['3 · Repositories', 'Spring Data repositories, a projection, a fetch join', 'read data without N+1 queries'],
            ['4 · Services and DTOs', 'services, records, business rules, a `Clock`', 'run the use cases in transactions'],
            ['5 · Controllers and validation', 'REST endpoints, Bean Validation', 'drive the API with HTTP'],
            ['6 – 10', 'error handling, tests, security, pagination, shipping', 'deploy it'],
          ],
        },
        {
          type: 'p',
          text: 'Each step ends with a **Check it works** block and a commit. If something breaks later, you can diff against the last step that worked. The code in every step is complete: when a file changes, the step shows the whole new file with the changed lines highlighted.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Build it, don\'t read it',
          text: 'Type the code (or at least paste it file by file) and run every check. The point of the capstone is that, at the end, you have built a Spring API with your own hands and you know where each piece goes.',
        },
      ],
    },
    {
      id: 'tools',
      title: 'Install the tools',
      blocks: [
        {
          type: 'p',
          text: 'You need three things. Gradle itself is **not** on the list: the project ships a Gradle wrapper (`./gradlew`) that downloads the right Gradle version, the way `npx` runs a pinned tool without a global install.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**A JDK 21.** Use Eclipse Temurin, the free OpenJDK build from Adoptium. macOS: `brew install --cask temurin@21`. Windows: `winget install EclipseAdoptium.Temurin.21.JDK`. Linux or any OS with SDKMAN: `sdk list java`, then `sdk install java` with the latest `21.x-tem` it lists. Why 21: it is the LTS (long-term support) release most Spring jobs run today, and the build file will ask for it by number.',
            '**An IDE.** IntelliJ IDEA (the free Community Edition is enough for this course) understands Gradle, Spring and JPA out of the box. If you prefer VS Code, install the *Extension Pack for Java* and the *Spring Boot Extension Pack*. Open the project folder, not a single file, so the IDE imports the Gradle build.',
            '**Docker** with Compose v2: Docker Desktop on macOS and Windows, Docker Engine plus the compose plugin on Linux. TaskFlow runs PostgreSQL in a container in development and in tests, so you never install a database on your machine.',
          ],
        },
        {
          type: 'code',
          lang: 'bash',
          code: `java -version
docker compose version`,
          output: `openjdk version "21.0.x" ... LTS
OpenJDK Runtime Environment Temurin-21.0.x+... (build 21.0.x+...-LTS)
OpenJDK 64-Bit Server VM Temurin-21.0.x+... (build 21.0.x+...-LTS, mixed mode, sharing)
Docker Compose version v2.x.x`,
          caption: 'Any 21.0.x update is fine. What matters is the `21` and that Docker answers (start Docker Desktop first).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Several JDKs on one machine',
          text: 'If `java -version` prints 17 or 25, the build still works: the `toolchain` block in `build.gradle` makes Gradle look for an installed JDK 21 and compile with it. It does not download one for you, so if no JDK 21 is installed the build stops with "Cannot find a Java installation on your machine … matching languageVersion=21". Install Temurin 21 and run the command again.',
        },
      ],
    },
    {
      id: 'initializr',
      title: 'Generate the project with Spring Initializr',
      blocks: [
        {
          type: 'p',
          text: 'Open [start.spring.io](https://start.spring.io) (or *File › New › Project › Spring Boot* in IntelliJ IDEA, *Spring Initializr: Create a Gradle Project* in VS Code) and fill in exactly this:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Project:** Gradle - Groovy. **Language:** Java. **Spring Boot:** 4.2.0 (never a `SNAPSHOT`).',
            '**Group:** `dev.taskflow`. **Artifact:** `taskflow`. **Name:** `taskflow`. **Package name:** `dev.taskflow`.',
            '**Packaging:** Jar. **Java:** 21. **Configuration:** Properties (you switch to YAML in a minute).',
            '**Dependencies:** Spring Web, Validation, Spring Data JPA, Flyway Migration, PostgreSQL Driver, Docker Compose Support, Spring Boot Actuator, Testcontainers.',
            'Click **Generate**, unzip `taskflow.zip` where you keep your projects, and open the `taskflow` folder in your IDE.',
          ],
        },
        {
          type: 'table',
          head: ['Dependency', 'Gradle line it generates', 'Why TaskFlow needs it'],
          rows: [
            ['Spring Web', '`spring-boot-starter-webmvc`', 'Spring MVC and an embedded Tomcat: the REST controllers of step 5'],
            ['Validation', '`spring-boot-starter-validation`', 'Bean Validation (`@NotBlank`, `@Size`) on request records'],
            ['Spring Data JPA', '`spring-boot-starter-data-jpa`', 'Hibernate and Spring Data repositories (steps 2 and 3)'],
            ['Flyway Migration', '`spring-boot-starter-flyway`, `flyway-database-postgresql`', 'versioned SQL migrations; the second artifact is Flyway\'s PostgreSQL support'],
            ['PostgreSQL Driver', '`runtimeOnly \'org.postgresql:postgresql\'`', 'the JDBC driver; only needed at run time, your code never imports it'],
            ['Docker Compose Support', '`developmentOnly \'org.springframework.boot:spring-boot-docker-compose\'`', 'starts `compose.yaml` when you run the app and wires the database for you'],
            ['Spring Boot Actuator', '`spring-boot-starter-actuator`', '`/actuator/health` today, probes and metrics in step 10'],
            ['Testcontainers', '`spring-boot-testcontainers`, `testcontainers-postgresql`', 'a real PostgreSQL in Docker for every test run (steps 3 and 7)'],
          ],
          caption: 'Boot 4 uses modular starters, so "Spring Web" now means `spring-boot-starter-webmvc`. Each starter also gets a matching `-test` starter.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `curl https://start.spring.io/starter.zip \\
  -d type=gradle-project -d language=java -d bootVersion=4.2.0 -d javaVersion=21 \\
  -d groupId=dev.taskflow -d artifactId=taskflow -d name=taskflow -d packageName=dev.taskflow \\
  -d packaging=jar \\
  -d dependencies=web,validation,data-jpa,flyway,postgresql,docker-compose,actuator,testcontainers \\
  -o taskflow.zip
unzip taskflow.zip -d taskflow && cd taskflow`,
          caption: 'The same project from a terminal. Handy in a README or when you create the tenth service of the year.',
        },
        {
          type: 'p',
          text: 'Three things are left out on purpose. **Spring Security** waits until step 8: on the classpath it locks every endpoint behind a login, which would get in the way of steps 2 to 7. **Lombok** is popular, but it hides the getters and constructors that you should see while you learn; Java records already remove most of the boilerplate. **DevTools** (automatic restart) is nice to have; add it later if you want it. Gradle Groovy matches what most Spring tutorials and Initializr examples show; the Kotlin DSL (`build.gradle.kts`) and Maven are equally valid choices in a team.',
        },
      ],
    },
    {
      id: 'generated',
      title: 'What Initializr generated',
      blocks: [
        {
          type: 'code',
          lang: 'text',
          code: `taskflow/
├── build.gradle              plugins, Java 21 toolchain, dependencies
├── settings.gradle           rootProject.name = 'taskflow'
├── gradlew, gradlew.bat      the Gradle wrapper (always use it)
├── gradle/wrapper/           pins the Gradle version (9.9.2) for everyone
├── compose.yaml              a PostgreSQL service for development
├── HELP.md, .gitignore, .gitattributes
└── src/
    ├── main/
    │   ├── java/dev/taskflow/TaskflowApplication.java
    │   └── resources/application.properties
    └── test/
        └── java/dev/taskflow/
            ├── TaskflowApplicationTests.java
            ├── TestcontainersConfiguration.java
            └── TestTaskflowApplication.java`,
          caption: 'Because you chose Docker Compose Support and PostgreSQL, Initializr also wrote a `compose.yaml`.',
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

repositories {
	mavenCentral()
}

dependencies {
	implementation 'org.springframework.boot:spring-boot-starter-actuator'
	implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
	implementation 'org.springframework.boot:spring-boot-starter-flyway'
	implementation 'org.springframework.boot:spring-boot-starter-validation'
	implementation 'org.springframework.boot:spring-boot-starter-webmvc'
	implementation 'org.flywaydb:flyway-database-postgresql'
	developmentOnly 'org.springframework.boot:spring-boot-docker-compose'
	runtimeOnly 'org.postgresql:postgresql'
	testImplementation 'org.springframework.boot:spring-boot-starter-actuator-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-data-jpa-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-flyway-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-validation-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
	testImplementation 'org.springframework.boot:spring-boot-testcontainers'
	testImplementation 'org.testcontainers:testcontainers-junit-jupiter'
	testImplementation 'org.testcontainers:testcontainers-postgresql'
	testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
	useJUnitPlatform()
}`,
          caption: 'Keep it as generated. No version numbers on the dependencies: the Boot plugin and the dependency-management plugin pin every one of them to versions tested with Boot 4.2.0.',
        },
        {
          type: 'compare',
          title: 'Dependency scopes, from npm to Gradle',
          left: {
            label: 'package.json',
            lang: 'json',
            code: `{
  "dependencies": {
    "@nestjs/core": "^11.0.0",
    "pg": "^8.13.0"
  },
  "devDependencies": {
    "jest": "^30.0.0",
    "testcontainers": "^11.0.0"
  }
}`,
          },
          right: {
            label: 'build.gradle',
            lang: 'gradle',
            code: `implementation 'org.springframework.boot:spring-boot-starter-webmvc'
runtimeOnly 'org.postgresql:postgresql'
developmentOnly 'org.springframework.boot:spring-boot-docker-compose'
testImplementation 'org.testcontainers:testcontainers-postgresql'`,
          },
          note: 'Gradle has finer scopes than npm. `implementation`: compile and run. `runtimeOnly`: on the classpath when running, invisible to your code (you can\'t import the driver by accident). `developmentOnly`: only for `bootRun`, never packaged in the jar. `testImplementation`: tests only.',
        },
        {
          type: 'p',
          text: 'The main class is the one Initializr always writes. It must stay in the root package `dev.taskflow`: component scanning, entity scanning and repository scanning all start from its package, so every feature package you add (`dev.taskflow.task`, `dev.taskflow.project`, …) sits below it. See [Project structure](/spring/project-structure/#main-class).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApplication.java',
          code: `package dev.taskflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class TaskflowApplication {

    public static void main(String[] args) {
        SpringApplication.run(TaskflowApplication.class, args);
    }
}`,
          caption: '`src/main/java/dev/taskflow/TaskflowApplication.java`, unchanged.',
        },
        {
          type: 'p',
          text: 'Selecting Testcontainers generated three test files. `TestcontainersConfiguration` declares a PostgreSQL container as a bean; `@ServiceConnection` tells Boot to build the `DataSource` from that container, so tests need no URL or password. Make two edits to it: pin the image to the same version as development (`postgres:18-alpine` instead of `postgres:latest`), and make the class `public`, because the repository test of step 3 lives in another package and imports it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TestcontainersConfiguration.java',
          code: `package dev.taskflow;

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
          highlight: [10, 15],
          caption: '`src/test/java/dev/taskflow/TestcontainersConfiguration.java`. `latest` changes under your feet; a pinned tag makes builds repeatable.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApplicationTests.java',
          code: `package dev.taskflow;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
class TaskflowApplicationTests {

    @Test
    void contextLoads() {
    }
}`,
          caption: 'The smoke test: it starts the whole application against a container and fails if any bean, property or migration is wrong.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TestTaskflowApplication.java',
          code: `package dev.taskflow;

import org.springframework.boot.SpringApplication;

public class TestTaskflowApplication {

    public static void main(String[] args) {
        SpringApplication.from(TaskflowApplication::main).with(TestcontainersConfiguration.class).run(args);
    }
}`,
          caption: 'Runs the real app with a Testcontainers database instead of `compose.yaml` (`./gradlew bootTestRun`). You won\'t need it, but now you know what it is.',
        },
      ],
    },
    {
      id: 'database',
      title: 'PostgreSQL with Docker Compose, and application.yml',
      blocks: [
        {
          type: 'p',
          text: 'Initializr\'s `compose.yaml` uses `postgres:latest` and placeholder names. Replace it with this:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'compose.yaml',
          code: `services:
  postgres:
    image: 'postgres:18-alpine'
    environment:
      - 'POSTGRES_DB=taskflow'
      - 'POSTGRES_USER=taskflow'
      - 'POSTGRES_PASSWORD=secret'
    ports:
      - '5432'`,
          caption: 'Same image as the tests. `\'5432\'` without a host part publishes the container port on a random free port of your machine.',
        },
        {
          type: 'p',
          text: 'You never start this file yourself. Because `spring-boot-docker-compose` is on the development classpath, `./gradlew bootRun` finds `compose.yaml` in the working directory, runs `docker compose up`, waits until PostgreSQL accepts connections, and reads the mapped port and credentials from Docker. It recognises the service by its **image name** (`postgres`) and creates the connection details for the `DataSource` from them. That is why there is no `spring.datasource.url` anywhere, and why the random port is fine: it can\'t clash with a PostgreSQL you already run on 5432. When the app stops, Boot runs `docker compose stop`, so your data survives a restart; `docker compose down` deletes the container and its data.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Only in development',
          text: 'Docker Compose support is `developmentOnly`: it is not in the packaged jar, and it is switched off in tests (they use Testcontainers). In production you will set `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD` as environment variables (step 10).',
        },
        {
          type: 'p',
          text: 'Now switch the configuration to YAML: delete `src/main/resources/application.properties` and create `application.yml` next to it. Don\'t keep both files; both are read and the result is confusing.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  application:
    name: taskflow
  jpa:
    open-in-view: false`,
          caption: '`src/main/resources/application.yml`. Step 2 adds one more line.',
        },
        {
          type: 'p',
          text: '`open-in-view: false` turns off **Open Session in View**, which Boot still enables by default (and warns about at startup). With it on, a database connection stays open for the whole HTTP request so lazy associations can load while JSON is written. That hides N+1 queries and holds connections longer than needed. With it off, data loading happens in services, inside transactions, which is how TaskFlow is designed from step 4. See [Fetching and N+1](/spring/fetching-and-n-plus-one/#lazy-initialization).',
        },
      ],
    },
    {
      id: 'run-it',
      title: 'Run it and check it',
      blocks: [
        {
          type: 'p',
          text: 'Start Docker, then run the app from the project folder:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew bootRun`,
          output: `> Task :bootRun
 :: Spring Boot ::                (v4.2.0)
... Starting TaskflowApplication using Java 21.0.x
... Found 0 JPA repository interfaces.
... Tomcat initialized with port 8080 (http)
... Database: jdbc:postgresql://…:<random port>/taskflow (PostgreSQL 18.x)
... WARN ... DbValidate : No migrations found. Are your locations set up correctly?
... Schema "public" is up to date. No migration necessary.
... Exposing 1 endpoint beneath base path '/actuator'
... Tomcat started on port 8080 (http) with context path '/'
... Started TaskflowApplication in 1.8 seconds`,
          caption: 'Trimmed. Before these lines you see Docker Compose creating and starting `taskflow-postgres-1`; the first run also downloads Gradle, the dependencies and the image, so it takes a few minutes.',
        },
        {
          type: 'p',
          text: 'Read the log top to bottom, it tells the startup story: Spring Data scans for repositories (none yet), Tomcat takes port 8080, Flyway connects to PostgreSQL, finds no migration (the warning is expected until step 2) and creates its `flyway_schema_history` table, Hibernate starts, Actuator exposes its endpoints. The process keeps running, like `nest start`. In a second terminal:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `curl -i localhost:8080/actuator/health`,
          output: `HTTP/1.1 200
Content-Type: application/vnd.spring-boot.actuator.v3+json

{"groups":["liveness","readiness"],"status":"UP"}`,
          caption: '`UP` means the app and its database health checks pass. The `liveness` and `readiness` groups are the probes a container platform will call in step 10.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Check it works:** `curl localhost:8080/actuator/health` answers `"status":"UP"`.',
            '`docker compose ps` lists `taskflow-postgres-1` as running, with a random host port.',
            'Stop the app with `Ctrl+C`: the log ends with Compose stopping the container.',
            'Run `./gradlew test`: the generated `contextLoads` test starts a PostgreSQL container, boots the whole application against it and ends with `BUILD SUCCESSFUL`.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'When it doesn\'t start',
          text: '"Port 8080 was already in use": another app holds it; stop it or run `./gradlew bootRun --args=\'--server.port=8081\'`. An error mentioning `docker` or "Docker is not running": start Docker Desktop. `Cannot find a Java installation … languageVersion=21`: install a JDK 21 (see above). Read the **first** `Caused by:` of a stack trace; the rest is Spring explaining where it was when it happened.',
        },
      ],
    },
    {
      id: 'git',
      title: 'Ignore files and commit',
      blocks: [
        {
          type: 'p',
          text: 'The generated `.gitignore` already excludes `build/`, `.gradle/` and the IDE folders. Keep `gradlew`, `gradlew.bat` and `gradle/wrapper/` in git: they are what makes "clone and run" work on any machine, CI included. Add two lines for files you will create later:',
        },
        {
          type: 'code',
          lang: 'text',
          file: '.gitignore (append)',
          code: `### Local configuration and logs ###
.env
*.log`,
          caption: '`.env` will hold the JWT secret in step 8. Secrets never go in git.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `git init
git add .
git commit -m "Create TaskFlow with Spring Initializr"`,
          caption: '`.gitattributes` (generated) keeps `gradlew` with Unix line endings even when someone commits from Windows.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** an empty but real Spring Boot 4.2 service: Gradle build, PostgreSQL in Docker wired automatically, YAML configuration, a health endpoint and a passing context test. **Next**, in [Domain model and migrations](/build/domain-and-migrations/), you create the tables with Flyway and map them to JPA entities.',
        },
      ],
    },
  ],
  takeaways: [
    'TaskFlow is generated with Initializr: Gradle Groovy, Boot 4.2.0, Java 21, Jar, and eight dependencies; Security comes later on purpose.',
    'The Gradle wrapper and the Java toolchain make the build reproducible: no global Gradle, and the JDK 21 is chosen by the build, not by your `PATH`.',
    '`spring-boot-docker-compose` starts `compose.yaml` on `bootRun` and creates the database connection from the container, random port included; it is development-only.',
    'Pin the PostgreSQL image (`postgres:18-alpine`) in both `compose.yaml` and the Testcontainers configuration so dev and tests run the same database.',
    'Turn off `spring.jpa.open-in-view` from day one; load data in services instead.',
    '`/actuator/health` returning `UP` and a green `./gradlew test` are the first two checks of any Spring service.',
  ],
  interview: [
    {
      q: 'Walk me through how you would start a new Spring Boot service.',
      a: 'I generate it with Spring Initializr: Gradle or Maven, the current Boot release, the LTS Java version, and only the starters I need, typically web, validation, data JPA, Flyway, the database driver, Actuator and Testcontainers. I commit the wrapper so everyone and CI use the same build tool version, switch configuration to YAML, disable open-in-view, and add a local database with Docker Compose. Before writing features I check that the app starts, that `/actuator/health` is up and that the generated context test passes against a real database in a container.',
    },
    {
      q: 'What is the difference between `implementation`, `runtimeOnly` and `developmentOnly` in a Spring Boot Gradle build?',
      a: '`implementation` dependencies are on the compile and runtime classpath. `runtimeOnly` ones are only there at run time, which is right for a JDBC driver: the code talks to `javax.sql.DataSource` and can\'t import vendor classes by accident. `developmentOnly` is a configuration added by the Spring Boot Gradle plugin for things like DevTools or Docker Compose support: they are on the classpath for `bootRun` but excluded from the jar, so they never reach production.',
    },
    {
      q: 'How does Spring Boot connect to a database started by Docker Compose without any URL in the configuration?',
      a: 'With `spring-boot-docker-compose` on the classpath, Boot runs `docker compose up` for the `compose.yaml` in the working directory, waits for the containers to be ready and asks Docker for each service\'s mapped ports. It matches services by image name, for example `postgres`, and registers `ConnectionDetails` beans built from the container\'s port and environment variables. The JDBC auto-configuration uses those connection details instead of `spring.datasource.*`, so a random host port works.',
    },
    {
      q: 'Why would you disable `spring.jpa.open-in-view`?',
      a: 'Open Session in View keeps the persistence context and a connection open until the response is written, so lazy associations load during JSON serialisation. That hides N+1 queries in the view layer, ties connections to slow clients and blurs the transaction boundary. With it off, a `LazyInitializationException` tells you immediately that the service didn\'t load what the response needs, and you fix it with a fetch join or a DTO projection.',
    },
  ],
  quiz: [
    {
      q: 'In Boot 4, which Gradle dependency does Initializr\'s "Spring Web" add?',
      options: [
        '`spring-boot-starter-web`',
        '`spring-boot-starter-webmvc`',
        '`spring-webmvc` with an explicit version',
        '`spring-boot-starter-webflux`',
      ],
      answer: 1,
      explain: 'Boot 4 split the starters into modules and renamed the servlet web starter to `spring-boot-starter-webmvc`. `spring-boot-starter-web` is the Boot 3 name, and WebFlux is the reactive stack, a different dependency.',
    },
    {
      q: 'What does `ports: - \'5432\'` (no host part) do in `compose.yaml`?',
      options: [
        'Publishes the container\'s 5432 on 5432 of your machine',
        'Publishes the container\'s 5432 on a random free port of your machine',
        'Keeps the port private to the Docker network',
        'It is invalid; Compose needs `host:container`',
      ],
      answer: 1,
      explain: 'A single port publishes the container port on an ephemeral host port. Spring Boot\'s Docker Compose support reads the mapping from Docker, so the app connects anyway, and it can\'t clash with a local PostgreSQL on 5432.',
    },
    {
      q: 'You run `./gradlew bootJar` and deploy the jar. Is `spring-boot-docker-compose` inside it?',
      options: [
        'Yes, but it does nothing without a `compose.yaml`',
        'Yes, and it tries to start Docker in production',
        'No, `developmentOnly` dependencies are excluded from the jar',
        'Only if the `prod` profile is active',
      ],
      answer: 2,
      explain: 'The Spring Boot Gradle plugin adds the `developmentOnly` configuration to `bootRun`\'s classpath and leaves it out of `bootJar`. Profiles have nothing to do with which jars are packaged.',
    },
    {
      q: 'Your colleague has only JDK 25 installed and runs `./gradlew bootRun` on TaskFlow. What happens?',
      options: [
        'It compiles with Java 25, which is newer, so it works',
        'Gradle downloads JDK 21 automatically',
        'The build fails because the toolchain asks for Java 21 and none is installed',
        'Spring Boot refuses to start on Java 25',
      ],
      answer: 2,
      explain: 'The `toolchain` block pins the compiler and runtime to Java 21. Gradle looks for an installed JDK 21; without a toolchain resolver plugin (Initializr doesn\'t add one) it does not download it and fails. Boot 4.2 itself runs fine on 25.',
    },
  ],
  sources: [
    { title: 'Spring Initializr', url: 'https://start.spring.io' },
    {
      title: 'Spring Boot reference: Development-time services (Docker Compose support)',
      url: 'https://docs.spring.io/spring-boot/reference/features/dev-services.html',
    },
    {
      title: 'Spring Boot Gradle plugin: Running your application with Gradle',
      url: 'https://docs.spring.io/spring-boot/gradle-plugin/running.html',
    },
    { title: 'Spring Boot reference: Actuator endpoints', url: 'https://docs.spring.io/spring-boot/reference/actuator/endpoints.html' },
    { title: 'Eclipse Temurin releases (Adoptium)', url: 'https://adoptium.net/temurin/releases/' },
  ],
  related: ['spring/project-structure', 'spring/auto-configuration-and-starters', 'spring/configuration-and-profiles', 'java/build-tools-maven-gradle'],
  glossary: [
    {
      term: 'Service connection',
      definition: 'Connection details (host, port, credentials) that Spring Boot creates from a running container, via Docker Compose support or `@ServiceConnection`, instead of reading `spring.datasource.*` properties.',
    },
    {
      term: 'developmentOnly',
      definition: 'A Gradle configuration added by the Spring Boot plugin: its dependencies are on the classpath for `bootRun` but are not packaged into the executable jar.',
    },
  ],
};

export default lesson;

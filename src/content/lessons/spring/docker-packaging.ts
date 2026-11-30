import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'docker-packaging',
  title: 'Packaging and Docker',
  summary: 'Ship a Spring Boot service as a container: the executable jar and its layers, a multi-stage Dockerfile with a JRE and a non-root user, Buildpacks, JVM memory in containers, faster startup with CDS and the AOT cache, native images in brief, graceful shutdown, health checks and configuration from environment variables, plus Docker Compose for local development.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Build the executable jar and explain its layout and layers',
    'Write a multi-stage Dockerfile: JDK build stage, JRE runtime, non-root user, exec-form entrypoint',
    'Size the JVM for a container memory limit and recognise an OOM kill',
    'Choose between a Dockerfile, Buildpacks, CDS/AOT cache and GraalVM native images',
    'Run the container with graceful shutdown, probes, environment configuration and Docker Compose',
  ],
  prerequisites: ['java/build-tools-maven-gradle', 'spring/configuration-and-profiles', 'spring/actuator-and-observability'],
  sections: [
    {
      id: 'executable-jar',
      title: 'The executable jar',
      blocks: [
        {
          type: 'p',
          text: 'A Node image needs the runtime, your code and `node_modules`. A Spring Boot application packs the last two into one file: the Gradle task `bootJar` (Maven: `package`) produces an **executable jar** with your classes, every dependency jar and a small launcher. Any machine with a Java runtime runs it with `java -jar`.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew bootJar                  # build/libs/taskflow-1.4.0.jar
java -jar build/libs/taskflow-1.4.0.jar --spring.profiles.active=prod

# What is inside
unzip -l build/libs/taskflow-1.4.0.jar | head
#   META-INF/MANIFEST.MF                  Main-Class: org.springframework.boot.loader.launch.JarLauncher
#   org/springframework/boot/loader/...   the launcher
#   BOOT-INF/classes/...                  your code and application.yml
#   BOOT-INF/lib/*.jar                    dependencies, nested as-is
#   BOOT-INF/layers.idx                   the layer index (next section)`,
          caption: 'Checked on Boot 4.2: the manifest names `JarLauncher` as `Main-Class` and your `@SpringBootApplication` class as `Start-Class`. The Gradle `build` task also produces a `-plain.jar` without dependencies, which is not runnable.',
        },
        {
          type: 'p',
          text: 'Running the jar as-is works, but it is not the best shape for a container: every build changes the whole 30-80 MB file, so every image push and pull moves all of it, and reading classes from nested jars costs a little startup time. Boot fixes both with **layers** and **extraction**.',
        },
      ],
    },
    {
      id: 'layers',
      title: 'Layers and extraction',
      blocks: [
        {
          type: 'p',
          text: 'Docker images are stacks of layers, and a layer is rebuilt and re-uploaded only if it changed. Your dependencies change rarely, your code on every commit. The jar contains a `layers.idx` that sorts its content into four layers, from least to most likely to change, and the `tools` jar mode extracts them:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `$ java -Djarmode=tools -jar taskflow-1.4.0.jar list-layers
dependencies
spring-boot-loader
snapshot-dependencies
application

$ java -Djarmode=tools -jar taskflow-1.4.0.jar extract --layers --destination extracted
$ ls extracted/dependencies/lib | head -3
commons-logging-1.4.0.jar
jakarta.annotation-api-3.0.0.jar
jspecify-1.0.1.jar
$ ls extracted/application
taskflow-1.4.0.jar`,
          caption: 'Output checked on Boot 4.2. The extracted `taskflow-1.4.0.jar` holds only your code, plus a manifest `Class-Path` pointing at `lib/`.',
        },
        {
          type: 'p',
          text: 'When the four directories are copied into the same folder, `java -jar taskflow-1.4.0.jar` starts the application from plain files: no nested-jar loading, and a layout that class data sharing and the AOT cache can use (later in this lesson). `extract` without `--layers` produces the same layout in one directory, which is what you want on a VM.',
        },
      ],
    },
    {
      id: 'dockerfile',
      title: 'A production Dockerfile',
      blocks: [
        {
          type: 'p',
          text: 'A **multi-stage** build compiles in one image and copies only the result into a smaller one. Build with the **JDK** (compiler, Gradle), run with the **JRE**: no compiler, no build tool and no source code in what you ship.',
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
RUN --mount=type=cache,target=/root/.gradle ./gradlew dependencies --no-daemon > /dev/null
COPY src src
RUN --mount=type=cache,target=/root/.gradle ./gradlew bootJar --no-daemon \\
 && cp build/libs/*.jar application.jar \\
 && java -Djarmode=tools -jar application.jar extract --layers --destination extracted

# ---- 2. Run: JRE only, non-root, one COPY per layer
FROM eclipse-temurin:21-jre
RUN groupadd --system --gid 10001 spring \\
 && useradd --system --uid 10001 --gid spring --no-create-home spring
WORKDIR /app
COPY --from=build /workspace/extracted/dependencies/ ./
COPY --from=build /workspace/extracted/spring-boot-loader/ ./
COPY --from=build /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build /workspace/extracted/application/ ./
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-XX:+ExitOnOutOfMemoryError", "-jar", "application.jar"]`,
          highlight: [4, 8, 11, 12, 15, 16, 19, 23, 25],
          caption: 'Not built here (no Docker in this environment); it follows the layered Dockerfile in the Spring Boot reference, with a build stage added. The `RUN --mount=type=cache` lines need BuildKit, the default builder in current Docker.',
        },
        {
          type: 'list',
          items: [
            '**Layer order is cache order**: build files and `gradlew dependencies` before `COPY src`, so a code change doesn\'t re-download dependencies; in the runtime stage, dependencies before application, so a code change only ships the small last layer.',
            '**Non-root**: if the application is compromised, the attacker is not root in the container. A numeric `USER` also lets Kubernetes verify `runAsNonRoot`. The files stay owned by root, so the app can\'t modify its own code.',
            '**Exec form** `ENTRYPOINT ["java", ...]` makes `java` process 1, so it receives the `SIGTERM` that starts graceful shutdown. The shell form `ENTRYPOINT java -jar ...` puts `/bin/sh` in front, which doesn\'t forward the signal: the app is killed after the grace period, mid-request. Node has the same trap with `npm start`.',
            '**Pin versions** (`eclipse-temurin:21.0.13_9-jre`, or a digest) for reproducible builds, and rebuild regularly for security patches.',
            'Add a `.dockerignore` with `build/`, `.gradle/` and `.git/`, so the build context stays small and local artifacts never leak into the image.',
          ],
        },
        {
          type: 'compare',
          title: 'The same idea in Node',
          left: {
            label: 'Node (NestJS)',
            lang: 'dockerfile',
            code: `FROM node:24 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
USER node
CMD ["node", "dist/main.js"]`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'dockerfile',
            code: `FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace
COPY . .
RUN ./gradlew bootJar --no-daemon \\
 && cp build/libs/*.jar application.jar \\
 && java -Djarmode=tools -jar application.jar \\
      extract --layers --destination extracted

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /workspace/extracted/dependencies/ ./
COPY --from=build /workspace/extracted/application/ ./
USER 10001
ENTRYPOINT ["java", "-jar", "application.jar"]`,
          },
          note: 'A simplified sketch to compare shapes (it skips two layers and the user creation; use the full version above). `node_modules` maps to the `dependencies` layer and `dist` to `application`.',
        },
      ],
    },
    {
      id: 'jvm-in-containers',
      title: 'The JVM inside a memory limit',
      blocks: [
        {
          type: 'p',
          text: 'The JVM reads the container\'s limits (container support has been on by default since JDK 10). Without flags, it sets the **maximum heap to 25%** of the memory limit (`MaxRAMPercentage` defaults to 25, checked on JDK 21). In a 1 GB container that is a 256 MB heap and 750 MB mostly unused: the classic "Java needs so much memory" complaint is often this default.',
        },
        {
          type: 'table',
          head: ['Memory in a JVM process', 'Roughly'],
          rows: [
            ['Heap (`-Xmx` or `MaxRAMPercentage`)', 'Your objects: the biggest part'],
            ['Metaspace', 'Class metadata: 100-200 MB for a typical Spring app'],
            ['Thread stacks', 'About 1 MB reserved per platform thread (200 Tomcat threads...); virtual threads keep theirs on the heap'],
            ['Code cache, GC structures, direct buffers', 'Tens of MB'],
          ],
        },
        {
          type: 'list',
          items: [
            '`-XX:MaxRAMPercentage=75` is a common starting point for containers of 1 GB or more; go lower (60-70) for small limits, where non-heap memory is a bigger share. Then measure `jvm.memory.used` in your metrics.',
            'Two different failures: a Java `OutOfMemoryError` (the heap is full; `-XX:+ExitOnOutOfMemoryError` makes the container restart instead of limping) and an **OOM kill** by the kernel (the whole process exceeded the limit; exit code 137, `OOMKilled` in Kubernetes), which means non-heap memory had no room.',
            'CPU limits matter too: the JVM sizes GC and the common fork-join pool from the CPU count, and with fewer than 2 CPUs or less than about 1.8 GB it chooses the Serial collector instead of G1. See [Memory and garbage collection](/java/memory-and-gc/#flags).',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'JvmInfo.java',
          code: `public class JvmInfo {
    public static void main(String[] args) {
        Runtime rt = Runtime.getRuntime();
        System.out.println("CPUs:     " + rt.availableProcessors());
        System.out.println("Max heap: " + rt.maxMemory() / (1024 * 1024) + " MB");
    }
}`,
          output: `CPUs:     2
Max heap: 768 MB`,
          caption: 'Run it inside the image with `docker run --memory=1g --cpus=2` to see what the JVM detected. Illustrative output with `-XX:MaxRAMPercentage=75`; without the flag you would see about 256 MB.',
        },
      ],
    },
    {
      id: 'other-ways',
      title: 'Buildpacks, faster startup and native images',
      blocks: [
        {
          type: 'p',
          text: '**Cloud Native Buildpacks** build an image without a Dockerfile. The Boot Gradle plugin runs them through Docker: `./gradlew bootBuildImage` produces `docker.io/library/taskflow:1.4.0` with the Paketo builder (in Boot 4.2, `paketobuildpacks/ubuntu-resolute-builder`), the Java version of your toolchain, layers, a non-root user and a memory calculator that sizes the heap from the container limit. The run image has no shell, which is good for security and means no `curl` health check inside it.',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `tasks.named('bootBuildImage') {
    imageName = "ghcr.io/taskflow/api:\${project.version}"
    environment["BP_JVM_VERSION"] = "21"
}`,
        },
        {
          type: 'p',
          text: 'JVM startup for a Spring app is mostly class loading and linking. Two JVM features cache that work from a **training run** and reuse it, which Boot supports on the extracted layout:',
        },
        {
          type: 'list',
          items: [
            '**CDS** (Class Data Sharing), for Java 21: `java -XX:ArchiveClassesAtExit=application.jsa -Dspring.context.exit=onRefresh -jar application.jar` during the build, then `-XX:SharedArchiveFile=application.jsa` at runtime.',
            '**AOT cache** (JEP 483 in JDK 24; one-step `-XX:AOTCacheOutput=app.aot` since JDK 25, JEP 514): the successor of CDS, which also stores linked classes and, from JDK 25, method profiles. Boot\'s docs recommend it on Java 25 and later; run with `-XX:AOTCache=app.aot`.',
            '`-Dspring.context.exit=onRefresh` starts the context and exits. Anything that needs the database during startup (Flyway, Hibernate\'s metadata checks) must be disabled or reachable for that training run, and the cache must be rebuilt for every new jar and JDK version.',
          ],
        },
        {
          type: 'table',
          head: ['', 'JVM (jar or layered image)', 'GraalVM native image'],
          rows: [
            ['Startup', 'Seconds (less with CDS/AOT cache)', 'Tens of milliseconds'],
            ['Memory at rest', 'Higher', 'Much lower'],
            ['Peak throughput', 'Best (JIT optimises the hot paths)', 'Usually lower'],
            ['Build', 'Seconds, any machine', 'Minutes and several GB of RAM'],
            ['Constraints', 'None', 'Closed world: reflection, proxies and resources need hints; classpath and `@Profile` fixed at build time; some libraries unsupported'],
          ],
          caption: 'Native images (`org.graalvm.buildtools.native` plugin, `./gradlew nativeCompile`) suit scale-to-zero functions and CLIs. For a long-running API, the JVM with an AOT cache is usually the better trade.',
        },
      ],
    },
    {
      id: 'running',
      title: 'Running it: configuration, shutdown, health',
      blocks: [
        {
          type: 'p',
          text: 'Build one image and promote the same image through staging and production; only configuration changes. Spring\'s relaxed binding maps environment variables to properties: `SPRING_DATASOURCE_URL` sets `spring.datasource.url`, `TASKFLOW_MAIL_FROM` sets `taskflow.mail.from`. Secrets come from the platform (Kubernetes Secrets, a vault), never from the image. See [Configuration and profiles](/spring/configuration-and-profiles/#secrets).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'MailProperties.java',
          code: `package com.taskflow.ship;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("taskflow.mail")
public record MailProperties(@NotBlank @Email String from, @NotBlank String smtpHost) {
}`,
          caption: 'Bound from `TASKFLOW_MAIL_FROM` and `TASKFLOW_MAIL_SMTPHOST` (the documented rule: dots become underscores, dashes are removed, all upper case; checked on Boot 4.2). With `@Validated`, a missing value fails at startup, in the deploy, not at the first email.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApplication.java',
          code: `package com.taskflow.ship;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan // registers MailProperties and other @ConfigurationProperties records
public class TaskflowApplication {
    public static void main(String[] args) {
        SpringApplication.run(TaskflowApplication.class, args);
    }
}`,
          caption: 'The `Start-Class` of the jar. Nothing here is container-specific: the same jar runs on a laptop, a VM or Kubernetes.',
        },
        {
          type: 'p',
          text: '**Graceful shutdown** is on by default (`server.shutdown` defaults to `graceful`). On `SIGTERM`, Boot marks the app as refusing traffic, stops accepting new connections and lets in-flight requests finish, for up to `spring.lifecycle.timeout-per-shutdown-phase` (30 s by default). Checked on Boot 4.2 with a 3-second request in flight:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `22:58:40.195 INFO  [main] c.t.ship.ReadinessLogger : Readiness is now ACCEPTING_TRAFFIC
22:58:40.828 INFO  [SpringApplicationShutdownHook] c.t.ship.ReadinessLogger : Readiness is now REFUSING_TRAFFIC
22:58:40.829 INFO  [SpringApplicationShutdownHook] o.s.b.t.GracefulShutdown : Commencing graceful shutdown. Waiting for active requests to complete
22:58:43.570 INFO  [tomcat-shutdown] o.s.b.t.GracefulShutdown : Graceful shutdown complete`,
          caption: 'The slow request still got its `200`; a new connection during the grace period was refused.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ReadinessLogger.java',
          code: `package com.taskflow.ship;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.availability.AvailabilityChangeEvent;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
class ReadinessLogger {
    private static final Logger log = LoggerFactory.getLogger(ReadinessLogger.class);

    @EventListener
    void onChange(AvailabilityChangeEvent<ReadinessState> event) {
        log.info("Readiness is now {}", event.getState());
    }
}`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Align the grace periods',
          text: 'The orchestrator kills the container when its own grace period ends: 10 s by default in Docker Compose (`stop_grace_period`), 30 s in Kubernetes (`terminationGracePeriodSeconds`). If Spring\'s phase timeout is as long or longer, requests are cut anyway. Keep Spring\'s timeout shorter than the platform\'s, and in Kubernetes add a short `preStop` sleep so the load balancer stops routing before the app stops accepting.',
        },
        {
          type: 'p',
          text: 'A Compose file to run the image like production, with a database, health checks and limits:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'compose.prod-like.yaml',
          code: `services:
  db:
    image: postgres:18
    environment:
      POSTGRES_DB: taskflow
      POSTGRES_USER: taskflow
      POSTGRES_PASSWORD: \${DB_PASSWORD:?set DB_PASSWORD}
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U taskflow -d taskflow"]
      interval: 5s
      retries: 10

  api:
    image: taskflow:1.4.0
    depends_on:
      db:
        condition: service_healthy
    environment:
      SPRING_PROFILES_ACTIVE: prod
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/taskflow
      SPRING_DATASOURCE_USERNAME: taskflow
      SPRING_DATASOURCE_PASSWORD: \${DB_PASSWORD}
      TASKFLOW_MAIL_FROM: no-reply@taskflow.ma
      TASKFLOW_MAIL_SMTPHOST: smtp.internal
    ports:
      - "8080:8080"
    healthcheck:   # curl exists in eclipse-temurin images, not in Buildpacks images
      test: ["CMD", "curl", "-fsS", "http://localhost:8080/actuator/health/readiness"]
      interval: 10s
      start_period: 40s
    stop_grace_period: 40s
    mem_limit: 1g`,
          caption: 'In Kubernetes, the same readiness and liveness URLs go into the probes. See [Actuator and observability](/spring/actuator-and-observability/#health-and-probes).',
        },
      ],
    },
    {
      id: 'compose-for-dev',
      title: 'Docker Compose for local development',
      blocks: [
        {
          type: 'p',
          text: 'For development, Boot can start your dependencies itself. Add `spring-boot-docker-compose` as a `developmentOnly` dependency and a `compose.yaml` next to the build file. On `./gradlew bootRun`, Boot runs `docker compose up`, waits for the containers, and creates **service connections** from them: you don\'t write `spring.datasource.url` at all, because Boot reads the mapped port of the `postgres` container.',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `dependencies {
    developmentOnly 'org.springframework.boot:spring-boot-docker-compose'
    runtimeOnly 'org.postgresql:postgresql'
}`,
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'compose.yaml',
          code: `services:
  postgres:
    image: postgres:18
    environment:
      POSTGRES_DB: taskflow
      POSTGRES_USER: taskflow
      POSTGRES_PASSWORD: dev-only
    ports:
      - "5432"     # random host port; Boot discovers it`,
          caption: 'Connections are matched on the image name (`postgres`, `redis`, `rabbitmq`, `grafana/otel-lgtm`...). Boot stops the containers when the app exits, skips Compose in tests by default (tests use Testcontainers instead), and the module is not packaged into the production jar.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Same image everywhere',
          text: 'Development, CI and production should differ only in configuration: Compose (or Testcontainers) gives every developer the same PostgreSQL version as production, the image is built once in CI, and the environment decides the rest. "It works on my machine" usually means one of these rules was broken.',
        },
      ],
    },
  ],
  takeaways: [
    '`bootJar` builds an executable jar (`java -jar`); `java -Djarmode=tools -jar app.jar extract --layers` splits it into four cache-friendly layers.',
    'Dockerfile: build with the JDK, run on a JRE, one `COPY` per layer, a numeric non-root `USER`, and an exec-form `ENTRYPOINT` so `java` gets `SIGTERM`.',
    'The default max heap is 25% of the container limit; set `-XX:MaxRAMPercentage` (often 75) and leave room for non-heap memory to avoid OOM kills.',
    '`./gradlew bootBuildImage` builds an image with Buildpacks; CDS (Java 21) and the AOT cache (Java 25) speed up startup; native images trade build time and flexibility for instant startup.',
    'Graceful shutdown is the default in Boot 4: keep `timeout-per-shutdown-phase` shorter than the platform\'s grace period.',
    'Configure with environment variables (relaxed binding), and use `spring-boot-docker-compose` for local dependencies.',
  ],
  interview: [
    {
      q: 'How do you write a good Dockerfile for a Spring Boot application?',
      a: 'A multi-stage build: a JDK stage that builds the jar with the Gradle wrapper and extracts it with `java -Djarmode=tools -jar app.jar extract --layers`, then a JRE runtime stage that copies the dependencies, loader, snapshot and application layers separately, so a code change only rebuilds the last small layer. The runtime runs as a non-root numeric user, uses an exec-form `ENTRYPOINT` so the JVM receives `SIGTERM` for graceful shutdown, and sets `-XX:MaxRAMPercentage` so the heap fits the container limit. Base images are pinned and rebuilt for patches; alternatively `bootBuildImage` gives similar results with Buildpacks and no Dockerfile.',
    },
    {
      q: 'Your Spring Boot pod is restarted with `OOMKilled`, but there is no `OutOfMemoryError` in the logs. What is happening?',
      a: 'The kernel killed the process because its total memory exceeded the container limit, not because the heap was full. The JVM uses memory outside the heap: metaspace, thread stacks, code cache, GC structures and direct buffers. Usually the heap is set too close to the limit, for example a fixed `-Xmx` equal to the limit or a `MaxRAMPercentage` that is too high for a small container. I lower the heap percentage or raise the limit, check thread counts and direct memory, and confirm with `jvm.memory.*` metrics or native memory tracking.',
    },
    {
      q: 'How does graceful shutdown work in Spring Boot, and what can break it?',
      a: 'It is enabled by default since Boot 3.4. On `SIGTERM` Boot sets readiness to `REFUSING_TRAFFIC`, the web server stops accepting new connections and in-flight requests get up to `spring.lifecycle.timeout-per-shutdown-phase` (30 seconds by default) to finish before the context closes. It breaks when the JVM never receives the signal, for example with a shell-form `ENTRYPOINT`, or when the platform\'s grace period is shorter than Spring\'s timeout, so the container is killed mid-request. In Kubernetes I also add a short `preStop` sleep so endpoints are removed before shutdown starts.',
    },
    {
      q: 'When would you build a GraalVM native image instead of running on the JVM?',
      a: 'When startup time and idle memory dominate: scale-to-zero services, serverless functions, CLIs, or very dense deployments. The costs are long, memory-hungry builds, a closed-world model where reflection, proxies and resources need hints and profiles are fixed at build time, some unsupported libraries, and usually lower peak throughput than the JIT. For a long-running API I prefer the JVM, possibly with CDS or the AOT cache to cut startup time without those constraints.',
    },
  ],
  quiz: [
    {
      q: 'A Dockerfile ends with `ENTRYPOINT java -jar application.jar` (shell form). What happens on `docker stop`?',
      options: [
        'Spring Boot shuts down gracefully',
        'The shell is process 1 and doesn\'t forward `SIGTERM`, so the JVM is killed after the grace period',
        'Docker restarts the container',
        'The JVM receives `SIGTERM` twice',
      ],
      answer: 1,
      explain: 'In shell form, `/bin/sh -c` runs as PID 1 and the JVM is its child; the shell doesn\'t pass the signal on. After the grace period Docker sends `SIGKILL`. Use the exec form `["java", "-jar", "application.jar"]`.',
    },
    {
      q: 'A container has a 1 GB memory limit and the JVM runs with no memory flags. What is the maximum heap, roughly?',
      options: ['1 GB', '768 MB', '256 MB', 'Unlimited'],
      answer: 2,
      explain: '`MaxRAMPercentage` defaults to 25%, so the heap gets about 256 MB of the 1 GB. That is why containers usually set `-XX:MaxRAMPercentage` (often 75) explicitly.',
    },
    {
      q: 'Why does the layered Dockerfile copy `dependencies/` before `application/`?',
      options: [
        'Java requires dependencies to be loaded first',
        'Docker caches layers in order: when only your code changes, the dependency layers are reused and only the small application layer is rebuilt and pushed',
        'It makes the image smaller',
        'The `extract` command fails otherwise',
      ],
      answer: 1,
      explain: 'A layer is invalidated when it or any layer before it changes. Putting what changes least first means most builds only touch the last layer. The class path order is set by the manifest, not by the `COPY` order.',
    },
    {
      q: 'What does `spring-boot-docker-compose` do when you run the application locally?',
      options: [
        'Builds a Docker image of the application',
        'Starts the services in `compose.yaml` and creates connection details (such as the datasource) from the running containers',
        'Deploys the application to Docker Swarm',
        'Replaces Testcontainers in integration tests',
      ],
      answer: 1,
      explain: 'It runs `docker compose up`, detects supported images (PostgreSQL, Redis, RabbitMQ...), and creates service connections from their mapped ports, so you don\'t configure URLs by hand. It is a development-time dependency, skipped in tests by default.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Dockerfiles', url: 'https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html' },
    { title: 'Spring Boot reference: AOT cache and CDS', url: 'https://docs.spring.io/spring-boot/reference/packaging/aot-cache.html' },
    { title: 'Spring Boot Gradle plugin: Packaging OCI images', url: 'https://docs.spring.io/spring-boot/gradle-plugin/packaging-oci-image.html' },
    { title: 'Spring Boot reference: Graceful shutdown', url: 'https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html' },
    { title: 'Spring Boot reference: Development-time services (Docker Compose)', url: 'https://docs.spring.io/spring-boot/reference/features/dev-services.html' },
  ],
  related: ['java/memory-and-gc', 'spring/actuator-and-observability', 'spring/configuration-and-profiles', 'build/ship-it'],
  glossary: [
    {
      term: 'Executable jar',
      definition: 'A Spring Boot jar that contains the application, its dependency jars and a launcher, runnable with `java -jar`.',
    },
    {
      term: 'Multi-stage build',
      definition: 'A Dockerfile with several `FROM` stages, where later stages copy only the build output from earlier ones.',
    },
    {
      term: 'AOT cache',
      definition: 'A JVM file (JDK 24+) recorded from a training run that stores loaded and linked classes to speed up later startups; the successor of CDS.',
    },
    {
      term: 'Graceful shutdown',
      definition: 'Stopping new requests while letting in-flight ones finish, within a timeout, before the application exits.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'logging',
  title: 'Logging',
  summary: 'Log like a production Spring service: SLF4J and Logback, levels and log groups in application.yml, parameterised messages, exceptions, JSON logs built into Boot, MDC and correlation ids, and what must never reach a log.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Explain the SLF4J facade and Logback, and declare a logger the idiomatic way',
    'Write parameterised log messages and log exceptions without losing the stack trace',
    'Set levels and log groups in `application.yml` and environment variables',
    'Turn on Boot\'s built-in structured JSON logging (ECS, Logstash, GELF)',
    'Use MDC for correlation ids, and keep secrets and personal data out of logs',
  ],
  prerequisites: ['spring/configuration-and-profiles', 'spring/error-handling'],
  sections: [
    {
      id: 'slf4j-and-logback',
      title: 'SLF4J, Logback and your first logger',
      blocks: [
        {
          type: 'p',
          text: 'Java logging has two layers. **SLF4J** (Simple Logging Facade for Java) is the API your code calls: `Logger`, `info`, `warn`. **Logback** is the implementation that formats each event and writes it to the console or a file. Every Spring Boot starter pulls in `spring-boot-starter-logging`, which brings SLF4J 2, Logback 1.6 and bridges (`jul-to-slf4j`, `log4j-to-slf4j`) so that libraries using other logging APIs end up in the same output.',
        },
        {
          type: 'p',
          text: 'The facade matters because libraries never pick your logging backend. Hibernate, Tomcat and Spring all log through a facade, and you decide once, in the application, where the lines go. You can swap Logback for Log4j2 (`spring-boot-starter-log4j2`) without touching a single `log.info` call.',
        },
        {
          type: 'compare',
          title: 'A service that logs, in both worlds',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);

  create(projectId: number, title: string) {
    this.logger.log(\`Creating task in project \${projectId}\`);
    // or pino: this.logger.info({ projectId }, 'Creating task')
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'TaskService.java',
            code: `package com.taskflow.logging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class TaskService {
    private static final Logger log = LoggerFactory.getLogger(TaskService.class);

    public long create(long projectId, String title) {
        log.info("Creating task in project {}", projectId);
        long id = 17; // saved by a repository in real code
        log.debug("Task {} has title '{}'", id, title);
        return id;
    }
}`,
          },
          note: 'One `private static final` logger per class, named after the class. The logger name is what you configure levels on, so `com.taskflow.logging.TaskService` inherits the level of `com.taskflow`.',
        },
        {
          type: 'p',
          text: 'With Boot\'s defaults a line looks like this. The fields are: timestamp, level, process id, `---`, the application name (when `spring.application.name` is set), the thread, the logger name (abbreviated past 39 characters) and the message:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `2026-11-28T22:33:19.370Z  INFO 36251 --- [taskflow] [nio-8080-exec-1] com.taskflow.logging.TaskService         : Creating task in project 3`,
          caption: 'Default Logback console pattern in Boot 4.2 (format checked on a scratch app; the values are illustrative).',
        },
        {
          type: 'table',
          head: ['Level', 'Use it for', 'On in production?'],
          rows: [
            ['`ERROR`', 'Something failed and needs a human: a request that returned 500, a job that crashed', 'Yes'],
            ['`WARN`', 'Unexpected but handled: a retry, a fallback, a deprecated call', 'Yes'],
            ['`INFO`', 'Business events and lifecycle: started, task created, payment captured', 'Yes (default level)'],
            ['`DEBUG`', 'Details to diagnose a problem: inputs, decisions, SQL', 'Only for a package, temporarily'],
            ['`TRACE`', 'Very fine-grained flow, bound SQL parameters', 'Almost never'],
          ],
          caption: 'Logback has no `FATAL`; Boot maps it to `ERROR`.',
        },
      ],
    },
    {
      id: 'parameterised-messages',
      title: 'Parameterised messages and exceptions',
      blocks: [
        {
          type: 'p',
          text: 'SLF4J messages use `{}` placeholders. The arguments are only formatted into a string if the level is enabled. With string concatenation, Java builds the string first and only then asks the logger whether it wanted it: on a hot path with `DEBUG` off, that is wasted work and garbage on every call.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ImportService.java',
          code: `package com.taskflow.logging;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class ImportService {
    private static final Logger log = LoggerFactory.getLogger(ImportService.class);

    public void importTasks(long projectId, List<String> titles) {
        // Bad: the string is built even when DEBUG is off
        log.debug("Importing " + titles.size() + " tasks: " + titles);

        // Good: formatted only if DEBUG is enabled for this logger
        log.debug("Importing {} tasks: {}", titles.size(), titles);

        // Expensive argument: compute it lazily (SLF4J 2 fluent API)
        log.atDebug()
            .setMessage("Import plan: {}")
            .addArgument(() -> describePlan(titles))
            .log();

        try {
            store(projectId, titles);
        } catch (IllegalStateException e) {
            // Exception last, with no placeholder: SLF4J logs the stack trace
            log.warn("Could not import tasks into project {}", projectId, e);
            throw e;
        }
    }

    private String describePlan(List<String> titles) {
        return String.join(" | ", titles);
    }

    private void store(long projectId, List<String> titles) {
        throw new IllegalStateException("Project " + projectId + " is archived");
    }
}`,
          highlight: [14, 17, 20, 21, 22, 23, 29],
        },
        {
          type: 'code',
          lang: 'text',
          code: `2026-11-28T22:42:05.955Z  WARN 49207 --- [taskflow] [           main] com.taskflow.logging.ImportService       : Could not import tasks into project 9

java.lang.IllegalStateException: Project 9 is archived
	at com.taskflow.logging.ImportService.store(ImportService.java:39) ~[classes/:na]
	at com.taskflow.logging.ImportService.importTasks(ImportService.java:26) ~[classes/:na]
	...`,
          caption: 'Checked on Boot 4.2: when the last argument is a `Throwable` with no `{}` left for it, Logback prints the full stack trace under the message.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Three ways to lose the stack trace',
          text: '`log.error("Failed: " + e)` and `log.error("Failed: {}", e.getMessage())` keep only the message, and `e.printStackTrace()` bypasses the logging system entirely (no level, no JSON, no MDC). Pass the exception object itself as the last argument.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Log an exception once, where it is handled',
          text: 'The example above logs and rethrows, which is fine when the caller won\'t log it again. In a Spring MVC app the usual rule is: don\'t catch just to log; let the exception reach your `@RestControllerAdvice`, which logs unexpected errors once at `ERROR` and expected ones (404, validation) at `DEBUG` or not at all. See [Error handling](/spring/error-handling/#no-leaks).',
        },
      ],
    },
    {
      id: 'levels-and-groups',
      title: 'Levels, log groups and configuration',
      blocks: [
        {
          type: 'p',
          text: 'Levels are set per logger name in `application.yml`, and a logger inherits from its parent package. `root` is the top. Boot also lets you name a **log group**, a set of loggers you change together. It ships two: `web` (Spring MVC, HTTP codecs) and `sql` (`org.springframework.jdbc.core`, `org.hibernate.SQL`).',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  application:
    name: taskflow          # appears in every line, and in JSON as service.name

logging:
  level:
    root: info
    com.taskflow: debug     # your code, in development
    sql: debug              # predefined group: the SQL Hibernate sends
    org.hibernate.orm.jdbc.bind: trace   # bound parameters (Hibernate 7)
    integrations: warn      # a group of your own, defined below
  group:
    integrations: com.taskflow.billing.client, com.taskflow.mail, org.apache.hc.client5`,
          highlight: [8, 9, 11, 13],
        },
        {
          type: 'list',
          items: [
            '**Environment variables** work through relaxed binding: `LOGGING_LEVEL_COM_TASKFLOW=DEBUG`. This works for packages only, because environment variable names are lower-cased; for one class, use `SPRING_APPLICATION_JSON`.',
            '`--debug` on the command line turns on debug for a selection of core loggers (Tomcat, Hibernate, Boot); it doesn\'t make *your* code log at `DEBUG`.',
            'At runtime, the Actuator `loggers` endpoint changes a level without a restart: `POST /actuator/loggers/com.taskflow` with `{"configuredLevel":"DEBUG"}`. See [Actuator and observability](/spring/actuator-and-observability/).',
            'For appenders, rolling files or per-profile output, add `logback-spring.xml` (not `logback.xml`, which loads too early to use `<springProfile>` and `<springProperty>`).',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Console, not files, in containers',
          text: 'Boot logs only to the console by default. In Docker and Kubernetes keep it that way: the platform collects stdout. Set `logging.file.name` only on a VM where nothing else collects the output (files then rotate at 10 MB, 7 archives kept by default).',
        },
      ],
    },
    {
      id: 'structured-logging',
      title: 'Structured JSON logs, built in',
      blocks: [
        {
          type: 'p',
          text: 'Text lines are for humans. Log platforms (Elasticsearch/Kibana, Loki, Graylog, Datadog) want one JSON object per line, with fields they can filter on. In Node you reach for pino. In Spring Boot (since 3.4) it is one property, no extra library: `logging.structured.format.console` (or `.file`) set to `ecs` (Elastic Common Schema), `logstash` or `gelf` (Graylog).',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application-prod.yml',
          code: `spring:
  application:
    name: taskflow
    version: 1.4.0

logging:
  structured:
    format:
      console: ecs                 # or logstash, gelf
    json:
      stacktrace:
        max-throwable-depth: 20    # keep stack traces affordable to ingest
    ecs:
      service:
        environment: production`,
          caption: 'Text logs in development, JSON in production: put the format in a profile file. See [Configuration and profiles](/spring/configuration-and-profiles/#profiles).',
        },
        {
          type: 'p',
          text: 'Every MDC entry (next section) becomes a field, and the SLF4J fluent API adds key-value pairs without putting them in the message. For the code below, called with `requestId` in the MDC, Boot 4.2 printed this single line:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskMoves.java',
          code: `package com.taskflow.logging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class TaskMoves {
    private static final Logger log = LoggerFactory.getLogger(TaskMoves.class);

    public void move(long taskId, String status) {
        log.atInfo()
            .setMessage("Task moved")
            .addKeyValue("taskId", taskId)
            .addKeyValue("to", status)
            .log();
    }
}`,
          output: `{"@timestamp":"2026-11-28T22:42:07.482572Z","log":{"level":"INFO","logger":"com.taskflow.logging.TaskMoves"},"process":{"pid":49255,"thread":{"name":"main"}},"service":{"name":"taskflow","version":"1.4.0","environment":"production"},"message":"Task moved","requestId":"req-42","taskId":17,"to":"DONE","ecs":{"version":"8.11"}}`,
          caption: 'Checked with `logging.structured.format.console=ecs` on Boot 4.2. `requestId` came from the MDC; `taskId` is a JSON number, not text.',
        },
        {
          type: 'p',
          text: 'An exception becomes an `error` object with `type`, `message` and `stack_trace` (ECS) or a `stack_trace` field (Logstash), so a multi-line trace no longer breaks into 40 separate log entries. `logging.structured.json.rename`, `.add` and `.exclude` adapt field names to what your platform expects.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'With a custom `logback-spring.xml`, structured output is not automatic: use Boot\'s `StructuredLogEncoder` with `${CONSOLE_LOG_STRUCTURED_FORMAT}` as the docs show.',
        },
      ],
    },
    {
      id: 'mdc-and-correlation',
      title: 'MDC and correlation ids',
      blocks: [
        {
          type: 'p',
          text: 'A request touches a controller, three services and a repository, and other requests log in between. To find every line of *one* request you need an id on each line. The **MDC** (Mapped Diagnostic Context) is a per-thread map that Logback adds to every event logged on that thread. In Node you would use `AsyncLocalStorage` (or `nestjs-cls`) for the same job; in Java the thread is the context.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'RequestIdFilter.java',
          code: `package com.taskflow.logging;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {
    private static final String HEADER = "X-Request-Id";
    private static final Pattern SAFE = Pattern.compile("[A-Za-z0-9-]{1,64}");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String incoming = request.getHeader(HEADER);
        String requestId = incoming != null && SAFE.matcher(incoming).matches()
                ? incoming
                : UUID.randomUUID().toString();
        MDC.put("requestId", requestId);
        response.setHeader(HEADER, requestId);
        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("requestId"); // Tomcat reuses this thread for the next request
        }
    }
}`,
          highlight: [26, 27, 28, 29, 34, 35, 36],
          caption: 'Validate the incoming header: a client-supplied value with a newline is a log-injection attack on text logs.',
        },
        {
          type: 'p',
          text: 'With text logs, add the key to the pattern: `logging.pattern.level: "%5p [%X{requestId:-}]"`. With JSON logs there is nothing to do: MDC entries become fields.',
        },
        {
          type: 'p',
          text: 'Across several services you want one id for the whole call chain. That is **distributed tracing**: add Micrometer Tracing (for example `spring-boot-starter-opentelemetry`) and Boot puts `traceId` and `spanId` in the MDC for each request, adds them to the default log pattern as `[traceId-spanId]`, and propagates them in the `traceparent` header through the auto-configured `RestClient.Builder`. At that point the trace id *is* your correlation id and the filter above is unnecessary. The next lesson, [Actuator and observability](/spring/actuator-and-observability/#tracing), sets it up.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The MDC stays on its thread',
          text: 'Work handed to another thread (`@Async`, an executor, `CompletableFuture.supplyAsync`) starts with an empty MDC, so its lines lose the request id. Copy the context with a `TaskDecorator` (shown in [Async work and scheduling](/spring/async-and-scheduling/#executors)), and always clear the MDC in `finally` on pooled threads, or the next request inherits a stale id.',
        },
      ],
    },
    {
      id: 'what-not-to-log',
      title: 'What must never be logged',
      blocks: [
        {
          type: 'p',
          text: 'Logs are copied to more places than your database (log platforms, backups, laptops during an incident), kept for months and readable by many people. Treat them as public inside the company. Never log:',
        },
        {
          type: 'list',
          items: [
            '**Secrets**: passwords, JWTs and session ids, API keys, the `Authorization` header, database URLs with credentials, OAuth client secrets.',
            '**Personal data** beyond what you need: emails, phone numbers, CIN or passport numbers, addresses, card numbers. GDPR in Europe and law 09-08 in Morocco (supervised by the CNDP) apply to log files too. Log the user *id*, not the user.',
            '**Whole request or response bodies** and whole entities: they contain all of the above, and a lazily loaded JPA entity can trigger queries just by being printed.',
          ],
        },
        {
          type: 'p',
          text: 'Records make this easy to get wrong in Java: the generated `toString()` prints *every* component, so `log.info("Login {}", request)` writes the password. Override `toString()` on records that carry secrets:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'LoginRequest.java',
          code: `package com.taskflow.logging;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record LoginRequest(@Email @NotBlank String email, @NotBlank String password) {
    @Override
    public String toString() {
        return "LoginRequest[email=" + mask(email) + ", password=***]";
    }

    private static String mask(String email) {
        int at = email == null ? -1 : email.indexOf('@');
        return at <= 1 ? "***" : email.charAt(0) + "***" + email.substring(at);
    }
}`,
          highlight: [7, 8, 9, 10],
          caption: '`new LoginRequest("amal@taskflow.ma", "s3cret")` now prints `LoginRequest[email=a***@taskflow.ma, password=***]`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Defence in depth',
          text: 'Masking at the source is the real fix. Add a safety net too: Boot sanitises secrets in the Actuator `env` and `configprops` endpoints by default, and most log platforms can drop or hash fields such as `password` at ingestion. Code reviews should treat a new `log.info(..., request)` like a new SQL query.',
        },
      ],
    },
  ],
  takeaways: [
    'Code against SLF4J, one `private static final Logger` per class; Boot\'s starters use Logback underneath.',
    'Use `{}` placeholders, and pass the exception as the last argument to keep the stack trace.',
    'Set levels per package in `application.yml` or `LOGGING_LEVEL_*` variables; log groups (`web`, `sql`, your own) change several loggers at once.',
    '`logging.structured.format.console=ecs|logstash|gelf` gives JSON logs with MDC and key-value fields, no extra library.',
    'Put a correlation id in the MDC (or let Micrometer Tracing put `traceId`/`spanId` there), and clear it in `finally`.',
    'Never log secrets, tokens or personal data; beware of record `toString()` and whole request bodies.',
  ],
  interview: [
    {
      q: 'Why do Java projects log through SLF4J instead of using Logback directly?',
      a: 'SLF4J is a facade: libraries and application code depend only on its API, and the application chooses one backend at deployment time. That avoids every library forcing its own logging framework on you, and bridges route `java.util.logging`, Commons Logging and Log4j calls into the same backend. In Spring Boot the backend is Logback by default and can be swapped for Log4j2 by changing a starter, with no code change.',
    },
    {
      q: 'What is the difference between `log.debug("x=" + x)` and `log.debug("x={}", x)`?',
      a: 'With concatenation the string is always built, even when `DEBUG` is off, so you pay for formatting and garbage on every call. With a placeholder SLF4J checks the level first and formats only if the event will be written. For an argument that is expensive to compute, I use the fluent API with a supplier, `log.atDebug().addArgument(() -> ...)`, or an `isDebugEnabled()` guard.',
    },
    {
      q: 'How do you follow one request through the logs of several services?',
      a: 'Inside one service, I put a correlation id in the MDC at the edge, in a servlet filter, so every log line on that thread carries it, and I clear it in `finally`. Across services I use distributed tracing: with Micrometer Tracing and OpenTelemetry, Spring Boot creates a trace per request, puts `traceId` and `spanId` in the MDC and propagates them in the `traceparent` header through the auto-configured `RestClient`. With JSON logs the trace id becomes a field, so the log platform can show all lines of one trace and link them to the trace view.',
    },
    {
      q: 'How would you change a log level in production without redeploying?',
      a: 'With the Actuator `loggers` endpoint: a `POST` to `/actuator/loggers/com.taskflow` with `{"configuredLevel":"DEBUG"}` changes it immediately, and posting `null` resets it. The endpoint must be exposed and secured, since it changes behaviour. The change is per instance and lost on restart, which is usually what you want for a temporary investigation; a permanent change goes in configuration, for example a `LOGGING_LEVEL_COM_TASKFLOW` environment variable.',
    },
  ],
  quiz: [
    {
      q: 'What does this call log?',
      code: {
        lang: 'java',
        verify: 'fragment',
        code: `log.error("Payment failed: {}", e.getMessage());`,
      },
      options: [
        'The message and the full stack trace',
        'Only the exception message, without the stack trace',
        'Nothing, because the exception is not the last argument',
        'The stack trace twice',
      ],
      answer: 1,
      explain: '`e.getMessage()` is just a string, so SLF4J has no `Throwable` to print. Pass `e` itself as the last argument (`log.error("Payment failed for order {}", orderId, e)`) to get the stack trace.',
    },
    {
      q: 'You set `logging.level.com.taskflow=debug`. Which logger is affected?',
      options: [
        'Only a logger named exactly `com.taskflow`',
        '`com.taskflow.tasks.TaskService` and every other logger under `com.taskflow`',
        'Every logger in the application, because the property sets the root level',
        'None until you restart with `--debug`',
      ],
      answer: 1,
      explain: 'Logger names form a hierarchy like packages, and a logger without its own level inherits from the closest parent. `--debug` is unrelated: it only raises a few core Boot, Tomcat and Hibernate loggers.',
    },
    {
      q: 'How do you get JSON logs in Elastic Common Schema from a Boot 4 application?',
      options: [
        'Add the `logstash-logback-encoder` library and write a `logback.xml`',
        'Set `logging.structured.format.console=ecs`',
        'Set `logging.pattern.console=json`',
        'Spring Boot can\'t do it; use Log4j2',
      ],
      answer: 1,
      explain: 'Structured logging has been built into Spring Boot since 3.4, with `ecs`, `logstash` and `gelf` formats for the console or a file. An encoder library is the pre-3.4 way, and it is no longer needed.',
    },
    {
      q: 'An `@Async` method\'s log lines are missing the `requestId` that the controller\'s lines have. Why?',
      options: [
        'The MDC is per thread, and the `@Async` method runs on another thread',
        '`@Async` methods can\'t log',
        'The MDC is cleared after every log call',
        'JSON logging drops MDC values',
      ],
      answer: 0,
      explain: 'MDC values live in a thread-local map. Code running on an executor thread starts with that thread\'s (empty) map unless a `TaskDecorator` or context propagation copies it over.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Logging', url: 'https://docs.spring.io/spring-boot/reference/features/logging.html' },
    { title: 'Spring Boot reference: Tracing (logging correlation ids)', url: 'https://docs.spring.io/spring-boot/reference/actuator/tracing.html' },
    { title: 'SLF4J user manual (fluent API, parameterised logging)', url: 'https://www.slf4j.org/manual.html' },
    { title: 'Logback manual: Mapped Diagnostic Context', url: 'https://logback.qos.ch/manual/mdc.html' },
  ],
  related: ['spring/actuator-and-observability', 'spring/error-handling', 'spring/async-and-scheduling', 'java/records'],
  glossary: [
    {
      term: 'SLF4J',
      definition: 'Simple Logging Facade for Java: the logging API that code calls, with the backend (Logback, Log4j2) chosen by the application.',
    },
    {
      term: 'MDC',
      definition: 'Mapped Diagnostic Context: a per-thread map of key-values (request id, trace id) added to every log event on that thread.',
    },
    {
      term: 'Structured logging',
      definition: 'Writing each log event as a machine-readable record, usually one JSON object per line, instead of free text.',
    },
  ],
};

export default lesson;

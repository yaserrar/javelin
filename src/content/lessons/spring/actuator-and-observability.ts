import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'actuator-and-observability',
  title: 'Actuator and observability',
  summary: 'See inside a running Spring Boot service: Actuator endpoints and how to expose and secure them, health groups and Kubernetes probes, custom health indicators, Micrometer metrics and tag cardinality, the Observation API, tracing with OpenTelemetry, and the Prometheus and Grafana pipeline.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Expose and secure Actuator endpoints, knowing which ones are dangerous',
    'Configure liveness and readiness probes and write a custom `HealthIndicator`',
    'Record counters, timers and gauges with Micrometer, and keep tag cardinality bounded',
    'Instrument code once with the Observation API to get metrics and traces',
    'Describe the pipeline from `/actuator/prometheus` and OTLP to Grafana dashboards and traces',
  ],
  prerequisites: ['spring/logging', 'spring/configuration-and-profiles'],
  sections: [
    {
      id: 'actuator-endpoints',
      title: 'Actuator: production endpoints for free',
      blocks: [
        {
          type: 'p',
          text: '**Observability** is being able to tell what a running system is doing from the outside, through three signals: logs (previous lesson), **metrics** (numbers over time: request rate, latency, pool usage) and **traces** (the path of one request through services). Spring Boot\'s answer starts with `spring-boot-starter-actuator`, which adds management endpoints and Micrometer, the metrics library.',
        },
        {
          type: 'compare',
          title: 'Health checks: what you install in Nest, what Boot gives you',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `// @nestjs/terminus + prom-client, wired by hand
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private db: TypeOrmHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([() => this.db.pingCheck('db')]);
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'gradle',
            code: `dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-actuator'
    // Prometheus format for /actuator/prometheus
    runtimeOnly 'io.micrometer:micrometer-registry-prometheus'
}

// GET /actuator/health       -> {"status":"UP", ...}
// db, diskSpace, ping, ssl indicators are auto-configured`,
          },
          note: 'Boot detects what is on the classpath (a `DataSource`, Redis, RabbitMQ...) and registers a health indicator and metrics for each, with no code.',
        },
        {
          type: 'table',
          head: ['Endpoint', 'What it shows', 'Risk if public'],
          rows: [
            ['`health`', 'Overall status, and components if you allow details', 'Low (details can reveal infrastructure)'],
            ['`info`', 'Build, git and custom info', 'Low'],
            ['`metrics`', 'Every meter, browsable by name and tag', 'Medium'],
            ['`prometheus`', 'All metrics in Prometheus text format, for scraping', 'Medium'],
            ['`loggers`', 'Read and **change** log levels at runtime', 'High: anyone can flood your logs'],
            ['`env`, `configprops`', 'Configuration and its sources (values masked by default)', 'High'],
            ['`threaddump`, `heapdump`', 'Thread stacks, a full memory dump', 'Critical: a heap dump contains secrets and user data'],
          ],
        },
        {
          type: 'p',
          text: 'Two separate switches decide whether an endpoint is reachable: **access** (`management.endpoint.<id>.access`, unrestricted by default except `shutdown` and `heapdump`) and **exposure** over HTTP, where only `health` is exposed by default. Expose what you need, nothing with `*`:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `management:
  endpoints:
    web:
      exposure:
        include: health, info, metrics, prometheus, loggers
  endpoint:
    health:
      show-details: when-authorized   # default: never
      roles: OPS
  server:
    port: 8081                         # optional: a port the load balancer doesn't route`,
        },
        {
          type: 'p',
          text: 'If Spring Security is on the classpath and you have not defined a `SecurityFilterChain`, Boot already secures every Actuator endpoint except `health` (checked on Boot 4.2: `/actuator/metrics` answers `401`). As soon as you define your own chain, that default backs off, so write the Actuator rules yourself, in a chain matched only to Actuator paths:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ActuatorSecurity.java',
          code: `package com.taskflow.observability;

import static org.springframework.security.config.Customizer.withDefaults;

import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
class ActuatorSecurity {

    @Bean
    @Order(1) // before the API's own SecurityFilterChain
    SecurityFilterChain actuatorChain(HttpSecurity http) {
        return http
            .securityMatcher(EndpointRequest.toAnyEndpoint())
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(EndpointRequest.to("health", "info")).permitAll()
                .anyRequest().hasRole("OPS"))
            .httpBasic(withDefaults())
            .build();
    }
}`,
          highlight: [19, 21, 22],
          caption: 'Health is public for probes; everything else needs the `OPS` role. See [How Spring Security works](/spring/security-architecture/).',
        },
      ],
    },
    {
      id: 'health-and-probes',
      title: 'Health, groups and Kubernetes probes',
      blocks: [
        {
          type: 'p',
          text: 'The `health` endpoint aggregates **health indicators**: the worst status wins (`DOWN` > `OUT_OF_SERVICE` > `UP` > `UNKNOWN`), and `DOWN` maps to HTTP `503`, which is what load balancers and orchestrators read. With details shown, a TaskFlow instance answers (trimmed):',
        },
        {
          type: 'code',
          lang: 'json',
          file: 'GET /actuator/health',
          code: `{
  "components": {
    "db": { "details": { "database": "PostgreSQL", "validationQuery": "isValid()" }, "status": "UP" },
    "diskSpace": { "status": "UP" },
    "livenessState": { "status": "UP" },
    "ping": { "status": "UP" },
    "readinessState": { "status": "UP" },
    "taskQueue": { "details": { "pending": 12 }, "status": "UP" }
  },
  "groups": ["liveness", "readiness"],
  "status": "UP"
}`,
          caption: 'Shape checked on Boot 4.2 (on H2 the `db` details say `H2`). `taskQueue` is the custom indicator below.',
        },
        {
          type: 'p',
          text: 'Kubernetes asks two different questions. **Liveness**: is this process broken beyond repair, should I restart it? **Readiness**: can it take traffic right now? Boot tracks both as application availability states and exposes them as **health groups** at `/actuator/health/liveness` and `/actuator/health/readiness`. In Boot 4 these groups are enabled by default, on Kubernetes or not.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'deployment.yaml (excerpt)',
          code: `livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
startupProbe:                      # for slow starts: liveness waits for it
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  failureThreshold: 30
  periodSeconds: 2`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Never put the database in the liveness group',
          text: 'If PostgreSQL is down and liveness checks it, Kubernetes restarts *every* instance, which fixes nothing and turns an outage into a restart storm. That is why Boot adds no external checks to either group by default. Readiness is a judgement call: `management.endpoint.health.group.readiness.include: readinessState,db` takes an instance out of rotation when its database is unreachable, which only helps if other instances can still serve.',
        },
        {
          type: 'p',
          text: 'A custom indicator is a bean implementing `HealthIndicator`. In Boot 4 the interface lives in `org.springframework.boot.health.contributor` (it was `org.springframework.boot.actuate.health`). The component name is the bean name without the `HealthIndicator` suffix:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskQueueHealthIndicator.java',
          code: `package com.taskflow.observability;

import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class TaskQueueHealthIndicator implements HealthIndicator {
    private static final long MAX_PENDING = 10_000;
    private final JdbcClient jdbc;

    TaskQueueHealthIndicator(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Health health() {
        long pending = jdbc.sql("select count(*) from notifications where sent_at is null")
            .query(Long.class)
            .single();
        var status = pending < MAX_PENDING ? Health.up() : Health.outOfService();
        return status.withDetail("pending", pending).build();
    }
}`,
          caption: 'Appears as `taskQueue`. Keep checks fast: Boot logs a warning for indicators slower than 10 seconds, and probes have short timeouts.',
        },
      ],
    },
    {
      id: 'metrics',
      title: 'Metrics with Micrometer',
      blocks: [
        {
          type: 'p',
          text: '**Micrometer** is to metrics what SLF4J is to logging: one API (`MeterRegistry`, `Counter`, `Timer`, `Gauge`) and a registry per backend (Prometheus, Datadog, OTLP...). Boot already records a lot: `http.server.requests` (count, total time and max per method, URI template, status and exception), `jvm.*` (memory, GC, threads), `hikaricp.connections.*`, `spring.data.repository.invocations`, `logback.events` and more.',
        },
        {
          type: 'table',
          head: ['Meter', 'Measures', 'TaskFlow example'],
          rows: [
            ['`Counter`', 'Something that only goes up; you graph its rate', 'Tasks completed'],
            ['`Timer`', 'Count and duration of an operation (and optional percentiles)', 'Report generation'],
            ['`Gauge`', 'A current value that goes up and down, read when scraped', 'Imports running now'],
            ['`DistributionSummary`', 'Distribution of a non-time value', 'Size of uploaded CSV files'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskMetrics.java',
          code: `package com.taskflow.observability;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;

@Component
public class TaskMetrics {
    public enum Priority { LOW, MEDIUM, HIGH }

    private final MeterRegistry registry;
    private final Timer reportTimer;
    private final AtomicInteger runningImports;

    public TaskMetrics(MeterRegistry registry) {
        this.registry = registry;
        this.reportTimer = Timer.builder("taskflow.report.generation")
            .description("Time to build a project report")
            .publishPercentileHistogram()   // lets Prometheus compute p95/p99
            .register(registry);
        this.runningImports = registry.gauge("taskflow.imports.running", new AtomicInteger());
    }

    public void taskCompleted(Priority priority) {
        // A tag with three possible values: safe
        Counter.builder("taskflow.tasks.completed")
            .tag("priority", priority.name())
            .register(registry)            // returns the existing counter after the first call
            .increment();
    }

    public <T> T timeReport(Supplier<T> work) {
        return reportTimer.record(work);
    }

    public void importStarted() { runningImports.incrementAndGet(); }

    public void importFinished() { runningImports.decrementAndGet(); }
}`,
          highlight: [20, 23, 24, 29, 30, 31, 32],
        },
        {
          type: 'p',
          text: 'Each distinct combination of tag values is a separate **time series** that the backend stores and indexes. That number, the **cardinality**, is the thing that takes monitoring systems down.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Never tag with ids, emails or raw paths',
          text: '`tag("userId", id)` or `tag("taskId", id)` creates one series per user or task: millions of series, a Prometheus that runs out of memory, and a bill. Tags must come from small, bounded sets (status, priority, region). It is also why Spring\'s `http.server.requests` tags the URI template (`/projects/{id}/tasks`), not the real path, and maps unknown paths to `NOT_FOUND`. Ids belong in logs and traces, not in metrics.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `management:
  metrics:
    tags:
      application: taskflow   # one extra tag on every meter, to filter dashboards
  observations:
    key-values:
      region: casablanca      # added to every observation (metrics and traces)`,
        },
      ],
    },
    {
      id: 'observation-api',
      title: 'The Observation API: instrument once',
      blocks: [
        {
          type: 'p',
          text: 'Writing a timer *and* a trace span *and* a log line around the same code is repetitive. Since Boot 3, Spring instruments itself with the **Observation API**: you start an observation, and registered handlers turn it into a timer (always) and a span (when tracing is on). Key-values come in two kinds: **low-cardinality** ones become metric tags and span attributes; **high-cardinality** ones go *only* to the trace.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskImporter.java',
          code: `package com.taskflow.observability;

import io.micrometer.observation.Observation;
import io.micrometer.observation.ObservationRegistry;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class TaskImporter {
    private final ObservationRegistry observations;

    public TaskImporter(ObservationRegistry observations) {
        this.observations = observations;
    }

    public int importCsv(long projectId, String fileName, List<String> rows) {
        return Observation.createNotStarted("taskflow.task.import", observations)
            .lowCardinalityKeyValue("format", "csv")                       // metric tag + span
            .highCardinalityKeyValue("project.id", String.valueOf(projectId)) // span only
            .highCardinalityKeyValue("file", fileName)
            .observe(() -> rows.size()); // timed; an exception is recorded as error
    }
}`,
          highlight: [18, 19, 20, 21],
          caption: 'Checked on Boot 4.2: the timer `taskflow.task.import` has tags `format` and `error` only; the project id and file name never reach the metric.',
        },
        {
          type: 'p',
          text: 'The annotation form, `@Observed` (or Micrometer\'s `@Timed` and `@Counted`), is **off by default** in Boot. It needs `management.observations.annotations.enabled: true` and AspectJ on the classpath (`spring-boot-starter-aspectj`, the Boot 4 name of the old `spring-boot-starter-aop`). Without the property the annotation is silently ignored: no metric appears. Like every annotation applied by a proxy, it doesn\'t work on self-invocation or `final` methods.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ReportService.java',
          code: `package com.taskflow.observability;

import io.micrometer.observation.annotation.Observed;
import org.springframework.stereotype.Service;

@Service
public class ReportService {

    @Observed(name = "taskflow.report.weekly", contextualName = "weekly-report")
    public String weekly(long projectId) {
        return "Report for project " + projectId;
    }
}`,
          caption: 'Produces a timer tagged with `class`, `method` and `error`, and a span named `weekly-report`. Don\'t annotate controllers or repositories: Spring already observes them, so you would get duplicates.',
        },
      ],
    },
    {
      id: 'tracing',
      title: 'Tracing with OpenTelemetry',
      blocks: [
        {
          type: 'p',
          text: 'A **trace** follows one request across services; each step is a **span** with a start, a duration and attributes, and all spans share a trace id. Spring Boot uses Micrometer Tracing as a facade over a tracer; in Boot 4 the usual choice is one starter, `spring-boot-starter-opentelemetry`, which exports spans over **OTLP** (the OpenTelemetry protocol) to a collector, Grafana Tempo, Jaeger or a vendor.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application-prod.yml',
          code: `management:
  tracing:
    sampling:
      probability: 0.1        # default: 10% of traces are kept; 1.0 in dev
  opentelemetry:
    tracing:
      export:
        otlp:
          endpoint: http://otel-collector:4318/v1/traces`,
          caption: 'The standard `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_SERVICE_NAME` environment variables are mapped to these properties too.',
        },
        {
          type: 'list',
          items: [
            'Incoming requests, `RestClient` calls, Spring Data repository calls and your own observations become spans automatically (JDBC statements need the separate Datasource Micrometer starter).',
            'Propagation to the next service (the W3C `traceparent` header) only happens if you build clients from the **auto-configured** `RestClient.Builder`; a `RestClient.create()` of your own sends nothing.',
            'Log lines get `traceId` and `spanId` in the MDC and in the default pattern, so you can jump from a trace to its logs. See [Logging](/spring/logging/#mdc-and-correlation).',
            'Work moved to `@Async` threads keeps the trace only with `spring.task.execution.propagate-context: true`.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'BillingClientConfig.java',
          code: `package com.taskflow.observability;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration(proxyBeanMethods = false)
class BillingClientConfig {

    @Bean
    RestClient billingClient(RestClient.Builder builder) { // Boot's builder: observed, propagates traces
        return builder.baseUrl("https://billing.internal.taskflow.ma").build();
    }
}`,
          caption: 'More on clients in [Calling other APIs](/spring/http-clients/).',
        },
      ],
    },
    {
      id: 'pipeline',
      title: 'From the app to a dashboard',
      blocks: [
        {
          type: 'p',
          text: 'With `micrometer-registry-prometheus`, `/actuator/prometheus` serves every meter in Prometheus text format. Micrometer translates names: dots become underscores, timers get a `_seconds` unit, counters a `_total` suffix. For the meters above, Boot 4.2 served (excerpt):',
        },
        {
          type: 'code',
          lang: 'text',
          file: 'GET /actuator/prometheus',
          code: `# TYPE http_server_requests_seconds summary
http_server_requests_seconds_count{application="taskflow",error="none",exception="none",method="POST",outcome="SUCCESS",status="201",uri="/api/projects/{projectId}/tasks"} 1
# TYPE taskflow_tasks_completed_total counter
taskflow_tasks_completed_total{application="taskflow",priority="HIGH"} 1.0
# TYPE taskflow_imports_running gauge
taskflow_imports_running{application="taskflow"} 1.0
# TYPE taskflow_report_generation_seconds histogram
taskflow_report_generation_seconds_count{application="taskflow"} 1
# TYPE taskflow_task_import_seconds summary
taskflow_task_import_seconds_count{application="taskflow",error="none",format="csv"} 1`,
          caption: 'Checked on Boot 4.2 with Micrometer 1.18 and the Prometheus client 1.10, after one request. `publishPercentileHistogram()` turned the report timer into a histogram (69 `_bucket` lines, not shown).',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'A naming surprise',
          text: 'The Prometheus client reserves the `_created` suffix: a counter named `taskflow.tasks.created` is exported as `taskflow_tasks_total`, which collides with any other `taskflow.tasks` counter. Name counters after the event in the past tense *without* that word (`taskflow.tasks.completed`, `taskflow.task.creations`).',
        },
        {
          type: 'table',
          head: ['Signal', 'From Spring Boot', 'Stored in', 'Looked at in'],
          rows: [
            ['Metrics', '`/actuator/prometheus` (pull) or OTLP (push)', 'Prometheus, Mimir', 'Grafana dashboards, alerts'],
            ['Traces', 'OTLP via `spring-boot-starter-opentelemetry`', 'Tempo, Jaeger', 'Grafana trace view'],
            ['Logs', 'JSON on stdout (structured logging)', 'Loki, Elasticsearch', 'Grafana, Kibana'],
          ],
        },
        {
          type: 'p',
          text: 'Prometheus **scrapes** each instance on a schedule (`metrics_path: /actuator/prometheus`), so the app does no work when nobody looks. Grafana queries it, for example `rate(http_server_requests_seconds_count{status=~"5.."}[5m])` for the 5xx rate, or `histogram_quantile(0.95, ...)` for p95 latency. Alerts fire on symptoms users feel: error rate, latency, saturation of the connection pool. For local development, the `grafana/otel-lgtm` image runs the whole stack in one container, and Boot\'s Docker Compose support connects to it automatically.',
        },
      ],
    },
  ],
  takeaways: [
    'Actuator exposes only `health` over HTTP by default; expose a short list, and never `heapdump`, `env` or `loggers` without authentication.',
    'Liveness and readiness groups are on by default in Boot 4; keep external systems out of liveness.',
    'Custom health indicators implement `org.springframework.boot.health.contributor.HealthIndicator` in Boot 4.',
    'Micrometer counters, timers and gauges are cheap; unbounded tag values (ids, emails, paths) are not.',
    'The Observation API produces metrics and traces from one instrumentation; `@Observed`/`@Timed` need `management.observations.annotations.enabled=true` and AspectJ.',
    'Tracing: `spring-boot-starter-opentelemetry`, 10% sampling by default, propagation only through the auto-configured client builders.',
  ],
  interview: [
    {
      q: 'What is the difference between liveness and readiness probes, and what do you put in each?',
      a: 'Liveness answers "is this process broken and should it be restarted?", readiness answers "should it receive traffic right now?". In Spring Boot both are health groups backed by the application availability state: readiness is refusing traffic during startup and graceful shutdown, liveness is broken only if the app itself is. I never put external dependencies in liveness, because a database outage would make Kubernetes restart every instance. For readiness I add a dependency only when taking an instance out of rotation actually helps.',
    },
    {
      q: 'What is metric cardinality and why does it matter?',
      a: 'Every unique combination of a metric name and its tag values is a separate time series that the monitoring system stores and indexes. Tagging with unbounded values such as user ids, task ids or raw URLs multiplies the series until Prometheus runs out of memory or the vendor bill explodes. Tags should come from small fixed sets like status, method or priority; per-entity detail goes into logs and traces. Spring follows this rule itself by tagging HTTP metrics with the URI template instead of the real path.',
    },
    {
      q: 'How do you secure Actuator in production?',
      a: 'Expose only the endpoints I need with `management.endpoints.web.exposure.include`, keep `health` (and maybe `info`) public for probes and require a role for the rest through a dedicated `SecurityFilterChain` using `EndpointRequest.toAnyEndpoint()`. Endpoints like `heapdump`, `threaddump`, `env` and `loggers` are sensitive: a heap dump contains secrets and personal data, and `loggers` can change behaviour. Often I also move Actuator to a separate `management.server.port` that the public load balancer doesn\'t route.',
    },
    {
      q: 'What is the Observation API and how does it relate to metrics and tracing?',
      a: 'It is Micrometer\'s instrumentation API, used by Spring itself since Boot 3: you wrap an operation in an `Observation`, and handlers registered on the `ObservationRegistry` turn it into a timer and, when a tracer is present, a span. Low-cardinality key-values become both metric tags and span attributes, high-cardinality ones only span attributes, which keeps metrics cheap. So I instrument once, with `Observation.observe` or `@Observed`, instead of writing timers and spans separately.',
      code: {
        lang: 'java',
        verify: 'fragment',
        code: `Observation.createNotStarted("taskflow.task.import", registry)
    .lowCardinalityKeyValue("format", "csv")
    .highCardinalityKeyValue("file", fileName)
    .observe(() -> importer.run(file));`,
      },
    },
  ],
  quiz: [
    {
      q: 'You add `spring-boot-starter-actuator` and nothing else. Which endpoint can you call over HTTP?',
      options: ['All of them', 'Only `/actuator/health`', '`health`, `info` and `metrics`', 'None until you add Spring Security'],
      answer: 1,
      explain: 'Only `health` is exposed over HTTP by default. Every other endpoint must be listed in `management.endpoints.web.exposure.include`. Exposure and security are separate: exposing an endpoint doesn\'t secure it.',
    },
    {
      q: 'Which tag is a bad idea on a counter of completed tasks?',
      options: ['`priority` (LOW, MEDIUM, HIGH)', '`projectId`', '`status` (DONE, CANCELLED)', '`application` (taskflow)'],
      answer: 1,
      explain: 'Project ids are unbounded: each project creates new time series forever. The other tags have a handful of possible values. Put the project id in a log line or a high-cardinality trace attribute instead.',
    },
    {
      q: 'You annotate a service method with `@Timed("taskflow.report")` but no `taskflow.report` metric appears. What is the most likely cause?',
      options: [
        'Timers only work on controllers',
        'The annotation support is disabled by default: set `management.observations.annotations.enabled=true` and add AspectJ',
        'Micrometer needs a Prometheus registry to record anything',
        'The method must be `static`',
      ],
      answer: 1,
      explain: 'Boot doesn\'t scan Micrometer annotations unless the property is on and AspectJ (`spring-boot-starter-aspectj`) is present. The simple in-memory registry behind `/actuator/metrics` works without Prometheus.',
    },
    {
      q: 'Your liveness group includes the `db` indicator. PostgreSQL goes down for two minutes. What happens on Kubernetes?',
      options: [
        'Nothing, liveness only checks the JVM',
        'Kubernetes stops routing traffic but keeps the pods',
        'Kubernetes restarts every pod, which doesn\'t fix the database and adds a restart storm',
        'Spring Boot reconnects and the probe stays `UP`',
      ],
      answer: 2,
      explain: 'A failing liveness probe means "restart me". When a shared dependency fails, all instances fail together and are all restarted. Keep liveness about the process itself; readiness is where a dependency can (carefully) go.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Actuator endpoints', url: 'https://docs.spring.io/spring-boot/reference/actuator/endpoints.html' },
    { title: 'Spring Boot reference: Metrics', url: 'https://docs.spring.io/spring-boot/reference/actuator/metrics.html' },
    { title: 'Spring Boot reference: Observability', url: 'https://docs.spring.io/spring-boot/reference/actuator/observability.html' },
    { title: 'Spring Boot reference: Tracing', url: 'https://docs.spring.io/spring-boot/reference/actuator/tracing.html' },
    { title: 'Micrometer documentation: Naming meters (and tag cardinality)', url: 'https://docs.micrometer.io/micrometer/reference/concepts/naming.html' },
  ],
  related: ['spring/logging', 'spring/docker-packaging', 'spring/http-clients', 'spring/security-architecture'],
  glossary: [
    {
      term: 'Actuator',
      definition: 'Spring Boot module that adds production endpoints (health, metrics, loggers...) and Micrometer to an application.',
    },
    {
      term: 'Health group',
      definition: 'A named subset of health indicators with its own URL, such as `/actuator/health/readiness`, used for orchestrator probes.',
    },
    {
      term: 'Cardinality',
      definition: 'The number of distinct tag-value combinations of a metric, each stored as its own time series.',
    },
    {
      term: 'Observation',
      definition: 'Micrometer\'s unit of instrumentation: one timed operation that handlers turn into metrics and trace spans.',
    },
  ],
};

export default lesson;

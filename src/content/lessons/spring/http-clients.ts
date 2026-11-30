import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'http-clients',
  title: 'Calling other APIs',
  summary: 'Call other services with RestClient and declarative HTTP interface clients: base URLs, headers, error handling, timeouts, retries and tests, plus where RestTemplate and WebClient fit today.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Choose between `RestClient`, HTTP interface clients, `WebClient` and the deprecated `RestTemplate`',
    'Build a client from Boot\'s `RestClient.Builder` with a base URL and default headers',
    'Turn remote errors into domain outcomes with `onStatus` and Spring\'s exception hierarchy',
    'Set connect and read timeouts globally and per client',
    'Declare a client as an `@HttpExchange` interface, add retries with `@Retryable`, and test with `MockRestServiceServer`',
  ],
  prerequisites: ['spring/rest-controllers', 'spring/configuration-and-profiles'],
  sections: [
    {
      id: 'landscape',
      title: 'Four clients, one recommendation',
      blocks: [
        {
          type: 'p',
          text: 'TaskFlow needs to look up users in the company directory, send notifications and convert project budgets to MAD. In NestJS you would inject `HttpService` (Axios wrapped in Observables) or call `fetch`. Spring has had several clients over the years, and interviewers like to ask which one to use.',
        },
        {
          type: 'table',
          head: ['Client', 'Style', 'Status in Spring Framework 7.1'],
          rows: [
            ['`RestTemplate`', 'blocking, template methods (`getForObject`)', '**deprecated for removal** since 7.1; still works, don\'t write new code with it'],
            ['`RestClient`', 'blocking, fluent API', 'the default choice for servlet apps (since 6.1)'],
            ['`WebClient`', 'reactive (`Mono`/`Flux`)', 'for WebFlux apps and streaming; needs `spring-boot-starter-webclient` (or `-webflux`)'],
            ['HTTP interface client', 'declarative: an annotated interface', 'built on `RestClient` (or `WebClient`), first-class in Boot 4'],
          ],
          caption: '`RestTemplate` carries `@Deprecated(since = "7.1", forRemoval = true)`; the reference points to `RestClient` and a migration guide.',
        },
        {
          type: 'compare',
          title: 'A GET with a path variable',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class DirectoryClient {
  constructor(private readonly http: HttpService) {}

  async findUser(id: number): Promise<UserProfile> {
    const { data } = await firstValueFrom(
      this.http.get<UserProfile>(\`/users/\${id}\`),
    );
    return data;
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'java',
            verify: 'spring',
            file: 'DirectorySketch.java',
            code: `package com.taskflow.clients;

import org.springframework.web.client.RestClient;

class DirectorySketch {

    private final RestClient http;

    DirectorySketch(RestClient http) {
        this.http = http;
    }

    UserProfile findUser(long id) {
        return http.get()
                .uri("/users/{id}", id)
                .retrieve()
                .body(UserProfile.class);
    }
}`,
          },
          note: 'The call blocks the current thread until the response arrives, which is normal in Spring MVC: each request has its own thread (or virtual thread). The URI template encodes `id` for you; never concatenate strings into URLs.',
        },
      ],
    },
    {
      id: 'restclient',
      title: 'Building a RestClient',
      blocks: [
        {
          type: 'p',
          text: 'Add `spring-boot-starter-restclient`: in Boot 4 the web starter no longer brings the client auto-configuration, and without it there is no builder bean to inject. Boot then auto-configures a **prototype** `RestClient.Builder` bean: each injection point gets a fresh builder, pre-configured with Boot\'s message converters (Jackson 3), the detected HTTP library, timeouts from properties and observability (metrics and tracing). Inject the builder, not `RestClient.create()`, or you lose all of that. Then build one client per remote service, with its base URL and default headers, and reuse it: a `RestClient` is thread-safe.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DirectoryClient.java',
          code: `package com.taskflow.clients;

import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

record UserProfile(long id, String displayName, String email) {}

@Component
class DirectoryClient {

    private final RestClient http;

    DirectoryClient(RestClient.Builder builder,
                    @Value("\${taskflow.directory.base-url}") String baseUrl,
                    @Value("\${taskflow.directory.api-key}") String apiKey) {
        this.http = builder
                .baseUrl(baseUrl)
                .defaultHeader(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader("X-Api-Key", apiKey)
                .build();
    }

    Optional<UserProfile> findUser(long id) {
        try {
            return Optional.ofNullable(http.get().uri("/users/{id}", id).retrieve().body(UserProfile.class));
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        }
    }

    List<UserProfile> team(String teamKey) {
        return http.get()
                .uri(uri -> uri.path("/users").queryParam("team", teamKey).build())
                .retrieve()
                .body(new ParameterizedTypeReference<List<UserProfile>>() {});
    }
}`,
          highlight: [20, 21, 22, 23, 24, 25, 26, 27, 40, 42],
          caption: '`ParameterizedTypeReference` keeps the generic type at runtime (Java erases `List<UserProfile>` to `List`). The `uri(builder -> ...)` form encodes query parameters correctly.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The builder is shared state',
          text: 'Each injection gets its own builder, but a builder is mutable: calling `baseUrl` on it changes every client built from it afterwards. If one component builds two clients, call `builder.clone()` for the second one.',
        },
      ],
    },
    {
      id: 'errors',
      title: 'Errors: status handlers and the exception hierarchy',
      blocks: [
        {
          type: 'p',
          text: 'Unlike `fetch`, which resolves happily on a 500, `retrieve()` **throws** on any 4xx or 5xx. The exception types tell you what happened, and catching the right one is the difference between "the user does not exist" and "the directory is down".',
        },
        {
          type: 'table',
          head: ['Exception', 'When'],
          rows: [
            ['`HttpClientErrorException` (and `.NotFound`, `.Conflict`, ...)', 'the remote API answered 4xx'],
            ['`HttpServerErrorException` (and `.ServiceUnavailable`, ...)', 'the remote API answered 5xx'],
            ['`RestClientResponseException`', 'common parent of both: status, headers, `getResponseBodyAs(...)`'],
            ['`ResourceAccessException`', 'no HTTP answer at all: connection refused, DNS failure, **timeout**'],
            ['`RestClientException`', 'root of the hierarchy, including body conversion failures'],
          ],
        },
        {
          type: 'p',
          text: '`onStatus` maps statuses to your own exceptions before the default handler runs, so callers deal with domain types. `defaultStatusHandler` on the builder does the same for every request of that client.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'NotificationClient.java',
          code: `package com.taskflow.clients;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

record NotificationRequest(String recipientEmail, String subject, String body) {}

class NotificationRejectedException extends RuntimeException {
    NotificationRejectedException(String detail) {
        super(detail);
    }
}

class NotificationServiceDownException extends RuntimeException {
    NotificationServiceDownException(HttpStatusCode status) {
        super("Notification service answered " + status.value());
    }
}

@Component
class NotificationClient {

    private final RestClient http;
    private final JsonMapper json;

    NotificationClient(RestClient.Builder builder, JsonMapper json,
                       @Value("\${taskflow.notifications.base-url}") String baseUrl) {
        this.json = json;
        this.http = builder.baseUrl(baseUrl)
                .defaultStatusHandler(HttpStatusCode::is5xxServerError, (request, response) -> {
                    throw new NotificationServiceDownException(response.getStatusCode());
                })
                .build();
    }

    void send(NotificationRequest notification) {
        http.post()
                .uri("/notifications")
                .contentType(MediaType.APPLICATION_JSON)
                .body(notification)
                .retrieve()
                .onStatus(status -> status.value() == 422, (request, response) -> {
                    ProblemDetail problem = json.readValue(response.getBody(), ProblemDetail.class);
                    throw new NotificationRejectedException(problem.getDetail());
                })
                .toBodilessEntity();
    }
}`,
          highlight: [35, 36, 37, 47, 48, 49, 50],
          caption: 'The remote API speaks Problem Details too, so its `detail` becomes our message. `toBodilessEntity()` sends the request and ignores the body.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Never pass remote errors straight through',
          text: 'A 404 from the directory is not a 404 from TaskFlow: the client asked TaskFlow for a task, not for a user. Translate remote failures at the boundary into domain outcomes (`Optional.empty()`, a domain exception) and let your own error handler choose the status, often 502 or 503 for a dependency that is down.',
        },
      ],
    },
    {
      id: 'timeouts',
      title: 'Timeouts',
      blocks: [
        {
          type: 'p',
          text: 'A call without a timeout can hang a request thread for as long as the remote server keeps the connection open. With 200 Tomcat threads and a slow dependency, that is how one sick service takes down another. Set a **connect timeout** (establishing the TCP connection) and a **read timeout** (waiting for data) on every client. Unless you configure them, the underlying library\'s defaults apply, and for the JDK `HttpClient` that means no read timeout at all.',
        },
        {
          type: 'code',
          lang: 'yaml',
          code: `spring:
  http:
    clients:
      connect-timeout: 2s     # every auto-configured RestClient / RestTemplate / WebClient
      read-timeout: 5s
      # imperative:
      #   factory: jdk        # force a library: http-components, jetty, reactor, jdk, simple`,
          caption: 'Boot 4 property names. Without a forced factory, Boot picks Apache HttpClient, then Jetty, Reactor Netty, the JDK client, and finally `HttpURLConnection`, by what is on the classpath.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ExchangeRateClientConfig.java',
          code: `package com.taskflow.clients;

import java.time.Duration;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.HttpClientSettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
class ExchangeRateClientConfig {

    // The rates provider is slow but cheap to retry: shorter connect, longer read.
    @Bean
    RestClient exchangeRateRestClient(RestClient.Builder builder) {
        var settings = HttpClientSettings.defaults()
                .withTimeouts(Duration.ofSeconds(1), Duration.ofSeconds(8));
        return builder
                .baseUrl("https://rates.example.com/v2")
                .requestFactory(ClientHttpRequestFactoryBuilder.jdk().build(settings))
                .build();
    }
}`,
          caption: 'Per-client timeouts with Boot\'s `ClientHttpRequestFactoryBuilder`. A timeout surfaces as `ResourceAccessException`.',
        },
      ],
    },
    {
      id: 'http-interfaces',
      title: 'Declarative clients with @HttpExchange',
      blocks: [
        {
          type: 'p',
          text: 'Writing `http.get().uri(...).retrieve().body(...)` for every endpoint gets repetitive. An **HTTP interface client** describes the remote API as a Java interface with `@HttpExchange` annotations, and Spring generates the implementation (a proxy) on top of a `RestClient`. The parameter annotations are the ones you already know from controllers. If you have used Retrofit or Feign, it is the same idea, built into Spring Framework.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DirectoryApi.java',
          code: `package com.taskflow.clients;

import java.util.List;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;
import org.springframework.web.service.annotation.PostExchange;

@HttpExchange(url = "/users", accept = "application/json")
public interface DirectoryApi {

    record MentionRequest(long taskId, String excerpt) {}

    @GetExchange("/{id}")
    UserProfile get(@PathVariable long id);

    @GetExchange
    List<UserProfile> byTeam(@RequestParam String team);

    @PostExchange("/{id}/mentions")
    void mention(@PathVariable long id, @RequestBody MentionRequest mention);
}`,
          caption: 'Return types can be `void`, a body type, `ResponseEntity<T>` or `HttpHeaders`. Errors throw the same exceptions as `RestClient`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DirectoryApiConfig.java',
          code: `package com.taskflow.clients;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

// Option 1: create the proxy yourself (works with plain Spring Framework).
@Configuration
class DirectoryApiConfig {

    @Bean
    DirectoryApi directoryApi(RestClient.Builder builder) {
        RestClient restClient = builder.baseUrl("https://directory.internal.example").build();
        return HttpServiceProxyFactory
                .builderFor(RestClientAdapter.create(restClient))
                .build()
                .createClient(DirectoryApi.class);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DirectoryApiConfig.java',
          code: `package com.taskflow.clients;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.service.registry.ImportHttpServices;

// Option 2 (Boot 4): register the interface in a group; Boot creates the RestClient and the proxy.
@Configuration
@ImportHttpServices(group = "directory", types = DirectoryApi.class)
class DirectoryApiConfig {
}`,
          caption: 'The group is configured with properties: `spring.http.serviceclient.directory.base-url`, plus per-group `connect-timeout` and `read-timeout`. Use one option or the other, not both.',
        },
        {
          type: 'p',
          text: 'Then inject `DirectoryApi` like any bean and call `directoryApi.get(42)`. Interface clients are ideal when a remote API has many endpoints; for one or two calls with unusual error handling, a small `RestClient` wrapper like `NotificationClient` is just as clear.',
        },
      ],
    },
    {
      id: 'retries-and-tests',
      title: 'Retries, and testing a client',
      blocks: [
        {
          type: 'p',
          text: 'Spring Framework 7 brings retries into the core: `@Retryable` on a bean method, activated by `@EnableResilientMethods`. By default it retries any exception up to 3 times with a 1-second delay; always narrow it. Retry only what can succeed on a second try (timeouts, connection failures, 503) and only **idempotent** operations: retrying a `POST /payments` that timed out may charge Youssef twice. `@ConcurrencyLimit` caps how many threads call a fragile dependency at once.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ExchangeRateClient.java',
          code: `package com.taskflow.clients;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Configuration;
import org.springframework.resilience.annotation.ConcurrencyLimit;
import org.springframework.resilience.annotation.EnableResilientMethods;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

@Configuration
@EnableResilientMethods
class ResilienceConfig {
}

@Component
class ExchangeRateClient {

    record Rate(String from, String to, BigDecimal rate) {}

    private final RestClient http;

    ExchangeRateClient(@Qualifier("exchangeRateRestClient") RestClient http) {
        this.http = http;
    }

    @Retryable(includes = {ResourceAccessException.class, HttpServerErrorException.ServiceUnavailable.class},
            maxRetries = 3, delay = 200, multiplier = 2, jitter = 50, maxDelay = 2000)
    @ConcurrencyLimit(10)
    BigDecimal toMad(String currency) {
        Rate rate = http.get()
                .uri("/rates/{from}/MAD", currency)
                .retrieve()
                .body(Rate.class);
        return rate.rate();
    }
}`,
          highlight: [15, 30, 31, 32],
          caption: 'A GET is idempotent, so it is safe to retry. Delays grow 200, 400, 800 ms, with jitter so that many instances do not retry in lockstep. Proxy-based, like `@Transactional`: self-calls are not retried.',
        },
        {
          type: 'p',
          text: 'For circuit breakers, bulkheads and rate limiters, teams use **Resilience4j** (with Spring Cloud Circuit Breaker or its Spring Boot module). Built-in `@Retryable` covers the common case without a dependency.',
        },
        {
          type: 'p',
          text: '`@RestClientTest` starts only what a client needs and binds a **`MockRestServiceServer`** to the auto-configured builder, so no real HTTP call leaves the test. You declare the expected requests and canned responses, the Spring counterpart of `nock` or MSW.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DirectoryClientTest.java',
          code: `package com.taskflow.clients;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withResourceNotFound;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.restclient.test.autoconfigure.RestClientTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;

@RestClientTest(components = DirectoryClient.class, properties = {
        "taskflow.directory.base-url=https://directory.test",
        "taskflow.directory.api-key=test-key"})
class DirectoryClientTest {

    @Autowired
    DirectoryClient client;

    @Autowired
    MockRestServiceServer server;

    @Test
    void readsAUser() {
        server.expect(requestTo("https://directory.test/users/7"))
                .andExpect(header("X-Api-Key", "test-key"))
                .andRespond(withSuccess("""
                        {"id": 7, "displayName": "Amal Benali", "email": "amal@taskflow.example"}
                        """, MediaType.APPLICATION_JSON));

        assertThat(client.findUser(7)).hasValueSatisfying(u -> assertThat(u.displayName()).isEqualTo("Amal Benali"));
    }

    @Test
    void mapsNotFoundToEmpty() {
        server.expect(requestTo("https://directory.test/users/999")).andRespond(withResourceNotFound());

        assertThat(client.findUser(999)).isEmpty();
    }
}`,
          caption: 'Boot 4 moved `@RestClientTest` to `org.springframework.boot.restclient.test.autoconfigure`, in `spring-boot-starter-restclient-test`. Text blocks keep JSON fixtures readable.',
        },
      ],
    },
  ],
  takeaways: [
    'Use `RestClient` for new blocking code; `RestTemplate` is deprecated for removal since Spring Framework 7.1, and `WebClient` is for reactive apps.',
    'Inject Boot\'s `RestClient.Builder` to keep converters, timeouts and observability; build one thread-safe client per remote service.',
    '`retrieve()` throws on 4xx/5xx: map statuses with `onStatus` and translate remote failures into domain outcomes.',
    'Always set connect and read timeouts (`spring.http.clients.*` or per client); a timeout surfaces as `ResourceAccessException`.',
    'Describe large remote APIs as `@HttpExchange` interfaces; register them with `@ImportHttpServices` in Boot 4.',
    'Retry only idempotent calls on transient failures with `@Retryable` + `@EnableResilientMethods`; test clients with `@RestClientTest` and `MockRestServiceServer`.',
  ],
  interview: [
    {
      q: '`RestTemplate`, `RestClient` or `WebClient`: which do you use and why?',
      a: 'For a Spring MVC application I use `RestClient`: it is synchronous like `RestTemplate` but has a fluent API, shares its infrastructure (converters, interceptors, request factories) and is what Spring recommends; `RestTemplate` is deprecated for removal as of Framework 7.1. `WebClient` is for reactive applications or streaming, and pulling in WebFlux just to make HTTP calls from a blocking app adds complexity for little gain. For APIs with many endpoints I declare an HTTP interface client backed by `RestClient`.',
    },
    {
      q: 'How do you make outbound HTTP calls resilient?',
      a: 'First, timeouts on every client, connect and read, so a slow dependency cannot exhaust my request threads. Then retries with backoff and jitter, only for transient failures such as timeouts or 503 and only for idempotent operations, using `@Retryable` in Framework 7 or Resilience4j. For dependencies that fail for longer periods I add a circuit breaker so calls fail fast, and I translate failures into domain outcomes so my API returns a clear 502/503 or degrades gracefully. Metrics on the client (Boot instruments `RestClient` through Micrometer) tell me when it happens.',
    },
    {
      q: 'Why inject `RestClient.Builder` instead of calling `RestClient.create()`?',
      a: 'Boot\'s builder is pre-configured with the application\'s message converters (including its Jackson settings), the chosen HTTP library and timeout properties, and Micrometer observation for metrics and tracing. `RestClient.create()` bypasses all of that, so the client would serialise differently and be invisible in monitoring. The builder bean is a prototype, so each component can customise its own copy.',
    },
  ],
  quiz: [
    {
      q: 'What happens when `http.get().uri("/users/{id}", 9).retrieve().body(UserProfile.class)` gets a 404?',
      options: [
        'It returns `null`',
        'It throws `HttpClientErrorException.NotFound`',
        'It returns an empty `UserProfile`',
        'It throws `ResourceAccessException`',
      ],
      answer: 1,
      explain: '`retrieve()` throws for 4xx and 5xx unless an `onStatus` handler says otherwise. `ResourceAccessException` is for I/O failures such as timeouts, where there is no HTTP status at all.',
    },
    {
      q: 'Which operation is safe to retry automatically after a read timeout?',
      options: [
        '`POST /payments` charging a card',
        '`GET /rates/EUR/MAD`',
        '`POST /notifications` sending an email',
        'All of them, with exponential backoff',
      ],
      answer: 1,
      explain: 'After a timeout you don\'t know whether the server processed the request. Retrying a non-idempotent POST can charge or email twice, unless the API supports idempotency keys. A GET has no side effects.',
    },
    {
      q: 'What is the status of `RestTemplate` in Spring Framework 7.1?',
      options: [
        'The recommended client for servlet applications',
        'Removed',
        'Deprecated for removal; `RestClient` is the replacement',
        'Only available with WebFlux',
      ],
      answer: 2,
      explain: 'Framework 7.0 announced the deprecation and 7.1 marks the class `@Deprecated(forRemoval = true)`. It still works, so existing code keeps running while you migrate.',
    },
    {
      q: 'You annotate a method with `@Retryable(maxRetries = 3)` but failures are never retried. What is the most likely cause?',
      options: [
        'The method returns `void`',
        '`@EnableResilientMethods` is missing, or the method is called from inside the same class',
        '`maxRetries` must be at least 5',
        'Retries only work with `WebClient`',
      ],
      answer: 1,
      explain: 'Resilience annotations are only processed when enabled, and like `@Transactional` they work through a proxy, so a self-call bypasses them.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: REST Clients',
      url: 'https://docs.spring.io/spring-framework/reference/integration/rest-clients.html',
    },
    {
      title: 'Spring Boot reference: Calling REST Services',
      url: 'https://docs.spring.io/spring-boot/reference/io/rest-client.html',
    },
    {
      title: 'Spring Framework reference: Resilience Features (@Retryable, @ConcurrencyLimit)',
      url: 'https://docs.spring.io/spring-framework/reference/core/resilience.html',
    },
    {
      title: 'RestTemplate Javadoc (Spring Framework 7.1)',
      url: 'https://docs.spring.io/spring-framework/docs/7.1.x/javadoc-api/org/springframework/web/client/RestTemplate.html',
    },
  ],
  related: ['spring/error-handling', 'spring/configuration-and-profiles', 'spring/actuator-and-observability', 'spring/testing-strategy', 'spring/async-and-scheduling'],
  glossary: [
    {
      term: 'RestClient',
      definition: 'Spring\'s synchronous HTTP client with a fluent API (since Framework 6.1), the successor of `RestTemplate`.',
    },
    {
      term: 'HTTP interface client',
      definition: 'A Java interface annotated with `@HttpExchange` for which Spring generates an HTTP client implementation.',
    },
    {
      term: 'Idempotent operation',
      definition: 'An operation that has the same effect whether it is performed once or several times, which makes it safe to retry.',
    },
  ],
};

export default lesson;

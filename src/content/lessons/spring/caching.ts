import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'caching',
  title: 'Caching',
  summary: 'Cache the right things with Spring\'s cache abstraction: @Cacheable, @CachePut and @CacheEvict with keys and conditions, the proxy rules that silently disable them, Caffeine and Redis with TTLs, invalidation hazards, and why you cache DTOs and not entities.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Enable caching and explain how `@Cacheable` works through a proxy',
    'Choose cache keys, conditions and `sync`, and avoid key collisions',
    'Keep caches fresh with `@CacheEvict`, `@CachePut` and TTLs, and name the invalidation races',
    'Configure Caffeine (local) or Redis (distributed) and pick between them',
    'Decide what not to cache, and why cached values should be immutable DTOs',
  ],
  prerequisites: ['spring/transactions', 'spring/dtos-and-mapping'],
  sections: [
    {
      id: 'cache-abstraction',
      title: 'The cache abstraction',
      blocks: [
        {
          type: 'p',
          text: 'A cache keeps the result of an expensive call so the next identical call can skip it. Spring\'s **cache abstraction** does this at the method level: annotate a method, and Spring stores its return value under a key built from the arguments. The abstraction (`Cache`, `CacheManager`) is separate from the store, so the same annotations work with an in-memory map, Caffeine or Redis.',
        },
        {
          type: 'compare',
          title: 'Caching a lookup',
          left: {
            label: 'NestJS (cache-manager)',
            lang: 'ts',
            code: `@Injectable()
export class ProjectSummaries {
  constructor(@Inject(CACHE_MANAGER) private cache: Cache) {}

  async get(projectId: number) {
    const key = \`project-summary:\${projectId}\`;
    const hit = await this.cache.get<ProjectSummary>(key);
    if (hit) return hit;
    const summary = await this.loadFromDb(projectId);
    await this.cache.set(key, summary, 600_000);
    return summary;
  }
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'spring',
            file: 'ProjectSummaries.java',
            code: `package com.taskflow.cache;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
public class ProjectSummaries {
    private static final Logger log = LoggerFactory.getLogger(ProjectSummaries.class);
    private final JdbcClient jdbc;

    public ProjectSummaries(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Cacheable("projectSummaries")
    public ProjectSummary get(long projectId) {
        log.info("Loading summary of project {} from the database", projectId);
        return jdbc.sql("""
                select p.id, p.name, count(t.id) as open_tasks
                from projects p
                left join tasks t on t.project_id = p.id and t.status <> 'DONE'
                where p.id = ?
                group by p.id, p.name""")
            .param(projectId)
            .query(ProjectSummary.class)
            .single();
    }

    public ProjectSummary getForDashboard(long projectId) {
        return get(projectId); // this.get(): no proxy, no cache (see below)
    }
}`,
            highlight: [18],
          },
          note: 'Nest\'s `CacheInterceptor` gives you the annotation style for whole HTTP responses; Spring\'s works on any bean method, which is usually a better place to cache.',
        },
        {
          type: 'p',
          text: 'Caching is switched on with `@EnableCaching`. Put it on a small configuration class, not on the main application class (the Boot docs recommend this so that test slices can run without it), and keep cached values as records:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CachingConfig.java',
          code: `package com.taskflow.cache;

import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@EnableCaching
class CachingConfig {
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectSummary.java',
          code: `package com.taskflow.cache;

public record ProjectSummary(long id, String name, int openTasks) {
}`,
        },
        {
          type: 'p',
          text: 'In Boot 4 the cache auto-configuration comes with `spring-boot-starter-cache`; without it, `@EnableCaching` finds no `CacheManager` and startup fails. With the starter and no cache library, Boot auto-configures a `ConcurrentMapCacheManager`: plain maps, no size limit and no expiry. It is fine for learning and tests, not for production, where you add a real provider (later in this lesson).',
        },
      ],
    },
    {
      id: 'cacheable',
      title: '@Cacheable, keys and conditions',
      blocks: [
        {
          type: 'p',
          text: 'Before calling a `@Cacheable` method, the proxy computes the key and looks in the named cache. On a hit it returns the stored value and the method body never runs. On a miss it runs the method and stores the result. Checked on Boot 4.2, two calls to `get(1)` log one database load:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `INFO  c.t.c.ProjectSummaries : Loading summary of project 1 from the database
ProjectSummary[id=1, name=Apollo, openTasks=2]
ProjectSummary[id=1, name=Apollo, openTasks=2]`,
          caption: 'The second line comes from the cache. `JdbcClient` mapped the `open_tasks` column to the `openTasks` record component.',
        },
        {
          type: 'p',
          text: 'The default key comes from the arguments: no argument gives `SimpleKey.EMPTY`, one argument is the key itself, several give a `SimpleKey` of all of them. You can choose the key and add conditions with SpEL (Spring Expression Language), where `#name` refers to a parameter and `#result` to the return value:',
        },
        {
          type: 'table',
          head: ['Attribute', 'Example', 'Effect'],
          rows: [
            ['`key`', '`key = "#projectId"`', 'Only `projectId` forms the key; other parameters are ignored'],
            ['`condition`', '`condition = "#includeArchived == false"`', 'Evaluated *before* the call: if false, no lookup and no caching'],
            ['`unless`', '`unless = "#result.openTasks() == 0"`', 'Evaluated *after* the call: if true, the result is not stored'],
            ['`sync`', '`sync = true`', 'On a miss, only one thread computes the value; the others wait for it'],
            ['`cacheNames`', '`cacheNames = "projectSummaries"`', 'Which cache(s); `@CacheConfig` on the class sets a default'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ExchangeRates.java',
          code: `package com.taskflow.cache;

import java.math.BigDecimal;
import org.springframework.cache.annotation.CacheConfig;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.CachePut;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
@CacheConfig(cacheNames = "exchangeRates")
public class ExchangeRates {
    private final RestClient client;

    public ExchangeRates(RestClient.Builder builder) {
        this.client = builder.baseUrl("https://rates.example.com").build();
    }

    // Invoices are in MAD; the rates API is slow and rate-limited
    @Cacheable(key = "#currency", sync = true)
    public BigDecimal toMad(String currency) {
        return fetch(currency);
    }

    // Always calls the API, then overwrites the cached entry
    @CachePut(key = "#currency")
    public BigDecimal refresh(String currency) {
        return fetch(currency);
    }

    @CacheEvict(allEntries = true)
    public void clear() {
    }

    private BigDecimal fetch(String currency) {
        return client.get()
            .uri("/v1/rates/{from}/MAD", currency)
            .retrieve()
            .body(BigDecimal.class);
    }
}`,
          highlight: [12, 21, 27, 32],
          caption: '`sync = true` protects the API from a **cache stampede**: when a popular entry expires, a hundred requests would otherwise all call it at once. It can\'t be combined with `unless`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Two methods, one cache, same key',
          text: 'If `get(long projectId)` and `getByOwner(long ownerId)` both use the `projectSummaries` cache, the keys `7` (project 7) and `7` (owner 7) collide, and a caller can receive the other method\'s value, or a `ClassCastException` if the types differ. Give each kind of lookup its own cache name, or an explicit key such as `key = "\'owner:\' + #ownerId"`.',
        },
      ],
    },
    {
      id: 'keeping-it-fresh',
      title: 'Evicting, updating and expiring',
      blocks: [
        {
          type: 'p',
          text: 'The hard part of caching is not storing, it is knowing when the stored value is wrong. Completing a task changes the open-task count, so the method that writes must evict the summary:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCommands.java',
          code: `package com.taskflow.cache;

import org.springframework.cache.annotation.CacheEvict;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskCommands {
    private final JdbcClient jdbc;

    public TaskCommands(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    @CacheEvict(cacheNames = "projectSummaries", key = "#projectId")
    public void complete(long projectId, long taskId) {
        jdbc.sql("update tasks set status = 'DONE' where id = ? and project_id = ?")
            .params(taskId, projectId)
            .update();
    }
}`,
          highlight: [17],
          caption: 'Checked on Boot 4.2: after `complete(1, 10)`, the next `get(1)` loads again and returns `openTasks=1`.',
        },
        {
          type: 'list',
          items: [
            '`@CacheEvict` removes after the method returns successfully (or before, with `beforeInvocation = true`); `allEntries = true` clears the whole cache.',
            '`@CachePut` always runs the method and stores the result: use it when the write method *returns the new value*.',
            '`@Caching(evict = {...})` groups several annotations, for example evicting a summary and a list at once.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Invalidation races',
          text: 'Evicting on every write still leaves windows. A reader can load the old row just before your transaction commits and store it just after your eviction, keeping a stale value until the next write. If the eviction runs *inside* the transaction (proxy order decides, it is not guaranteed), a reader can re-cache the old value before the commit. Mitigations: a **TTL** on every cache, so staleness is bounded; `TransactionAwareCacheManagerProxy` (or Redis\'s `transactionAware()`), which delays puts and evictions until after commit; and caching only data that tolerates being a little old.',
        },
        {
          type: 'p',
          text: 'Another bean, another app instance, or an SQL script can change the data without going through your `@CacheEvict`. That is why a **TTL** (time to live) is not optional in production: it is the upper bound on how wrong the cache can be. Spring\'s annotations have no TTL attribute; it is configured on the provider.',
        },
      ],
    },
    {
      id: 'proxy-rules',
      title: 'Proxies: when the annotations do nothing',
      blocks: [
        {
          type: 'p',
          text: 'Caching is applied by the same proxy mechanism as `@Transactional`: callers hold a proxy, and the proxy does the cache lookup before delegating to your object. So the same traps apply, and they fail silently. Checked on Boot 4.2, two calls to `getForDashboard(2)` (which calls `this.get(2)`) hit the database twice:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `INFO  c.t.c.ProjectSummaries : Loading summary of project 2 from the database
ProjectSummary[id=2, name=Atlas, openTasks=1]
INFO  c.t.c.ProjectSummaries : Loading summary of project 2 from the database
ProjectSummary[id=2, name=Atlas, openTasks=1]`,
        },
        {
          type: 'list',
          items: [
            '**Self-invocation**: `this.get(...)` bypasses the proxy. Call the cached method from another bean, or move it to its own bean (a `ProjectSummaryCache`).',
            '**`final` methods or classes**: Boot uses CGLIB subclass proxies, which can\'t override them; `private` methods can\'t be intercepted either.',
            '**Objects created with `new`** are not beans, so they have no proxy.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          text: 'Any annotation that adds behaviour around a method (`@Transactional`, `@Cacheable`, `@Async`, `@Retryable`, `@PreAuthorize`) only works on calls that go through the Spring proxy. When one of them "doesn\'t work", check how the method is called before anything else. See [Transactions](/spring/transactions/#proxies-and-self-invocation).',
        },
      ],
    },
    {
      id: 'providers',
      title: 'Caffeine, Redis and TTLs',
      blocks: [
        {
          type: 'table',
          head: ['', 'Caffeine (local)', 'Redis (distributed)'],
          rows: [
            ['Where values live', 'The JVM heap of each instance', 'A Redis server shared by all instances'],
            ['Speed', 'Nanoseconds, no network', 'A network round trip (sub-millisecond on a LAN)'],
            ['Consistency across instances', 'Each instance has its own copy; an eviction on one doesn\'t reach the others', 'One copy: an eviction is seen by everyone'],
            ['Survives a restart or deploy', 'No', 'Yes'],
            ['Stored as', 'The object reference itself', 'Serialised bytes (JDK serialisation by default, or JSON)'],
            ['Good for', 'Reference data, rates, config, short TTLs', 'Shared expensive results, multi-instance apps'],
          ],
        },
        {
          type: 'p',
          text: '**Caffeine** is the standard local cache (Boot manages its version): add `com.github.ben-manes.caffeine:caffeine` next to `spring-boot-starter-cache`, and Boot creates a `CaffeineCacheManager`. A spec string sets size and expiry for all caches:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  cache:
    cache-names: projectSummaries, exchangeRates
    caffeine:
      spec: maximumSize=10000,expireAfterWrite=10m,recordStats`,
          caption: '`maximumSize` bounds memory (an unbounded cache is a memory leak with extra steps), `expireAfterWrite` is the TTL, `recordStats` feeds the `cache.gets` hit/miss metrics in Actuator.',
        },
        {
          type: 'p',
          text: '**Redis** with `spring-boot-starter-data-redis` gives a `RedisCacheManager`. Boot\'s properties set a default TTL; a customizer gives one cache its own:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  data:
    redis:
      host: redis
      port: 6379
  cache:
    cache-names: projectSummaries, exchangeRates
    redis:
      time-to-live: 10m        # default: entries never expire
      cache-null-values: false
      key-prefix: "taskflow:"`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          file: 'RedisCacheConfig.java',
          code: `// Needs spring-boot-starter-data-redis on the classpath
@Bean
RedisCacheManagerBuilderCustomizer cacheTtls() {
    return builder -> builder
        .withCacheConfiguration("exchangeRates",
            RedisCacheConfiguration.defaultCacheConfig().entryTtl(Duration.ofHours(1)))
        .withCacheConfiguration("projectSummaries",
            RedisCacheConfiguration.defaultCacheConfig().entryTtl(Duration.ofMinutes(5)));
}`,
          caption: 'Redis serialises values with JDK serialisation by default, so cached types must implement `Serializable`, or you configure a JSON serializer in a `RedisCacheConfiguration` bean.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Turn caching off in tests',
          text: '`spring.cache.type: none` in a test profile disables caching entirely, so tests see the database and don\'t pass or fail depending on what an earlier test cached. Test the caching itself in one dedicated test that counts calls to a mock.',
        },
      ],
    },
    {
      id: 'what-to-cache',
      title: 'What to cache, and what not to',
      blocks: [
        {
          type: 'p',
          text: 'A local cache stores **references**. Whoever gets a value from it gets the same object as every other caller. If that object is mutable, one request\'s change becomes everyone\'s, without ever reaching the database. This JDK-only program shows what a map-based cache does:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'SharedCacheEntry.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

public class SharedCacheEntry {
    static class Project {                 // mutable, like a JPA entity
        String name;
        final List<String> members = new ArrayList<>();

        Project(String name) { this.name = name; }
    }

    record ProjectView(String name, List<String> members) {
        ProjectView { members = List.copyOf(members); }
    }

    public static void main(String[] args) {
        ConcurrentMap<Long, Project> entities = new ConcurrentHashMap<>();
        entities.put(1L, new Project("Apollo"));

        Project mine = entities.get(1L);   // request 1
        mine.name = "Apollo (draft)";      // edits "its copy", never saves
        System.out.println(entities.get(1L).name); // request 2 sees the edit

        ConcurrentMap<Long, ProjectView> views = new ConcurrentHashMap<>();
        views.put(1L, new ProjectView("Apollo", List.of("Amal")));
        try {
            views.get(1L).members().add("Karim");
        } catch (UnsupportedOperationException e) {
            System.out.println("A cached ProjectView can't be changed");
        }
    }
}`,
          output: `Apollo (draft)
A cached ProjectView can't be changed`,
        },
        {
          type: 'p',
          text: 'That is the main reason to **cache DTOs, not entities**. A JPA entity is mutable, tied to the persistence context that loaded it, and may hold lazy proxies: read from the cache in a later request, accessing `project.getTasks()` throws `LazyInitializationException` (the session is gone), and with Redis it may not even serialise. An immutable record built for the use case has none of these problems and is smaller. See [DTOs and mapping](/spring/dtos-and-mapping/).',
        },
        {
          type: 'list',
          items: [
            '**Cache** results that are expensive, read far more often than written, and allowed to be slightly stale: reference data, exchange rates, dashboards and counts, calls to slow external APIs.',
            '**Don\'t cache** what is cheap already (a primary-key lookup on an indexed table is often faster than a Redis round trip), what must always be exact (balances, stock, permissions after a revoke), or write-heavy data where you would evict more than you hit.',
            '**Beware of per-user data**: if the result depends on who is asking, the user must be part of the key, or one user sees another\'s data.',
            '**Measure** with Actuator\'s `cache.gets` metric (tagged `result=hit|miss`). A low hit rate means the cache costs memory and complexity for nothing.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Fix the query first',
          text: 'A cache in front of a slow query hides the problem until the cache is cold: after a deploy, a restart or an eviction storm, every request pays the full price at once. Check the query plan, the indexes and N+1 problems before reaching for `@Cacheable`. See [Fetching and the N+1 problem](/spring/fetching-and-n-plus-one/).',
        },
      ],
    },
  ],
  takeaways: [
    '`@EnableCaching` plus `@Cacheable` stores a method\'s result under a key built from its arguments; the default `ConcurrentMapCacheManager` has no size limit or TTL.',
    'Choose keys explicitly when needed, give each kind of lookup its own cache, and use `sync = true` against stampedes.',
    'Writes must `@CacheEvict` (or `@CachePut`), and every production cache needs a TTL, because invalidation is never perfect.',
    'Caching works through the proxy: self-invocation, `final` and `private` methods silently skip it.',
    'Caffeine is fast and per instance; Redis is shared, survives restarts and serialises values.',
    'Cache immutable DTOs, never JPA entities, and don\'t cache what is cheap, per-user without a user key, or must be exact.',
  ],
  interview: [
    {
      q: 'How does `@Cacheable` work, and when does it not work?',
      a: 'Spring wraps the bean in a proxy; before delegating, the proxy builds a key from the arguments (or a SpEL `key`), looks it up in the named cache, and returns the cached value on a hit without running the method. On a miss it runs the method and stores the result, unless `unless` says otherwise. Because it is proxy-based, it doesn\'t apply to calls from within the same object, to `final` or `private` methods, or to objects created with `new`, and nothing warns you.',
    },
    {
      q: 'How do you keep a cache consistent with the database?',
      a: 'I evict or update entries in the methods that write, with `@CacheEvict` or `@CachePut`, and I always set a TTL on the provider, because some changes bypass the application and there are race windows around commits. For data that must be exact I don\'t cache at all. With several instances and a local cache, an eviction only reaches one instance, so either I accept staleness up to the TTL or I use a distributed cache such as Redis; and if evictions must follow the transaction, I make the cache manager transaction-aware so evictions happen after commit.',
    },
    {
      q: 'Caffeine or Redis?',
      a: 'Caffeine is an in-process cache: extremely fast, no network, but each instance has its own copy, so evictions are not shared and the cache is empty after each restart. Redis is a shared, external cache: one copy for all instances that survives deploys, at the cost of a network hop, serialisation and another system to run. I start with Caffeine and short TTLs for reference data, and move to Redis when several instances must see the same invalidation or the computation is expensive enough to share.',
    },
    {
      q: 'Why shouldn\'t you cache JPA entities?',
      a: 'Entities are mutable, so a cached instance is shared by every caller and any change leaks across requests without being saved. They are also tied to the persistence context that loaded them: lazy associations throw `LazyInitializationException` when accessed later, and they serialise badly for Redis. I cache an immutable DTO or record shaped for the use case instead, which is smaller and safe to share.',
    },
  ],
  quiz: [
    {
      q: 'In `ProjectSummaries`, `get(id)` is `@Cacheable` and `getForDashboard(id)` just returns `get(id)`. What happens when a controller calls `getForDashboard(5)` twice on the injected bean?',
      options: [
        'The first call loads from the database, the second is served from the cache',
        'Both calls load from the database: `get` is called on `this`, bypassing the proxy',
        'Spring fails at startup because of the self-call',
        'The cache is used, but only if the class is `final`',
      ],
      answer: 1,
      explain: 'The proxy only intercepts calls that come through it. Inside the object, `get(projectId)` is `this.get(projectId)`, so no cache lookup ever happens. Making the class `final` would make things worse: CGLIB couldn\'t proxy it at all.',
    },
    {
      q: 'Which is the best candidate for `@Cacheable`?',
      options: [
        'The current balance of a customer\'s account',
        'MAD exchange rates from a slow external API, refreshed hourly',
        '`findById` on an indexed primary key, called once per request',
        'The list of tasks assigned to the current user, keyed only by project id',
      ],
      answer: 1,
      explain: 'Rates are expensive to fetch, read often and fine if a few minutes old. A balance must be exact, an indexed primary-key lookup is already cheap, and per-user data keyed without the user leaks one user\'s data to another.',
    },
    {
      q: 'Three instances use Caffeine. Instance A runs a method annotated `@CacheEvict("projectSummaries")`. What do instances B and C see?',
      options: [
        'The eviction, because Spring broadcasts it',
        'Their own cached copies, which stay until their TTL expires or they evict them',
        'An error, because Caffeine doesn\'t support eviction',
        'Fresh data, because Caffeine reads through to the database',
      ],
      answer: 1,
      explain: 'A local cache lives in each JVM. Nothing tells B and C about A\'s eviction, so they serve stale values up to their TTL. Shared invalidation needs a distributed cache such as Redis (or a messaging layer you build).',
    },
    {
      q: 'What does `@Cacheable(cacheNames = "rates", key = "#currency", sync = true)` add compared to the same annotation without `sync`?',
      options: [
        'The cache is written synchronously to Redis',
        'On a miss, only one thread computes the value while other callers for the same key wait',
        'The method runs in a transaction',
        'Entries expire when the method is called again',
      ],
      answer: 1,
      explain: '`sync = true` prevents a stampede: concurrent misses for the same key wait for one computation instead of all calling the expensive method. It needs provider support (Caffeine and Redis have it) and can\'t be combined with `unless`.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Caching', url: 'https://docs.spring.io/spring-boot/reference/io/caching.html' },
    {
      title: 'Spring Framework reference: Declarative annotation-based caching',
      url: 'https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html',
    },
    { title: 'Spring Boot reference: Metrics (cache metrics)', url: 'https://docs.spring.io/spring-boot/reference/actuator/metrics.html' },
  ],
  related: ['spring/transactions', 'spring/dtos-and-mapping', 'spring/fetching-and-n-plus-one', 'spring/actuator-and-observability'],
  glossary: [
    {
      term: 'Cache abstraction',
      definition: 'Spring\'s `Cache`/`CacheManager` API and annotations that add caching to bean methods independently of the store (Caffeine, Redis...).',
    },
    {
      term: 'TTL',
      definition: 'Time to live: how long a cache entry may be served before it expires and is loaded again.',
    },
    {
      term: 'Cache stampede',
      definition: 'Many concurrent requests missing the same expired entry and all recomputing it at once.',
    },
  ],
};

export default lesson;

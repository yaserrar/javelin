import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'beans-and-scopes',
  title: 'Beans, scopes and lifecycle',
  summary: 'What a bean is, the ways to declare one, the scopes and why singletons must be thread-safe, the lifecycle callbacks, and how BeanPostProcessors turn @Transactional into a proxy, self-invocation trap included.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Declare beans with stereotypes and with `@Configuration` + `@Bean`, and know when to use each',
    'Explain full and lite `@Configuration` mode (`proxyBeanMethods`)',
    'Choose a scope, and avoid the prototype-in-singleton and shared-state traps',
    'List the lifecycle callbacks in order, and know when lazy initialisation is worth it',
    'Explain how a `BeanPostProcessor` creates the proxy behind `@Transactional`, and why self-invocation bypasses it',
  ],
  prerequisites: ['spring/ioc-and-dependency-injection'],
  sections: [
    {
      id: 'what-is-a-bean',
      title: 'What a bean is',
      blocks: [
        {
          type: 'p',
          text: 'A **bean** is an object that the Spring container creates, wires, and manages for its whole life. The container works from **bean definitions**: for each bean, which class or factory method to call, its name, its scope, whether it is lazy, and which callbacks to run. Your code rarely sees a definition, but every annotation in this lesson ends up as one.',
        },
        {
          type: 'p',
          text: 'Most beans come from **component scanning**: Spring looks through the packages under your main class for classes annotated with a stereotype. All stereotypes are `@Component` underneath; the more specific ones document intent, and some add behaviour:',
        },
        {
          type: 'table',
          head: ['Annotation', 'Use it for', 'Extra behaviour'],
          rows: [
            ['`@Component`', 'Any bean that is not one of the below', 'None'],
            ['`@Service`', 'Business logic, use cases', 'None (documentation only)'],
            ['`@Repository`', 'Data access classes', 'Persistence exceptions are translated into Spring\'s `DataAccessException` hierarchy'],
            ['`@Controller` / `@RestController`', 'Web endpoints', 'Request mappings are detected; `@RestController` adds `@ResponseBody`'],
            ['`@Configuration`', 'Classes that declare `@Bean` methods', 'Proxied so that `@Bean` methods return shared instances (see below)'],
          ],
        },
        {
          type: 'p',
          text: 'Every bean has a **name**. For a scanned class it is the simple class name with a lower-case first letter (`TaskService` becomes `taskService`) unless you give one (`@Service("tasks")`); for a `@Bean` method it is the method name. Names matter for `@Qualifier`, for `Map<String, T>` injection and in error reports. Spring Boot refuses two definitions with the same name (`spring.main.allow-bean-definition-overriding` is `false`), so a clash fails at startup instead of silently replacing a bean.',
        },
      ],
    },
    {
      id: 'configuration-and-bean',
      title: '@Configuration and @Bean',
      blocks: [
        {
          type: 'p',
          text: 'You can\'t put `@Component` on a class you don\'t own, such as `java.time.Clock` or a client from a library, and some beans need configuration code. For those, write a `@Bean` method in a `@Configuration` class: Spring calls it once and registers the result. Method parameters are injected like constructor parameters. It is the `useFactory` provider of NestJS.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TimeConfig.java',
          code: `package com.taskflow.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.stereotype.Service;

@Configuration(proxyBeanMethods = false)
public class TimeConfig {

    @Bean
    Clock clock() {
        return Clock.system(ZoneId.of("Africa/Casablanca"));
    }
}

@Service
class DueDateService {
    private final Clock clock;

    DueDateService(Clock clock) { // tests pass Clock.fixed(...) instead
        this.clock = clock;
    }

    boolean isOverdue(java.time.LocalDate due) {
        return due.isBefore(java.time.LocalDate.now(clock));
    }
}`,
          highlight: [12, 13, 14, 15],
          caption: 'Injecting a `Clock` instead of calling `LocalDate.now()` makes time testable. See [Dates and times](/java/date-and-time/).',
        },
        {
          type: 'p',
          text: 'By default a `@Configuration` class runs in **full mode**: Spring subclasses it with CGLIB, and a call from one `@Bean` method to another is intercepted and returns the existing bean. With `@Configuration(proxyBeanMethods = false)`, the **lite mode**, there is no subclass and such a call is a plain Java call that creates a new object. Spring Boot\'s own auto-configurations all use lite mode, because it starts faster and works without a CGLIB subclass.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ConfigModes.java',
          code: `package com.taskflow.modes;

import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

class IdGenerator {
    static final AtomicInteger created = new AtomicInteger();
    final int instance = created.incrementAndGet();
}

record Consumer(String name, int generator) {}

@Configuration
class FullConfig {
    @Bean IdGenerator ids() { return new IdGenerator(); }
    @Bean Consumer tasks() { return new Consumer("tasks", ids().instance); }    // intercepted
    @Bean Consumer projects() { return new Consumer("projects", ids().instance); }
}

@Configuration(proxyBeanMethods = false)
class LiteConfig {
    @Bean IdGenerator liteIds() { return new IdGenerator(); }
    @Bean Consumer invoices() { return new Consumer("invoices", liteIds().instance); } // plain call
    @Bean Consumer payments(IdGenerator liteIds) { return new Consumer("payments", liteIds.instance); }
}

public class ConfigModes {
    public static void main(String[] args) {
        try (var ctx = new AnnotationConfigApplicationContext(FullConfig.class, LiteConfig.class)) {
            for (var name : new String[] {"tasks", "projects", "invoices", "payments"}) {
                System.out.println(ctx.getBean(name, Consumer.class));
            }
            System.out.println(ctx.getBean(FullConfig.class).getClass().getSimpleName());
        }
    }
}`,
          highlight: [18, 19, 25, 26],
          output: `Consumer[name=tasks, generator=1]
Consumer[name=projects, generator=1]
Consumer[name=invoices, generator=3]
Consumer[name=payments, generator=2]
FullConfig$$SpringCGLIB$$0`,
          caption: 'Output from running it against the Spring 7.1 jars. In lite mode `liteIds()` built a third generator; the bean itself is instance 2, which `payments` gets through its parameter.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Write @Bean methods that take parameters',
          text: 'Ask for other beans as method parameters, like `payments(IdGenerator liteIds)`, instead of calling `@Bean` methods. Then the mode no longer matters and you can always use `proxyBeanMethods = false`.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Programmatic registration in Spring Framework 7',
          text: 'Framework 7 adds `BeanRegistrar`, an interface for registering beans in code (for example, in a loop or based on the `Environment`), imported with `@Import`. You will rarely need it in an application; it is aimed at libraries and at replacing complex conditional configuration.',
        },
      ],
    },
    {
      id: 'scopes',
      title: 'Scopes',
      blocks: [
        {
          type: 'p',
          text: 'A **scope** says how many instances of a bean exist and for how long. The default is **singleton**: one instance per container, created at startup and shared by everyone. This is not the GoF Singleton pattern (one per JVM, enforced by the class); it is one per `ApplicationContext`, enforced by the container, and the class stays a normal, testable class. See [Singleton](/principles/singleton/).',
        },
        {
          type: 'table',
          head: ['Scope', 'Instances', 'Typical use'],
          rows: [
            ['`singleton` (default)', 'One per container', 'Services, repositories, controllers, clients: almost everything'],
            ['`prototype`', 'A new one each time the bean is requested', 'Stateful helpers, builders; rare'],
            ['`request`', 'One per HTTP request', 'Per-request data you can\'t pass as a parameter'],
            ['`session`', 'One per HTTP session', 'Server-side session state (rare in stateless APIs)'],
            ['`application`', 'One per `ServletContext`', 'Almost never in Boot apps'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Singletons are shared between threads',
          text: 'Spring creates the singleton once; it does nothing to make it thread-safe. Tomcat calls it from many request threads at once, so any mutable field is a race. Keep singletons stateless (only `final` dependencies), or use thread-safe types on purpose. This is the most common follow-up question after "what is the default scope?".',
        },
        {
          type: 'p',
          text: 'The classic scope trap: a **prototype bean injected into a singleton** is injected once, when the singleton is built, so the singleton keeps the same "prototype" forever. To get a fresh instance each time, inject an `ObjectProvider<T>` and call `getObject()`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PrototypeTrap.java',
          code: `package com.taskflow.scopes;

import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

@Component
@Scope("prototype")
class CsvExport {
    static final AtomicInteger created = new AtomicInteger();
    final int id = created.incrementAndGet();
}

@Component
class ExportService {
    private final CsvExport injectedOnce;
    private final ObjectProvider<CsvExport> exports;

    ExportService(CsvExport injectedOnce, ObjectProvider<CsvExport> exports) {
        this.injectedOnce = injectedOnce;
        this.exports = exports;
    }

    String run() {
        return "injected=" + injectedOnce.id + " fresh=" + exports.getObject().id;
    }
}

public class PrototypeTrap {
    public static void main(String[] args) {
        try (var ctx = new AnnotationConfigApplicationContext(CsvExport.class, ExportService.class)) {
            var service = ctx.getBean(ExportService.class);
            System.out.println(service.run());
            System.out.println(service.run());
        }
    }
}`,
          highlight: [10, 18, 27],
          output: `injected=1 fresh=2
injected=1 fresh=3`,
        },
        {
          type: 'p',
          text: 'Request and session beans have the opposite problem: when the singleton is created at startup there is no request yet. Spring solves it with a **scoped proxy**: the singleton gets a proxy, and each call is routed to the instance of the current request. `@RequestScope` turns that proxy on by default (`proxyMode = TARGET_CLASS`).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'RequestContext.java',
          code: `package com.taskflow.scopes;

import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;
import org.springframework.web.context.annotation.RequestScope;

@Component
@RequestScope
public class RequestContext {
    private String tenant = "default";

    public String tenant() { return tenant; }
    public void tenant(String tenant) { this.tenant = tenant; }
}

@Service
class ReportQueries {
    private final RequestContext context; // a proxy; each call reaches this request's instance

    ReportQueries(RequestContext context) {
        this.context = context;
    }

    String scope() {
        return "tenant " + context.tenant();
    }
}`,
          caption: 'It works, but a request-scoped bean is hidden state. Prefer passing the tenant as a parameter, or reading it from the security context.',
        },
      ],
    },
    {
      id: 'lifecycle',
      title: 'Lifecycle callbacks and lazy beans',
      blocks: [
        {
          type: 'p',
          text: 'For each bean, the container runs a fixed sequence: construct (constructor injection), inject remaining fields and setters, run `BeanPostProcessor`s *before* initialisation, call the init callbacks, run post-processors *after* initialisation (this is where proxies appear), then hand the bean out. On shutdown, destroy callbacks run in reverse dependency order.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'LifecycleDemo.java',
          code: `package com.taskflow.lifecycle;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

class SearchIndex implements InitializingBean, DisposableBean {
    SearchIndex() { System.out.println("1 constructor"); }

    @PostConstruct
    void warmUp() { System.out.println("3 @PostConstruct"); }

    @Override
    public void afterPropertiesSet() { System.out.println("4 afterPropertiesSet"); }

    @PreDestroy
    void flush() { System.out.println("7 @PreDestroy"); }

    @Override
    public void destroy() { System.out.println("8 destroy"); }
}

class TracingPostProcessor implements BeanPostProcessor {
    @Override
    public Object postProcessBeforeInitialization(Object bean, String name) {
        if (bean instanceof SearchIndex) System.out.println("2 before init");
        return bean;
    }

    @Override
    public Object postProcessAfterInitialization(Object bean, String name) {
        if (bean instanceof SearchIndex) System.out.println("5 after init (proxies are created here)");
        return bean; // may return a different object, such as a proxy
    }
}

public class LifecycleDemo {
    public static void main(String[] args) {
        try (var ctx = new AnnotationConfigApplicationContext(TracingPostProcessor.class, SearchIndex.class)) {
            System.out.println("6 ready");
        }
    }
}`,
          output: `1 constructor
2 before init
3 @PostConstruct
4 afterPropertiesSet
5 after init (proxies are created here)
6 ready
7 @PreDestroy
8 destroy`,
          caption: 'Real output. `@PostConstruct` and `@PreDestroy` are Jakarta annotations; prefer them over `InitializingBean` and `DisposableBean`, which tie your class to Spring interfaces.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '@PostConstruct runs before the proxy exists',
          text: 'Step 3 runs on the raw object, before step 5 wraps it. A `@Transactional` method called from `@PostConstruct` runs without a transaction. For startup work that needs the full application (transactions, other beans\' proxies, the web server), use an `ApplicationRunner` bean or listen for `ApplicationReadyEvent`.',
        },
        {
          type: 'p',
          text: 'Singletons are created **eagerly** at startup, so configuration errors appear immediately. `@Lazy` on a bean delays its creation until first use, and `spring.main.lazy-initialization=true` makes every bean lazy. That speeds up startup (useful in some tests and dev loops), but errors move to the first request that touches the bean, and that first request is slower. Keep production eager.',
        },
      ],
    },
    {
      id: 'proxies',
      title: 'BeanPostProcessors and the proxy behind @Transactional',
      blocks: [
        {
          type: 'p',
          text: 'A `BeanPostProcessor` is a bean that sees every other bean as it is created and can replace it. Spring itself is built from them: one processes `@Autowired`, one runs `@PostConstruct`, and the **auto-proxy creator** (in Boot, usually `AnnotationAwareAspectJAutoProxyCreator`) checks each bean for advice such as `@Transactional`, `@Cacheable`, `@PreAuthorize` or your own `@Aspect`s (`@Async` has its own post-processor that works the same way). If a bean needs one, `postProcessAfterInitialization` returns a **proxy** that wraps it, and the proxy is what every other bean receives.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `TaskController ──calls──▶ TaskService$$SpringCGLIB$$0 (proxy)      TaskService (your object)
                          │ 1. begin transaction
                          │ 2. call ───────────────────────────────▶ complete(id)
                          │ 3. commit, or roll back on RuntimeException ◀── returns / throws`,
          caption: 'Spring Boot uses CGLIB class-based proxies by default: a generated subclass of your class. That is why `final` classes and methods can\'t be advised.',
        },
        {
          type: 'p',
          text: 'The consequence every Spring interviewer asks about: **self-invocation**. A call from one method of the bean to another goes through `this`, the raw object, not through the proxy. The annotation on the called method is ignored.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tx;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class TaskService {

    public void completeAll(Iterable<Long> ids) {
        ids.forEach(this::complete); // this = raw object: no proxy, no transaction
    }

    @Transactional
    public void complete(long id) {
        boolean inTx = TransactionSynchronizationManager.isActualTransactionActive();
        System.out.println("complete " + id + " in transaction: " + inTx);
    }
}`,
          highlight: [11, 14],
          output: `complete 1 in transaction: false
complete 2 in transaction: false`,
          caption: 'Checked in a Boot 4.2 app: `completeAll` called from a controller prints `false`; calling `complete` directly from another bean prints `true`.',
        },
        {
          type: 'list',
          items: [
            '**Move the transactional method to another bean** (the cleanest fix): `TaskCompletion.complete(id)` called from `TaskService`.',
            '**Put `@Transactional` on the outer method**, if the whole loop should be one transaction.',
            '**Use `TransactionTemplate`** for programmatic transactions when the boundary is inside a method.',
            'Injecting the bean into itself (`@Lazy TaskService self`) works but is confusing; avoid it.',
          ],
        },
        {
          type: 'p',
          text: 'The same rule applies to `@Async`, `@Cacheable`, `@Retryable` and method security. Transactions themselves (propagation, rollback rules, read-only) are in [Transactions](/spring/transactions/); the proxy pattern in general is in [Decorator and proxy](/principles/decorator-and-proxy/).',
        },
      ],
    },
  ],
  takeaways: [
    'A bean is an object the container creates, wires and manages; stereotypes declare beans by scanning, `@Bean` methods declare the ones you can\'t annotate.',
    'Full `@Configuration` mode intercepts calls between `@Bean` methods; with `proxyBeanMethods = false` they are plain calls, so inject parameters instead.',
    'Singleton is the default scope: one shared instance per container, used by many threads, so keep it stateless. A prototype injected into a singleton is created only once; use `ObjectProvider`.',
    'Lifecycle: constructor, injection, post-processors before init, `@PostConstruct`, post-processors after init (proxies), use, `@PreDestroy`.',
    '`@Transactional` and friends work through a proxy created by a `BeanPostProcessor`; calls through `this` bypass it.',
  ],
  interview: [
    {
      q: 'What bean scopes does Spring have, and what is the default?',
      a: 'Singleton is the default: one instance per application context, created eagerly at startup. Prototype gives a new instance on every lookup or injection. Web applications add request, session and application scopes. A singleton is shared by all request threads, so it must be stateless or thread-safe; and a prototype injected into a singleton is created once, so you inject an `ObjectProvider` to get a new instance each time.',
    },
    {
      q: 'What is the difference between `@Component` and `@Bean`?',
      a: '`@Component` (and `@Service`, `@Repository`, `@Controller`) goes on your own class, and component scanning registers it. `@Bean` goes on a method in a `@Configuration` class; Spring calls the method and registers what it returns. Use `@Bean` for classes you don\'t own, like a `Clock` or a library client, or when creating the object needs code or several differently configured instances.',
    },
    {
      q: 'Describe the lifecycle of a Spring bean.',
      a: 'The container instantiates the bean through its constructor, injecting constructor dependencies, then injects fields and setters. `BeanPostProcessor.postProcessBeforeInitialization` runs, then `@PostConstruct`, `afterPropertiesSet` and any custom init method, then `postProcessAfterInitialization`, which is where AOP proxies are created. The bean is then in use until the context closes, when `@PreDestroy`, `destroy()` and custom destroy methods run. Prototype beans are not destroyed by the container.',
    },
    {
      q: 'Why does `@Transactional` sometimes have no effect?',
      a: 'Because it is implemented by a proxy around the bean, and only calls that go through the proxy are intercepted. The usual causes are self-invocation, where a method calls another method of the same class through `this`; a `final` or `private` method, which a CGLIB subclass can\'t override; calling it from `@PostConstruct`, before the proxy exists; or an object created with `new` instead of injected. The fix is usually to move the transactional method to another bean.',
      code: {
        lang: 'java',
        verify: 'spring',
        file: 'TaskCompletion.java',
        code: `package com.taskflow.txfix;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskCompletion {
    @Transactional
    public void complete(long id) { /* runs in a transaction when called from another bean */ }
}

@Service
class TaskService {
    private final TaskCompletion completion;

    TaskService(TaskCompletion completion) {
        this.completion = completion;
    }

    void completeAll(Iterable<Long> ids) {
        ids.forEach(completion::complete); // through the proxy
    }
}`,
      },
    },
  ],
  quiz: [
    {
      q: 'Is a singleton Spring bean thread-safe?',
      options: [
        'Yes, Spring synchronises access to singletons',
        'Only if it has no mutable state (or protects it); Spring does not make it thread-safe',
        'Yes, because each thread gets its own copy',
        'No, so singletons must never be used in web applications',
      ],
      answer: 1,
      explain: 'Spring creates one instance and hands the same object to every caller, on every thread. Thread safety is your job: stateless beans are safe by construction. Per-thread copies would be a different scope, and singletons are the normal choice in web apps.',
    },
    {
      q: 'A `@Scope("prototype")` bean is injected into a singleton\'s constructor. How many instances does the singleton see over its life?',
      options: ['One', 'One per method call', 'One per thread', 'One per HTTP request'],
      answer: 0,
      explain: 'Injection happens once, when the singleton is created, so it keeps that one instance. Prototype means "new instance per lookup", and there was only one lookup. Use `ObjectProvider<T>.getObject()` to look it up each time.',
    },
    {
      q: 'In a `@Configuration(proxyBeanMethods = false)` class, `@Bean A a()` calls `b()`, another `@Bean` method. What does `a()` get?',
      options: [
        'The `b` bean from the container',
        'A new `B` object, not the bean',
        'A compile error',
        'An exception at startup',
      ],
      answer: 1,
      explain: 'In lite mode there is no CGLIB subclass to intercept the call, so `b()` is just a Java method call that creates another object. Declare `B` as a parameter of `a(B b)` to get the bean in either mode.',
    },
    {
      q: 'Where in the lifecycle is the proxy for `@Transactional` created?',
      options: [
        'In the constructor',
        'In `@PostConstruct`',
        'In `BeanPostProcessor.postProcessAfterInitialization`',
        'On the first call to a transactional method',
      ],
      answer: 2,
      explain: 'The auto-proxy creator is a `BeanPostProcessor`; after initialisation it returns a proxy instead of the raw bean. That is also why `@PostConstruct` code runs without the proxy.',
    },
    {
      q: 'What does this print when a controller calls `completeAll(List.of(1L))`?',
      code: {
        lang: 'java',
        verify: 'spring',
        file: 'QuizService.java',
        code: `package com.taskflow.quiz;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class QuizService {
    public void completeAll(java.util.List<Long> ids) {
        ids.forEach(this::complete);
    }

    @Transactional
    public void complete(long id) {
        System.out.println(TransactionSynchronizationManager.isActualTransactionActive());
    }
}`,
      },
      options: ['`true`', '`false`', 'It throws `TransactionRequiredException`', 'It depends on the isolation level'],
      answer: 1,
      explain: 'The controller calls `completeAll` on the proxy, which has no `@Transactional`, so no transaction starts. `this::complete` then calls the raw object, bypassing the proxy, so `@Transactional` on `complete` is never applied.',
    },
  ],
  sources: [
    { title: 'Spring Framework reference: Bean Scopes', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html' },
    { title: 'Spring Framework reference: Customizing the Nature of a Bean (lifecycle callbacks)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html' },
    { title: 'Spring Framework reference: Basic Concepts, @Bean and @Configuration (lite mode)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/java/basic-concepts.html' },
    { title: 'Spring Framework reference: Container Extension Points (BeanPostProcessor)', url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html' },
    { title: 'Spring Framework reference: Proxying Mechanisms', url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html' },
  ],
  related: ['spring/ioc-and-dependency-injection', 'spring/transactions', 'principles/decorator-and-proxy', 'principles/singleton'],
  glossary: [
    {
      term: 'Bean',
      definition: 'An object created, wired and managed by the Spring container, described by a bean definition (class or factory method, name, scope, callbacks).',
    },
    {
      term: 'Bean scope',
      definition: 'The rule for how many instances of a bean exist and how long they live: singleton (default), prototype, request, session or application.',
    },
    {
      term: 'BeanPostProcessor',
      definition: 'A container extension that sees every bean around its initialisation and may modify or replace it; Spring uses it to create AOP proxies.',
    },
    {
      term: 'Self-invocation',
      definition: 'A call from one method of a bean to another through `this`, which bypasses the proxy and therefore any `@Transactional`, `@Async` or `@Cacheable` on the called method.',
    },
  ],
};

export default lesson;

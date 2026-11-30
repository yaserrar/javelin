import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'decorator-and-proxy',
  title: 'Decorator and proxy',
  summary: 'Wrap an object to add behaviour (decorator) or to control access to it (proxy): a caching repository, the JDK\'s collection views and I/O streams, `java.lang.reflect.Proxy`, CGLIB, and how Spring AOP\'s proxies implement `@Transactional`, `@Cacheable` and `@Async`, and why self-invocation bypasses them.',
  level: 'advanced',
  minutes: 15,
  objectives: [
    'Write a decorator that adds caching or logging to a repository without changing it',
    'Recognise decorators in the JDK: `Collections.unmodifiableList` and stacked I/O streams',
    'Tell a proxy from a decorator, and build a JDK dynamic proxy with `java.lang.reflect.Proxy`',
    'Explain how Spring uses JDK and CGLIB proxies for `@Transactional`, `@Cacheable` and `@Async`, and why `this.method()` bypasses them',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'java/inheritance-and-polymorphism'],
  sections: [
    {
      id: 'decorator',
      title: 'Decorator: wrap to add behaviour',
      blocks: [
        {
          type: 'p',
          text: 'Project lookups are slow and the same projects are read again and again. You could put a cache inside the repository class, but then the repository does two jobs and every test of it deals with the cache. You could subclass it (`CachingJdbcProjectRepository`), and then you need `LoggingCachingJdbcProjectRepository` when someone wants logging too. Subclasses for every combination is the problem the **Decorator** pattern (Gang of Four) solves.',
        },
        {
          type: 'p',
          text: 'A decorator **implements the same interface** as the object it wraps, holds a reference to it (the *delegate*), forwards each call and adds something before or after. Because it has the same type, callers can\'t tell, and decorators can be stacked in any order.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'DecoratorDemo.java',
          code: `import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

public class DecoratorDemo {
    record Project(long id, String name) {}

    interface ProjectRepository {
        Optional<Project> findById(long id);
    }

    static final class DatabaseProjectRepository implements ProjectRepository {
        private final Map<Long, Project> rows = Map.of(
                1L, new Project(1, "TaskFlow"), 2L, new Project(2, "Website redesign"));

        public Optional<Project> findById(long id) {
            System.out.println("  SELECT * FROM projects WHERE id = " + id);
            return Optional.ofNullable(rows.get(id));
        }
    }

    static final class CachingProjectRepository implements ProjectRepository {
        private final ProjectRepository delegate;
        private final Map<Long, Optional<Project>> cache = new HashMap<>();

        CachingProjectRepository(ProjectRepository delegate) {
            this.delegate = delegate;
        }

        public Optional<Project> findById(long id) {
            return cache.computeIfAbsent(id, delegate::findById);
        }
    }

    static final class LoggingProjectRepository implements ProjectRepository {
        private final ProjectRepository delegate;

        LoggingProjectRepository(ProjectRepository delegate) {
            this.delegate = delegate;
        }

        public Optional<Project> findById(long id) {
            System.out.println("findById(" + id + ")");
            var result = delegate.findById(id);
            System.out.println("  -> " + result.map(Project::name).orElse("not found"));
            return result;
        }
    }

    public static void main(String[] args) {
        ProjectRepository projects = new LoggingProjectRepository(
                new CachingProjectRepository(new DatabaseProjectRepository()));

        projects.findById(1);
        projects.findById(1); // served by the cache: no SELECT
        projects.findById(3);
    }
}`,
          highlight: [22, 23, 31, 51, 52],
          output: `findById(1)
  SELECT * FROM projects WHERE id = 1
  -> TaskFlow
findById(1)
  -> TaskFlow
findById(3)
  SELECT * FROM projects WHERE id = 3
  -> not found`,
          caption: 'Each class does one thing. Swap the two decorators and logging would only see cache misses.',
        },
        {
          type: 'p',
          text: 'The JDK\'s decorators are worth naming in an interview. `Collections.unmodifiableList(list)` and `Collections.synchronizedList(list)` wrap a list and add a rule (no writes, or a lock). The `java.io` streams are decorators all the way down: each wrapper adds one capability (decompression, bytes-to-characters, buffering) to the stream inside it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'JdkDecorators.java',
          code: `import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

public class JdkDecorators {
    public static void main(String[] args) throws IOException {
        var members = new ArrayList<>(List.of("Amal", "Karim"));
        List<String> readOnlyView = Collections.unmodifiableList(members); // decorator
        List<String> snapshot = List.copyOf(members);                      // copy

        members.add("Sara");
        System.out.println(readOnlyView);
        System.out.println(snapshot);
        try {
            readOnlyView.add("Youssef");
        } catch (UnsupportedOperationException e) {
            System.out.println("the view rejects writes");
        }

        var gzipped = new ByteArrayOutputStream();
        try (var out = new PrintWriter(new OutputStreamWriter(
                new GZIPOutputStream(gzipped), StandardCharsets.UTF_8))) {
            out.println("id,title");
            out.println("1,Plan sprint");
        }

        try (var in = new BufferedReader(new InputStreamReader(
                new GZIPInputStream(new ByteArrayInputStream(gzipped.toByteArray())),
                StandardCharsets.UTF_8))) {
            in.lines().forEach(System.out::println);
        }
    }
}`,
          highlight: [18, 31, 32, 37, 38, 39],
          output: `[Amal, Karim, Sara]
[Amal, Karim]
the view rejects writes
id,title
1,Plan sprint`,
          caption: 'The unmodifiable *view* still shows changes made through the original list; `List.copyOf` doesn\'t. That difference is a favourite interview question (see [Immutability](/java/immutability/)).',
        },
        {
          type: 'p',
          text: 'In web code you meet decorators as **request and response wrappers**: the Servlet API\'s `HttpServletRequestWrapper`, and Spring\'s `ContentCachingRequestWrapper`, which wraps a request so its body can be read again for logging. Spring\'s cache abstraction even has a class named `TransactionAwareCacheDecorator`, which delays cache writes until the transaction commits.',
        },
      ],
    },
    {
      id: 'proxy',
      title: 'Proxy: wrap to control access',
      blocks: [
        {
          type: 'p',
          text: 'A **Proxy** has the same structure: same interface, holds or locates the real object, forwards calls. The difference is intent. A decorator adds behaviour and is assembled by the client; a proxy **controls access** to a real subject, often creating or locating it itself, and the client usually doesn\'t know it is there.',
        },
        {
          type: 'table',
          head: ['Kind of proxy', 'What it controls', 'Where you meet it'],
          rows: [
            ['virtual (lazy) proxy', 'creates or loads the real object on first use', 'Hibernate lazy associations and `getReferenceById` return proxies that query on first access'],
            ['remote proxy', 'turns a call into a network request', 'Spring HTTP interface clients (`@HttpExchange`), built by `HttpServiceProxyFactory`'],
            ['protection proxy', 'checks permissions before the call', '`@PreAuthorize` method security'],
            ['smart proxy', 'adds a transaction, cache or async hand-off around the call', '`@Transactional`, `@Cacheable`, `@Async`'],
          ],
        },
        {
          type: 'p',
          text: 'Spring Data is the striking example for a NestJS developer: you write `interface TaskRepository extends JpaRepository<Task, Long>` and never implement it. At startup Spring Data creates a proxy for the interface that turns each call into a query.',
        },
      ],
    },
    {
      id: 'dynamic-proxies',
      title: 'Dynamic proxies: JDK and CGLIB',
      blocks: [
        {
          type: 'p',
          text: 'Writing a decorator class per interface doesn\'t scale for cross-cutting concerns like logging every method of every service. Java can generate proxy classes **at run time**. `java.lang.reflect.Proxy.newProxyInstance` creates an object that implements the given interfaces and sends every call to one `InvocationHandler`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'LoggingProxyDemo.java',
          code: `import java.lang.reflect.InvocationHandler;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.util.Arrays;

public class LoggingProxyDemo {
    interface TaskService {
        String assign(long taskId, String assignee);
        int assignAll(String assignee);
    }

    static final class SimpleTaskService implements TaskService {
        public String assign(long taskId, String assignee) {
            return "task " + taskId + " -> " + assignee;
        }

        public int assignAll(String assignee) {
            assign(1, assignee); // self-invocation: a plain call on 'this', not on the proxy
            assign(2, assignee);
            return 2;
        }
    }

    static <T> T logging(T target, Class<T> type) {
        InvocationHandler handler = (proxy, method, args) -> {
            System.out.println("-> " + method.getName() + Arrays.toString(args));
            try {
                Object result = method.invoke(target, args);
                System.out.println("<- " + method.getName() + " = " + result);
                return result;
            } catch (InvocationTargetException e) {
                throw e.getCause(); // rethrow what the target threw
            }
        };
        return type.cast(Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, handler));
    }

    public static void main(String[] args) {
        TaskService service = logging(new SimpleTaskService(), TaskService.class);

        System.out.println(service.assign(42, "Sara"));
        service.assignAll("Karim");

        System.out.println(Proxy.isProxyClass(service.getClass()));
        System.out.println(service instanceof SimpleTaskService);
    }
}`,
          highlight: [18, 25, 28, 35],
          output: `-> assign[42, Sara]
<- assign = task 42 -> Sara
task 42 -> Sara
-> assignAll[Karim]
<- assignAll = 2
true
false`,
          caption: 'Look at `assignAll`: the two inner `assign` calls are **not** logged. Once inside the target, `this` is the real object, not the proxy. Remember this for `@Transactional`.',
        },
        {
          type: 'p',
          text: 'A JDK proxy can only implement **interfaces**: the last line shows it is not a `SimpleTaskService`, so injecting the concrete class would fail. **CGLIB** (repackaged inside `spring-core`) removes that limit by generating a **subclass** of the target class at run time and overriding its methods. A subclass can\'t override what Java forbids, which gives the classic rules from the Spring reference: `final` classes can\'t be proxied, and `final` or `private` methods can\'t be advised.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProxyFactoryDemo.java',
          code: `package com.example.aop;

import org.aopalliance.intercept.MethodInterceptor;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.aop.support.AopUtils;

public class ProxyFactoryDemo {

    public static class ProjectService {
        public void archiveAll() {
            System.out.println("archiveAll");
            archive(); // self-invocation
        }

        public void archive() {
            System.out.println("archive");
        }
    }

    public static void main(String[] args) {
        var factory = new ProxyFactory(new ProjectService());
        factory.setProxyTargetClass(true); // CGLIB subclass, as Spring Boot does by default
        factory.addAdvice((MethodInterceptor) invocation -> {
            System.out.println("-> " + invocation.getMethod().getName());
            return invocation.proceed();
        });

        var proxy = (ProjectService) factory.getProxy();
        System.out.println(proxy.getClass().getSimpleName());
        System.out.println(AopUtils.isCglibProxy(proxy));
        proxy.archiveAll();
    }
}`,
          output: `ProxyFactoryDemo$ProjectService$$SpringCGLIB$$0
true
-> archiveAll
archiveAll
archive`,
          caption: 'Spring\'s own proxy API; output from running it against Framework 7.1. The proxy is a generated subclass, and the inner `archive()` call skips the interceptor, exactly like the JDK proxy.',
        },
        {
          type: 'table',
          head: ['', 'JDK dynamic proxy', 'CGLIB proxy'],
          rows: [
            ['How', 'generated class implementing the interfaces', 'generated subclass of the target class'],
            ['Needs', 'at least one interface', 'a non-`final` class with a visible constructor'],
            ['Can\'t intercept', 'methods not on the interface', '`final`, `private` and `static` methods'],
            ['Spring default', 'plain Spring: if the bean implements an interface', 'Spring Boot: always (`spring.aop.proxy-target-class=true`)'],
          ],
        },
      ],
    },
    {
      id: 'spring-aop',
      title: 'How @Transactional, @Cacheable and @Async work',
      blocks: [
        {
          type: 'p',
          text: 'When a bean has a method with `@Transactional`, `@Cacheable`, `@Async` or `@PreAuthorize`, Spring doesn\'t inject the bean itself. A post-processor wraps it in a proxy at startup, and **the proxy is what other beans receive**. On each call, the proxy runs an interceptor and then the real method:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '`@Transactional`: the `TransactionInterceptor` begins (or joins) a transaction, calls the target, commits, or rolls back on a `RuntimeException`.',
            '`@Cacheable`: the cache interceptor computes the key, returns the cached value if present, otherwise calls the target and stores the result.',
            '`@Async`: the interceptor submits the call to a task executor and returns immediately (`void`, or a `CompletableFuture`).',
          ],
        },
        {
          type: 'p',
          text: 'So the behaviour exists only **on calls that go through the proxy**. A method calling another method of the same object with `this.other()` (or just `other()`) is a plain Java call on the target: no transaction, no cache, no thread hand-off. The Spring reference says it directly: "self invocation via an explicit or implicit `this` reference will bypass the advice."',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ReportService.java',
          code: `package com.example.reports;

import java.util.List;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
class ReportService {

    record MonthlyReport(long projectId, int doneTasks) {}

    public List<MonthlyReport> allReports(List<Long> projectIds) {
        // BUG: this.monthlyReport(...) bypasses the proxy, so @Cacheable never applies
        return projectIds.stream().map(this::monthlyReport).toList();
    }

    @Cacheable("monthly-reports")
    public MonthlyReport monthlyReport(long projectId) {
        return new MonthlyReport(projectId, 42); // expensive query in real life
    }

    public void closeMonth(long projectId) {
        // BUG: runs synchronously on the caller's thread, @Async is ignored
        emailReport(projectId);
    }

    @Async
    public void emailReport(long projectId) {
        // render and send the PDF
    }
}`,
          highlight: [15, 25],
          caption: 'Compiles, starts, passes a quick manual test, and silently does nothing that the annotations promise.',
        },
        {
          type: 'p',
          text: 'The fix the Spring documentation calls the best one is to **avoid self-invocation**: move the advised method to another bean, so the call crosses a proxy.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'MonthEndService.java',
          code: `package com.example.reports;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

@Component
class ReportMailer {
    @Async
    public void emailReport(long projectId) {
        // render and send the PDF, on the async executor
    }
}

@Service
class MonthEndService {
    private final ReportMailer mailer; // this is the proxy

    MonthEndService(ReportMailer mailer) {
        this.mailer = mailer;
    }

    public void closeMonth(long projectId) {
        mailer.emailReport(projectId); // goes through the proxy: really async
    }
}`,
          highlight: [17, 24],
        },
        {
          type: 'list',
          items: [
            '**Other fixes**, in order of preference: inject a self reference (an `@Lazy` self-injection, or `ObjectProvider<ReportService>`) and call through it; `AopContext.currentProxy()`, which the docs call "highly discouraged"; or AspectJ weaving, which modifies the bytecode instead of using proxies and has no self-invocation problem.',
            '**Visibility**: annotate methods other beans call. `private` methods are never advised, and `final` methods are silently skipped by CGLIB.',
            '**Construction time**: during `@PostConstruct`, the proxy may not be in place yet; don\'t rely on `@Transactional` there.',
          ],
        },
        {
          type: 'compare',
          title: 'Why this surprises TypeScript developers',
          left: {
            label: 'TypeScript method decorator',
            lang: 'ts',
            code: `function Log(target: any, key: string, desc: PropertyDescriptor) {
  const original = desc.value;
  desc.value = function (...args: unknown[]) {
    console.log('->', key);
    return original.apply(this, args);
  };
}

class TaskService {
  @Log assign() {}
  assignAll() { this.assign(); } // logged: the method itself was replaced
}`,
          },
          right: {
            label: 'Spring annotation',
            lang: 'java',
            verify: 'fragment',
            code: `@Service
class TaskService {
    @Transactional
    public void assign() { }

    public void assignAll() {
        this.assign(); // NOT transactional: 'this' is the target, not the proxy
    }
}`,
          },
          note: 'A TypeScript decorator rewrites the method on the prototype, so every call path is wrapped. A Spring annotation is only metadata; the behaviour lives in a separate proxy object around the bean, and `this` never points to it.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'When not to wrap',
      blocks: [
        {
          type: 'list',
          items: [
            '**Don\'t hand-write what Spring gives you.** For caching, transactions and retries, use the annotations; write a decorator when the behaviour is domain-specific (a repository that adds tenant filtering, an exchange-rate client with a fallback).',
            '**Watch the stack depth.** Five decorators deep, a bug report needs the wiring diagram. Assemble them in one `@Configuration` so the order is visible.',
            '**Identity changes.** A wrapper is a different object: `==` with the original is `false`, and a proxy\'s `getClass()` is a generated class. Never compare beans by class name.',
            '**Interfaces with many methods.** A decorator must forward every method. For wide interfaces a dynamic proxy or an aspect is less code, at the price of being harder to read.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Same shape, different promise',
          text: 'Decorator, proxy and [adapter](/principles/adapter/) all wrap an object. A decorator keeps the interface and adds behaviour; a proxy keeps the interface and controls access; an adapter changes the interface. Name the intent and the right word follows.',
        },
      ],
    },
  ],
  takeaways: [
    'A decorator implements the same interface as its delegate, forwards calls and adds behaviour; decorators stack, which avoids a subclass per combination.',
    'JDK decorators: `Collections.unmodifiableList` (a view, unlike `List.copyOf`), `synchronizedList` and the `java.io` stream wrappers.',
    'A proxy has the same structure but controls access: lazy loading, remote calls, security, transactions.',
    'JDK dynamic proxies implement interfaces; CGLIB proxies subclass the class, so `final` and `private` methods can\'t be intercepted. Spring Boot uses CGLIB by default.',
    '`@Transactional`, `@Cacheable` and `@Async` live in the proxy, so `this.method()` bypasses them; move the advised method to another bean.',
  ],
  interview: [
    {
      q: 'How does `@Transactional` work under the hood?',
      a: 'At startup Spring wraps the bean in a proxy, a CGLIB subclass by default in Spring Boot or a JDK dynamic proxy for interfaces, and injects the proxy into other beans. When a caller invokes an annotated method, the proxy\'s `TransactionInterceptor` gets a transaction from the `PlatformTransactionManager`, calls the real method, and commits or rolls back on a runtime exception. The annotation itself does nothing; the proxy does.',
    },
    {
      q: 'Why doesn\'t `@Transactional` work when a method calls another method of the same class?',
      a: 'Because the call never goes through the proxy. The proxy delegates to the target object, and inside the target `this` is the real object, so `this.other()` is a plain Java call that skips the interceptor. The best fix is to move the annotated method into another bean; alternatives are a lazy self-injection or `ObjectProvider`, `AopContext.currentProxy()` as a discouraged last resort, or AspectJ weaving. The same applies to `@Cacheable`, `@Async` and `@PreAuthorize`.',
      code: {
        lang: 'java',
        verify: 'fragment',
        code: `public void importAll(List<TaskRow> rows) {
    rows.forEach(this::importOne); // no new transaction per row
}

@Transactional(propagation = Propagation.REQUIRES_NEW)
public void importOne(TaskRow row) { ... }`,
      },
    },
    {
      q: 'What is the difference between a JDK dynamic proxy and a CGLIB proxy?',
      a: 'A JDK proxy is a generated class that implements the target\'s interfaces and routes calls to an `InvocationHandler`; it can\'t be cast to the concrete class and only intercepts interface methods. CGLIB generates a subclass of the target class and overrides its methods, so it works without interfaces but can\'t intercept `final` or `private` methods or proxy `final` classes. Spring uses JDK proxies when a bean implements interfaces, but Spring Boot sets `proxy-target-class=true`, so it uses CGLIB by default.',
    },
    {
      q: 'Decorator or proxy: what is the difference?',
      a: 'The structure is the same: an object with the same interface that wraps another and forwards calls. A decorator adds responsibilities and is usually composed explicitly by the client, often several deep, like `BufferedReader` around `InputStreamReader`. A proxy controls access to the real subject, for lazy loading, remote access, security or transactions, and is usually transparent to the client. Spring\'s `@Transactional` proxy and Hibernate\'s lazy-loading proxies are proxies; `Collections.unmodifiableList` is a decorator.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'ViewQuiz.java',
        code: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class ViewQuiz {
    public static void main(String[] args) {
        var tags = new ArrayList<>(List.of("api"));
        var view = Collections.unmodifiableList(tags);
        tags.add("urgent");
        System.out.println(view.size());
    }
}`,
        output: '2',
      },
      options: ['`1`', '`2`', 'It throws `UnsupportedOperationException`', 'It doesn\'t compile'],
      answer: 1,
      explain: '`unmodifiableList` is a decorator around the original list: it blocks writes *through the view* but shows every change made to the underlying list. `List.copyOf(tags)` would have printed `1`.',
    },
    {
      q: 'In a Spring Boot app, `TaskService.assignAll()` calls `this.assign()`, which is annotated `@Transactional(propagation = REQUIRES_NEW)`. What happens when a controller calls `assignAll()`?',
      options: [
        'Each `assign()` runs in its own new transaction',
        '`assign()` runs without the `REQUIRES_NEW` behaviour, because the call doesn\'t go through the proxy',
        'Spring throws an exception at startup',
        'It depends on whether the class implements an interface',
      ],
      answer: 1,
      explain: 'Self-invocation bypasses the proxy, so the annotation on `assign()` is ignored for that call. It isn\'t about JDK vs CGLIB: both proxy types delegate to the target, where `this` is the real object.',
    },
    {
      q: 'Why can\'t Spring apply `@Cacheable` to a `final` method in a Spring Boot app?',
      options: [
        'Caching requires the method to be `static`',
        'Boot uses CGLIB subclass proxies, and a subclass can\'t override a `final` method',
        '`final` methods can\'t return values',
        'It can; `final` doesn\'t matter',
      ],
      answer: 1,
      explain: 'A CGLIB proxy intercepts calls by overriding methods in a generated subclass. A `final` method can\'t be overridden, so the call goes straight to the original code, silently, without the cache.',
    },
    {
      q: 'Which of these is a **proxy** rather than a decorator?',
      options: [
        '`new BufferedReader(new FileReader(file))`',
        'A Hibernate entity reference returned by `getReferenceById`, which loads the row on first access',
        '`Collections.synchronizedList(list)`',
        'A `LoggingProjectRepository` wrapping a repository',
      ],
      answer: 1,
      explain: 'The Hibernate reference controls access to the real entity (it isn\'t loaded until needed): a virtual proxy. The others add a capability (buffering, locking, logging) to an object the client passed in: decorators.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: Proxying mechanisms (self-invocation)',
      url: 'https://docs.spring.io/spring-framework/reference/core/aop/proxying.html',
    },
    {
      title: 'java.lang.reflect.Proxy (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/Proxy.html',
    },
    {
      title: 'Collections (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html',
    },
    { title: 'Decorator (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/decorator' },
    { title: 'Proxy (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/proxy' },
  ],
  related: ['spring/transactions', 'spring/caching', 'spring/async-and-scheduling', 'principles/adapter'],
  glossary: [
    {
      term: 'Decorator',
      definition: 'An object that implements the same interface as the object it wraps, forwards calls to it and adds behaviour before or after.',
    },
    {
      term: 'Proxy',
      definition: 'A stand-in with the same interface as a real object that controls access to it: lazy loading, remote calls, security or transactions.',
    },
    {
      term: 'Dynamic proxy',
      definition: 'A proxy class generated at run time: by `java.lang.reflect.Proxy` for interfaces, or by CGLIB as a subclass of a class.',
    },
    {
      term: 'Self-invocation',
      definition: 'A call from one method of a bean to another method of the same bean through `this`, which bypasses Spring\'s proxy and its advice.',
    },
  ],
};

export default lesson;

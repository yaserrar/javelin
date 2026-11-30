import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'ioc-and-dependency-injection',
  title: 'IoC and dependency injection',
  summary: 'What inversion of control means, how the ApplicationContext wires beans, why constructor injection wins, how Spring chooses between several implementations, and why Boot refuses circular dependencies.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Explain inversion of control and dependency injection, and show that DI works without any framework',
    'Describe what the `ApplicationContext` does at startup to build and wire beans',
    'Use constructor injection, and argue against field and setter injection in an interview',
    'Resolve several implementations of one interface with `@Primary`, `@Qualifier`, parameter names, `List<T>` and `Map<String, T>`',
    'Recognise a circular dependency report and remove the cycle instead of hiding it',
  ],
  prerequisites: ['spring/spring-for-nestjs-developers', 'java/abstract-classes-and-interfaces'],
  sections: [
    {
      id: 'inversion-of-control',
      title: 'Inversion of control, without Spring',
      blocks: [
        {
          type: 'p',
          text: 'A class that needs an email sender can create one itself. Then it decides *which* sender, *how* it is configured, and you can\'t test it without sending mail. That is the class being in control of its dependencies:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'HardWiredTaskService.java',
          code: `public class HardWiredTaskService {

    static class SmtpMailer {
        SmtpMailer(String host, int port) { /* opens a connection */ }
        void send(String to, String text) { /* talks to the SMTP server */ }
    }

    // The service picks the implementation and its configuration.
    private final SmtpMailer mailer = new SmtpMailer("smtp.taskflow.example", 587);

    public void assign(String task, String user) {
        mailer.send(user, "You were assigned " + task);
    }
}`,
          caption: 'To test `assign`, you need an SMTP server. To change the host, you edit the service.',
        },
        {
          type: 'p',
          text: '**Inversion of control** (IoC) flips this: the class declares what it needs, and something outside decides what to give it. **Dependency injection** (DI) is the most common way to do that: the dependency arrives through the constructor. It is a design pattern, not a framework feature. Here it is in plain Java, with the wiring written by hand in `main`, the *composition root*:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ManualWiring.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class ManualWiring {
    interface Notifier {
        void send(String to, String message);
    }

    static class EmailNotifier implements Notifier {
        public void send(String to, String message) {
            System.out.println("email to " + to + ": " + message);
        }
    }

    static class RecordingNotifier implements Notifier {
        final List<String> sent = new ArrayList<>();

        public void send(String to, String message) {
            sent.add(to + ": " + message);
        }
    }

    static class TaskService {
        private final Notifier notifier;

        TaskService(Notifier notifier) { // the dependency comes in
            this.notifier = notifier;
        }

        void assign(String task, String user) {
            notifier.send(user, "You were assigned \\"" + task + "\\"");
        }
    }

    public static void main(String[] args) {
        // production wiring
        var service = new TaskService(new EmailNotifier());
        service.assign("Write the spec", "amal");

        // test wiring: same class, different dependency
        var recorder = new RecordingNotifier();
        new TaskService(recorder).assign("Review PR", "karim");
        System.out.println(recorder.sent);
    }
}`,
          highlight: [26, 27, 37, 42],
          output: `email to amal: You were assigned "Write the spec"
[karim: You were assigned "Review PR"]`,
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Depend on what you need, not on how to build it',
          text: '`TaskService` knows the `Notifier` interface and nothing else. That is the *D* of SOLID, [dependency inversion](/principles/dependency-inversion/), and it is why the service is easy to test and to change. Spring does not add this idea; it automates the `main` method above once you have three hundred classes.',
        },
      ],
    },
    {
      id: 'application-context',
      title: 'The ApplicationContext does the wiring',
      blocks: [
        {
          type: 'p',
          text: 'The **`ApplicationContext`** is Spring\'s IoC container. You give it *bean definitions* (recipes: which class, which constructor, which scope) and it does the `new` calls for you. At startup it:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'collects bean definitions from component scanning and from `@Bean` methods in `@Configuration` classes;',
            'works out the dependency graph from constructor parameters;',
            'creates each singleton bean, dependencies first, passing them to the constructor;',
            'runs post-processors, which may replace a bean with a proxy (for `@Transactional`, `@Async`, security...);',
            'calls initialisation callbacks, then publishes the context as ready.',
          ],
        },
        {
          type: 'p',
          text: 'Spring Boot builds this context for you in `SpringApplication.run`. You can also build one by hand, which shows that there is nothing magic in it:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ContextDemo.java',
          code: `package com.taskflow.di;

import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

interface Notifier {
    void send(String to, String message);
}

class ConsoleNotifier implements Notifier {
    public void send(String to, String message) {
        System.out.println("to " + to + ": " + message);
    }
}

class TaskService {
    private final Notifier notifier;

    TaskService(Notifier notifier) {
        this.notifier = notifier;
    }

    void assign(String task, String user) {
        notifier.send(user, "You were assigned " + task);
    }
}

@Configuration
class AppConfig {
    @Bean
    Notifier notifier() {
        return new ConsoleNotifier();
    }

    @Bean
    TaskService taskService(Notifier notifier) { // Spring passes the bean above
        return new TaskService(notifier);
    }
}

public class ContextDemo {
    public static void main(String[] args) {
        try (var context = new AnnotationConfigApplicationContext(AppConfig.class)) {
            var service = context.getBean(TaskService.class);
            service.assign("Write the spec", "amal");
            System.out.println(context.getBean(Notifier.class) == context.getBean(Notifier.class));
        }
    }
}`,
          highlight: [37, 45, 47],
          output: `to amal: You were assigned Write the spec
true`,
          caption: 'Run against the Spring jars: the second line is `true` because a bean is a singleton by default, so the context always returns the same instance.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Don\'t call getBean in application code',
          text: '`getBean` is a *service locator*: the class goes back to asking for its dependencies, which is the opposite of injection. It belongs in a demo like this or in framework code. In an application, every dependency should arrive through a constructor.',
        },
      ],
    },
    {
      id: 'constructor-injection',
      title: 'Constructor injection, and why not fields',
      blocks: [
        {
          type: 'p',
          text: 'Spring can inject into a constructor, a setter or directly into a field. Use constructors. With a **single constructor**, Spring uses it automatically, no `@Autowired` needed (that has been true since Spring 4.3). It is exactly the NestJS style:',
        },
        {
          type: 'compare',
          title: 'Constructor injection in both frameworks',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `@Injectable()
export class ProjectService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly notifier: Notifier,
  ) {}
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'spring',
            file: 'ProjectService.java',
            code: `package com.taskflow.projects;

import org.springframework.stereotype.Service;

interface ProjectRepository {}

interface Notifier {}

@Service
public class ProjectService {
    private final ProjectRepository projects;
    private final Notifier notifier;

    public ProjectService(ProjectRepository projects, Notifier notifier) {
        this.projects = projects;
        this.notifier = notifier;
    }
}`,
          },
          note: 'The fields are `final`: set once, never null after construction, safe to share between threads. Lombok\'s `@RequiredArgsConstructor` generates this constructor; many teams use it, this course writes it out.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ReportService.java',
          code: `package com.taskflow.projects;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class ReportService {

    @Autowired                      // field injection: works, but avoid it
    private ProjectRepository projects;

    private Notifier notifier;

    @Autowired                      // setter injection: for optional, changeable dependencies
    public void setNotifier(Notifier notifier) {
        this.notifier = notifier;
    }
}`,
          caption: 'The two styles to recognise in older code bases, and to refactor when you touch them.',
        },
        {
          type: 'table',
          head: ['', 'Constructor', 'Field', 'Setter'],
          rows: [
            ['Fields can be `final`', 'Yes', 'No', 'No'],
            ['Object valid right after `new`', 'Yes', 'No: fields are null until Spring fills them', 'No'],
            ['Unit test without Spring', '`new ReportService(mock, mock)`', 'Needs reflection or a Spring test', 'Possible, easy to forget a setter'],
            ['Required dependencies visible', 'In the signature', 'Hidden in the body', 'Hidden'],
            ['Too many dependencies', 'Obvious: a long constructor', 'Invisible: one more field', 'Invisible'],
          ],
        },
        {
          type: 'p',
          text: 'If a class has several constructors, Spring can\'t guess: mark the one to use with `@Autowired`. Optional dependencies are better expressed with `ObjectProvider<T>` (`getIfAvailable()`) than with a setter. Field injection still appears in tests, where `@Autowired` on a field of a test class is normal.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A constructor with eight parameters is a design smell, not a DI problem',
          text: 'Moving to field injection makes a bloated class *look* fine. The long constructor is telling you that the class does too much; split it. See [Single responsibility](/principles/single-responsibility/).',
        },
      ],
    },
    {
      id: 'multiple-implementations',
      title: 'Interfaces and several implementations',
      blocks: [
        {
          type: 'p',
          text: 'Spring injects **by type**. If exactly one bean matches the parameter type, it is used. If two beans implement `Notifier`, Spring stops at startup and tells you so:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `***************************
APPLICATION FAILED TO START
***************************

Description:

Parameter 0 of constructor in com.taskflow.tasks.TaskService required a single bean, but 2 were found:
	- emailNotifier: defined in file [.../com/taskflow/notify/EmailNotifier.class]
	- slackNotifier: defined in file [.../com/taskflow/notify/SlackNotifier.class]

Action:

Consider marking one of the beans as @Primary, updating the consumer to accept multiple beans, or using @Qualifier to identify the bean that should be consumed`,
          caption: 'Real Spring Boot 4.2 output (paths shortened). The underlying exception is `NoUniqueBeanDefinitionException`.',
        },
        {
          type: 'p',
          text: 'The report lists the fixes. A `@Qualifier` on the injection point narrows the candidates to the bean with that name (or qualifier value). Without one, a bean marked `@Primary` wins, and a bean marked `@Fallback` (Spring 6.2+) steps aside for the others. If no bean carries such a marker, Spring matches the **parameter name** against bean names, so a parameter called `slackNotifier` gets the `slackNotifier` bean. That last rule needs the `-parameters` compiler flag, which Spring Boot turns on for you (the Gradle plugin, and `spring-boot-starter-parent` on Maven).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'BroadcastService.java',
          code: `package com.taskflow.notify;

import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Primary;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

interface Notifier {
    void send(String to, String message);
}

@Component
@Primary
@Order(1)
class EmailNotifier implements Notifier {
    public void send(String to, String message) { /* SMTP */ }
}

@Component
@Order(2)
class SlackNotifier implements Notifier {
    public void send(String to, String message) { /* webhook */ }
}

@Service
class AssignmentService {
    private final Notifier notifier;      // the @Primary one: EmailNotifier

    AssignmentService(Notifier notifier) {
        this.notifier = notifier;
    }
}

@Service
class IncidentService {
    private final Notifier slack;

    IncidentService(@Qualifier("slackNotifier") Notifier slack) { // by bean name
        this.slack = slack;
    }
}

@Service
public class BroadcastService {
    private final List<Notifier> all;     // every Notifier, sorted by @Order

    BroadcastService(List<Notifier> all) {
        this.all = all;
    }

    void broadcast(String to, String message) {
        all.forEach(n -> n.send(to, message));
    }
}`,
          highlight: [15, 29, 40, 47],
          caption: 'The default bean name is the class name with a lower-case first letter: `slackNotifier`.',
        },
        {
          type: 'p',
          text: 'Injecting `Map<String, T>` gives you every implementation keyed by bean name, which turns the strategy pattern into a few lines. Adding a payment provider is then a new class, with no `switch` to edit (that is the [open/closed principle](/principles/open-closed/) at work):',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CheckoutService.java',
          code: `package com.taskflow.billing;

import java.util.Map;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

interface PaymentProvider {
    String charge(long amountCents, String currency);
}

@Component("cmi")
class CmiProvider implements PaymentProvider {
    public String charge(long amountCents, String currency) { return "cmi-" + amountCents; }
}

@Component("stripe")
class StripeProvider implements PaymentProvider {
    public String charge(long amountCents, String currency) { return "pi_" + amountCents; }
}

@Service
public class CheckoutService {
    private final Map<String, PaymentProvider> providers;

    CheckoutService(Map<String, PaymentProvider> providers) {
        this.providers = Map.copyOf(providers);
    }

    public String pay(String provider, long amountCents) {
        var chosen = providers.get(provider);
        if (chosen == null) {
            throw new IllegalArgumentException("Unknown payment provider: " + provider);
        }
        return chosen.charge(amountCents, "MAD");
    }
}`,
          highlight: [11, 16, 25],
        },
      ],
    },
    {
      id: 'circular-dependencies',
      title: 'Circular dependencies',
      blocks: [
        {
          type: 'p',
          text: 'If `ProjectService` needs `TaskService` and `TaskService` needs `ProjectService`, which one is built first? With constructor injection, neither can be: Spring detects the cycle and throws `BeanCurrentlyInCreationException`. With field or setter injection, plain Spring can break the cycle by injecting a half-built bean. **Spring Boot disallows that by default** (`spring.main.allow-circular-references=false` since Boot 2.6), so both styles fail at startup with a clear picture:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `***************************
APPLICATION FAILED TO START
***************************

Description:

The dependencies of some of the beans in the application context form a cycle:

┌─────┐
|  projectService (field com.taskflow.TaskService com.taskflow.ProjectService.tasks)
↑     ↓
|  taskService (field com.taskflow.ProjectService com.taskflow.TaskService.projects)
└─────┘

Action:

Relying upon circular references is discouraged and they are prohibited by default. Update your application to remove the dependency cycle between beans. As a last resort, it may be possible to break the cycle automatically by setting spring.main.allow-circular-references to true.`,
          caption: 'Real Boot 4.2 output for two services that inject each other with `@Autowired` fields.',
        },
        {
          type: 'p',
          text: 'A cycle means two classes are really one responsibility split badly, or that one of them knows too much. The fixes, best first:',
        },
        {
          type: 'list',
          items: [
            '**Extract the shared part** into a third bean that both use (often a small domain service or a query class).',
            '**Invert one direction with an event**: `TaskService` publishes `TaskCompleted` through `ApplicationEventPublisher`, and a listener in the projects package updates the project. The tasks code no longer knows projects exist.',
            '**Pass data, not services**: the caller looks up what the other service needs and passes it as a parameter.',
            '**Last resort**: `@Lazy` on one constructor parameter injects a proxy that resolves the bean on first use. It hides the design problem, so leave a comment explaining why.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCompletion.java',
          code: `package com.taskflow.events;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

record TaskCompleted(long taskId, long projectId) {}

@Service
class TaskService {
    private final ApplicationEventPublisher events;

    TaskService(ApplicationEventPublisher events) {
        this.events = events;
    }

    void complete(long taskId, long projectId) {
        // ... mark the task done ...
        events.publishEvent(new TaskCompleted(taskId, projectId));
    }
}

@Component
public class TaskCompletion {
    private final ProjectProgress progress;

    TaskCompletion(ProjectProgress progress) {
        this.progress = progress;
    }

    @EventListener
    void on(TaskCompleted event) {
        progress.recalculate(event.projectId());
    }
}

@Service
class ProjectProgress {
    void recalculate(long projectId) { /* count done tasks */ }
}`,
          caption: 'Tasks no longer depend on projects: the cycle is gone. The listener runs synchronously, in the same transaction, unless you make it `@Async` or `@TransactionalEventListener`.',
        },
      ],
    },
  ],
  takeaways: [
    'Inversion of control: a class declares its dependencies and something outside provides them. DI is a pattern; plain constructors are enough to use it.',
    'The `ApplicationContext` reads bean definitions, builds the dependency graph, creates singletons, applies proxies and runs callbacks, all at startup.',
    'Use constructor injection with `final` fields; a single constructor needs no `@Autowired`. Avoid field injection outside tests.',
    'Several candidates: `@Qualifier` picks by name, `@Primary` sets the default, a matching parameter name also works; `List<T>` and `Map<String, T>` inject them all.',
    'Spring Boot rejects circular dependencies by default. Remove the cycle (extract a bean, publish an event) instead of setting `allow-circular-references`.',
  ],
  interview: [
    {
      q: 'What are inversion of control and dependency injection?',
      a: 'Inversion of control means a component does not create or look up its collaborators; something outside gives them to it. Dependency injection is the usual technique: dependencies are passed in, ideally through the constructor. In Spring the `ApplicationContext` is that outside party: it creates beans and wires them by type at startup. The benefit is loose coupling: classes depend on interfaces, are easy to test with fakes, and implementations can change without editing the callers.',
    },
    {
      q: 'Why is constructor injection preferred over field injection?',
      a: 'With constructor injection the dependencies can be `final`, the object is complete as soon as it is constructed, and a unit test can call `new` with mocks without any Spring machinery. Required dependencies are visible in the signature, and a constructor that grows too long is an honest signal that the class has too many responsibilities. Field injection hides all of that, needs reflection to set private fields, and leaves fields null if the class is created outside Spring.',
    },
    {
      q: 'Two beans implement the same interface. What happens when you inject the interface, and how do you fix it?',
      a: 'Startup fails with `NoUniqueBeanDefinitionException`: Spring injects by type and finds two candidates. You can mark one `@Primary` as the default, put `@Qualifier("beanName")` on the injection point, or name the parameter like the bean, which Spring uses as a fallback qualifier. If the caller really needs all of them, inject `List<Notifier>` (ordered by `@Order`) or `Map<String, Notifier>` keyed by bean name, which is a neat way to implement the strategy pattern.',
    },
    {
      q: 'How does Spring deal with circular dependencies?',
      a: 'With constructor injection a cycle cannot be resolved, and Spring throws `BeanCurrentlyInCreationException`. Historically, field and setter cycles were resolved by exposing an early reference to a half-initialised bean, but since Boot 2.6 `spring.main.allow-circular-references` defaults to false, so Boot fails at startup and prints the cycle. The right fix is a design change: extract the shared logic into a third bean or decouple one direction with an application event; `@Lazy` is a last-resort workaround.',
    },
  ],
  quiz: [
    {
      q: 'A `@Service` has exactly one constructor, with two parameters, and no annotations on it. What does Spring do?',
      options: [
        'Fails: the constructor needs `@Autowired`',
        'Uses the constructor and injects both parameters',
        'Calls a no-argument constructor and leaves the fields null',
        'Uses field injection instead',
      ],
      answer: 1,
      explain: 'Since Spring 4.3, a single constructor is used for injection automatically. `@Autowired` is only needed to choose between several constructors.',
    },
    {
      q: 'Two `PaymentProvider` beans exist, `cmi` and `stripe`, and neither is `@Primary`. Which injection point works?',
      options: [
        '`CheckoutService(PaymentProvider provider)`',
        '`CheckoutService(PaymentProvider stripe)` compiled with `-parameters`',
        '`CheckoutService(Object provider)`',
        'None: two beans of one type are never allowed',
      ],
      answer: 1,
      explain: 'When the type matches several beans, Spring falls back to matching the parameter name against bean names, so `stripe` selects the `stripe` bean. The first option fails with `NoUniqueBeanDefinitionException`, and several beans of one type are perfectly legal.',
    },
    {
      q: 'What does injecting `Map<String, PaymentProvider>` give you?',
      options: [
        'An empty map that you fill yourself',
        'Every `PaymentProvider` bean, keyed by bean name',
        'Only the `@Primary` provider under the key `"primary"`',
        'A compile error: maps can\'t be injected',
      ],
      answer: 1,
      explain: 'Spring collects all beans assignable to the value type and keys them by bean name. `List<T>` does the same without names, sorted by `@Order` or `Ordered`.',
    },
    {
      q: 'Two Spring Boot services inject each other with `@Autowired` fields. What happens at startup?',
      options: [
        'It works: field injection resolves cycles',
        'Startup fails and prints the cycle, because Boot prohibits circular references by default',
        'One of the fields is silently left null',
        'Spring creates two instances of each service',
      ],
      answer: 1,
      explain: 'Plain Spring can resolve setter and field cycles, which is why many people expect it to work, but Spring Boot sets `spring.main.allow-circular-references=false` by default. The startup report shows the cycle and asks you to remove it.',
    },
  ],
  sources: [
    { title: 'Spring Framework reference: Dependency Injection', url: 'https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html' },
    { title: 'Spring Framework reference: Fine-tuning Autowiring with Qualifiers', url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-qualifiers.html' },
    { title: 'Spring Framework reference: Introduction to the IoC Container and Beans', url: 'https://docs.spring.io/spring-framework/reference/core/beans/introduction.html' },
    { title: 'Spring Boot reference: Spring Beans and Dependency Injection', url: 'https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html' },
  ],
  related: ['spring/beans-and-scopes', 'principles/dependency-inversion', 'principles/strategy', 'java/mockito-and-assertj'],
  glossary: [
    {
      term: 'Inversion of control',
      definition: 'A design in which a component receives its collaborators from outside instead of creating or looking them up itself.',
    },
    {
      term: 'Dependency injection',
      definition: 'The technique of passing a component\'s dependencies to it, usually through its constructor, so it depends on abstractions rather than on concrete construction.',
    },
    {
      term: 'Composition root',
      definition: 'The one place where an application\'s object graph is assembled: `main` in plain Java, the `ApplicationContext` in Spring.',
    },
  ],
};

export default lesson;

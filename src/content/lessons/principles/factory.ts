import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'factory',
  title: 'Factory',
  summary: 'Hide `new` behind a method that can name, cache and choose: static factories like `List.of`, choosing an implementation at run time, Factory Method vs Abstract Factory, and how Spring\'s container, `@Bean` methods and `FactoryBean` are factories.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Explain what a **static factory method** can do that a constructor can\'t, with JDK examples',
    'Use the naming conventions `of`, `from`, `valueOf`, `getInstance`, `newInstance` correctly',
    'Choose an implementation at run time behind an interface, without `if`/`new` spread across callers',
    'Tell **Factory Method** from **Abstract Factory**, and explain `BeanFactory`, `@Bean` methods and `FactoryBean` in Spring',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'java/static-and-final'],
  sections: [
    {
      id: 'static-factories',
      title: 'Static factory methods',
      blocks: [
        {
          type: 'p',
          text: 'A **factory** is any code whose job is to create objects, so that the caller doesn\'t have to know which class to instantiate or how. The everyday form in Java is the **static factory method**: a `static` method that returns an instance, like `List.of(...)` or `Optional.empty()`. It isn\'t one of the 23 Gang of Four patterns, but it is the factory you will write and read most.',
        },
        {
          type: 'p',
          text: 'A constructor always creates a new object of exactly its class, and its name is fixed. A static factory has none of those limits:',
        },
        {
          type: 'list',
          items: [
            '**It has a name.** `Duration.ofMinutes(30)` says what `new Duration(1800, 0)` doesn\'t.',
            '**It can return a cached instance.** `Integer.valueOf`, `Boolean.valueOf` and `Optional.empty()` reuse objects instead of allocating.',
            '**It can return a subtype**, even a private one. `List.of` returns an unmodifiable list class you can\'t name; the API is only the `List` interface.',
            '**It can choose the subtype from the arguments.** `EnumSet.noneOf` returns a single-`long` bit set for enums with up to 64 constants and a `long[]` one above that.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'StaticFactories.java',
          code: `import java.time.Duration;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;

public class StaticFactories {
    enum Status { TODO, IN_PROGRESS, DONE }

    public static void main(String[] args) {
        List<String> tags = List.of("backend", "urgent");
        System.out.println(tags);
        try {
            tags.add("later");
        } catch (UnsupportedOperationException e) {
            System.out.println("List.of returns an unmodifiable list");
        }

        System.out.println(Optional.of("Amal").map(String::toUpperCase).orElse("?"));
        System.out.println(Optional.ofNullable(null).isPresent());

        System.out.println(Integer.valueOf(127) == Integer.valueOf(127)); // cached
        System.out.println(Integer.valueOf(128) == Integer.valueOf(128)); // new objects

        System.out.println(Duration.ofMinutes(90));
        System.out.println(EnumSet.allOf(Status.class).getClass().getSimpleName());
    }
}`,
          highlight: [10, 18, 19, 21, 22, 24, 25],
          output: `[backend, urgent]
List.of returns an unmodifiable list
AMAL
false
true
false
PT1H30M
RegularEnumSet`,
          caption: '`RegularEnumSet` is a package-private JDK class: callers only ever see `EnumSet`. The `Integer` cache covers -128 to 127 by default, which is why `==` on boxed numbers is a classic bug.',
        },
        {
          type: 'compare',
          title: 'In TypeScript a factory is just a function',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `class Money {
  private constructor(
    readonly cents: number,
    readonly currency: string,
  ) {}

  static of(cents: number, currency = 'MAD') {
    return new Money(cents, currency);
  }
}

const price = Money.of(1999);`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'compile',
            code: `public record Money(long cents, String currency) {
    public static final Money ZERO = new Money(0, "MAD");

    public static Money of(long cents) {
        return cents == 0 ? ZERO : new Money(cents, "MAD");
    }

    public static Money of(long cents, String currency) {
        return new Money(cents, currency);
    }
}`,
          },
          note: 'Same idea; Java has no default parameters, so overloads of `of` play that role. A record\'s canonical constructor stays public, so the factory is a convenience, not a gate. For a class, make the constructor `private` to force callers through the factory.',
        },
      ],
    },
    {
      id: 'naming',
      title: 'Naming conventions',
      blocks: [
        {
          type: 'p',
          text: 'Static factories are invisible in Javadoc next to constructors, so Java relies on names. These conventions (listed in *Effective Java*, item 1) are used across the JDK; follow them and readers know what to expect.',
        },
        {
          type: 'table',
          head: ['Name', 'Meaning', 'JDK examples'],
          rows: [
            ['`of`', 'aggregate the given values', '`List.of(a, b)`, `LocalDate.of(2026, 11, 28)`, `Path.of("logs", "app.log")`'],
            ['`from`', 'convert from one other object (a type conversion)', '`Instant.from(zonedDateTime)`, `Date.from(instant)`'],
            ['`valueOf`', 'a more verbose `of`/`from`, often cached', '`Integer.valueOf("42")`, `String.valueOf(3.5)`, `Enum.valueOf`'],
            ['`getInstance` / `instance`', 'an instance described by the parameters, maybe shared', '`Calendar.getInstance()`, `NumberFormat.getInstance(Locale.FRANCE)`'],
            ['`newInstance` / `create`', 'a new instance on every call', '`Array.newInstance(...)`, `HttpClient.newHttpClient()`'],
            ['`getType` / `newType` / `type`', 'factory on another class, returning `Type`', '`Files.newBufferedReader(path)`, `Collections.list(enumeration)`'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'In your own domain, names that describe *intent* beat generic ones: `Task.draft(title)`, `Invoice.creditNoteFor(original)`, `Money.zero("MAD")`. Keep `of` for "build from these values".',
        },
      ],
    },
    {
      id: 'choosing-at-runtime',
      title: 'Choosing an implementation at run time',
      blocks: [
        {
          type: 'p',
          text: 'Without a factory, every caller that needs an exporter writes its own `if (format.equals("csv")) new CsvExporter() else ...`. Adding XML means finding all of them. With a factory, callers depend only on the `Exporter` interface and one method knows the concrete classes.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ExportDemo.java',
          code: `import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

public class ExportDemo {
    record Task(long id, String title) {}

    enum Format { CSV, JSON }

    sealed interface Exporter {
        String export(List<Task> tasks);

        static Exporter of(Format format) {
            return switch (format) {
                case CSV -> new CsvExporter();
                case JSON -> new JsonExporter();
            };
        }

        static Exporter forFileName(String fileName) {
            var extension = fileName.substring(fileName.lastIndexOf('.') + 1);
            return of(Format.valueOf(extension.toUpperCase(Locale.ROOT)));
        }
    }

    record CsvExporter() implements Exporter {
        public String export(List<Task> tasks) {
            return tasks.stream().map(t -> t.id() + "," + t.title())
                    .collect(Collectors.joining("\\n", "id,title\\n", ""));
        }
    }

    record JsonExporter() implements Exporter {
        public String export(List<Task> tasks) {
            return tasks.stream().map(t -> "{\\"id\\":" + t.id() + ",\\"title\\":\\"" + t.title() + "\\"}")
                    .collect(Collectors.joining(",", "[", "]"));
        }
    }

    public static void main(String[] args) {
        var tasks = List.of(new Task(1, "Plan sprint"), new Task(2, "Review PR"));
        System.out.println(Exporter.forFileName("tasks.csv").export(tasks));
        System.out.println(Exporter.of(Format.JSON).export(tasks));
    }
}`,
          highlight: [13, 14, 15, 16, 17, 20, 21, 22],
          output: `id,title
1,Plan sprint
2,Review PR
[{"id":1,"title":"Plan sprint"},{"id":2,"title":"Review PR"}]`,
          caption: 'The `switch` over an enum is exhaustive: add `XML` to `Format` and this factory stops compiling until you handle it.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Isolate the knowledge of concrete classes',
          text: 'A factory concentrates the one decision "which class?" in one place. Everything else depends on the abstraction, which is [dependency inversion](/principles/dependency-inversion/) applied to creation. In a Spring app the container usually plays this role for you (next sections).',
        },
      ],
    },
    {
      id: 'factory-method-vs-abstract-factory',
      title: 'Factory Method vs Abstract Factory',
      blocks: [
        {
          type: 'p',
          text: 'Interviewers often ask for the difference between the two Gang of Four creational patterns with "factory" in the name. They are not the same as a static factory method.',
        },
        {
          type: 'p',
          text: '**Factory Method**: a superclass defines an algorithm that needs a product, and declares an overridable method to create it. Subclasses decide which product. It is inheritance-based, a close cousin of the [template method](/principles/template-method/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'ReportJob.java',
          code: `import java.util.List;

interface ReportWriter {
    String write(List<String> rows);
}

public abstract class ReportJob {
    // the factory method: subclasses choose the product
    protected abstract ReportWriter createWriter();

    public final String run(List<String> rows) {
        var writer = createWriter();
        return writer.write(rows.stream().sorted().toList());
    }
}

class CsvReportJob extends ReportJob {
    @Override
    protected ReportWriter createWriter() {
        return rows -> String.join("\\n", rows);
    }
}`,
          highlight: [9, 19, 20],
        },
        {
          type: 'p',
          text: '**Abstract Factory**: an interface for creating a *family* of related objects that must be used together. Pick one factory and every product it makes is consistent. JDBC is a real example: a `Connection` creates `Statement`s and `PreparedStatement`s that all belong to the same driver. Here, a storage kit makes the store and the link signer for one provider:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'StorageKit.java',
          code: `import java.net.URI;
import java.time.Duration;

interface BlobStore {
    void put(String key, byte[] content);
}

interface LinkSigner {
    URI signedLink(String key, Duration validFor);
}

public interface StorageKit {
    BlobStore blobStore();
    LinkSigner linkSigner();
}

final class LocalStorageKit implements StorageKit {
    public BlobStore blobStore() {
        return (key, content) -> { /* write under ./uploads */ };
    }

    public LinkSigner linkSigner() {
        return (key, validFor) -> URI.create("http://localhost:8080/files/" + key);
    }
}`,
          caption: 'An `S3StorageKit` would return an S3 store and an S3 pre-signer. Mixing an S3 store with a local signer is impossible by construction.',
        },
        {
          type: 'table',
          head: ['', 'Static factory method', 'Factory Method (GoF)', 'Abstract Factory (GoF)'],
          rows: [
            ['Shape', 'a `static` method', 'an overridable method in a superclass', 'an interface with several creation methods'],
            ['Chooses by', 'arguments', 'subclass', 'which factory object you hold'],
            ['Creates', 'one product', 'one product', 'a family of related products'],
            ['JDK / Spring', '`List.of`, `Optional.of`', '`Collection.iterator()`: each collection returns its own iterator class', '`Connection`, `DocumentBuilderFactory`, `BeanFactory`'],
          ],
        },
      ],
    },
    {
      id: 'spring-factories',
      title: 'Spring is a factory',
      blocks: [
        {
          type: 'p',
          text: 'The Spring container\'s root interface is literally `BeanFactory`: an object that creates, configures and hands out beans (`getBean(TaskService.class)`). `ApplicationContext` extends it. When you use dependency injection you mostly stop writing factories, because the container is one. Where you still need to decide how to build an object, Spring gives you three tools.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**`@Bean` methods** are factory methods: Spring calls them once (for singletons) and registers the result. Use them to pick an implementation from configuration or to build a third-party object.',
            '**`FactoryBean<T>`** is an object whose `getObject()` produces the bean. It is used inside frameworks (`LocalContainerEntityManagerFactoryBean` builds the JPA `EntityManagerFactory`; Spring Data creates each repository with a factory bean). Asking the context for `"&name"` returns the factory itself instead of its product.',
            '**`ObjectProvider<T>`** is injected when you need to create or look up instances later, lazily or per call (for example prototype beans).',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'NotificationConfig.java',
          code: `package com.example.notifications;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

interface NotificationSender {
    void send(String to, String message);
}

class EmailSender implements NotificationSender {
    public void send(String to, String message) { /* SMTP */ }
}

class SmsSender implements NotificationSender {
    public void send(String to, String message) { /* SMS gateway */ }
}

@Configuration
class NotificationConfig {

    @Bean
    NotificationSender notificationSender(
            @Value("\${taskflow.notifications.channel:email}") String channel) {
        return switch (channel) {
            case "email" -> new EmailSender();
            case "sms" -> new SmsSender();
            default -> throw new IllegalStateException("Unknown channel: " + channel);
        };
    }
}`,
          highlight: [22, 23, 24, 25, 26, 27, 28, 29],
          caption: 'A factory method the container calls at startup. A wrong value fails fast at boot, not at the first notification.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SigningKeyFactoryBean.java',
          code: `package com.example.notifications;

import java.nio.charset.StandardCharsets;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.FactoryBean;

class SigningKeyFactoryBean implements FactoryBean<SecretKey> {

    private final String secret;

    SigningKeyFactoryBean(String secret) {
        this.secret = secret;
    }

    @Override
    public SecretKey getObject() {
        return new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    @Override
    public Class<?> getObjectType() {
        return SecretKey.class;
    }
}`,
          caption: 'Registered as a bean, this exposes a `SecretKey` bean, not a `SigningKeyFactoryBean`. In application code a `@Bean` method is simpler; know `FactoryBean` to read framework code.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '@Bean methods calling each other',
          text: 'In a `@Configuration` class, Spring proxies the class (with CGLIB) so that when one `@Bean` method calls another, you get the container\'s singleton, not a second instance. With `@Configuration(proxyBeanMethods = false)` (common in Boot\'s own auto-configuration), or in a plain `@Component`, such a call is an ordinary Java call and creates a new object. Prefer declaring the dependency as a parameter of the `@Bean` method.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'When not to add a factory',
      blocks: [
        {
          type: 'list',
          items: [
            '**Plain values and DTOs.** `new TaskResponse(id, title)` is fine. A `TaskResponseFactory` class is noise.',
            '**Spring-managed services.** Don\'t write `TaskServiceFactory.create()`; inject the bean. A hand-written factory that calls `new` on services bypasses DI, proxies (`@Transactional`) and configuration.',
            '**Only one implementation, forever.** A factory that always returns the same class adds indirection without choice. Add it when a second implementation appears.',
            '**Too many static factories with no constructor.** Classes with only private constructors can\'t be subclassed, and readers must find the factory names. That is usually acceptable, but name them by convention.',
          ],
        },
      ],
    },
  ],
  takeaways: [
    'A static factory method can have a name, return cached instances and return a hidden subtype chosen from its arguments; constructors can do none of these.',
    'Follow the naming conventions: `of`, `from`, `valueOf`, `getInstance`, `newInstance`, `newType`.',
    'A factory keeps the knowledge of concrete classes in one place; an exhaustive `switch` over an enum or sealed type makes it safe to extend.',
    'Factory Method lets subclasses choose a product; Abstract Factory creates a consistent family of products.',
    'Spring\'s container is a `BeanFactory`; `@Bean` methods are factory methods and `FactoryBean` produces beans inside frameworks.',
  ],
  interview: [
    {
      q: 'Why would you use a static factory method instead of a constructor?',
      a: 'It can have a descriptive name (`Duration.ofMinutes`), it can return a cached or shared instance (`Integer.valueOf`, `Optional.empty()`), and it can return any subtype, including a hidden one chosen from the arguments (`List.of`, `EnumSet.noneOf`). That lets the library change implementations without breaking callers. The costs are discoverability and that a class with only private constructors can\'t be subclassed.',
    },
    {
      q: 'What is the difference between Factory Method and Abstract Factory?',
      a: 'Factory Method is an overridable method in a superclass that creates one product; the superclass\'s algorithm uses it and subclasses decide the concrete type, so it relies on inheritance. Abstract Factory is an object, behind an interface, that creates a family of related products that must match, like a JDBC `Connection` creating statements for one driver. You switch the whole family by switching the factory object.',
    },
    {
      q: 'Where does Spring use factories?',
      a: 'The container itself is a `BeanFactory`, and `ApplicationContext` extends it. `@Bean` methods are factory methods that Spring calls to create beans, and inside a `@Configuration` class calls between them are intercepted so they return the singleton. `FactoryBean<T>` is used by the framework for complex objects, such as `LocalContainerEntityManagerFactoryBean` and Spring Data repository factory beans; `&beanName` returns the factory itself.',
    },
    {
      q: 'Is `Integer.valueOf(128) == Integer.valueOf(128)` true?',
      a: 'Not by default. `valueOf` is a caching static factory: it returns shared instances for -128 to 127, so `==` happens to be true there and false above. That is why boxed values must be compared with `equals`, and why the bug only appears with larger ids in production.',
    },
  ],
  quiz: [
    {
      q: 'What can a static factory method do that a constructor can\'t?',
      options: [
        'Take parameters',
        'Return an instance of a subtype, or a cached instance',
        'Be called without an instance',
        'Throw an exception',
      ],
      answer: 1,
      explain: 'A constructor always returns a new object of its own class. A static factory can return a shared object or any subtype, which is how `List.of` and `Integer.valueOf` work. Constructors also take parameters and can throw.',
    },
    {
      q: 'You need to convert a `ZonedDateTime` into an `Instant`. Which name follows the JDK convention?',
      options: ['`Instant.of(zdt)`', '`Instant.from(zdt)`', '`Instant.newInstance(zdt)`', '`Instant.create(zdt)`'],
      answer: 1,
      explain: '`from` is the convention for a type conversion from a single other object, and it is exactly what `java.time` uses. `of` aggregates several values, like `LocalDate.of(y, m, d)`.',
    },
    {
      q: 'A UI library offers `DarkThemeFactory` and `LightThemeFactory`, each creating buttons, menus and dialogs that match. Which pattern is this?',
      options: ['Factory Method', 'Abstract Factory', 'Builder', 'Singleton'],
      answer: 1,
      explain: 'Several creation methods producing a consistent family, selected by choosing one factory object, is Abstract Factory. Factory Method is a single overridable creation method in a superclass.',
    },
    {
      q: 'In a `@Configuration` class, `@Bean A a()` calls `b()`, another `@Bean` method. What does it get?',
      options: [
        'A new `B` every time',
        'The container\'s singleton `B`, because Spring proxies the configuration class',
        'A compile error',
        '`null` until the context has started',
      ],
      answer: 1,
      explain: 'Full `@Configuration` classes are CGLIB-proxied, and the proxy returns the existing bean. With `proxyBeanMethods = false` or in a `@Component`, it would be a plain call creating a new `B`.',
    },
  ],
  sources: [
    { title: 'Factory Method (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/factory-method' },
    { title: 'Abstract Factory (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/abstract-factory' },
    {
      title: 'Spring Framework reference: Customizing instantiation logic with a FactoryBean',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html',
    },
    {
      title: 'Spring Framework reference: Using the @Bean annotation',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/java/bean-annotation.html',
    },
    { title: 'Effective Java, 3rd edition (Joshua Bloch, publisher page)', url: 'https://www.informit.com/store/effective-java-9780134685991' },
  ],
  related: ['principles/builder', 'principles/strategy', 'principles/singleton', 'spring/ioc-and-dependency-injection'],
  glossary: [
    {
      term: 'Static factory method',
      definition: 'A `static` method that returns an instance of its class or a subtype, used instead of a public constructor (`List.of`, `Optional.empty()`).',
    },
    {
      term: 'Abstract Factory',
      definition: 'An interface for creating families of related objects without naming their concrete classes; switching the factory switches the whole family.',
    },
    {
      term: 'FactoryBean',
      definition: 'A Spring interface for an object that produces a bean through `getObject()`; the container exposes the product, and `&name` returns the factory itself.',
    },
  ],
};

export default lesson;

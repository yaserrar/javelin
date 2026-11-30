import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'coupling-and-cohesion',
  title: 'Coupling and cohesion',
  summary: 'The two oldest measures of design quality: how much modules depend on each other and how well each one hangs together. Kinds of coupling, measuring by what changes together, package-by-feature in Spring, and the Law of Demeter.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Define coupling and cohesion in terms of **change**, and measure them from your history',
    'Name the common kinds of coupling (content, global, control, stamp, data, temporal) and the cohesion scale',
    'Choose package-by-feature over package-by-layer in a Spring app, and use package-private to enforce it',
    'Apply the Law of Demeter, and know where it doesn\'t apply',
  ],
  prerequisites: ['principles/single-responsibility', 'java/packages-and-access'],
  sections: [
    {
      id: 'definitions',
      title: 'Two measures, both about change',
      blocks: [
        {
          type: 'p',
          text: '**Coupling** is how much one module depends on another. Martin Fowler\'s practical definition: "if changing one module in a program requires changing another module, then coupling exists." **Cohesion** is how strongly the elements inside one module belong together: do they serve one purpose and change for the same reasons? Both ideas come from the structured design work of Larry Constantine and Ed Yourdon in the 1970s, and they are still the first thing to look at in a design review.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Low coupling, high cohesion',
          text: 'Put things that change together in the same module (high cohesion) and keep the connections between modules few, narrow and explicit (low coupling). Then most changes stay inside one module. Every SOLID principle is a specific way to get there.',
        },
        {
          type: 'p',
          text: 'Coupling can\'t be zero: modules that never talk to each other don\'t form a system. The goal is to make each dependency **intentional** (through a small public API), **stable** (on things that rarely change) and **visible** (in a constructor, not a static call buried in a method).',
        },
        {
          type: 'p',
          text: 'The best measure is empirical: **what changes together?** If every change to `InvoiceService` also touches `TaskMapper` and `ReportController`, those files are coupled, whatever the diagrams say. Git can tell you:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `# Files most often changed in the same commits as InvoiceService.java
f=src/main/java/com/taskflow/billing/InvoiceService.java
git log --format=%H --since="6 months ago" -- "$f" \\
  | xargs -n1 git show --name-only --format= \\
  | grep -v "^$" | sort | uniq -c | sort -rn | head -10`,
          caption: 'Files from another feature near the top of this list are hidden coupling. Files from the same feature are cohesion working as intended.',
        },
      ],
    },
    {
      id: 'kinds-of-coupling',
      title: 'Kinds of coupling, from worst to best',
      blocks: [
        {
          type: 'table',
          head: ['Kind', 'What it looks like in Java', 'Why it hurts'],
          rows: [
            ['**Content**', 'reading another class\'s private fields with reflection; depending on its internal call order (the `HashSet.addAll` trap)', 'any internal change breaks you'],
            ['**Global (common)**', 'a mutable `static` map or "context" read and written from many classes', 'anyone can change it; order of execution matters; tests interfere'],
            ['**Control**', '`render(invoice, true, false)`: a flag that tells the callee which branch to take', 'the caller knows the callee\'s internals'],
            ['**Stamp**', '`sendReminder(Customer c)` when only the email is used', 'a change to `Customer` ripples to code that didn\'t need it'],
            ['**Data**', '`sendReminder(Email to, InvoiceNumber number)`', 'only what is needed crosses the boundary'],
            ['**Message**', 'publishing `InvoiceIssued`; listeners react', 'the publisher doesn\'t know who listens'],
          ],
          caption: 'The classic scale from structured design, with Java examples. Aim for data and message coupling at module boundaries.',
        },
        {
          type: 'p',
          text: 'Two modern kinds matter just as much. **Temporal coupling**: methods that only work if called in a certain order. **Deployment coupling**: two services that must be released together, often because one calls the other synchronously with a shared DTO. Temporal coupling is easy to show:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'TemporalCoupling.java',
          code: `public class TemporalCoupling {
    // Before: works only if setProject() was called first
    static class ReportBuilder {
        private String project;

        void setProject(String project) { this.project = project; }

        String build() { return "Report for " + project.toUpperCase(); }
    }

    // After: the constructor makes the wrong order impossible
    record ProjectReport(String project) {
        ProjectReport {
            if (project == null || project.isBlank()) throw new IllegalArgumentException("project required");
        }

        String build() { return "Report for " + project.toUpperCase(); }
    }

    public static void main(String[] args) {
        try {
            System.out.println(new ReportBuilder().build());
        } catch (NullPointerException e) {
            System.out.println("NullPointerException: setProject() was not called");
        }
        System.out.println(new ProjectReport("TaskFlow").build());
    }
}`,
          output: `NullPointerException: setProject() was not called
Report for TASKFLOW`,
          caption: 'Required collaborators and values belong in the constructor. That is also why Spring recommends constructor injection over setters.',
        },
      ],
    },
    {
      id: 'cohesion',
      title: 'Cohesion: does this belong together?',
      blocks: [
        {
          type: 'p',
          text: 'Cohesion has its own scale. At the bottom is **coincidental** cohesion: things grouped for no reason except that they needed a home. Just above it is **logical** cohesion: grouped by kind (all validators, all mappers, all constants). At the top is **functional** cohesion: everything in the module contributes to one purpose. The usual suspect for the bottom of the scale:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskFlowUtils.java',
          code: `import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Locale;

public final class TaskFlowUtils {                // coincidental cohesion
    private TaskFlowUtils() {}

    public static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public static String formatMad(long centimes) {
        return String.format("%.2f MAD", centimes / 100.0);
    }

    public static boolean isWeekend(LocalDate date) {
        return date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY;
    }

    public static String slugify(String projectName) {
        return projectName.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-");
    }
}`,
          caption: 'Four unrelated responsibilities. Every feature depends on this class, so it couples them all to each other.',
        },
        {
          type: 'p',
          text: 'The fix is to move each function next to the data it is about. The data becomes a small type that validates itself, and callers depend only on the concept they use:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'CohesiveTypes.java',
          code: `import java.util.Locale;

public class CohesiveTypes {
    record Email(String value) {
        Email {
            value = value.trim().toLowerCase(Locale.ROOT);
            if (!value.contains("@")) throw new IllegalArgumentException("Not an email: " + value);
        }
    }

    record Money(long centimes) {
        @Override public String toString() { return String.format("%.2f MAD", centimes / 100.0); }
    }

    record ProjectSlug(String value) {
        static ProjectSlug of(String projectName) {
            return new ProjectSlug(projectName.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-"));
        }
    }

    public static void main(String[] args) {
        System.out.println(new Email("  Sara@Souk.MA ").value());
        System.out.println(new Money(95640));
        System.out.println(ProjectSlug.of("TaskFlow Mobile App").value());
    }
}`,
          output: `sara@souk.ma
956.40 MAD
taskflow-mobile-app`,
        },
        {
          type: 'p',
          text: 'Cohesion inside a class can be checked the same way: do the methods use the same fields? If half the methods use `repository` and `clock` and the other half use `mailer` and `templates`, the class has two responsibilities. That is the [single responsibility](/principles/single-responsibility/) smell seen from the inside.',
        },
      ],
    },
    {
      id: 'package-by-feature',
      title: 'Package by feature, not by layer',
      blocks: [
        {
          type: 'p',
          text: 'Most Spring tutorials organise code by technical layer. It looks tidy and it is the lowest-cohesion choice available: the classes for one feature are spread across every package, and since packages must talk to each other, everything has to be `public`.',
        },
        {
          type: 'compare',
          title: 'The same app, two layouts',
          left: {
            label: 'By layer',
            lang: 'text',
            code: `com.taskflow
├── controller
│   ├── InvoiceController
│   ├── ProjectController
│   └── TaskController
├── service
│   ├── InvoiceService
│   ├── ProjectService
│   └── TaskService
├── repository
│   ├── InvoiceRepository
│   └── TaskRepository
└── dto
    ├── InvoiceResponse
    └── TaskResponse`,
          },
          right: {
            label: 'By feature',
            lang: 'text',
            code: `com.taskflow
├── TaskFlowApplication
├── tasks
│   ├── TaskController
│   ├── Tasks            (public API)
│   ├── TaskRepository   (package-private)
│   └── TaskEntity       (package-private)
├── projects
│   └── ...
└── billing
    ├── InvoiceController
    ├── InvoiceService
    └── ...`,
          },
          note: 'Adding "task labels" touches four packages on the left and one on the right. On the right, `TaskRepository` can be package-private, so billing *can\'t* query the tasks table behind the tasks feature\'s back.',
        },
        {
          type: 'p',
          text: 'Spring Boot supports this without configuration. The docs recommend putting the `@SpringBootApplication` class in a root package; component scanning, entity scanning and repository scanning then cover every sub-package. Package-private `@Service` and repository classes are found and wired like public ones.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Tasks.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.util.List;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.stereotype.Service;

@Entity
class TaskEntity {                                     // package-private: internal to the feature
    @Id @GeneratedValue Long id;
    String title;
    Long projectId;
    int loggedMinutes;
}

interface TaskRepository extends ListCrudRepository<TaskEntity, Long> {
    List<TaskEntity> findByProjectId(Long projectId);
}

@Service
public class Tasks {                                   // the feature's public API
    public record Summary(long id, String title, int loggedMinutes) {}

    private final TaskRepository repository;

    Tasks(TaskRepository repository) {
        this.repository = repository;
    }

    public List<Summary> forProject(long projectId) {
        return repository.findByProjectId(projectId).stream()
                .map(t -> new Summary(t.id, t.title, t.loggedMinutes))
                .toList();
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'BillableHours.java',
          code: `package com.taskflow.billing;

import com.taskflow.tasks.Tasks;
import org.springframework.stereotype.Service;

@Service
class BillableHours {
    private final Tasks tasks;                         // depends on the API, not the table

    BillableHours(Tasks tasks) {
        this.tasks = tasks;
    }

    long minutesFor(long projectId) {
        return tasks.forProject(projectId).stream().mapToLong(Tasks.Summary::loggedMinutes).sum();
    }
}`,
          caption: 'Trying to inject `TaskRepository` here is a compile error: the boundary is enforced by Java\'s access rules, not by a wiki page.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Coming from NestJS',
          text: 'Nest pushes you to feature modules already (`TasksModule` with its controller, service and entity), and `exports` decides what other modules may inject. In Java the package is the module and `public` is the export list. For stronger checks, **Spring Modulith** treats each direct sub-package of the application package as a module and fails a test (`ApplicationModules.of(TaskFlowApplication.class).verify()`) when one module reaches into another\'s internals.',
        },
      ],
    },
    {
      id: 'law-of-demeter',
      title: 'The Law of Demeter',
      blocks: [
        {
          type: 'p',
          text: 'The **Law of Demeter** (from the Demeter project at Northeastern University, 1987) is a rule against reaching through objects: "only talk to your friends". A method should call methods on itself, its parameters, objects it creates and its own fields, but not on objects returned by those calls. A chain like `invoice.customer().billing().city().region()` couples the caller to four classes and the path between them.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Demeter.java',
          code: `import java.util.Map;

public class Demeter {
    record City(String name, String region) {}
    record Address(String street, City city) {}
    record Customer(String name, Address billing) {}

    record Invoice(String number, Customer customer, long totalCentimes) {
        String billingRegion() {                       // the one place that knows the path
            return customer.billing().city().region();
        }
    }

    static final Map<String, Long> SHIPPING_FEES = Map.of("Casablanca-Settat", 0L, "Souss-Massa", 3500L);

    // Before: the shipping code knows the shape of four classes
    static long shippingBefore(Invoice invoice) {
        return SHIPPING_FEES.getOrDefault(invoice.customer().billing().city().region(), 5000L);
    }

    // After: it talks only to its parameter
    static long shippingAfter(Invoice invoice) {
        return SHIPPING_FEES.getOrDefault(invoice.billingRegion(), 5000L);
    }

    public static void main(String[] args) {
        var sara = new Customer("Sara", new Address("12 Rue du Souk", new City("Agadir", "Souss-Massa")));
        var invoice = new Invoice("INV-0043", sara, 95640);
        System.out.println(shippingBefore(invoice) + " " + shippingAfter(invoice));
    }
}`,
          highlight: [18, 23],
          output: '3500 3500',
          caption: 'Same result today. When customers get several addresses, only `billingRegion()` changes, not every caller that copied the chain.',
        },
        {
          type: 'list',
          items: [
            '**Tell, don\'t ask.** Even better than exposing `billingRegion()` is moving the decision: `invoice.shippingFee(fees)`. Behaviour goes where the data is.',
            '**Not a dot-counting rule.** Fluent APIs and builders (`list.stream().filter(...).map(...)`, `RestClient.post().uri(...)`) return objects of the same family by design. They are not violations.',
            '**Plain data is a grey zone.** Navigating a DTO or a record tree in a mapper is normal. The law matters most for objects with behaviour and for code far from where the structure is defined.',
            '**In JPA it also costs queries.** Each step of `order.getCustomer().getAddress()` on lazy associations can trigger a SQL query. See [Fetching and the N+1 problem](/spring/fetching-and-n-plus-one/).',
          ],
        },
      ],
    },
  ],
  takeaways: [
    'Coupling: a change in one module forces a change in another. Cohesion: the parts of a module belong together and change together.',
    'Measure both by what changes together; your git history is the most honest coupling report you have.',
    'Prefer data and message coupling at boundaries; watch for global state, flag arguments, whole-object parameters and temporal coupling.',
    'Package by feature: one feature per package, a small public API, everything else package-private. Spring scans it with no extra configuration; Spring Modulith can verify it.',
    'Law of Demeter: talk to your direct collaborators, not through them; fluent APIs and plain data navigation are not the target.',
  ],
  interview: [
    {
      q: 'What are coupling and cohesion, and how do you measure them in practice?',
      a: 'Coupling is how much modules depend on each other, so that a change in one forces a change in another; cohesion is how strongly the elements of one module belong to a single purpose. I measure both by change: if a typical feature touches one package, cohesion is high and coupling is low; if it touches six, it isn\'t. Git history showing which files change in the same commits is a cheap, honest signal, and the number of constructor dependencies is a quick one for a single class.',
    },
    {
      q: 'Package by layer or package by feature in a Spring Boot application?',
      a: 'By feature. With layers, one feature is spread across controller, service and repository packages and every class must be public, so nothing stops billing from using the tasks repository directly. With feature packages, a change usually stays in one package, and package-private repositories and entities make the boundary a compiler rule. Spring\'s component scanning covers sub-packages of the main class, so it needs no configuration, and Spring Modulith can verify the boundaries in a test.',
    },
    {
      q: 'What is the Law of Demeter? Is `list.stream().filter(x).map(y)` a violation?',
      a: 'It says a method should only talk to its immediate collaborators: its fields, parameters, objects it creates and itself, not objects reached through them. A chain like `invoice.getCustomer().getAddress().getCity()` couples the caller to the whole object graph, so the fix is to ask the first object for what you need, or better, tell it to do the work. A stream pipeline is not a violation: each call returns another stream from the same fluent API by design.',
    },
  ],
  quiz: [
    {
      q: '`void sendReminder(Customer customer)` only uses `customer.email()`. What kind of coupling is this?',
      options: ['Content coupling', 'Control coupling', 'Stamp coupling', 'Message coupling'],
      answer: 2,
      explain: 'Stamp coupling passes a whole structure when only part of it is used, so changes to `Customer` can affect code that didn\'t need them. Passing an `Email` would be data coupling.',
    },
    {
      q: 'What is the main advantage of package-by-feature in a Spring app?',
      options: [
        'Spring only scans feature packages',
        'A change usually stays in one package, and internals can be package-private so other features can\'t use them',
        'It makes the JAR smaller',
        'It removes the need for services',
      ],
      answer: 1,
      explain: 'Feature packages put what changes together in one place (cohesion) and let Java\'s access rules enforce boundaries (coupling). Spring scans sub-packages of the main class either way.',
    },
    {
      q: 'Which is a Law of Demeter violation worth fixing?',
      options: [
        '`tasks.stream().filter(Task::isOpen).count()`',
        '`RestClient.create().get().uri("/tasks").retrieve()`',
        '`order.getCustomer().getAccount().getWallet().debit(amount)` in a checkout service',
        '`List.of(1, 2, 3).size()`',
      ],
      answer: 2,
      explain: 'The checkout service reaches through three objects to change state deep inside the graph, so it depends on all of them. The others are fluent APIs or calls on direct collaborators.',
    },
    {
      q: 'A `ReportBuilder` only works if `setProject()` is called before `build()`. What is the best fix?',
      options: [
        'Document the order in the Javadoc',
        'Require the project in the constructor (or factory) so an unusable instance can\'t exist',
        'Catch `NullPointerException` in `build()`',
        'Make `project` a static field',
      ],
      answer: 1,
      explain: 'Temporal coupling is removed by making the wrong order impossible. Documentation is easy to miss, catching the NPE hides the bug, and a static field adds global coupling.',
    },
  ],
  sources: [
    { title: 'Martin Fowler: Reducing Coupling (IEEE Software, 2001)', url: 'https://martinfowler.com/ieeeSoftware/coupling.pdf' },
    { title: 'Karl Lieberherr: Law of Demeter (Northeastern University)', url: 'https://www.ccs.neu.edu/home/lieber/LoD.html' },
    {
      title: 'Spring Boot reference: Structuring your code',
      url: 'https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html',
    },
    { title: 'Spring Modulith reference: Fundamentals (application modules)', url: 'https://docs.spring.io/spring-modulith/reference/fundamentals.html' },
    { title: 'Spring Modulith reference: Verifying application module structure', url: 'https://docs.spring.io/spring-modulith/reference/verification.html' },
  ],
  related: ['principles/single-responsibility', 'principles/layered-architecture', 'spring/project-structure', 'java/packages-and-access'],
  glossary: [
    {
      term: 'Coupling',
      definition: 'The degree to which one module depends on another, so that changing one forces changes in the other.',
    },
    {
      term: 'Cohesion',
      definition: 'The degree to which the elements of a module belong together, serving one purpose and changing for the same reasons.',
    },
    {
      term: 'Law of Demeter',
      definition: 'A method should only call methods on itself, its parameters, objects it creates and its fields, not on objects reached through them.',
    },
    {
      term: 'Package by feature',
      definition: 'Organising code so each package holds one feature with all its layers, exposing a small public API and keeping the rest package-private.',
    },
  ],
};

export default lesson;

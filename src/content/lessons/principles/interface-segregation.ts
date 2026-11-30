import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'interface-segregation',
  title: 'Interface segregation',
  summary: 'Clients should depend only on the methods they use: break fat interfaces into role interfaces, learn the idea from Java\'s Collection hierarchy and Spring Data\'s repository interfaces, and avoid the one-interface-per-class ceremony.',
  level: 'core',
  minutes: 11,
  objectives: [
    'State the interface segregation principle and the costs of a fat interface',
    'Refactor a fat service interface into **role interfaces** named after what each client needs',
    'Use the JDK\'s collection interfaces and Spring Data\'s repository interfaces as models, and accept the narrowest type',
    'Tell ISP apart from "an interface for every class", and explain why Java needs it more than TypeScript',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'principles/liskov-substitution'],
  sections: [
    {
      id: 'fat-interfaces',
      title: 'The principle, and what a fat interface costs',
      blocks: [
        {
          type: 'p',
          text: 'Robert C. Martin\'s wording: **clients should not be forced to depend on methods they do not use.** He found it at Xerox in the 1990s, where one large `Job` class was used by every part of a printer system. A change for stapling forced every other part, even faxing, to be rebuilt and redeployed. The fix was to put a small interface in front of the class for each kind of client.',
        },
        {
          type: 'p',
          text: 'The "client" is the code that *uses* an interface, not the code that implements it. Here is a typical TaskFlow interface that grew with every feature:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskService.java',
          code: `import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface TaskService {
    record Task(long id, String title, String assignee, LocalDate completedOn) {}

    Task create(String title, String assignee);
    Optional<Task> findById(long id);
    List<Task> findByAssignee(String assignee);
    List<Task> completedBetween(LocalDate from, LocalDate to);
    void assign(long id, String assignee);
    void complete(long id);
    void delete(long id);
    int importCsv(String csv);
    byte[] exportPdf(long projectId);
}`,
        },
        {
          type: 'p',
          text: 'The weekly report job only calls `completedBetween`. But it depends on all nine methods, and its test pays for that. A hand-written fake must implement everything:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'FakeTaskService.java',
          code: `import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public class FakeTaskService implements TaskService {
    @Override
    public List<Task> completedBetween(LocalDate from, LocalDate to) {
        return List.of(new Task(1, "Set up CI", "Sara", from));
    }

    // Eight methods the report never calls
    @Override public Task create(String title, String assignee) { throw new UnsupportedOperationException(); }
    @Override public Optional<Task> findById(long id) { throw new UnsupportedOperationException(); }
    @Override public List<Task> findByAssignee(String assignee) { throw new UnsupportedOperationException(); }
    @Override public void assign(long id, String assignee) { throw new UnsupportedOperationException(); }
    @Override public void complete(long id) { throw new UnsupportedOperationException(); }
    @Override public void delete(long id) { throw new UnsupportedOperationException(); }
    @Override public int importCsv(String csv) { throw new UnsupportedOperationException(); }
    @Override public byte[] exportPdf(long projectId) { throw new UnsupportedOperationException(); }
}`,
          caption: 'Eight stubs that throw `UnsupportedOperationException`: a fat interface produces [Liskov](/principles/liskov-substitution/) violations by design.',
        },
        {
          type: 'list',
          items: [
            '**Implementers** must write methods they can\'t support, so they stub or throw.',
            '**Clients** are coupled to methods they never call: a signature change in `exportPdf` touches the report job\'s dependency.',
            '**Readers** can\'t tell from a constructor what a class really needs. `WeeklyReport(TaskService tasks)` could do anything.',
            '**Tests** need large mocks or fakes, and Mockito mocks hide the problem rather than fix it.',
          ],
        },
      ],
    },
    {
      id: 'role-interfaces',
      title: 'Role interfaces: named after the client\'s need',
      blocks: [
        {
          type: 'p',
          text: 'Martin Fowler calls the alternative a **role interface**: an interface defined by what one kind of client needs, as opposed to a *header interface* that copies every public method of a class. One class can implement several roles, so nothing has to move. Only the dependencies get narrower.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RoleInterfaces.java',
          code: `import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public class RoleInterfaces {
    record Task(long id, String title, String assignee, LocalDate completedOn) {}

    interface CompletedTasks {                          // what the report needs
        List<Task> completedBetween(LocalDate from, LocalDate to);
    }

    interface TaskWriter {                              // what the importer needs
        void save(Task task);
    }

    static class TaskCatalog implements CompletedTasks, TaskWriter {   // one class, two roles
        private final List<Task> rows = new ArrayList<>();

        public void save(Task task) { rows.add(task); }

        public List<Task> completedBetween(LocalDate from, LocalDate to) {
            return rows.stream()
                    .filter(t -> t.completedOn() != null)
                    .filter(t -> !t.completedOn().isBefore(from) && !t.completedOn().isAfter(to))
                    .toList();
        }
    }

    static class WeeklyReport {
        private final CompletedTasks tasks;             // the constructor says exactly what it uses

        WeeklyReport(CompletedTasks tasks) { this.tasks = tasks; }

        String forWeekOf(LocalDate monday) {
            var done = tasks.completedBetween(monday, monday.plusDays(6));
            return "Week of " + monday + ": " + done.size() + " done " + done.stream().map(Task::title).toList();
        }
    }

    public static void main(String[] args) {
        var catalog = new TaskCatalog();
        catalog.save(new Task(1, "Set up CI", "Sara", LocalDate.of(2026, 11, 24)));
        catalog.save(new Task(2, "Invoice PDF", "Karim", LocalDate.of(2026, 11, 27)));
        catalog.save(new Task(3, "Fix login", "Amal", LocalDate.of(2026, 12, 2)));

        var monday = LocalDate.of(2026, 11, 23);
        System.out.println(new WeeklyReport(catalog).forWeekOf(monday));

        // In a test, a one-method role interface is just a lambda
        CompletedTasks fake = (from, to) -> List.of(new Task(9, "Write docs", "Youssef", from));
        System.out.println(new WeeklyReport(fake).forWeekOf(monday));
    }
}`,
          highlight: [8, 9, 10, 16, 30],
          output: `Week of 2026-11-23: 2 done [Set up CI, Invoice PDF]
Week of 2026-11-23: 1 done [Write docs]`,
          caption: 'The eight-stub fake became a one-line lambda, because `CompletedTasks` is a functional interface.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Interfaces belong to their clients',
          text: 'Design an interface from the caller\'s side: "what does the report need?", not "what can the catalog do?". This is the same move [dependency inversion](/principles/dependency-inversion/) makes: the high-level code owns the abstraction, and the implementation adapts to it.',
        },
        {
          type: 'compare',
          title: 'Why Java needs this more than TypeScript',
          left: {
            label: 'TypeScript (structural)',
            lang: 'ts',
            code: `// Any object with the right shape fits.
type CompletedTasks = Pick<TaskService, 'completedBetween'>;

class WeeklyReport {
  constructor(private tasks: CompletedTasks) {}
}

new WeeklyReport(taskService); // OK: it has the method`,
          },
          right: {
            label: 'Java (nominal)',
            lang: 'java',
            verify: 'fragment',
            code: `// A class fits only if it declares the interface.
interface CompletedTasks {
    List<Task> completedBetween(LocalDate from, LocalDate to);
}

class TaskCatalog implements CompletedTasks, TaskWriter { ... }

new WeeklyReport(catalog);           // OK: TaskCatalog implements it
new WeeklyReport(catalog::completedBetween); // or adapt with a method reference`,
          },
          note: 'TypeScript lets the client narrow any type after the fact with `Pick`. In Java the implementing class must say `implements`, so narrow interfaces have to be designed in. A method reference is the escape hatch when you can\'t change the class.',
        },
      ],
    },
    {
      id: 'collections',
      title: 'The JDK model: Iterable, Collection, List',
      blocks: [
        {
          type: 'p',
          text: 'The collection interfaces are layered by capability. `Iterable` only lets you loop. `Collection` adds size, `contains` and the (optional) mutators. `List` adds positional access, `Set` adds uniqueness and `Deque` adds access at both ends, and since Java 21 `SequencedCollection` adds `getFirst()`, `getLast()` and `reversed()` to every ordered collection. A method should ask for the **narrowest** of these that gives it what it needs.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'NarrowParameters.java',
          code: `import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.List;
import java.util.SequencedCollection;
import java.util.TreeSet;

public class NarrowParameters {
    record Task(String title, int hours) {}

    static int totalHours(Iterable<Task> tasks) {           // only needs to loop
        int sum = 0;
        for (var t : tasks) sum += t.hours();
        return sum;
    }

    static Task next(SequencedCollection<Task> tasks) {      // needs an order, not indexes
        return tasks.getFirst();
    }

    public static void main(String[] args) {
        var list = List.of(new Task("API", 5), new Task("UI", 3));

        var byTitle = new TreeSet<Task>(Comparator.comparing(Task::title).reversed());
        byTitle.addAll(list);

        var queue = new ArrayDeque<>(list);
        queue.addFirst(new Task("Hotfix", 2));

        System.out.println(totalHours(list) + " " + totalHours(byTitle) + " " + totalHours(queue));
        System.out.println(next(byTitle));
        System.out.println(next(queue));
    }
}`,
          highlight: [10, 16],
          output: `8 8 10
Task[title=UI, hours=3]
Task[title=Hotfix, hours=2]`,
          caption: 'Accept `Iterable` or `Collection` and every collection fits; accept `ArrayList` and you have chosen your caller\'s data structure for them.',
        },
        {
          type: 'table',
          head: ['Small JDK interface', 'The one role it describes'],
          rows: [
            ['`Comparable<T>`', 'has a natural order'],
            ['`AutoCloseable`', 'must be closed (usable in try-with-resources)'],
            ['`Runnable`, `Supplier<T>`, `Function<T, R>`', 'can be run / supplies a value / maps one value'],
            ['`CharSequence`', 'readable characters (`String`, `StringBuilder`)'],
            ['`Iterable<T>`', 'can be looped over (the enhanced `for`)'],
          ],
          caption: 'The best interfaces in the JDK are one or two methods. Note the counter-example: `Collection` is wide, which is why it needs optional operations.',
        },
      ],
    },
    {
      id: 'spring-data',
      title: 'Spring Data: pick the repository interface you need',
      blocks: [
        {
          type: 'p',
          text: 'Spring Data\'s repository interfaces are segregated the same way. `Repository` is an empty marker. `CrudRepository` and `ListCrudRepository` add CRUD. `PagingAndSortingRepository` (since Spring Data 3.0 it no longer extends `CrudRepository`) adds paging and sorting. `JpaRepository` bundles all of them plus JPA-specific methods like `flush`, `saveAndFlush` and `deleteAllInBatch`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepository.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.util.List;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.data.repository.ListPagingAndSortingRepository;

@Entity
class Task {
    @Id
    @GeneratedValue
    private Long id;
    private String title;
    private String assignee;

    protected Task() {}

    Task(String title, String assignee) {
        this.title = title;
        this.assignee = assignee;
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
}

// CRUD and paging, without JpaRepository's batch deletes and flush control
public interface TaskRepository
        extends ListCrudRepository<Task, Long>, ListPagingAndSortingRepository<Task, Long> {

    List<Task> findByAssignee(String assignee);
}`,
          highlight: [30, 31],
          caption: 'Compose the capabilities you need. For a read-only store, extend `Repository` and declare only finders (see [Liskov substitution](/principles/liskov-substitution/#repositories)).',
        },
        {
          type: 'p',
          text: 'Spring\'s own core is a good model too. `ApplicationContext` is a facade that extends several role interfaces: `ApplicationEventPublisher`, `MessageSource`, `ResourceLoader` (through `ResourcePatternResolver`), `EnvironmentCapable` and the bean factory interfaces. A service that publishes events should inject `ApplicationEventPublisher`, not the whole context.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskCompletion.java',
          code: `package com.taskflow.tasks;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

record TaskCompleted(long taskId) {}

@Service
public class TaskCompletion {
    private final ApplicationEventPublisher events;     // not ApplicationContext

    public TaskCompletion(ApplicationEventPublisher events) {
        this.events = events;
    }

    public void complete(long taskId) {
        events.publishEvent(new TaskCompleted(taskId));
    }
}`,
          caption: 'The test needs one method: a lambda, `events::add` on a list, or a Mockito mock with nothing to stub.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'What ISP is not: one interface per class',
      blocks: [
        {
          type: 'p',
          text: 'Many Spring codebases have `TaskService` plus `TaskServiceImpl` for every service, the interface a copy of the class. That is a header interface, and it is not ISP: every client still depends on every method. The habit dates from when Spring proxies needed interfaces (JDK dynamic proxies). Spring Boot now uses class-based CGLIB proxies by default, so `@Transactional` works on a plain class.',
        },
        {
          type: 'list',
          items: [
            '**Add an interface** when there are several implementations (payment gateways), when a module boundary needs one (a port, see [Hexagonal architecture](/principles/hexagonal-architecture/)), or when a client needs only a slice of a big class.',
            '**Skip it** for a service with one implementation and one kind of client. You can extract an interface later in seconds with the IDE.',
            '**Don\'t go to one method per interface everywhere.** Ten single-method interfaces on one class make the code hard to navigate. Group methods that the *same client* uses together.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'A quick test',
          text: 'For each interface, list its clients and the methods each one calls. If every client uses most of the methods, the interface is fine. If clients use disjoint subsets, split along those subsets and name each part after its client\'s role.',
        },
      ],
    },
  ],
  takeaways: [
    'ISP: clients should not depend on methods they don\'t use. The "client" is the caller, not the implementer.',
    'Fat interfaces force stubs that throw (LSP violations), wide coupling, unclear constructors and heavy test doubles.',
    'Split into role interfaces named after what each client needs; one class can implement several.',
    'Accept the narrowest type: `Iterable` or `Collection` over `List`, `List` over `ArrayList`, `ApplicationEventPublisher` over `ApplicationContext`.',
    'With Spring Data, compose `ListCrudRepository`, `ListPagingAndSortingRepository` or a bare `Repository` instead of reaching for `JpaRepository` by default.',
    'One interface per class (`TaskServiceImpl`) is ceremony, not ISP.',
  ],
  interview: [
    {
      q: 'What is the interface segregation principle?',
      a: 'Clients should not be forced to depend on methods they don\'t use. Instead of one wide interface, you define small role interfaces from the point of view of each kind of caller, and a single class can implement several of them. It reduces coupling, keeps test doubles small, and avoids implementations that have to throw `UnsupportedOperationException` for methods they can\'t support.',
    },
    {
      q: 'Give an example of ISP in the JDK or in Spring.',
      a: 'The collection hierarchy: `Iterable` only iterates, `Collection` adds size and membership, `List` adds positional access, and `SequencedCollection` adds first and last, so a method can accept exactly the capability it needs. In Spring, `ApplicationContext` is composed of role interfaces like `ApplicationEventPublisher` and `MessageSource`, so a service injects only the publisher. Spring Data also splits `CrudRepository`, `PagingAndSortingRepository` and the bare `Repository` marker, so you can expose only the operations you want.',
    },
    {
      q: 'Should every Spring service have an interface?',
      a: 'No. An interface that mirrors one class, like `TaskService` and `TaskServiceImpl`, gives no segregation because every client still sees every method. The habit came from JDK proxies needing interfaces, but Spring Boot proxies classes with CGLIB by default. I add interfaces where there are several implementations, at module boundaries such as ports, or where clients need a narrow slice of a larger class.',
    },
  ],
  quiz: [
    {
      q: 'In ISP, who is the "client" of an interface?',
      options: [
        'The class that implements it',
        'The code that calls it',
        'The HTTP client of the API',
        'The Spring container',
      ],
      answer: 1,
      explain: 'ISP is about callers: they shouldn\'t depend on methods they don\'t call. Implementers suffer from fat interfaces too, but the principle is defined from the caller\'s side.',
    },
    {
      q: 'A method only loops over tasks to sum their hours. Which parameter type is best?',
      options: ['`ArrayList<Task>`', '`List<Task>`', '`Iterable<Task>`', '`Object`'],
      answer: 2,
      explain: '`Iterable` is the narrowest type that supports a `for` loop, so lists, sets, queues and custom types all fit. `List` would work but excludes sets; `ArrayList` forces one implementation on every caller.',
    },
    {
      q: 'Which statement about Spring Data repository interfaces is true?',
      options: [
        'Every repository must extend `JpaRepository`',
        '`PagingAndSortingRepository` extends `CrudRepository`, so it always includes `save`',
        'You can extend the `Repository` marker interface and declare only the methods you want to expose',
        'Repository interfaces can\'t declare their own query methods',
      ],
      answer: 2,
      explain: 'Spring Data documents "selectively exposing" methods by extending `Repository`. Since Spring Data 3.0 `PagingAndSortingRepository` extends only `Repository`, so you combine it with `CrudRepository` or `ListCrudRepository` when you need both.',
    },
    {
      q: 'A team has `UserService` (interface, 14 methods) and `UserServiceImpl` (its only implementation). Is that ISP?',
      options: [
        'Yes, because the clients depend on an interface',
        'No: it is a header interface; each client still depends on all 14 methods',
        'Yes, because Spring requires interfaces for proxies',
        'No, because interfaces can\'t have more than 5 methods',
      ],
      answer: 1,
      explain: 'Depending on an interface isn\'t the point; depending only on what you use is. Spring Boot\'s default CGLIB proxies don\'t need interfaces, and there is no method limit.',
    },
  ],
  sources: [
    {
      title: 'Robert C. Martin: Principles of OOD (links to the original ISP paper)',
      url: 'http://butunclebob.com/ArticleS.UncleBob.PrinciplesOfOod',
    },
    { title: 'Martin Fowler: RoleInterface', url: 'https://martinfowler.com/bliki/RoleInterface.html' },
    {
      title: 'Java SE 21 API: Collection (the interface hierarchy and optional operations)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collection.html',
    },
    {
      title: 'Spring Data reference: Core concepts (CrudRepository, ListCrudRepository, PagingAndSortingRepository)',
      url: 'https://docs.spring.io/spring-data/commons/reference/repositories/core-concepts.html',
    },
    {
      title: 'Spring Framework API: ApplicationContext',
      url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/ApplicationContext.html',
    },
  ],
  related: ['principles/liskov-substitution', 'principles/dependency-inversion', 'java/collections', 'spring/spring-data-repositories'],
  glossary: [
    {
      term: 'Interface segregation principle',
      definition: 'Clients should not be forced to depend on methods they do not use; prefer several small interfaces to one wide one.',
    },
    {
      term: 'Role interface',
      definition: 'An interface defined by what one kind of client needs, as opposed to a header interface that mirrors all of a class\'s public methods.',
    },
  ],
};

export default lesson;

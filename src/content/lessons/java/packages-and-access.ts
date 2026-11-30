import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'packages-and-access',
  title: 'Packages and access modifiers',
  summary: 'How packages map to directories, the three kinds of import, the four access levels, why package-private is the secret to tidy Spring feature packages, and what modules add.',
  level: 'core',
  minutes: 11,
  objectives: [
    'Declare packages, lay them out on disk and import types, including static imports',
    'Recite the four access levels and what each one allows, with the `protected` subtlety',
    'Use package-private types to hide the internals of a feature package in a Spring application',
    'Explain in two sentences what the Java module system (JPMS) adds on top of packages',
  ],
  prerequisites: ['java/classes-and-objects'],
  sections: [
    {
      id: 'packages',
      title: 'Packages are namespaces and directories',
      blocks: [
        {
          type: 'p',
          text: 'A **package** groups related types under one name, such as `com.taskflow.tasks`. It plays the part of a folder of ES modules in TypeScript, with two differences: the package name is declared in every file, and it must match the directory the file sits in. By convention it starts with a reversed domain name, all lowercase, no hyphens.',
        },
        {
          type: 'code',
          lang: 'text',
          file: 'layout',
          code: `src/main/java/
└── com/taskflow/
    ├── TaskflowApplication.java      package com.taskflow;
    ├── tasks/
    │   ├── Task.java                 package com.taskflow.tasks;
    │   ├── TaskService.java
    │   └── TitlePolicy.java
    └── projects/
        └── Project.java              package com.taskflow.projects;`,
          caption: 'The directory path below `src/main/java` is the package name. Maven and Gradle both use this layout.',
        },
        {
          type: 'p',
          text: 'A type\'s full name is its **fully qualified name**: `com.taskflow.tasks.Task`. Two classes can both be called `Task` as long as they live in different packages. Packages are not nested in any meaningful way: `com.taskflow.tasks.internal` is a separate package that gets no special access to `com.taskflow.tasks`, even though its directory sits inside.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t use the default package',
          text: 'A file without a `package` line is in the unnamed *default package*. It is fine for a one-file experiment, but nothing can import from it, and Spring Boot\'s documentation warns that a `@SpringBootApplication` class there makes component scanning read every class of every jar.',
        },
      ],
    },
    {
      id: 'imports',
      title: 'Imports: single, wildcard and static',
      blocks: [
        {
          type: 'p',
          text: 'An `import` only lets you use a short name instead of the fully qualified one; it loads nothing and has no side effects, unlike a TypeScript import, which can run a module. Everything in `java.lang` (`String`, `Math`, `Integer`, ...) and in your own package is visible without an import.',
        },
        {
          type: 'list',
          items: [
            '**Single-type import**: `import java.util.List;`. The normal style, and what IDEs write.',
            '**Wildcard (on-demand) import**: `import java.util.*;` brings in every type of that one package, *not* of its subpackages (`java.util.function` still needs its own import). Many teams forbid wildcards in style checks because they hide where names come from.',
            '**Static import**: `import static java.util.Objects.requireNonNull;` lets you call a static member without its class. Common in tests (`assertThat`, `when`) and for constants; elsewhere use it sparingly.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Imports.java',
          code: `import static java.lang.Math.max;
import static java.util.Objects.requireNonNull;

import java.util.List;
import java.util.function.Function;

public class Imports {
    static int longestTitle(List<String> titles, Function<String, Integer> measure) {
        requireNonNull(titles, "titles");
        int longest = 0;
        for (String title : titles) {
            longest = max(longest, measure.apply(title));
        }
        return longest;
    }

    public static void main(String[] args) {
        System.out.println(longestTitle(List.of("Write spec", "Ship", "Review PR #42"), String::length));
    }
}`,
          highlight: [1, 2, 9, 12],
          output: '13',
        },
        {
          type: 'p',
          text: 'When two packages contain a type with the same name, a single-type import wins over a wildcard. If you need both in one file, import one and write the other\'s fully qualified name.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'NameClash.java',
          code: `import java.awt.*;
import java.util.*;
import java.util.List;          // without this line, List is ambiguous

public class NameClash {
    List<String> labels = new ArrayList<>();
    java.awt.List widget = new java.awt.List();   // the other one, fully qualified
    Color accent = Color.BLUE;                     // from java.awt.*
}`,
          highlight: [3, 7],
        },
      ],
    },
    {
      id: 'access-levels',
      title: 'The four access levels',
      blocks: [
        {
          type: 'p',
          text: 'Java has four access levels but only three keywords: leaving the modifier out is a level of its own, **package-private** (also called *default access*). This is the biggest surprise for TypeScript developers, where a missing modifier means public.',
        },
        {
          type: 'table',
          head: ['Modifier', 'Same class', 'Same package', 'Subclass in another package', 'Everywhere else'],
          rows: [
            ['`private`', 'yes', 'no', 'no', 'no'],
            ['*(none)*: package-private', 'yes', 'yes', 'no', 'no'],
            ['`protected`', 'yes', 'yes', 'yes', 'no'],
            ['`public`', 'yes', 'yes', 'yes', 'yes'],
          ],
          caption: 'Each level includes everything the level above it allows.',
        },
        {
          type: 'list',
          items: [
            'A **top-level** class can only be `public` or package-private. `private` and `protected` apply to members and nested types.',
            '`private` is per class, not per object: a `Money` method can read the private fields of *another* `Money`. That is how `equals` compares fields.',
            '`protected` is **wider** than in TypeScript: it includes the whole package, plus subclasses elsewhere. Code in another package can use a protected member only through its own subclass type (or a subtype of it).',
            'Interface members are implicitly `public`; record components and enum constructors have their own rules, covered in their lessons.',
          ],
        },
        {
          type: 'p',
          text: 'Here a feature package exposes one public class and keeps its policy class package-private. Code in another package can use the service but not the helper.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TitlePolicy.java',
          code: `package com.taskflow.tasks;

class TitlePolicy {                       // package-private: an internal detail
    static final int MAX_LENGTH = 120;

    static String normalise(String title) {
        String trimmed = title.strip();
        if (trimmed.isEmpty() || trimmed.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("Invalid title");
        }
        return trimmed;
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

import java.util.ArrayList;
import java.util.List;

public class TaskService {                // public: the package's API
    private final List<String> titles = new ArrayList<>();

    public String create(String rawTitle) {
        String title = TitlePolicy.normalise(rawTitle);   // same package: allowed
        titles.add(title);
        return title;
    }

    public List<String> titles() {
        return List.copyOf(titles);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskApi.java',
          code: `package com.taskflow.web;

import com.taskflow.tasks.TaskService;

public class TaskApi {
    private final TaskService tasks = new TaskService();

    public String post(String title) {
        return tasks.create(title);
        // TitlePolicy.normalise(title) would not compile here
    }
}`,
        },
        {
          type: 'code',
          lang: 'text',
          file: 'javac',
          code: `TaskApi.java:4: error: TitlePolicy is not public in com.taskflow.tasks; cannot be accessed from outside package
import com.taskflow.tasks.TitlePolicy;
                         ^`,
          caption: 'What `javac` says if `com.taskflow.web` tries to import the package-private class.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Start with the smallest access',
          text: 'Make fields `private` and types and methods package-private by default, then widen only when another package really needs it. Narrow access is cheap to widen later; once a member is public, other code depends on it and narrowing it is a breaking change.',
        },
      ],
    },
    {
      id: 'feature-packages',
      title: 'Package-private in a Spring application',
      blocks: [
        {
          type: 'p',
          text: 'There are two common ways to split a Spring codebase. **Package by layer** puts all controllers in one package, all services in another, all repositories in a third. Then every class must be public, because each layer is used from a different package. **Package by feature** puts everything about tasks in `com.taskflow.tasks`: controller, service, repository, entity, DTOs. Spring Boot\'s own documentation shows this layout, with the main application class in the root package above the features.',
        },
        {
          type: 'p',
          text: 'With feature packages, most classes can be package-private. Spring\'s component scanning finds package-private `@Component`, `@Service` and `@RestController` classes and calls package-private constructors without trouble. The compiler then guarantees that the `projects` feature can\'t reach into the tasks repository and bypass the service\'s rules.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.taskflow.tasks;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Service;

@Service
class TaskService {                        // package-private bean

    record TaskView(long id, String title) {}

    private final List<TaskView> tasks = new CopyOnWriteArrayList<>();

    TaskView create(String title) {
        var task = new TaskView(tasks.size() + 1, title.strip());
        tasks.add(task);
        return task;
    }

    List<TaskView> all() {
        return List.copyOf(tasks);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.taskflow.tasks;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/tasks")
class TaskController {                     // package-private too

    record CreateTask(String title) {}

    private final TaskService service;

    TaskController(TaskService service) {  // constructor injection, no @Autowired needed
        this.service = service;
    }

    @PostMapping
    TaskService.TaskView create(@RequestBody CreateTask body) {
        return service.create(body.title());
    }

    @GetMapping
    List<TaskService.TaskView> list() {
        return service.all();
    }
}`,
          highlight: [12, 18],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Tests too',
          text: 'JUnit 5 and later don\'t require test classes or test methods to be public, so idiomatic Spring tests are package-private and live in the same package as the code under test (under `src/test/java`). That also lets them call package-private methods.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Spring Modulith',
          text: 'When a feature package grows subpackages, some types have to become public and the compiler can no longer keep other features out. **Spring Modulith** treats each direct subpackage of the root as an application module and verifies, in a test, that other modules only use its API package.',
        },
      ],
    },
    {
      id: 'modules',
      title: 'Modules (JPMS), briefly',
      blocks: [
        {
          type: 'p',
          text: 'Java 9 added the **Java Platform Module System** (JPMS). A module is a set of packages with a `module-info.java` file that declares which modules it `requires` and which packages it `exports`. A `public` class in a package that is not exported is invisible to other modules: modules add a level above `public`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          file: 'module-info.java',
          code: `module com.taskflow.core {
    requires java.sql;

    exports com.taskflow.tasks;       // other modules can use its public types
    // com.taskflow.tasks.internal is not exported: hidden even if public
}`,
        },
        {
          type: 'list',
          items: [
            'The JDK itself is modular (`java.base`, `java.sql`, ...). Since Java 17 its internal packages are strongly encapsulated, which is why old libraries that reached into JDK internals (`sun.*` packages, or private fields of `java.*` classes through reflection) needed upgrades.',
            'Most Spring Boot applications don\'t write a `module-info.java`: they run on the classpath, where all their code is in the *unnamed module* and the classic four access levels are what matter.',
            'Java 25 adds `import module java.base;`, which imports every exported package of a module at once. On Java 21 it doesn\'t exist.',
          ],
        },
      ],
    },
  ],
  takeaways: [
    'A package name matches its directory; types are identified by their fully qualified name.',
    'Imports are only short names: single-type is the norm, wildcards don\'t include subpackages, static imports are for tests and constants.',
    'No modifier means package-private, not public. `protected` also includes the whole package.',
    'Package by feature and keep most classes package-private: Spring scans and injects them fine, and the compiler enforces the boundaries.',
    'JPMS adds `exports` above `public`, but typical Spring Boot apps run on the classpath without `module-info.java`.',
  ],
  interview: [
    {
      q: 'What are the access modifiers in Java and how do they differ?',
      a: 'There are four levels. `private` is visible only inside the class. Package-private, which is what you get with no modifier, adds the other classes of the same package. `protected` adds subclasses in other packages on top of that, and `public` is visible everywhere. Top-level types can only be public or package-private, and I default to the narrowest level that works.',
    },
    {
      q: 'How would you organise packages in a Spring Boot service?',
      a: 'By feature rather than by layer: `com.company.app.tasks`, `com.company.app.projects`, with the `@SpringBootApplication` class in the root package so component scanning covers everything below it. Inside a feature, the controller, service, repository and entity can mostly be package-private, and only what other features need, such as a service interface or a DTO, is public. That way the compiler stops other features from calling the repository directly, and Spring Modulith can verify the boundaries once the code grows.',
    },
    {
      q: 'Does `protected` in Java mean the same as in TypeScript?',
      a: 'No, it is wider. In TypeScript `protected` means the class and its subclasses. In Java it means the class, every class in the same package, and subclasses in other packages. So a `protected` field is effectively visible to the whole package, which is one more reason to keep fields private and expose protected methods only when a subclass really needs a hook.',
    },
    {
      q: 'What problem does the module system solve, and do you use it in Spring Boot projects?',
      a: 'Before modules, `public` meant visible to the whole classpath, so library internals were accessible to anyone, and missing dependencies were found only at run time. JPMS lets a module declare what it `requires` and which packages it `exports`, giving strong encapsulation and reliable configuration; the JDK uses it to hide its internals. Most Spring Boot applications still run on the classpath without a `module-info.java`, and package-private plus tools like Spring Modulith or ArchUnit give enough structure.',
    },
  ],
  quiz: [
    {
      q: '`TaskRepository` has no access modifier and lives in `com.taskflow.tasks`. Which class can use it?',
      options: [
        'Any class, because no modifier means public',
        'Only `TaskRepository` itself',
        'Classes in `com.taskflow.tasks`, but not in `com.taskflow.tasks.internal`',
        'Classes in `com.taskflow.tasks` and all its subpackages',
      ],
      answer: 2,
      explain: 'No modifier is package-private: the same package only. Subpackages are separate packages with no special access, even though their directories are nested.',
    },
    {
      q: 'What does `import java.util.*;` give you?',
      options: [
        'Every type in `java.util` and its subpackages, such as `java.util.function`',
        'Every type in `java.util` only',
        'Every type and every static method in `java.util`',
        'It loads all of `java.util` into memory at startup',
      ],
      answer: 1,
      explain: 'A wildcard import covers one package, not its subpackages, and it does not import static members (that needs `import static`). Imports never load anything: they are only a compile-time shorthand for names.',
    },
    {
      q: 'Which statement about `protected` is true?',
      options: [
        'It is visible only to subclasses',
        'It is visible to subclasses and to every class in the same package',
        'It can be used on top-level classes',
        'It is narrower than package-private',
      ],
      answer: 1,
      explain: '`protected` includes package access plus subclasses in other packages, so it is wider than package-private. The TypeScript reading, "subclasses only", is the common mistake. Top-level classes can only be public or package-private.',
    },
    {
      q: 'Can a Spring `@Service` class be package-private?',
      options: [
        'No, Spring can only instantiate public classes',
        'Only with field injection',
        'Yes: component scanning finds it and constructor injection works',
        'Only if it implements a public interface',
      ],
      answer: 2,
      explain: 'Spring creates beans by reflection and doesn\'t need them to be public. Package-private beans with package-private constructors are common in feature packages. The only requirement is that the classes that use the bean can see its type.',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, Chapter 7: Packages and Modules (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-7.html',
    },
    {
      title: 'Controlling Access to Members of a Class (The Java Tutorials)',
      url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/accesscontrol.html',
    },
    {
      title: 'Spring Boot: Structuring Your Code',
      url: 'https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html',
    },
    { title: 'Spring Modulith: Fundamentals', url: 'https://docs.spring.io/spring-modulith/reference/fundamentals.html' },
    { title: 'JEP 261: Module System', url: 'https://openjdk.org/jeps/261' },
  ],
  related: ['java/classes-and-objects', 'java/inheritance-and-polymorphism', 'spring/project-structure', 'principles/coupling-and-cohesion'],
  glossary: [
    {
      term: 'Package-private',
      definition: 'The access level of a class or member declared without a modifier: visible only to code in the same package.',
    },
    {
      term: 'Fully qualified name',
      definition: 'A type\'s name including its package, such as `com.taskflow.tasks.Task`, which identifies it uniquely.',
    },
    {
      term: 'Package by feature',
      definition: 'Organising code so that each package holds everything for one feature (controller, service, repository), instead of one package per layer.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'first-program',
  title: 'Your first program, and how Java runs it',
  summary: 'The `main` method, compiling with `javac` and running with `java`, launching a source file directly, and how packages, directories and the classpath fit together.',
  level: 'core',
  minutes: 10,
  objectives: [
    'Read every word of `public static void main(String[] args)` and know why it is there',
    'Compile with `javac` and run with `java`, or launch a single source file directly',
    'Lay out packages in directories and run a class by its fully qualified name',
    'Explain what the **classpath** is and fix "Could not find or load main class"',
  ],
  prerequisites: ['java/jdk-jvm-jre'],
  sections: [
    {
      id: 'hello',
      title: 'The smallest program',
      blocks: [
        {
          type: 'p',
          text: 'In Node, any file is a program: the top level runs from the first line. In Java, code lives in **classes**, and execution starts in a method with one exact signature. Here is the classic first program, next to its TypeScript twin:',
        },
        {
          type: 'compare',
          left: {
            label: 'TypeScript (hello.ts)',
            lang: 'ts',
            code: `const name = process.argv[2] ?? 'world';
console.log(\`Hello, \${name}\`);`,
          },
          right: {
            label: 'Java (Hello.java)',
            lang: 'java',
            verify: 'run',
            file: 'Hello.java',
            code: `public class Hello {
    public static void main(String[] args) {
        String name = args.length > 0 ? args[0] : "world";
        System.out.println("Hello, " + name);
    }
}`,
            output: 'Hello, world',
          },
          note: '`args` holds only the arguments after the class name: no `node` and no script path as in `process.argv`. Run with no arguments, it prints `Hello, world`.',
        },
        {
          type: 'table',
          head: ['Word', 'Why it is there'],
          rows: [
            ['`public class Hello`', 'Every method belongs to a class. A **public** top-level class must live in a file with the same name: `Hello.java`.'],
            ['`public`', 'The launcher calls `main` from outside your class, so it must be visible.'],
            ['`static`', 'The method belongs to the class, not to an object, so the JVM can call it before any object exists.'],
            ['`void`', '`main` returns nothing. To report failure, call `System.exit(1)` or let an exception escape (exit code 1).'],
            ['`String[] args`', 'The command-line arguments, as an array of strings. `args.length` is 0 when there are none; it is never `null`.'],
            ['`System.out.println`', '`System` is a class, `out` a static field holding a `PrintStream` (standard output), `println` prints a line. `System.err` is standard error.'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'File name and class name',
          text: 'A file `Main.java` that declares `public class Hello` doesn\'t compile: `class Hello is public, should be declared in a file named Hello.java`. Names are case-sensitive, even on macOS\'s case-insensitive disk. A file may hold several top-level classes, but at most one public one.',
        },
      ],
    },
    {
      id: 'compile-and-run',
      title: 'javac, then java',
      blocks: [
        {
          type: 'p',
          text: 'The classic workflow has two steps. `javac` compiles source files to `.class` files; `java` starts a JVM and runs the `main` method of the class you name. Note that you give `javac` a **file** (`Hello.java`) but give `java` a **class name** (`Hello`, without `.class`).',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `$ javac Hello.java        # writes Hello.class next to the source
$ java Hello Amal          # class name, then the arguments
Hello, Amal`,
        },
        {
          type: 'p',
          text: 'Since Java 11 the launcher can also run a **source file** directly: `java Hello.java` compiles it in memory and runs it, without writing a `.class` file. This is the closest thing to `ts-node` or `tsx`, and it is how every runnable example on this site is checked. The file may contain several classes; the first top-level class must have the `main` method.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InvoiceReport.java',
          code: `public class InvoiceReport {
    public static void main(String[] args) {
        System.out.println(Formatter.line("INV-001", 1250));
        System.out.println(Formatter.line("INV-002", 480));
    }
}

class Formatter {
    static String line(String number, int amountMad) {
        return number + ": " + amountMad + " MAD";
    }
}`,
          output: `INV-001: 1250 MAD
INV-002: 480 MAD`,
          caption: 'Run with `java InvoiceReport.java`: two classes in one file, the one with `main` first.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Multi-file source programs',
          text: 'In Java 21 source launch is single-file: the launched file can\'t use classes from other `.java` files unless they are already compiled on the classpath. Java 22 (JEP 458) lets the launcher find and compile other source files of the program too. On a Unix system a source file can even start with a `#!/path/to/java --source 21` line and be run as a script (the file must then *not* end in `.java`).',
        },
      ],
    },
    {
      id: 'packages',
      title: 'Packages and directories',
      blocks: [
        {
          type: 'p',
          text: 'Real code is organised in **packages**: namespaces such as `com.taskflow.domain`. By convention a package name is your organisation\'s domain reversed, all lowercase. The first line of a file declares its package, and the directory structure mirrors the package name: `com.taskflow.domain.Task` lives in `com/taskflow/domain/Task.java`. Where TypeScript imports a *file path*, Java imports a *type by its fully qualified name*.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'Task.java',
          code: `package com.taskflow.domain;

public record Task(String title, boolean done) {
    public Task complete() {
        return new Task(title, true);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaskFlowApp.java',
          code: `package com.taskflow.app;

import com.taskflow.domain.Task;

public class TaskFlowApp {
    public static void main(String[] args) {
        var task = new Task("Write the spec", false).complete();
        System.out.println(task);
    }
}`,
          highlight: [1, 3],
          caption: '`import` is a naming shortcut, nothing is executed. Without it you would write `com.taskflow.domain.Task` in full. Types in `java.lang` (`String`, `System`, `Integer`) are imported automatically.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `$ tree src
src
└── com
    └── taskflow
        ├── app
        │   └── TaskFlowApp.java
        └── domain
            └── Task.java

4 directories, 2 files

$ javac -d out $(find src -name '*.java')   # -d: where to write the classes
$ java -cp out com.taskflow.app.TaskFlowApp  # fully qualified class name
Task[title=Write the spec, done=true]`,
          caption: '`javac -d out` recreates the package directories under `out/`: `out/com/taskflow/app/TaskFlowApp.class`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Maven and Gradle use the same layout with one more level: production code in `src/main/java`, tests in `src/test/java`, and resources (like `application.yml`) in `src/main/resources`. Once you use a build tool you stop calling `javac` by hand. See [Build tools](/java/build-tools-maven-gradle/).',
        },
      ],
    },
    {
      id: 'classpath',
      title: 'The classpath',
      blocks: [
        {
          type: 'p',
          text: 'When the JVM needs a class, say `com.taskflow.domain.Task`, it searches the **classpath**: a list of directories and JAR files, in order. In each directory it looks for `com/taskflow/domain/Task.class`; in each JAR (a zip of class files) it looks for the same path inside. The classpath is Java\'s `node_modules` resolution, except that it is an explicit, flat list given to the JVM, not a directory walk.',
        },
        {
          type: 'list',
          items: [
            '`-cp` (or `--class-path`) sets it: `java -cp out:lib/jackson-core.jar com.taskflow.app.TaskFlowApp`. The separator is `:` on macOS and Linux, `;` on Windows.',
            'Without `-cp`, the classpath is the `CLASSPATH` environment variable, or the current directory if that is unset. Don\'t rely on the variable; it causes surprises.',
            '`java -jar app.jar` ignores `-cp`: it runs the `Main-Class` named in the JAR\'s manifest, with the classpath the manifest declares.',
            'If two JARs contain the same class, the first one on the classpath wins. That is the root of many "it works locally but not in prod" dependency conflicts.',
          ],
        },
        {
          type: 'code',
          lang: 'bash',
          code: `$ java -cp out TaskFlowApp
Error: Could not find or load main class TaskFlowApp
Caused by: java.lang.ClassNotFoundException: TaskFlowApp

$ jar --create --file taskflow.jar --main-class com.taskflow.app.TaskFlowApp -C out .
$ java -jar taskflow.jar
Task[title=Write the spec, done=true]`,
          caption: 'The first command uses the simple name; the class is `com.taskflow.app.TaskFlowApp`. The second packages the classes into an executable JAR.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '"Could not find or load main class"',
          text: 'Almost always one of three things: you used the simple name instead of the fully qualified name, the classpath doesn\'t point at the *root* of the package directories (`out`, not `out/com/taskflow/app`), or you typed `Hello.class` instead of `Hello`. Check them in that order.',
        },
        {
          type: 'p',
          text: 'A Spring Boot application is packaged as one executable "fat" JAR that contains your classes and every dependency JAR; Boot\'s launcher builds the classpath from them, so `java -jar taskflow.jar` is all you run in production. The module system (`module-info.java`, the *module path*) is a stricter alternative to the classpath; most Spring applications still use the classpath.',
        },
      ],
    },
    {
      id: 'from-static-to-objects',
      title: 'Leaving static main quickly',
      blocks: [
        {
          type: 'p',
          text: 'Because `main` is static, it can only call static methods directly. Beginners respond by making everything static; that turns the program into global functions and makes it hard to test. The usual style is to build the objects you need in `main` and hand over to them at once. Spring Boot does exactly this: its `main` is one line that starts the application context.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'BookingApp.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class BookingApp {
    private final List<String> bookings = new ArrayList<>();

    void book(String guest) {
        bookings.add(guest);
        System.out.println("Booked " + guest + " (" + bookings.size() + " total)");
    }

    public static void main(String[] args) {
        var app = new BookingApp(); // create an object...
        app.book("Karim");          // ...and call instance methods on it
        app.book("Sara");
    }
}`,
          highlight: [13, 14],
          output: `Booked Karim (1 total)
Booked Sara (2 total)`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'fragment',
          file: 'Hello.java',
          code: `// Java 25 and later: a compact source file with an instance main method
void main() {
    String name = IO.readln("Your name: ");
    IO.println("Hello, " + name);
}`,
          caption: 'Not valid in Java 21. Java 25 (JEP 512) allows a file with no class declaration, a `main` that is neither `public`, `static` nor takes `args`, and the `java.lang.IO` console helper.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Java 25\'s simpler main',
          text: 'In Java 25 you can write `void main()` without `public static` or `String[] args`, even inside a normal class. It makes scripts and teaching nicer. Interviews and existing codebases still use the classic signature, and Java 21 requires it, so learn that one.',
        },
        {
          type: 'p',
          text: 'To try one-liners without any of this ceremony, use `jshell` (see [the JDK lesson](/java/jdk-jvm-jre/#jshell)). Inside jshell, `/open Hello.java` loads a file, and you can then call `Hello.main(new String[0])`.',
        },
      ],
    },
  ],
  takeaways: [
    'Execution starts at `public static void main(String[] args)`; `static` because no object exists yet, `args` without the program name.',
    'A public top-level class lives in a file of the same name; `javac` takes files, `java` takes class names.',
    '`java Hello.java` compiles in memory and runs a single source file: good for scripts and experiments.',
    'Packages map to directories; run a class by its fully qualified name with `-cp` pointing at the root of the package tree.',
    'The classpath is the ordered list of directories and JARs where the JVM looks for classes; build tools and Spring Boot manage it for you.',
  ],
  interview: [
    {
      q: 'Why is `main` static?',
      a: 'Because when the JVM starts there are no objects of your class yet, and calling an instance method would require creating one, with a constructor the JVM can\'t know how to call. A static method belongs to the class, so the launcher can load the class and call `main` directly. Java 25 relaxed this with instance main methods, where the launcher creates the object with a no-argument constructor, but the classic signature is still what you will see in production code.',
    },
    {
      q: 'What is the classpath, and how does it relate to packages?',
      a: 'The classpath is the ordered list of directories and JAR files the JVM searches when it needs a class. A class `com.taskflow.app.TaskFlowApp` is looked up as `com/taskflow/app/TaskFlowApp.class` relative to each entry, so the entry must be the root of the package tree. The first match wins, which is why duplicate classes from different JAR versions cause hard-to-debug conflicts.',
    },
    {
      q: 'You get "Could not find or load main class". How do you debug it?',
      a: 'First check that I used the fully qualified name, such as `com.taskflow.app.TaskFlowApp`, not the simple name or a file name with `.class`. Then check that the classpath points at the directory or JAR that contains the root of the package directories, and that the class was actually compiled there. With `java -jar`, I check the `Main-Class` entry in the manifest, because `-cp` is ignored in that mode.',
    },
    {
      q: 'Can a Java file contain more than one class?',
      a: 'Yes. It can contain several top-level classes, but at most one may be public, and that one gives the file its name. Each top-level class still compiles to its own `.class` file. In practice teams put one top-level type per file, and use nested classes when a helper belongs to one class.',
    },
  ],
  quiz: [
    {
      q: 'You have `src/com/taskflow/app/TaskFlowApp.java` (package `com.taskflow.app`) compiled into `out`. Which command runs it?',
      options: [
        '`java out/com/taskflow/app/TaskFlowApp.class`',
        '`java -cp out/com/taskflow/app TaskFlowApp`',
        '`java -cp out com.taskflow.app.TaskFlowApp`',
        '`java -cp out TaskFlowApp`',
      ],
      answer: 2,
      explain: 'The classpath must point at the root of the package tree (`out`) and the class must be named in full. Pointing `-cp` at the leaf directory finds the file but fails with `NoClassDefFoundError: TaskFlowApp (wrong name: com/taskflow/app/TaskFlowApp)`, because the class inside declares a package.',
    },
    {
      q: 'What does this print when run with `java Args.java` and no arguments?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'Args.java',
        code: `public class Args {
    public static void main(String[] args) {
        System.out.println(args == null ? "null" : "length " + args.length);
    }
}`,
        output: 'length 0',
      },
      options: ['`null`', '`length 0`', '`length 1`', 'It throws a `NullPointerException`'],
      answer: 1,
      explain: 'The launcher always passes an array, empty when there are no arguments. Unlike `process.argv`, it doesn\'t contain the program name, so it isn\'t `length 1`.',
    },
    {
      q: 'A file named `Main.java` contains `public class App { ... }`. What happens with `javac Main.java`?',
      options: [
        'It compiles to `Main.class`',
        'It compiles to `App.class`',
        'Compilation error: a public class must be declared in a file named `App.java`',
        'It compiles, but `java App` fails',
      ],
      answer: 2,
      explain: 'A public top-level class must be in a file with its name. Without `public` it would compile to `App.class`; and the source launcher (`java Main.java`) is lenient about this, but `javac` is not.',
    },
    {
      q: 'Why does `java -jar taskflow.jar` not pick up the extra JAR you passed with `-cp lib/extra.jar`?',
      options: [
        'Because `-cp` must come after the JAR name',
        'Because with `-jar` the classpath comes from the JAR manifest and `-cp` is ignored',
        'Because JAR files can\'t be on the classpath',
        'Because the classpath separator is wrong',
      ],
      answer: 1,
      explain: 'In `-jar` mode the JAR is the whole application: its manifest names the main class and the classpath. Option order isn\'t the problem; JARs are normal classpath entries otherwise.',
    },
  ],
  sources: [
    { title: 'The java command (JDK 21)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html' },
    { title: 'The javac command (JDK 21)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html' },
    { title: 'JEP 330: Launch Single-File Source-Code Programs', url: 'https://openjdk.org/jeps/330' },
    { title: 'JEP 512: Compact Source Files and Instance Main Methods (Java 25)', url: 'https://openjdk.org/jeps/512' },
    {
      title: 'Java Language Specification, Chapter 7: Packages and Modules (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-7.html',
    },
  ],
  related: ['java/jdk-jvm-jre', 'java/java-for-ts-devs', 'java/packages-and-access', 'java/build-tools-maven-gradle'],
  glossary: [
    {
      term: 'Classpath',
      definition: 'The ordered list of directories and JAR files where the JVM looks for classes, set with `-cp`.',
    },
    {
      term: 'Fully qualified name',
      definition: 'A type\'s name including its package, such as `com.taskflow.domain.Task`.',
    },
    {
      term: 'JAR',
      definition: 'A zip archive of class files and resources, optionally with a manifest naming the main class.',
    },
  ],
};

export default lesson;

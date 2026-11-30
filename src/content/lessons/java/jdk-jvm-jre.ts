import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'jdk-jvm-jre',
  title: 'The JDK, the JRE and the JVM',
  summary: 'What you actually install, how source becomes bytecode and then machine code, and how Java releases work: LTS versions, the six-month cadence and the distributions.',
  level: 'core',
  minutes: 10,
  objectives: [
    'Tell the **JDK**, the **JRE** and the **JVM** apart, and map them to `tsc`, Node and V8',
    'Explain what a `.class` file contains and why the same bytecode runs on any OS',
    'Describe how the **JIT** compiler turns hot bytecode into machine code, and what warm-up means',
    'Pick a Java version and a distribution for a real project, and check what is installed',
  ],
  sections: [
    {
      id: 'three-pieces',
      title: 'Three names, one stack',
      blocks: [
        {
          type: 'p',
          text: 'Java people use three acronyms that sound alike. They are nested, like Russian dolls:',
        },
        {
          type: 'table',
          head: ['Piece', 'What it is', 'Closest thing in the Node world'],
          rows: [
            ['**JVM** (Java Virtual Machine)', 'The program that loads bytecode, checks it, runs it, compiles hot code to machine code and collects garbage.', 'V8, the engine inside Node'],
            ['**JRE** (Java Runtime Environment)', 'A JVM plus the standard library (`java.base`, `java.net.http`, ...): enough to *run* Java programs.', 'Node itself: engine plus built-in modules'],
            ['**JDK** (Java Development Kit)', 'A JRE plus the tools to *build* programs: `javac`, `jar`, `javadoc`, `jshell`, `jlink`, `jcmd`, ...', 'Node plus `tsc`, the REPL and the dev tooling'],
          ],
          caption: 'JDK ⊃ JRE ⊃ JVM. As a developer you always install a JDK.',
        },
        {
          type: 'p',
          text: 'Since Java 11, Oracle no longer ships a separate JRE download. The modern way to get a small runtime for production is `jlink`, a JDK tool that builds a custom runtime containing only the modules your application uses. Some vendors (Eclipse Temurin, for example) still publish JRE builds, mostly for container base images. When an interviewer asks "JDK or JRE?", the answer is: develop with a JDK, and ship either a full JDK, a vendor JRE or a `jlink` image.',
        },
        {
          type: 'compare',
          title: 'From source to running code',
          left: {
            label: 'TypeScript on Node',
            lang: 'bash',
            code: `tsc src/greeter.ts --outDir dist   # TS -> JavaScript (types erased)
node dist/greeter.js               # V8 parses JS, JIT-compiles hot code`,
          },
          right: {
            label: 'Java on the JVM',
            lang: 'bash',
            code: `javac -d out Greeter.java   # Java -> bytecode in out/Greeter.class
java -cp out Greeter        # JVM loads bytecode, JIT-compiles hot code`,
          },
          note: 'Both have a compile step and a runtime with a JIT. The difference: `javac` produces **bytecode** for a virtual machine, not source code for another language, and the bytecode keeps the type information.',
        },
      ],
    },
    {
      id: 'bytecode',
      title: 'Bytecode and class files',
      blocks: [
        {
          type: 'p',
          text: '`javac` compiles each class into a `.class` file. A class file is a compact binary format defined by the JVM specification: a magic number (`0xCAFEBABE`), a version number, a **constant pool** (the names, strings and numbers the class uses), the fields, and the methods as **bytecode**, a set of about 200 simple stack-machine instructions. Bytecode is the same on Linux, macOS and Windows; only the JVM is platform-specific. That is the whole meaning of "write once, run anywhere".',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Greeter.java',
          code: `public class Greeter {
    static int add(int a, int b) {
        return a + b;
    }

    public static void main(String[] args) {
        System.out.println(add(2, 3));
    }
}`,
          output: '5',
        },
        {
          type: 'p',
          text: 'The JDK ships `javap`, a disassembler. It shows what `javac` produced. You will rarely read bytecode at work, but seeing it once removes the mystery:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `$ javac Greeter.java
$ javap -c Greeter
Compiled from "Greeter.java"
public class Greeter {
  public Greeter();
    Code:
       0: aload_0
       1: invokespecial #1                  // Method java/lang/Object."<init>":()V
       4: return

  static int add(int, int);
    Code:
       0: iload_0
       1: iload_1
       2: iadd
       3: ireturn

  public static void main(java.lang.String[]);
    Code:
       0: getstatic     #7                  // Field java/lang/System.out:Ljava/io/PrintStream;
       3: iconst_2
       4: iconst_3
       5: invokestatic  #13                 // Method add:(II)I
       8: invokevirtual #19                 // Method java/io/PrintStream.println:(I)V
      11: return
}`,
          caption: 'Real `javap` output (JDK 21). `add` pushes both int arguments (`iload_0`, `iload_1`), adds them (`iadd`, the *int* add) and returns the int on top of the stack. Note the default constructor `javac` added, the typed instructions and the full method signatures: bytecode is not "untyped JavaScript".',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'UnsupportedClassVersionError',
          text: 'Each Java version writes a higher class file version: 61 for Java 17, 65 for Java 21, 69 for Java 25. A JVM refuses class files newer than itself: compile on 21 and run on 17 and you get `UnsupportedClassVersionError: ... compiled by a more recent version of the Java Runtime (class file version 65.0), this version of the Java Runtime only recognizes class file versions up to 61.0`. To target an older runtime, compile with `javac --release 17` (or set the toolchain in Maven/Gradle). Older class files keep running on newer JVMs, as long as the JDK APIs they call haven\'t been removed (Java 11 removed `javax.xml.bind`, for example).',
        },
        {
          type: 'p',
          text: 'Before running a class, the JVM **loads** it (class loaders find the bytes on the classpath or module path), **links** it, which includes **verifying** it (the bytecode can\'t corrupt the stack or forge pointers), and **initialises** it by running its static initialiser. Initialisation is lazy: it happens the first time the class is actually used:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'LazyLoading.java',
          code: `public class LazyLoading {
    static class InvoiceTemplates {
        static {
            System.out.println("InvoiceTemplates initialised");
        }

        static String header() {
            return "INVOICE";
        }
    }

    public static void main(String[] args) {
        System.out.println("main started");
        System.out.println(InvoiceTemplates.header()); // first use: init runs now
        System.out.println(InvoiceTemplates.header()); // already initialised
    }
}`,
          highlight: [3, 4, 5],
          output: `main started
InvoiceTemplates initialised
INVOICE
INVOICE`,
          caption: 'The `static { }` block runs once, when the class is first used, not when the program starts.',
        },
        {
          type: 'p',
          text: 'Other languages compile to the same bytecode: Kotlin, Scala, Groovy and Clojure all run on the JVM and can call Java libraries directly.',
        },
      ],
    },
    {
      id: 'jit',
      title: 'Interpreter, JIT and warm-up',
      blocks: [
        {
          type: 'p',
          text: 'The JVM most people run is **HotSpot** (it is inside every OpenJDK build). It starts by **interpreting** bytecode, one instruction at a time, while counting how often each method and loop runs. Code that gets hot is handed to a **JIT** (just-in-time) compiler, which turns it into optimised machine code for the current CPU. HotSpot uses **tiered compilation**: a fast compiler (C1) compiles warm code quickly, then an optimising compiler (C2) recompiles the hottest code using the profile it collected.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Interpret** everything at first: fast start, slow execution.',
            '**C1** compiles methods that get called often, with light optimisations and profiling.',
            '**C2** recompiles the hottest methods aggressively: inlining, escape analysis, loop unrolling, using the types actually seen at run time.',
            'If an assumption breaks (a new subclass is loaded, say), the JVM **deoptimises** that code and falls back, then recompiles later.',
          ],
        },
        {
          type: 'p',
          text: 'This is why a Spring Boot service is slower for its first few thousand requests, then fast: it is **warming up**. It also explains why naive micro-benchmarks lie, and why OpenJDK maintains a dedicated benchmarking harness (JMH). V8 does the same thing for JavaScript, so the idea should feel familiar; the JVM simply has static types to work with, which gives the optimiser more to go on.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Ahead-of-time options',
          text: 'When start-up time matters (serverless, CLIs), there are alternatives. **GraalVM Native Image** compiles the whole application ahead of time to a native executable that starts in milliseconds, at the cost of a slower build and restrictions on reflection; Spring Boot supports it. Project Leyden adds an **AOT cache** to the standard JDK (JDK 24 and 25) that stores loaded classes and profiles from a training run, so the next start is faster.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Compiled or interpreted?',
          text: 'Both. Java source is compiled ahead of time to bytecode; bytecode is interpreted at first and JIT-compiled to machine code where it matters. The garbage collector, the JIT and the class loader are all part of the JVM, not of your program.',
        },
      ],
    },
    {
      id: 'releases',
      title: 'Versions, LTS and the six-month cadence',
      blocks: [
        {
          type: 'p',
          text: 'Since Java 10 (March 2018), a new **feature release** ships every six months, in March and September. Most of them are supported for six months only. Every two years, one release is designated **LTS** (long-term support): vendors publish security and bug-fix updates for it for years. Companies run LTS versions in production, so those are the ones you see in job offers.',
        },
        {
          type: 'table',
          head: ['Version', 'Released', 'Why you hear about it'],
          rows: [
            ['Java 8 (LTS)', 'March 2014', 'Lambdas and streams. Still running in many legacy systems.'],
            ['Java 11 (LTS)', 'September 2018', '`var` in lambdas, the `HttpClient`, single-file `java Foo.java`.'],
            ['Java 17 (LTS)', 'September 2021', 'Records, sealed classes, text blocks. Spring Boot 3 required at least 17.'],
            ['**Java 21 (LTS)**', 'September 2023', 'Virtual threads, pattern matching for `switch`, record patterns, sequenced collections. **This course targets it.**'],
            ['Java 25 (LTS)', 'September 2025', 'Compact source files and instance `main`, scoped values, AOT improvements.'],
            ['Java 26 / 27', 'March / September 2026', 'Non-LTS feature releases. 27 is the current one.'],
            ['Java 29 (LTS)', 'September 2027 (planned)', 'The next LTS.'],
          ],
          caption: 'Source: Oracle\'s Java SE support roadmap and the OpenJDK JDK project page.',
        },
        {
          type: 'p',
          text: 'New language features usually arrive first as **preview** features: complete and specified, but switched off unless you pass `--enable-preview` to `javac` and `java`, and allowed to change in the next release. Records, for example, were previewed in Java 14 and 15 and became final in 16. Don\'t use preview features in production code; do know they exist, because interview questions about "the newest Java" often mention them.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'What to say about versions in an interview',
          text: 'Something like: "We were on Java 21, the current LTS our Spring Boot version supports; I follow the six-month releases for what is coming, like the Java 25 features, but production stays on an LTS." It shows you understand the model, not just a number.',
        },
      ],
    },
    {
      id: 'distributions',
      title: 'Distributions, and what to install',
      blocks: [
        {
          type: 'p',
          text: '**OpenJDK** is the open-source project where Java is developed. Many vendors build and ship binaries from that same source code, with their own update schedule and support offer. For the same version they behave the same way: pick one and stay with it.',
        },
        {
          type: 'table',
          head: ['Distribution', 'Who', 'Notes'],
          rows: [
            ['**Eclipse Temurin**', 'Eclipse Adoptium', 'Free, TCK-tested, the common default. Official Docker images (`eclipse-temurin`).'],
            ['Amazon Corretto', 'Amazon', 'Free, used across AWS.'],
            ['Azul Zulu', 'Azul', 'Free builds; paid support available.'],
            ['Microsoft Build of OpenJDK', 'Microsoft', 'Used in Azure.'],
            ['Oracle JDK', 'Oracle', 'Oracle\'s own build; licence terms differ by version, check them before using it at work.'],
            ['GraalVM', 'Oracle', 'A JDK with the Graal compiler and Native Image.'],
          ],
        },
        {
          type: 'p',
          text: 'On a Mac, the simplest install is Homebrew; on any OS, **SDKMAN!** lets you install several JDKs side by side and switch between them, like `nvm` for Node. Most tools find the JDK through the `JAVA_HOME` environment variable, and Gradle and Maven can also download the exact JDK a project asks for (a *toolchain*).',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `# Homebrew (macOS)
brew install --cask temurin@21

# or SDKMAN! (macOS, Linux, WSL): list the builds, then install a 21.x "-tem" one
sdk list java
sdk install java 21.0.13.1+2-tem

# check what you are running
java -version
javac -version
echo $JAVA_HOME`,
        },
        {
          type: 'code',
          lang: 'text',
          code: `$ java -version
openjdk version "21.0.9" 2025-10-21
OpenJDK Runtime Environment (build 21.0.9+-14649483-b1163.86)
OpenJDK 64-Bit Server VM (build 21.0.9+-14649483-b1163.86, mixed mode)`,
          caption: 'Real output from one machine (the JetBrains Runtime 21.0.9 bundled with Android Studio): version 21, update 9, its release date, and the HotSpot "Server VM" in mixed (interpreter plus JIT) mode. Vendor builds such as Temurin also print their name and an `LTS` marker.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'java -version writes to stderr',
          text: '`java -version` prints to standard error, so `java -version | grep 21` finds nothing. Use `java --version` (two dashes), which prints to standard output, or `java -version 2>&1 | grep 21`. Also check that `java` and `javac` report the same version: a PATH with an old JRE in front of your JDK is a classic "works on my machine" cause.',
        },
      ],
    },
    {
      id: 'jshell',
      title: 'jshell, the REPL',
      blocks: [
        {
          type: 'p',
          text: 'Since Java 9 the JDK includes **jshell**, a REPL like `node` with no arguments. You type expressions and statements without a class or a `main` method, and it prints each result with its type. It is the fastest way to check how an API behaves, and handy during a live-coding interview to test a hunch.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `$ jshell
|  Welcome to JShell -- Version 21
|  For an introduction type: /help intro

jshell> var tasks = List.of("Write spec", "Review PR")
tasks ==> [Write spec, Review PR]

jshell> tasks.size()
$2 ==> 2

jshell> 7 / 2
$3 ==> 3

jshell> /exit
|  Goodbye`,
          caption: 'An example session (the banner shows the version of the JDK you run). `java.util` is imported by default in jshell, so `List.of` works without an import. `/vars`, `/methods` and `/imports` list what you have defined.',
        },
        {
          type: 'p',
          text: 'The next lesson writes a real program and shows the other ways to run code: `javac` plus `java`, and launching a source file directly. See [Your first program](/java/first-program/).',
        },
      ],
    },
  ],
  takeaways: [
    'The JVM runs bytecode; the JRE is a JVM plus the standard library; the JDK adds the compiler and tools. Developers install a JDK.',
    '`javac` compiles `.java` to `.class` files of platform-independent, typed bytecode; the JVM is the platform-specific part.',
    'HotSpot interprets first, then JIT-compiles hot code with C1 and C2: Java services warm up and get faster.',
    'A feature release ships every six months; an LTS every two years (17, 21, 25, next 29). Production runs on LTS.',
    'OpenJDK builds from different vendors (Temurin, Corretto, Zulu, ...) are interchangeable for the same version.',
    'A class compiled for a newer Java fails with `UnsupportedClassVersionError` on an older JVM; use `--release` to target older runtimes.',
  ],
  interview: [
    {
      q: 'What is the difference between the JDK, the JRE and the JVM?',
      a: 'The JVM is the virtual machine that loads, verifies and executes bytecode, with the JIT compilers and the garbage collector. The JRE is the JVM plus the standard class library, everything needed to run an application. The JDK is the JRE plus development tools such as `javac`, `jar`, `jshell` and `jlink`. Since Java 11 Oracle doesn\'t ship a separate JRE; you build a trimmed runtime with `jlink` or use a vendor\'s JRE image.',
    },
    {
      q: 'Is Java compiled or interpreted?',
      a: 'Both, in two stages. `javac` compiles source code ahead of time to bytecode in `.class` files. At run time the JVM interprets that bytecode at first, profiles it, and JIT-compiles the hot methods to native machine code, with tiered compilation (C1 then C2). That is why Java applications have a warm-up period, and why long-running services end up close to native speed.',
    },
    {
      q: 'Why does "write once, run anywhere" work?',
      a: 'Because `javac` doesn\'t target a CPU or an operating system: it targets the JVM\'s instruction set, which is defined by the JVM specification. Each platform has its own JVM that understands the same class file format, so the same `.jar` runs on Linux, macOS or Windows. Native code called through JNI or the foreign function API is the exception.',
    },
    {
      q: 'You deploy a JAR and get `UnsupportedClassVersionError`. What happened and how do you fix it?',
      a: 'The classes were compiled for a newer Java version than the JVM running them, for example built with JDK 21 (class file version 65) and run on Java 17 (which only knows up to 61). Either upgrade the runtime, which is usually right, or compile for the older target with `javac --release 17` or the build tool\'s toolchain setting. The fix is to align the build JDK and the runtime image, typically by pinning both in the build and the Dockerfile.',
    },
    {
      q: 'What is an LTS release, and which Java version would you choose for a new project today?',
      a: 'Feature releases ship every six months, but only one every two years gets long-term support with years of updates. For a new Spring Boot 4 service I would choose the newest LTS my frameworks and platform support: Java 21 is the safe baseline, and Java 25 is the newest LTS if the team and the base images are ready. I would avoid non-LTS releases in production because their updates stop after six months.',
    },
  ],
  quiz: [
    {
      q: 'Which of these is part of the JDK but **not** of a runtime image built for production?',
      options: ['The garbage collector', '`javac`', 'The JIT compiler', '`java.lang.String`'],
      answer: 1,
      explain: 'The compiler is a development tool. The garbage collector and the JIT are part of the JVM, and `String` is in the standard library, so a runtime needs all three.',
    },
    {
      q: 'What does `javac Greeter.java` produce?',
      options: [
        'Native machine code for the current CPU',
        'JavaScript-like source code',
        'A `Greeter.class` file containing platform-independent bytecode',
        'Nothing until the program runs',
      ],
      answer: 2,
      explain: 'Machine code is produced later, at run time, by the JIT, and only for hot code. `javac` writes bytecode, which is why the same class file runs on every OS.',
    },
    {
      q: 'A service is slow for its first minute after each deployment, then fast. The most likely reason?',
      options: [
        'The garbage collector is disabled at start-up',
        'The JVM is interpreting and JIT-compiling code that is not hot yet',
        'Bytecode is recompiled from source on every start',
        'LTS releases are slower than feature releases',
      ],
      answer: 1,
      explain: 'This is JIT warm-up: code is interpreted, profiled, then compiled by C1 and C2. Source is never recompiled at run time; `javac` did that once at build time.',
    },
    {
      q: 'Which of these Java versions is an LTS release?',
      options: ['Java 22', 'Java 23', 'Java 25', 'Java 27'],
      answer: 2,
      explain: 'Since Java 17, an LTS comes every two years: 17, 21, 25, and the planned 29. Java 27 is the current feature release, but it is not LTS.',
    },
  ],
  sources: [
    { title: 'Oracle Java SE Support Roadmap', url: 'https://www.oracle.com/java/technologies/java-se-support-roadmap.html' },
    { title: 'OpenJDK: JDK project and release dates', url: 'https://openjdk.org/projects/jdk/' },
    {
      title: 'Java Virtual Machine Specification, Chapter 4: The class File Format (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html',
    },
    {
      title: 'Java Virtual Machine Technology Overview (JDK 21)',
      url: 'https://docs.oracle.com/en/java/javase/21/vm/java-virtual-machine-technology-overview.html',
    },
    { title: 'Eclipse Temurin (Adoptium)', url: 'https://adoptium.net/temurin/' },
  ],
  related: ['java/first-program', 'java/java-for-ts-devs', 'java/memory-and-gc', 'java/build-tools-maven-gradle'],
  glossary: [
    {
      term: 'JVM',
      definition: 'The Java Virtual Machine: loads, verifies and runs bytecode, JIT-compiles hot code and manages memory with a garbage collector.',
    },
    {
      term: 'Bytecode',
      definition: 'The platform-independent instruction set stored in `.class` files, which `javac` produces and the JVM executes.',
    },
    {
      term: 'JIT compiler',
      definition: 'The part of the JVM that compiles frequently executed bytecode to optimised native machine code while the program runs.',
    },
    {
      term: 'LTS release',
      definition: 'A Java version that vendors support with updates for years (17, 21, 25, ...), released every two years.',
    },
  ],
};

export default lesson;

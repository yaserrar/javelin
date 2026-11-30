import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'build-tools-maven-gradle',
  title: 'Build tools: Maven and Gradle',
  summary: 'What Maven and Gradle do that npm doesn\'t, how to read a `pom.xml` and a `build.gradle.kts`, dependency scopes, wrappers, the Spring Boot BOM, and the everyday commands.',
  level: 'core',
  minutes: 13,
  objectives: [
    'Explain what a Java build tool does compared with npm and `package.json` scripts',
    'Read a Maven `pom.xml`: coordinates, dependencies, scopes, plugins and the lifecycle',
    'Read a Gradle build in the Groovy and Kotlin DSLs, and map its configurations to Maven scopes',
    'Use the wrappers (`mvnw`, `gradlew`) and the Spring Boot BOM to keep builds reproducible',
    'Run tests, run the app and build an executable jar with either tool',
  ],
  prerequisites: ['java/first-program', 'java/packages-and-access'],
  sections: [
    {
      id: 'what-a-build-tool-does',
      title: 'What a build tool does',
      blocks: [
        {
          type: 'p',
          text: 'In a Node project, npm installs packages and `package.json` scripts call other tools: `tsc`, `jest`, `nest build`. A Java build tool does all of it as one program with a model of your project: it downloads dependencies from **Maven Central**, compiles `src/main/java` with `javac`, runs the tests, and packages a **jar** (a zip of compiled classes and resources). Two tools dominate: **Maven** (XML, convention over configuration, since 2004) and **Gradle** (a build script in Groovy or Kotlin, faster incremental builds, since 2008). Spring Initializr generates either.',
        },
        {
          type: 'table',
          head: ['Concern', 'npm', 'Maven', 'Gradle'],
          rows: [
            ['Build file', '`package.json`', '`pom.xml`', '`build.gradle` or `build.gradle.kts`'],
            ['Package registry', 'npmjs.com', 'Maven Central', 'Maven Central (same artifacts)'],
            ['Local cache', '`node_modules/` per project', '`~/.m2/repository`, shared', '`~/.gradle/caches`, shared'],
            ['Lock file', '`package-lock.json`', 'none: versions are exact in the POM', 'optional dependency locking'],
            ['Version conflicts', 'nested copies', 'nearest declaration wins', 'highest version wins'],
            ['Custom steps', 'scripts', 'plugins bound to lifecycle phases', 'tasks'],
            ['Output', '`dist/`', '`target/`', '`build/`'],
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'One version of each library',
          text: 'Node can install two versions of the same package side by side. The Java classpath can\'t: there is exactly one `com.fasterxml.jackson...` class of each name at runtime. The build tool must pick **one** version for every library in the whole dependency tree. That is why version alignment (the BOM, later in this lesson) matters so much in Java.',
        },
      ],
    },
    {
      id: 'coordinates-and-layout',
      title: 'Coordinates and the standard layout',
      blocks: [
        {
          type: 'p',
          text: 'Every artifact on Maven Central has three **coordinates**, often written `groupId:artifactId:version`: for example `org.postgresql:postgresql:42.7.14`. The `groupId` is a reversed domain (like an npm scope), the `artifactId` is the name, and a version ending in `-SNAPSHOT` means "work in progress, may change". Your own project has coordinates too.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `taskflow/
├── pom.xml                      (or build.gradle.kts + settings.gradle.kts)
├── mvnw, mvnw.cmd, .mvn/        (or gradlew, gradlew.bat, gradle/wrapper/)
└── src/
    ├── main/
    │   ├── java/com/example/taskflow/TaskflowApplication.java
    │   └── resources/application.properties
    └── test/
        └── java/com/example/taskflow/TaskflowApplicationTests.java`,
          caption: 'Both tools use the same layout, so you can move between them. Test code is compiled separately and never ships in the jar.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApplication.java',
          code: `package com.example.taskflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class TaskflowApplication {
    public static void main(String[] args) {
        SpringApplication.run(TaskflowApplication.class, args);
    }
}`,
          caption: 'The `main` class the Spring Boot plugin records in the jar\'s manifest.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApplicationTests.java',
          code: `package com.example.taskflow;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class TaskflowApplicationTests {

    @Test
    void contextLoads() {
        // fails if the application context can't start
    }
}`,
          caption: 'Lives in `src/test/java`, in the same package, and runs during `./mvnw test` or `./gradlew test`.',
        },
      ],
    },
    {
      id: 'maven',
      title: 'Maven and the pom.xml',
      blocks: [
        {
          type: 'p',
          text: 'A **POM** (Project Object Model) declares *what* the project is, not *how* to build it; the how comes from conventions and plugins. A Spring Boot project usually inherits from `spring-boot-starter-parent`, which brings dependency versions and plugin settings.',
        },
        {
          type: 'code',
          lang: 'xml',
          file: 'pom.xml',
          code: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.2.0</version>
    <relativePath/>
  </parent>

  <groupId>com.example</groupId>
  <artifactId>taskflow</artifactId>
  <version>0.0.1-SNAPSHOT</version>

  <properties>
    <java.version>21</java.version>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-data-jpa</artifactId>
    </dependency>
    <dependency>
      <groupId>org.postgresql</groupId>
      <artifactId>postgresql</artifactId>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
    </plugins>
  </build>
</project>`,
          highlight: [8, 9, 10, 25, 34, 39, 47],
          caption: 'No versions on the dependencies: the parent manages them. Boot 4 starters are modular: `-webmvc`, not the old `-web`.',
        },
        {
          type: 'table',
          head: ['Scope', 'Compile', 'Tests', 'In the jar', 'npm equivalent', 'Example'],
          rows: [
            ['`compile` (default)', 'yes', 'yes', 'yes', '`dependencies`', 'Spring starters'],
            ['`runtime`', 'no', 'yes', 'yes', '(none)', 'JDBC driver: code uses the JDBC API, not the driver'],
            ['`provided`', 'yes', 'yes', 'no', '`peerDependencies`, roughly', 'Servlet API in a WAR deployed to an external Tomcat'],
            ['`test`', 'tests only', 'yes', 'no', '`devDependencies` for tests', 'JUnit, Mockito, AssertJ'],
            ['`import`', '-', '-', '-', '(none)', 'A BOM inside `<dependencyManagement>`'],
          ],
        },
        {
          type: 'p',
          text: 'Maven builds through a **lifecycle**: an ordered list of **phases**. Running a phase runs every phase before it. The main ones of the default lifecycle are `validate`, `compile`, `test`, `package`, `verify`, `install` and `deploy`; `clean` is a separate lifecycle. **Plugins** do the real work by binding **goals** to phases: the compiler plugin to `compile`, Surefire (unit tests) to `test`, the Spring Boot plugin\'s `repackage` goal to `package`.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./mvnw clean verify      # delete target/, then compile, test, package, run integration checks
./mvnw package -DskipTests   # build the jar without running tests (don't make it a habit)
./mvnw install           # also copy the jar to ~/.m2 for other local projects`,
        },
      ],
    },
    {
      id: 'gradle',
      title: 'Gradle: Groovy and Kotlin DSL',
      blocks: [
        {
          type: 'p',
          text: 'A Gradle build is a script that configures **tasks** (`compileJava`, `test`, `bootJar`, ...) connected in a graph. Gradle only reruns tasks whose inputs changed, and can cache their outputs, which makes it faster than Maven on large projects. The script is written in a **Groovy DSL** (`build.gradle`) or a **Kotlin DSL** (`build.gradle.kts`); Kotlin is the default for new builds since Gradle 8.2 and gives type checking and IDE completion.',
        },
        {
          type: 'compare',
          title: 'The same build in both DSLs',
          left: {
            label: 'Groovy (build.gradle)',
            lang: 'gradle',
            code: `plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.0'
    id 'io.spring.dependency-management' version '1.1.7'
}

group = 'com.example'
version = '0.0.1-SNAPSHOT'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
    runtimeOnly 'org.postgresql:postgresql'
    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
    useJUnitPlatform()
}`,
          },
          right: {
            label: 'Kotlin (build.gradle.kts)',
            lang: 'kotlin',
            code: `plugins {
    java
    id("org.springframework.boot") version "4.2.0"
    id("io.spring.dependency-management") version "1.1.7"
}

group = "com.example"
version = "0.0.1-SNAPSHOT"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    runtimeOnly("org.postgresql:postgresql")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.withType<Test> {
    useJUnitPlatform()
}`,
          },
          note: 'Same content: Kotlin needs parentheses and double quotes. The **toolchain** tells Gradle which JDK to compile with, independent of the JDK that runs Gradle.',
        },
        {
          type: 'table',
          head: ['Gradle configuration', 'Maven scope', 'Meaning'],
          rows: [
            ['`implementation`', '`compile`', 'Needed to compile and run, not exposed to consumers of a library'],
            ['`api` (with `java-library`)', '`compile`', 'Also part of your library\'s public API'],
            ['`runtimeOnly`', '`runtime`', 'Only on the runtime classpath'],
            ['`compileOnly`', '`provided`', 'Only to compile (annotations, Lombok)'],
            ['`testImplementation`', '`test`', 'Compile and run tests'],
            ['`annotationProcessor`', 'compiler plugin config', 'Runs during compilation (MapStruct, Lombok)'],
          ],
        },
      ],
    },
    {
      id: 'wrappers-and-bom',
      title: 'Wrappers and the Spring Boot BOM',
      blocks: [
        {
          type: 'p',
          text: 'The **wrapper** is a small script committed to the repository (`mvnw` or `gradlew`, plus a `.cmd`/`.bat` for Windows and a properties file with the tool version). It downloads that exact version of Maven or Gradle on first use. Everyone, including CI, builds with the same tool version and nobody needs it installed. Always run `./mvnw` or `./gradlew`, never a global `mvn` or `gradle`. It is the build-tool equivalent of pinning the Node version with `.nvmrc` and `packageManager`.',
        },
        {
          type: 'p',
          text: 'A **BOM** (bill of materials) is a POM that lists tested-together versions of many libraries, without adding any of them. Spring Boot publishes `spring-boot-dependencies`, which pins Spring, Hibernate, Jackson, JUnit, Mockito, the PostgreSQL driver and hundreds more. That is why the builds above write `org.postgresql:postgresql` without a version: the BOM provides it. With Maven the parent imports it; with Gradle the `io.spring.dependency-management` plugin does, or you use Gradle\'s native `platform()`.',
        },
        {
          type: 'code',
          lang: 'xml',
          file: 'pom.xml (without the Boot parent)',
          code: `<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-dependencies</artifactId>
      <version>4.2.0</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>`,
          caption: 'Use this when your company already has its own parent POM. Versions then come from the BOM, but you lose the parent\'s plugin defaults.',
        },
        {
          type: 'p',
          text: 'To override one managed version when you inherit from the Boot parent, set the property the BOM defines for it, for example `<flyway.version>` in `<properties>`; in Gradle with the dependency-management plugin, `extra["flyway.version"] = "..."` (Kotlin) or `ext[\'flyway.version\'] = \'...\'` (Groovy). The property names are listed in the Spring Boot reference. With an imported BOM, properties don\'t work: declare the version on the dependency itself.',
        },
        {
          type: 'code',
          lang: 'kotlin',
          file: 'build.gradle.kts (native BOM support)',
          code: `dependencies {
    implementation(platform(org.springframework.boot.gradle.plugin.SpringBootPlugin.BOM_COORDINATES))
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
}`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t fight the BOM',
          text: 'Pinning your own version of Jackson or Hibernate "because it\'s newer" mixes versions that were never tested together and causes `NoSuchMethodError` at runtime, not at compile time. Upgrade Spring Boot instead, and override a single version only to get a security fix.',
        },
      ],
    },
    {
      id: 'everyday-commands',
      title: 'Everyday commands',
      blocks: [
        {
          type: 'table',
          head: ['Task', 'npm', 'Maven', 'Gradle'],
          rows: [
            ['Install dependencies', '`npm ci`', 'automatic on build', 'automatic on build'],
            ['Run the app', '`npm run start:dev`', '`./mvnw spring-boot:run`', '`./gradlew bootRun`'],
            ['Run all tests', '`npm test`', '`./mvnw test`', '`./gradlew test`'],
            ['Run one test class', '`npx jest task.service`', '`./mvnw test -Dtest=TaskServiceTest`', '`./gradlew test --tests TaskServiceTest`'],
            ['Full CI build', '`npm ci && npm run build && npm test`', '`./mvnw verify`', '`./gradlew build`'],
            ['Dependency tree', '`npm ls`', '`./mvnw dependency:tree`', '`./gradlew dependencies`'],
            ['Clean', '`rm -rf dist`', '`./mvnw clean`', '`./gradlew clean`'],
          ],
        },
        {
          type: 'p',
          text: 'Packaging gives you an **executable fat jar**: your classes plus every runtime dependency, with a launcher that starts the embedded Tomcat. One file, run with `java -jar`, no `node_modules` to copy. `./gradlew build` also runs the `jar` task, which writes a `-plain.jar` with only your classes; deploy the other one (`./gradlew bootJar` builds only the executable jar).',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./mvnw package
java -jar target/taskflow-0.0.1-SNAPSHOT.jar

./gradlew bootJar
java -jar build/libs/taskflow-0.0.1-SNAPSHOT.jar`,
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Maven or Gradle?',
          text: 'Both are fine for Spring Boot; teams usually pick whichever they already use. Maven is more common in enterprise and banking codebases and is easier to read; Gradle is faster and more flexible, and is standard on Android. Learn to read both. Containers are covered in [Packaging and Docker](/spring/docker-packaging/).',
        },
      ],
    },
  ],
  takeaways: [
    'Maven and Gradle download dependencies, compile, test and package; they replace npm plus your `package.json` scripts.',
    'Artifacts are identified by `groupId:artifactId:version`; both tools share the `src/main/java` / `src/test/java` layout.',
    'Maven scopes (`compile`, `runtime`, `provided`, `test`) map to Gradle configurations (`implementation`, `runtimeOnly`, `compileOnly`, `testImplementation`).',
    'Running a Maven phase runs all earlier phases; `./mvnw verify` and `./gradlew build` are the usual CI commands.',
    'Commit and always use the wrapper; let the Spring Boot BOM choose library versions.',
    '`package` / `bootJar` produce one executable jar you run with `java -jar`.',
  ],
  interview: [
    {
      q: 'What is the difference between Maven and Gradle?',
      a: 'Both resolve dependencies from Maven Central and use the same project layout. Maven is declarative XML with a fixed lifecycle of phases that plugins hook into, which makes builds predictable and easy to read. Gradle uses a Groovy or Kotlin script that configures a task graph, with incremental builds and a build cache, so it is faster and more flexible, at the cost of builds that can become clever code. They also resolve version conflicts differently: Maven takes the nearest declaration, Gradle the highest version.',
    },
    {
      q: 'Explain Maven dependency scopes.',
      a: '`compile` is the default: available everywhere and packaged. `runtime` is not needed to compile but is packaged, like a JDBC driver. `provided` is needed to compile but supplied by the environment, so it isn\'t packaged, like the Servlet API on an external server. `test` is only for compiling and running tests, like JUnit and Mockito. `import` is special: it pulls a BOM\'s version management into `dependencyManagement`.',
    },
    {
      q: 'What is a BOM and why does Spring Boot use one?',
      a: 'A bill of materials is a POM that only declares versions of a set of libraries that are known to work together. Spring Boot\'s `spring-boot-dependencies` manages hundreds of libraries, so I declare dependencies without versions and get a consistent set. Because a JVM classpath can hold only one version of each class, mismatched versions cause runtime errors like `NoSuchMethodError`; the BOM prevents that. I upgrade by changing the Boot version and override a single library version only when needed, for example for a security patch.',
    },
    {
      q: 'Why commit `mvnw` or `gradlew`?',
      a: 'The wrapper pins the build tool version in the repository and downloads it on demand, so every developer and the CI server build with exactly the same Maven or Gradle version, without installing anything. It removes "works on my machine" problems caused by tool versions and makes upgrades a reviewed change to one properties file.',
    },
  ],
  quiz: [
    {
      q: 'You run `./mvnw package`. Which phases run?',
      options: [
        'Only `package`',
        '`validate`, `compile`, `test` and `package`, in that order',
        '`clean` and `package`',
        'Every phase up to `deploy`',
      ],
      answer: 1,
      explain: 'Invoking a phase runs every earlier phase of the default lifecycle first. So `package` compiles and **runs the tests** before building the jar. `clean` belongs to a separate lifecycle and only runs if you ask for it.',
    },
    {
      q: 'Which scope fits the PostgreSQL JDBC driver in a Spring Boot app?',
      options: ['`compile`', '`provided`', '`runtime`', '`test`'],
      answer: 2,
      explain: 'Your code compiles against the JDBC API (and Spring Data), not the driver classes, but the driver must be in the jar at runtime. `provided` would leave it out of the jar, and the app would fail to connect.',
    },
    {
      q: 'Why can a Spring Boot build declare `org.postgresql:postgresql` without a version?',
      options: [
        'Maven always takes the latest version',
        'The Spring Boot BOM (`spring-boot-dependencies`) manages its version',
        'The version is read from `application.properties`',
        'It is a mistake; the build will fail',
      ],
      answer: 1,
      explain: 'The parent POM (or the dependency-management plugin in Gradle) imports the Boot BOM, which pins a tested version. Maven never picks "the latest" for you.',
    },
    {
      q: 'What is the Gradle equivalent of Maven\'s `test` scope?',
      options: ['`implementation`', '`compileOnly`', '`testImplementation`', '`runtimeOnly`'],
      answer: 2,
      explain: '`testImplementation` puts a dependency on the test compile and runtime classpaths only. `compileOnly` is the analogue of `provided`.',
    },
  ],
  sources: [
    {
      title: 'Maven: Introduction to the Build Lifecycle',
      url: 'https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html',
    },
    {
      title: 'Maven: Introduction to the Dependency Mechanism',
      url: 'https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html',
    },
    { title: 'Gradle User Manual: The Gradle Wrapper', url: 'https://docs.gradle.org/current/userguide/gradle_wrapper.html' },
    {
      title: 'Spring Boot Gradle Plugin: Managing Dependencies',
      url: 'https://docs.spring.io/spring-boot/gradle-plugin/managing-dependencies.html',
    },
    { title: 'Spring Boot Maven Plugin: Using the Plugin', url: 'https://docs.spring.io/spring-boot/maven-plugin/using.html' },
  ],
  related: ['java/testing-junit', 'spring/auto-configuration-and-starters', 'spring/project-structure', 'spring/docker-packaging'],
  glossary: [
    {
      term: 'Maven coordinates',
      definition: 'The `groupId:artifactId:version` triple that identifies an artifact in a Maven repository.',
    },
    {
      term: 'BOM',
      definition: 'A bill of materials: a POM that manages the versions of many libraries so they can be declared without versions.',
    },
    {
      term: 'Build wrapper',
      definition: 'A committed script (`mvnw`, `gradlew`) that downloads and runs a pinned version of the build tool.',
    },
  ],
};

export default lesson;

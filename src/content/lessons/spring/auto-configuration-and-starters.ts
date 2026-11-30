import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'auto-configuration-and-starters',
  title: 'Auto-configuration and starters',
  summary: 'What @SpringBootApplication really is, how Boot 4\'s modular starters bring auto-configuration onto the classpath, how @Conditional annotations decide which beans exist, how to override them, read the condition report, and write your own.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Expand `@SpringBootApplication` into its three annotations and describe what `SpringApplication.run` does',
    'Explain what a starter is, and the Boot 4 module and starter naming',
    'Read an auto-configuration class: `@AutoConfiguration`, `@ConditionalOnClass`, `@ConditionalOnMissingBean`, `@ConditionalOnBooleanProperty`',
    'Override or exclude auto-configuration, and find out why a bean exists with the condition evaluation report',
    'Write a small auto-configuration for a shared library and register it in `AutoConfiguration.imports`',
  ],
  prerequisites: ['spring/beans-and-scopes', 'spring/configuration-and-profiles'],
  sections: [
    {
      id: 'spring-boot-application',
      title: 'What @SpringBootApplication is',
      blocks: [
        {
          type: 'p',
          text: 'Boot\'s promise is "add a dependency and it works": put the web starter on the classpath and you get Tomcat, Spring MVC and Jackson, configured. There is no magic, only three annotations and a lot of conditional configuration classes. `@SpringBootApplication` is a shortcut for:',
        },
        {
          type: 'list',
          items: [
            '`@SpringBootConfiguration`: this class is a `@Configuration` (you can declare `@Bean` methods in it), and tests use it to find the application.',
            '`@ComponentScan`: scan this class\'s package and its sub-packages for components.',
            '`@EnableAutoConfiguration`: import the auto-configuration classes found on the classpath, each guarded by conditions.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ExplicitApplication.java',
          code: `package com.taskflow.explicit;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.context.annotation.ComponentScan;

// Same as @SpringBootApplication
@SpringBootConfiguration
@EnableAutoConfiguration
@ComponentScan
public class ExplicitApplication {
    public static void main(String[] args) {
        SpringApplication.run(ExplicitApplication.class, args);
    }
}`,
        },
        {
          type: 'p',
          text: '`SpringApplication.run` then prepares the `Environment` (all property sources, active profiles), creates the right `ApplicationContext` for the classpath (a servlet web context when Spring MVC is present), registers your scanned beans and `@Bean` methods, evaluates the auto-configurations, refreshes the context (creating every singleton), starts the embedded Tomcat, and finally calls `CommandLineRunner` and `ApplicationRunner` beans. Your beans are processed first; auto-configuration comes after, which is what lets it back off when you have defined something yourself.',
        },
      ],
    },
    {
      id: 'starters',
      title: 'Starters, and Boot 4\'s modules',
      blocks: [
        {
          type: 'p',
          text: 'A **starter** is a dependency with no code of its own: a curated list of libraries for one technology, plus the Spring Boot module that auto-configures them. You declare the starter; Boot\'s BOM (bill of materials) picks versions that work together, so you write no version numbers.',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `plugins {
    id 'java'
    id 'org.springframework.boot' version '4.2.0'
    id 'io.spring.dependency-management' version '1.1.7'
}

dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    implementation 'org.springframework.boot:spring-boot-starter-validation'
    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
    implementation 'org.springframework.boot:spring-boot-starter-flyway'
    implementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server'
    implementation 'org.springframework.boot:spring-boot-starter-actuator'
    runtimeOnly 'org.postgresql:postgresql'
    implementation 'org.flywaydb:flyway-database-postgresql'

    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
    testImplementation 'org.springframework.boot:spring-boot-starter-data-jpa-test'
    testImplementation 'org.springframework.boot:spring-boot-starter-security-test'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}`,
          caption: 'The TaskFlow dependencies. No versions: the Boot plugin and BOM manage them.',
        },
        {
          type: 'p',
          text: 'Spring Boot 4 split the old, large `spring-boot-autoconfigure` jar into **focused modules**, one per technology, with a consistent naming scheme:',
        },
        {
          type: 'table',
          head: ['Thing', 'Name pattern', 'Example'],
          rows: [
            ['Module (code + auto-configuration)', '`spring-boot-<technology>`, root package `org.springframework.boot.<technology>`', '`spring-boot-jdbc`, `org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration`'],
            ['Starter', '`spring-boot-starter-<technology>`', '`spring-boot-starter-webmvc` (was `-web`)'],
            ['Test module and starter', '`spring-boot-<technology>-test`, `spring-boot-starter-<technology>-test`', '`spring-boot-starter-webmvc-test` brings `@WebMvcTest`'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Upgrading from Boot 3: "it used to just work"',
          text: 'Technologies that were auto-configured as soon as their library was present now need their starter. Flyway is the common surprise: `flyway-core` alone does nothing in Boot 4, you need `spring-boot-starter-flyway`. Each test starter brings `spring-boot-starter-test`, and `@WebMvcTest` lives in the `webmvc-test` module. For a quick migration, `spring-boot-starter-classic` (and `-test-classic`) restore the old "everything available" classpath; the migration guide recommends moving off them afterwards.',
        },
      ],
    },
    {
      id: 'conditions',
      title: 'Auto-configuration classes and @Conditional',
      blocks: [
        {
          type: 'p',
          text: '`@EnableAutoConfiguration` reads, from every jar on the classpath, a file called `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`: one class name per line. For example, the `spring-boot-jdbc` 4.2.0 jar lists:',
        },
        {
          type: 'code',
          lang: 'text',
          file: 'AutoConfiguration.imports',
          code: `org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration
org.springframework.boot.jdbc.autoconfigure.DataSourceInitializationAutoConfiguration
org.springframework.boot.jdbc.autoconfigure.DataSourceTransactionManagerAutoConfiguration
org.springframework.boot.jdbc.autoconfigure.JdbcClientAutoConfiguration
org.springframework.boot.jdbc.autoconfigure.JdbcTemplateAutoConfiguration
...`,
        },
        {
          type: 'p',
          text: 'Each listed class is an ordinary configuration class annotated `@AutoConfiguration`, with `@Bean` methods. What makes it "auto" is that the class and each method carry **conditions**, checked before anything is registered:',
        },
        {
          type: 'table',
          head: ['Condition', 'Registers the configuration or bean only if...'],
          rows: [
            ['`@ConditionalOnClass(X.class)`', 'class `X` is on the classpath (the library is present)'],
            ['`@ConditionalOnMissingClass("...")`', 'a class is absent'],
            ['`@ConditionalOnBean(X.class)`', 'a bean of type `X` already exists'],
            ['`@ConditionalOnMissingBean`', 'no bean of the method\'s return type exists yet: **this is how your beans win**'],
            ['`@ConditionalOnProperty(name = "...", havingValue = "...")`', 'a property has a given value'],
            ['`@ConditionalOnBooleanProperty("...")`', 'a boolean property is `true` (or missing, with `matchIfMissing = true`)'],
            ['`@ConditionalOnWebApplication`', 'the app is a (servlet or reactive) web application'],
            ['`@ConditionalOnResource("classpath:...")`', 'a resource exists'],
          ],
        },
        {
          type: 'p',
          text: 'Read together, the Jackson auto-configuration says: if `tools.jackson.databind.json.JsonMapper` is on the classpath, and if you have not defined a `JsonMapper` bean, create one configured from the `spring.jackson.*` properties. Class conditions are checked cheaply from bytecode, so a missing library never causes a `ClassNotFoundException`.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Boot configures what you didn\'t',
          text: 'Auto-configuration is a set of defaults that step aside. The ordering (your beans first, auto-configuration after) plus `@ConditionalOnMissingBean` means you never fight Boot: you declare what you want, and the default for that one thing disappears.',
        },
      ],
    },
    {
      id: 'overriding',
      title: 'Overriding auto-configuration',
      blocks: [
        {
          type: 'p',
          text: 'There are four levers, from lightest to heaviest. Use the lightest one that does the job:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Properties.** Most auto-configured beans read a prefix: `spring.jackson.*`, `spring.datasource.*`, `server.*`. Check the "Common Application Properties" appendix first.',
            '**Customizers.** Many auto-configurations apply every bean of a `...Customizer` type to the object they build, so you can adjust one setting and keep all of Boot\'s others.',
            '**Your own bean.** Declare a bean of the same type; `@ConditionalOnMissingBean` makes Boot\'s version back off. You now own all of its configuration.',
            '**Exclusion.** Turn an auto-configuration off completely with `@SpringBootApplication(exclude = ...)` or `spring.autoconfigure.exclude`.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'JsonConfig.java',
          code: `package com.taskflow.config;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.DeserializationFeature;

@Configuration(proxyBeanMethods = false)
public class JsonConfig {

    // Lever 2: keep Boot's JsonMapper, change one setting.
    @Bean
    JsonMapperBuilderCustomizer rejectUnknownFields() {
        return builder -> builder.enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }
}`,
          caption: 'The NestJS `forbidNonWhitelisted` behaviour: a request body with an unknown field now fails with 400.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'OwnMapperConfig.java',
          code: `package com.taskflow.config.own;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
public class OwnMapperConfig {

    // Lever 3: Boot's jacksonJsonMapper backs off, and spring.jackson.* no longer applies.
    @Bean
    JsonMapper jsonMapper() {
        return JsonMapper.builder().build();
    }
}`,
          caption: 'Heavier than it looks: every Boot default and `spring.jackson.*` property is gone for this mapper.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'BatchApplication.java',
          code: `package com.taskflow.batch;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;

// Lever 4: a tool that has the JDBC jars on its classpath but must not open a pool.
@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)
public class BatchApplication {
    public static void main(String[] args) {
        SpringApplication.run(BatchApplication.class, args);
    }
}`,
          caption: 'Note the Boot 4 package: `org.springframework.boot.jdbc.autoconfigure`, not `org.springframework.boot.autoconfigure.jdbc` as in Boot 3.',
        },
      ],
    },
    {
      id: 'condition-report',
      title: 'Why does this bean exist? The condition report',
      blocks: [
        {
          type: 'p',
          text: 'Start the application with `--debug` (or `debug=true` in `application.yml`) and Boot logs the **condition evaluation report**: for every auto-configuration, which conditions matched or not, and why. It has four parts: *Positive matches*, *Negative matches*, *Exclusions* and *Unconditional classes*.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew bootRun --args='--debug'`,
        },
        {
          type: 'code',
          lang: 'text',
          code: `============================
CONDITIONS EVALUATION REPORT
============================

Positive matches:
-----------------

   WebMvcAutoConfiguration matched:
      - @ConditionalOnClass found required classes 'jakarta.servlet.Servlet', 'org.springframework.web.servlet.DispatcherServlet', 'org.springframework.web.servlet.config.annotation.WebMvcConfigurer' (OnClassCondition)
      - found 'session' scope (OnWebApplicationCondition)
      - @ConditionalOnMissingBean (types: org.springframework.web.servlet.config.annotation.WebMvcConfigurationSupport; SearchStrategy: all) did not find any beans (OnBeanCondition)

Negative matches:
-----------------

   JacksonAutoConfiguration#jacksonJsonMapper:
      Did not match:
         - @ConditionalOnMissingBean (types: tools.jackson.databind.json.JsonMapper; SearchStrategy: all) found beans of type 'tools.jackson.databind.json.JsonMapper' jsonMapper (OnBeanCondition)

   CacheAutoConfiguration:
      Did not match:
         - @ConditionalOnBean (types: org.springframework.cache.interceptor.CacheAspectSupport; SearchStrategy: all) did not find any beans of type org.springframework.cache.interceptor.CacheAspectSupport (OnBeanCondition)`,
          caption: 'Excerpts of real Boot 4.2 reports; the `jacksonJsonMapper` entry comes from an app that declares its own `JsonMapper`. A full report runs to a thousand lines. `found \'session\' scope` is how the servlet web condition reports a match.',
        },
        {
          type: 'p',
          text: 'Search the report for the bean or technology you are puzzled about. Two Boot 4 details: an auto-configuration whose module is not on the classpath is not listed at all (with no `spring-boot-jdbc`, `DataSourceAutoConfiguration` does not exist to be rejected), and the same report is available at runtime from Actuator\'s `/actuator/conditions` endpoint when you expose it.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'When startup fails, the report is offered to you',
          text: 'A failed start logs `Error starting ApplicationContext. To display the condition evaluation report re-run your application with \'debug\' enabled.` Do exactly that: the report usually shows the auto-configuration that backed off, or the one that kicked in unexpectedly.',
        },
      ],
    },
    {
      id: 'write-your-own',
      title: 'Writing a tiny auto-configuration',
      blocks: [
        {
          type: 'p',
          text: 'Auto-configuration is not only for Spring\'s team. Say every service in your company must accept or create an `X-Request-Id` header and put it in the logs. Instead of copying a filter into each service, ship a small library that auto-configures it. Three pieces: the bean, the configuration class with conditions, and the imports file.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'RequestIdFilter.java',
          code: `package com.acme.requestid;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.web.filter.OncePerRequestFilter;

public class RequestIdFilter extends OncePerRequestFilter {
    private final String header;

    public RequestIdFilter(String header) {
        this.header = header;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        var incoming = request.getHeader(header);
        var id = (incoming == null || incoming.isBlank()) ? UUID.randomUUID().toString() : incoming;
        MDC.put("requestId", id);        // every log line of this request can print it
        response.setHeader(header, id);
        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("requestId");     // threads are reused: always clean up
        }
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'RequestIdAutoConfiguration.java',
          code: `package com.acme.requestid;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.context.annotation.Bean;

@AutoConfiguration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@ConditionalOnBooleanProperty(name = "acme.request-id.enabled", matchIfMissing = true)
@EnableConfigurationProperties(RequestIdAutoConfiguration.RequestIdProperties.class)
public class RequestIdAutoConfiguration {

    @ConfigurationProperties("acme.request-id")
    public record RequestIdProperties(
            @DefaultValue("true") boolean enabled,
            @DefaultValue("X-Request-Id") String header) {
    }

    @Bean
    @ConditionalOnMissingBean // a service can still declare its own RequestIdFilter
    RequestIdFilter requestIdFilter(RequestIdProperties properties) {
        return new RequestIdFilter(properties.header());
    }
}`,
          highlight: [12, 13, 14, 15, 24, 25],
        },
        {
          type: 'code',
          lang: 'text',
          file: 'src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports',
          code: `com.acme.requestid.RequestIdAutoConfiguration`,
          caption: 'One fully qualified class name per line. Without this file the class is never considered.',
        },
        {
          type: 'p',
          text: 'Any service that adds the library to its dependencies now gets the filter, a `Filter` bean that Boot registers with Tomcat automatically. `acme.request-id.header=X-Correlation-Id` changes the header, `acme.request-id.enabled=false` turns it off, and the condition report explains both:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `   RequestIdAutoConfiguration:
      Did not match:
         - @ConditionalOnBooleanProperty (acme.request-id.enabled=true) found different value in property 'acme.request-id.enabled' (OnPropertyCondition)
      Matched:
         - found 'session' scope (OnWebApplicationCondition)`,
          caption: 'Real report lines with `--acme.request-id.enabled=false`. With the default, a request carrying `X-Correlation-Id: req-42` got the same header back.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Auto-configurations must not be component-scanned',
          text: 'Put auto-configuration classes in a package that no application scans (here `com.acme`, not `com.taskflow`). If scanning picks one up, it is registered as a normal configuration, before the user\'s beans, and `@ConditionalOnMissingBean` gives the wrong answer. Use `@AutoConfiguration(after = ...)` when yours depends on another auto-configuration\'s beans.',
        },
      ],
    },
  ],
  takeaways: [
    '`@SpringBootApplication` = `@SpringBootConfiguration` + `@ComponentScan` + `@EnableAutoConfiguration`.',
    'A starter is a dependency bundle; in Boot 4 each technology has its own module (`spring-boot-<tech>`), starter and test starter, and Flyway and others now need their starter.',
    'Auto-configuration classes are listed in `META-INF/spring/...AutoConfiguration.imports` and guarded by `@ConditionalOnClass`, `@ConditionalOnMissingBean`, `@ConditionalOnProperty` and friends.',
    'Override with properties first, then customizers, then your own bean (Boot backs off), then exclusion.',
    'Run with `--debug` to read the condition evaluation report whenever you wonder why a bean exists or not.',
  ],
  interview: [
    {
      q: 'How does Spring Boot auto-configuration work?',
      a: '`@EnableAutoConfiguration`, part of `@SpringBootApplication`, loads the class names listed in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` from every jar. Each is a configuration class whose beans are guarded by conditions: `@ConditionalOnClass` checks that the library is present, `@ConditionalOnMissingBean` that the application has not defined its own, `@ConditionalOnProperty` that a feature is enabled. Auto-configurations are processed after the user\'s configuration, so defining your own bean makes the default back off.',
    },
    {
      q: 'What is a Spring Boot starter?',
      a: 'A dependency that bundles everything needed for one technology: the libraries, at versions managed by the Boot BOM, and the Boot module that auto-configures them. Adding `spring-boot-starter-webmvc` gives Tomcat, Spring MVC, Jackson and their auto-configuration. In Boot 4 the codebase is modular, so each technology has its own `spring-boot-<tech>` module, a starter, and a matching test starter.',
    },
    {
      q: 'Boot auto-configures a bean, but you need it configured differently. What are your options?',
      a: 'First, see if properties cover it, like `spring.jackson.*` or `spring.datasource.hikari.*`. Next, many auto-configurations accept customizer beans, which change one aspect while keeping Boot\'s defaults. If that is not enough, I declare my own bean of that type and `@ConditionalOnMissingBean` makes Boot\'s back off, knowing I now own all of its configuration. As a last resort, I exclude the auto-configuration class entirely.',
    },
    {
      q: 'How do you find out why an auto-configuration did or did not apply?',
      a: 'Run the application with `--debug` or `debug=true`, which prints the condition evaluation report: positive and negative matches with the reason for each condition, exclusions and unconditional classes. In a running application, the Actuator `conditions` endpoint gives the same information. When startup fails, Boot itself suggests re-running with debug enabled.',
    },
  ],
  quiz: [
    {
      q: 'Which annotations does `@SpringBootApplication` combine?',
      options: [
        '`@Configuration`, `@EnableWebMvc`, `@ComponentScan`',
        '`@SpringBootConfiguration`, `@EnableAutoConfiguration`, `@ComponentScan`',
        '`@Component`, `@EnableAutoConfiguration`, `@PropertySource`',
        '`@SpringBootConfiguration`, `@EnableTransactionManagement`, `@EnableAutoConfiguration`',
      ],
      answer: 1,
      explain: '`@SpringBootConfiguration` is a specialised `@Configuration`. `@EnableWebMvc` is a trap: adding it to a Boot app switches off much of Boot\'s MVC auto-configuration, because it registers the `WebMvcConfigurationSupport` bean that `WebMvcAutoConfiguration` checks for.',
    },
    {
      q: 'You declare your own `JsonMapper` bean. What happens to Boot\'s `jacksonJsonMapper` bean?',
      options: [
        'Startup fails with two beans of the same type',
        'Boot\'s bean is not created, because its `@ConditionalOnMissingBean` condition fails',
        'Both exist and Boot\'s is `@Primary`',
        'Boot\'s bean replaces yours',
      ],
      answer: 1,
      explain: 'Auto-configuration runs after your configuration and its `@ConditionalOnMissingBean` sees your bean, so it backs off. The report shows it under negative matches: "found beans of type ... jsonMapper".',
    },
    {
      q: 'A Boot 4 project depends on `org.flywaydb:flyway-core` only. On startup, no migration runs. Why?',
      options: [
        'Flyway needs `spring.flyway.enabled=true`',
        'In Boot 4, Flyway auto-configuration lives in its own module, brought by `spring-boot-starter-flyway`',
        'Flyway only runs in the `prod` profile',
        'Migrations must be in `src/main/java`',
      ],
      answer: 1,
      explain: 'With Boot 4\'s modular design, the auto-configuration is in `spring-boot-flyway`, which the starter brings. The library alone is never configured. `spring.flyway.enabled` already defaults to `true`.',
    },
    {
      q: 'Where must a library list its auto-configuration classes for Boot 4 to find them?',
      options: [
        '`META-INF/spring.factories` under `EnableAutoConfiguration`',
        '`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`',
        'In a `@ComponentScan` of the application',
        '`application.yml` under `spring.autoconfigure.include`',
      ],
      answer: 1,
      explain: 'Boot 2.7 introduced the `.imports` file and Boot 3 stopped reading auto-configurations from `spring.factories`; Boot 4 keeps the `.imports` file. Component-scanning an auto-configuration is a bug, because it would then run before the user\'s beans.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Using the @SpringBootApplication Annotation', url: 'https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html' },
    { title: 'Spring Boot reference: Auto-configuration', url: 'https://docs.spring.io/spring-boot/reference/using/auto-configuration.html' },
    { title: 'Spring Boot reference: Creating Your Own Auto-configuration', url: 'https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html' },
    { title: 'Spring Boot 4.0 Migration Guide (modules and starters)', url: 'https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide' },
  ],
  related: ['spring/project-structure', 'spring/configuration-and-profiles', 'java/build-tools-maven-gradle', 'spring/actuator-and-observability'],
  glossary: [
    {
      term: 'Starter',
      definition: 'A Spring Boot dependency with no code of its own that brings a technology\'s libraries and the module that auto-configures them.',
    },
    {
      term: 'Auto-configuration',
      definition: 'A configuration class listed in `AutoConfiguration.imports` whose beans are registered only when their `@Conditional` checks pass, and which backs off when you define your own.',
    },
    {
      term: 'Condition evaluation report',
      definition: 'The `--debug` output that lists, for every auto-configuration, which conditions matched or failed and why.',
    },
  ],
};

export default lesson;

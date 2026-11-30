import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'configuration-and-profiles',
  title: 'Configuration and profiles',
  summary: 'Where Spring Boot reads configuration and which source wins, relaxed binding from environment variables, type-safe @ConfigurationProperties records with validation, profiles, and how to keep secrets out of git.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Write `application.yml` and know where Boot looks for it',
    'Predict which property source wins, and map a property to its environment variable name',
    'Replace scattered `@Value` strings with a validated `@ConfigurationProperties` record',
    'Use profiles for environment differences without filling the code with `@Profile` branches',
    'Supply secrets through the environment, `.env` files for local runs and mounted files in containers',
  ],
  prerequisites: ['spring/beans-and-scopes', 'java/records'],
  sections: [
    {
      id: 'application-yml',
      title: 'application.yml',
      blocks: [
        {
          type: 'p',
          text: 'Spring Boot reads `application.properties` or `application.yml` from `src/main/resources` (it ends up at the root of the classpath), and also from `config/` next to it and from the working directory. Both formats hold the same keys; YAML nests them, `.properties` spells them out. Pick one per project. If both exist in the same place, `.properties` wins.',
        },
        {
          type: 'compare',
          title: 'Configuration in both frameworks',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `// .env
// DATABASE_URL=postgres://localhost:5432/taskflow
// JWT_SECRET=dev-only-secret

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
})
export class AppModule {}

@Injectable()
export class TokenService {
  constructor(private readonly config: ConfigService) {}

  ttl(): number {
    return this.config.get<number>('JWT_TTL_SECONDS', 900);
  }
}`,
          },
          right: {
            label: 'Spring Boot',
            lang: 'yaml',
            file: 'application.yml',
            code: `spring:
  application:
    name: taskflow
  datasource:
    url: jdbc:postgresql://localhost:5432/taskflow
    username: taskflow
    password: \${DB_PASSWORD}      # no default: must come from the environment

server:
  port: 8080

taskflow:
  jwt:
    issuer: https://taskflow.example
    access-token-ttl: 15m          # bound to a java.time.Duration
  pagination:
    default-size: 20
    max-size: 100`,
          },
          note: 'Spring\'s own keys (`spring.*`, `server.*`, `management.*`) configure auto-configured beans; your own keys go under a prefix of your choice, here `taskflow.*`. Keys are written in kebab-case.',
        },
        {
          type: 'p',
          text: '`${DB_PASSWORD}` is a **placeholder**: it is replaced with the value of `DB_PASSWORD` from any property source, usually an environment variable. If nothing provides it, startup fails, which is what you want for a password. `${PORT:8080}` would fall back to `8080`.',
        },
      ],
    },
    {
      id: 'property-sources',
      title: 'Who wins: property source order',
      blocks: [
        {
          type: 'p',
          text: 'Boot merges many **property sources** into one `Environment`. When two define the same key, the higher one wins. The order, simplified, from lowest to highest priority:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Defaults set in code (`SpringApplication.setDefaultProperties`) and `@PropertySource` files.',
            '`application.yml` packaged in the jar, then `application-{profile}.yml` in the jar.',
            '`application.yml` and `application-{profile}.yml` outside the jar (next to it, or in `./config/`).',
            '**OS environment variables**.',
            'Java system properties (`-Dtaskflow.jwt.issuer=...`).',
            '`SPRING_APPLICATION_JSON` (inline JSON in an env var).',
            '**Command-line arguments** (`--server.port=9090`).',
            'Test properties: `@SpringBootTest(properties = ...)`, `@DynamicPropertySource`, `@TestPropertySource`.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'The file holds defaults, the environment holds decisions',
          text: 'Because environment variables beat the files, the same jar runs everywhere: the YAML in the jar has safe defaults for every key, and each environment overrides what differs. That is the twelve-factor "config in the environment" rule, and the reason you never rebuild an image to change a URL.',
        },
        {
          type: 'p',
          text: '**Relaxed binding** maps names between styles. To turn a property into an environment variable name, replace dots with underscores, remove dashes and upper-case it: `taskflow.jwt.secret` becomes `TASKFLOW_JWT_SECRET`, `taskflow.jwt.access-token-ttl` becomes `TASKFLOW_JWT_ACCESSTOKENTTL`. List elements use the index between underscores: `taskflow.cors.origins[0]` is `TASKFLOW_CORS_ORIGINS_0`.',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `# the file says access-token-ttl: 15m and issuer: https://taskflow.example
$ TASKFLOW_JWT_SECRET=0123456789abcdef0123456789abcdef \\
  TASKFLOW_JWT_ACCESSTOKENTTL=5m \\
  ./gradlew bootRun --args='--taskflow.jwt.issuer=http://localhost:8080'

JwtProperties[secret=****, accessTokenTtl=PT5M, issuer=http://localhost:8080]`,
          caption: 'Checked against Boot 4.2: the env vars override the file, and the command-line argument overrides both. (`PT5M` is how `Duration` prints five minutes.)',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Relaxed binding applies to real environment variables only',
          text: 'An `.env` file loaded with `spring.config.import` becomes an ordinary property source, so its `TASKFLOW_JWT_SECRET=...` line is *not* mapped to `taskflow.jwt.secret`. Reference it with a placeholder instead (`secret: ${TASKFLOW_JWT_SECRET}`), as in the last section.',
        },
      ],
    },
    {
      id: 'configuration-properties',
      title: '@Value versus @ConfigurationProperties',
      blocks: [
        {
          type: 'p',
          text: '`@Value` injects one property into one field or parameter. It is fine for a single value in a single place, and it accepts SpEL expressions. For anything bigger, it scatters string keys across the code base, gives no validation and no IDE autocompletion, and typos only show up at runtime.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PageSizes.java',
          code: `package com.taskflow.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class PageSizes {
    private final int defaultSize;

    PageSizes(@Value("\${taskflow.pagination.default-size:20}") int defaultSize) {
        this.defaultSize = defaultSize;
    }

    int defaultSize() {
        return defaultSize;
    }
}`,
          caption: 'Acceptable for one value. The text after `:` is the default.',
        },
        {
          type: 'p',
          text: '**`@ConfigurationProperties`** binds every key under a prefix to one typed object, and a record is the ideal shape: immutable, one constructor that Boot uses for binding, and `@DefaultValue` for defaults. Types are converted for you: `15m` becomes a `Duration`, `10MB` a `DataSize`, a comma-separated value a `List`. Add `@Validated` and Jakarta constraints, and an invalid value stops the application at startup.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'JwtProperties.java',
          code: `package com.taskflow.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("taskflow.jwt")
public record JwtProperties(
        @NotBlank @Size(min = 32) String secret,
        @NotBlank String issuer,
        @DefaultValue("15m") Duration accessTokenTtl) {

    @Override
    public String toString() { // records print every component: never log a secret
        return "JwtProperties[secret=****, accessTokenTtl=" + accessTokenTtl + ", issuer=" + issuer + "]";
    }
}`,
          highlight: [10, 11, 13, 15, 18],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApplication.java',
          code: `package com.taskflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan // registers every @ConfigurationProperties class under this package
public class TaskflowApplication {
    public static void main(String[] args) {
        SpringApplication.run(TaskflowApplication.class, args);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TokenService.java',
          code: `package com.taskflow.config;

import java.time.Instant;
import org.springframework.stereotype.Service;

@Service
public class TokenService {
    private final JwtProperties jwt;

    TokenService(JwtProperties jwt) { // injected like any other bean
        this.jwt = jwt;
    }

    Instant expiresAt(Instant issuedAt) {
        return issuedAt.plus(jwt.accessTokenTtl());
    }
}`,
        },
        {
          type: 'code',
          lang: 'text',
          code: `***************************
APPLICATION FAILED TO START
***************************

Description:

Binding to target com.taskflow.config.JwtProperties failed:

    Property: taskflow.jwt.secret
    Value: "null"
    Reason: must not be blank

Action:

Update your application's configuration`,
          caption: 'Real Boot 4.2 output when `TASKFLOW_JWT_SECRET` is missing: the app refuses to start instead of signing tokens with `null`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Autocompletion for your own keys',
          text: 'Add `annotationProcessor \'org.springframework.boot:spring-boot-configuration-processor\'` to the Gradle build. It generates metadata from your `@ConfigurationProperties` classes, and IntelliJ then completes and documents `taskflow.*` keys in `application.yml`.',
        },
      ],
    },
    {
      id: 'profiles',
      title: 'Profiles',
      blocks: [
        {
          type: 'p',
          text: 'A **profile** is a named set of configuration, such as `dev`, `test` or `prod`. Activate profiles with `spring.profiles.active` (usually the env var `SPRING_PROFILES_ACTIVE=dev`). For each active profile Boot also loads `application-{profile}.yml`, which overrides the plain file. With no active profile, the profile called `default` is active.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application-dev.yml',
          code: `spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/taskflow_dev
    password: taskflow          # a throwaway local password, not a real secret
taskflow:
  jwt:
    issuer: http://localhost:8080
    access-token-ttl: 1h
logging:
  level:
    com.taskflow: debug`,
          caption: 'Startup then logs `The following 1 profile is active: "dev"`.',
        },
        {
          type: 'p',
          text: 'One file can also hold several documents separated by `---`; a document with `spring.config.activate.on-profile: prod` applies only when `prod` is active. **Profile groups** expand one name into several: `spring.profiles.group.prod: prod-db, prod-mail`. Note that `spring.profiles.active` itself may only appear in non-profile-specific files, and setting it inside `application-dev.yml` is an error.',
        },
        {
          type: 'p',
          text: 'Beans can be tied to profiles too. `@Profile("dev")` registers a bean only when `dev` is active; `@Profile("!prod")` everywhere except production. A dev data seeder is the textbook case:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'DevDataSeeder.java',
          code: `package com.taskflow.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("dev")
public class DevDataSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);

    @Override
    public void run(ApplicationArguments args) {
        log.info("Seeding demo projects for Amal and Karim");
        // insert sample projects and tasks
    }
}`,
          highlight: [11],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Profiles are for configuration, not for behaviour',
          text: 'If code checks `if (env.acceptsProfiles("prod"))` or has a `@Profile("prod")` twin of every bean, production runs code that never ran in tests. Keep the code identical everywhere and let profiles change *values*: URLs, sizes, log levels, feature flags. In tests, `@ActiveProfiles("test")` activates a profile.',
        },
      ],
    },
    {
      id: 'secrets',
      title: 'Secrets, .env files and containers',
      blocks: [
        {
          type: 'p',
          text: 'Secrets (database passwords, JWT keys, API tokens) never go in a committed file, not even in `application-prod.yml`. Commit placeholders and safe defaults; supply the values from outside:',
        },
        {
          type: 'list',
          items: [
            '**In production**: environment variables set by the platform, or files mounted by Docker or Kubernetes secrets. `spring.config.import: optional:configtree:/run/secrets/` turns each file in that folder into a property named after the file.',
            '**In Docker Compose**: `env_file: .env` or an `environment:` block passes variables to the container, and relaxed binding does the rest.',
            '**Locally**: export variables in your shell, put them in the IntelliJ run configuration, or import a git-ignored `.env` file.',
          ],
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'compose.yaml',
          code: `services:
  api:
    image: taskflow-api:1.4.0
    env_file: .env                 # TASKFLOW_JWT_SECRET=..., DB_PASSWORD=...
    environment:
      SPRING_PROFILES_ACTIVE: prod
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/taskflow
    ports:
      - "8080:8080"`,
          caption: 'Compose reads `.env` and sets real environment variables in the container, so `TASKFLOW_JWT_SECRET` binds to `taskflow.jwt.secret`.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  config:
    # local runs only: KEY=value lines, read as a properties file
    import: optional:file:.env[.properties]
taskflow:
  jwt:
    secret: \${TASKFLOW_JWT_SECRET}`,
          caption: 'The `[.properties]` hint tells Boot how to parse a file without an extension. `optional:` means "fine if it does not exist", so the same file works in production where there is no `.env`.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Secrets leak through logs and endpoints',
          text: 'A record\'s generated `toString` prints every component, so logging a properties record logs the secret: override `toString`, as `JwtProperties` does. Actuator\'s `/actuator/env` and `/actuator/configprops` endpoints show configuration; Boot masks values by default, so keep `management.endpoint.env.show-values` at its default `never` in production. And add `.env` to `.gitignore` on day one.',
        },
      ],
    },
  ],
  takeaways: [
    'Boot merges `application.yml`, profile files, environment variables, system properties and command-line arguments into one `Environment`; later sources in that list win.',
    'Environment variable names follow relaxed binding: dots to underscores, dashes removed, upper case (`TASKFLOW_JWT_SECRET`).',
    'Prefer a validated `@ConfigurationProperties` record over many `@Value` fields: typed, defaulted, checked at startup, autocompleted.',
    '`SPRING_PROFILES_ACTIVE=dev` loads `application-dev.yml` on top of the base file; use profiles to change values, not code paths.',
    'Secrets come from the environment or mounted files, never from git; mask them in `toString` and keep Actuator\'s value masking on.',
  ],
  interview: [
    {
      q: 'How does Spring Boot decide which value of a property to use?',
      a: 'It builds an ordered list of property sources, highest precedence first, and the first one that defines the key wins. From lowest to highest precedence: defaults and `@PropertySource`, `application.yml` in the jar, profile-specific files, files outside the jar, OS environment variables, Java system properties, `SPRING_APPLICATION_JSON`, command-line arguments, and test properties on top. In practice the packaged YAML holds defaults and each environment overrides values with environment variables, so one artifact runs everywhere.',
    },
    {
      q: 'When would you use `@ConfigurationProperties` instead of `@Value`?',
      a: 'Almost always, as soon as there is more than one related value. `@ConfigurationProperties` binds a whole prefix to a typed record, converts durations and sizes, supports defaults and Bean Validation with `@Validated` so bad configuration fails at startup, and generates IDE metadata. `@Value` is a string key per field, scattered across the code, with no validation; I keep it for a single value or a SpEL expression.',
      code: {
        lang: 'java',
        verify: 'spring',
        file: 'PaginationProperties.java',
        code: `package com.taskflow.config;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("taskflow.pagination")
public record PaginationProperties(
        @DefaultValue("20") @Min(1) int defaultSize,
        @DefaultValue("100") @Max(500) int maxSize) {
}`,
      },
    },
    {
      q: 'How do you manage secrets in a Spring Boot application?',
      a: 'Never in the repository. The committed configuration contains placeholders like `${DB_PASSWORD}` with no default, so a missing secret fails startup. In production the values come from environment variables or from files mounted by Kubernetes or Docker secrets, which Boot reads with `spring.config.import=configtree:`; often they come from a vault through the platform. I also make sure secrets are not logged, for example by overriding `toString` on properties records, and keep Actuator\'s value masking enabled.',
    },
    {
      q: 'What are Spring profiles and how do you activate them?',
      a: 'A profile is a named set of configuration and beans. You activate it with `spring.profiles.active`, usually through the `SPRING_PROFILES_ACTIVE` environment variable or `@ActiveProfiles` in tests. Boot then loads `application-{profile}.yml` on top of the base file, and beans annotated `@Profile("dev")` are registered only when that profile is active. I use profiles to change values per environment and avoid profile-specific business logic.',
    },
  ],
  quiz: [
    {
      q: '`application.yml` sets `server.port: 8080`, the environment has `SERVER_PORT=9000`, and the app starts with `--server.port=7000`. Which port is used?',
      options: ['8080', '9000', '7000', 'Startup fails: the value is ambiguous'],
      answer: 2,
      explain: 'Command-line arguments rank above environment variables, which rank above the packaged file. Several sources defining one key is normal; the highest one wins.',
    },
    {
      q: 'Which environment variable sets `taskflow.jwt.access-token-ttl` according to the relaxed binding rules?',
      options: [
        '`taskflow.jwt.access-token-ttl`',
        '`TASKFLOW_JWT_ACCESSTOKENTTL`',
        '`TaskflowJwtAccessTokenTtl`',
        '`TASKFLOW.JWT.ACCESS-TOKEN-TTL`',
      ],
      answer: 1,
      explain: 'Replace dots with underscores, remove dashes, upper-case. Most shells don\'t even allow dots or dashes in variable names, which is why the rule exists.',
    },
    {
      q: 'A `@Validated @ConfigurationProperties` record has `@NotBlank String secret`, and no value is configured. What happens?',
      options: [
        'The record gets `null` and the first token request fails',
        'The application fails to start with a binding error naming the property',
        'Boot generates a random secret',
        'A warning is logged and the default profile is used',
      ],
      answer: 1,
      explain: 'Validation runs while binding, at startup, so the application stops with "Binding to target ... failed" and the property name. That early failure is the main reason to validate configuration.',
    },
    {
      q: 'Where should `spring.profiles.active=prod` be set for a production container?',
      options: [
        'In `application-prod.yml`',
        'In the `SPRING_PROFILES_ACTIVE` environment variable of the container',
        'In a `@Profile` annotation on the main class',
        'In `build.gradle`',
      ],
      answer: 1,
      explain: 'Choosing the environment is a deployment decision, so it belongs in the environment. Setting `spring.profiles.active` inside a profile-specific file is not even allowed, and a value baked into the build defeats "one artifact for every environment".',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: Externalized Configuration', url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html' },
    { title: 'Spring Boot reference: Type-safe Configuration Properties', url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.typesafe-configuration-properties' },
    { title: 'Spring Boot reference: Profiles', url: 'https://docs.spring.io/spring-boot/reference/features/profiles.html' },
    { title: 'The Twelve-Factor App: Config', url: 'https://12factor.net/config' },
  ],
  related: ['spring/auto-configuration-and-starters', 'spring/docker-packaging', 'spring/actuator-and-observability', 'java/records'],
  glossary: [
    {
      term: 'Property source',
      definition: 'One origin of configuration values (a file, the environment, command-line arguments) in Spring\'s `Environment`; sources are ordered and the first that defines a key wins.',
    },
    {
      term: 'Relaxed binding',
      definition: 'Spring Boot\'s rules that let `taskflow.jwt.access-token-ttl`, `TASKFLOW_JWT_ACCESSTOKENTTL` and `accessTokenTtl` refer to the same property.',
    },
    {
      term: 'Profile',
      definition: 'A named group of configuration and beans, such as `dev` or `prod`, activated with `spring.profiles.active`.',
    },
  ],
};

export default lesson;

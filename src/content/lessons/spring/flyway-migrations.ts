import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'flyway-migrations',
  title: 'Database migrations with Flyway',
  summary: 'Version the TaskFlow schema with Flyway: the Boot 4 starter, V1__init.sql naming, versioned and repeatable migrations, the schema history table and checksums, ddl-auto=validate, baselining an existing database, and why you roll forward instead of rolling back.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Add Flyway to a Boot 4 app and know when it runs at startup',
    'Name and write versioned (`V2__...`) and repeatable (`R__...`) migrations',
    'Read `flyway_schema_history` and explain why an applied migration must never be edited',
    'Pair Flyway with `spring.jpa.hibernate.ddl-auto=validate`',
    'Change a live schema safely: roll forward, expand and contract, baseline an existing database',
  ],
  prerequisites: ['spring/jpa-entities', 'spring/relationships'],
  sections: [
    {
      id: 'why-migrations',
      title: 'Why migrations, and how Flyway compares with Prisma Migrate',
      blocks: [
        {
          type: 'p',
          text: 'A **migration** is a script that moves the schema from one version to the next. Every environment (your laptop, CI, staging, production) applies the same scripts in the same order, and the database records which ones it has, so the schema is reproducible and every change is reviewed in a pull request. You already work this way with `prisma migrate`.',
        },
        {
          type: 'table',
          head: ['Prisma Migrate', 'Flyway in Spring Boot'],
          rows: [
            ['`prisma/migrations/20261128_add_priority/migration.sql`', '`src/main/resources/db/migration/V2__add_task_priority.sql`'],
            ['`prisma migrate dev` diffs `schema.prisma` and **generates** the SQL', 'You **write** the SQL. The entity and the migration are two files you change together'],
            ['`prisma migrate deploy` in the release pipeline', 'Boot runs `Flyway.migrate()` when the application starts (or you run the Flyway CLI or Gradle plugin)'],
            ['`_prisma_migrations` table', '`flyway_schema_history` table'],
            ['Checksum warning if an applied file changes', 'Startup **fails** if an applied file changes'],
          ],
        },
        {
          type: 'p',
          text: 'Writing SQL by hand sounds like a step back from Prisma. In practice it is what teams want for production: you see exactly what runs, you choose types, constraints and indexes, and you can write data migrations in the same file. JPA\'s `ddl-auto=update` is the `prisma db push` equivalent and stays out of production (see [JPA entities](/spring/jpa-entities/#ddl-auto)). **Liquibase** is the other tool Boot supports; it describes changes in XML, YAML or SQL "changesets" and has rollback blocks. Flyway is more common in new Spring projects because migrations are plain SQL.',
        },
      ],
    },
    {
      id: 'setup',
      title: 'Setting up Flyway in Boot 4',
      blocks: [
        {
          type: 'p',
          text: 'Spring Boot 4 split its auto-configuration into modules. Adding `org.flywaydb:flyway-core` alone, which was enough in Boot 3, no longer triggers anything: you add the **starter**. Since Flyway 10, database support also comes in separate modules, so PostgreSQL needs `flyway-database-postgresql` (both versions are managed by Boot; Boot 4.2 ships Flyway 12).',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
    implementation 'org.springframework.boot:spring-boot-starter-flyway'
    implementation 'org.flywaydb:flyway-database-postgresql'
    runtimeOnly 'org.postgresql:postgresql'

    testImplementation 'org.springframework.boot:spring-boot-starter-flyway-test'
}`,
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/taskflow
    username: taskflow
    password: \${DB_PASSWORD}
  flyway:
    locations: classpath:db/migration   # the default, written out for readers
  jpa:
    hibernate:
      ddl-auto: validate                # Flyway creates, Hibernate checks`,
        },
        {
          type: 'p',
          text: 'At startup, Boot runs Flyway **before** it builds the JPA `EntityManagerFactory`, so Hibernate\'s validation sees the migrated schema. Flyway takes a lock on the history table, so two instances starting together don\'t apply the same migration twice. The log tells you what happened:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `o.f.core.internal.command.DbValidate : Successfully validated 4 migrations (execution time 00:00.006s)
o.f.core.internal.command.DbMigrate  : Current version of schema "public": << Empty Schema >>
o.f.core.internal.command.DbMigrate  : Migrating schema "public" to version "1 - init"
o.f.core.internal.command.DbMigrate  : Migrating schema "public" to version "2 - add task priority"
o.f.core.internal.command.DbMigrate  : Migrating schema "public" to version "3 - backfill task numbers"
o.f.core.internal.command.DbMigrate  : Migrating schema "public" with repeatable migration "task board view"
o.f.core.internal.command.DbMigrate  : Successfully applied 4 migrations to schema "public", now at version v3`,
          caption: 'Flyway 12.11 applying this lesson\'s migrations (V1, V2, the Java V3 and the repeatable view) on a first start, here against H2 in PostgreSQL mode.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Migrating on startup is simple and fine for most services. Teams with many instances or long migrations often run them as a separate step instead (a Kubernetes init job, the Flyway CLI or Gradle plugin in the pipeline) and set `spring.flyway.enabled=false` in the app, so a slow migration can\'t make health checks fail.',
        },
      ],
    },
    {
      id: 'naming-and-writing',
      title: 'Naming and writing migrations',
      blocks: [
        {
          type: 'table',
          head: ['File', 'Kind', 'Rule'],
          rows: [
            ['`V1__init.sql`', 'Versioned', 'Applied once, in version order. `V` + version + **two** underscores + description'],
            ['`V1_1__add_index.sql`', 'Versioned', '`_` in the version means a dot: version 1.1'],
            ['`V20261128093000__add_priority.sql`', 'Versioned', 'Timestamps avoid clashes when several branches add migrations'],
            ['`R__task_board_view.sql`', 'Repeatable', 'No version. Re-applied whenever its checksum changes, after all versioned ones'],
            ['`U2__add_priority.sql`', 'Undo', 'Reverts V2; only in the paid Flyway editions'],
          ],
          caption: 'The description becomes the history entry: `V2__add_task_priority.sql` is recorded as "add task priority".',
        },
        {
          type: 'p',
          text: 'TaskFlow\'s first migration creates the tables mapped in [Relationships](/spring/relationships/). Note what Hibernate would not have given you: named constraints, `on delete` behaviour chosen per foreign key, and indexes on foreign key columns, which PostgreSQL does **not** create automatically.',
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'V1__init.sql',
          code: `create table users (
    id           bigint generated by default as identity primary key,
    email        varchar(255) not null,
    display_name varchar(255) not null,
    constraint uq_users_email unique (email)
);

create table projects (
    id         bigint generated by default as identity primary key,
    code       varchar(10)  not null,
    name       varchar(255) not null,
    status     varchar(20)  not null default 'ACTIVE',
    created_at timestamp(6) with time zone not null,
    constraint uq_projects_code unique (code),
    constraint ck_projects_status check (status in ('ACTIVE', 'ARCHIVED'))
);

create table tasks (
    id          bigint generated by default as identity primary key,
    project_id  bigint       not null references projects (id) on delete cascade,
    assignee_id bigint       references users (id) on delete set null,
    title       varchar(255) not null,
    status      varchar(20)  not null default 'TODO',
    due_date    date,
    created_at  timestamp(6) with time zone not null,
    version     bigint       not null default 0
);
create index ix_tasks_project_id on tasks (project_id);
create index ix_tasks_assignee_id on tasks (assignee_id);

create table labels (
    id   bigint generated by default as identity primary key,
    name varchar(40) not null unique
);

create table task_labels (
    task_id  bigint not null references tasks (id) on delete cascade,
    label_id bigint not null references labels (id) on delete cascade,
    primary key (task_id, label_id)
);`,
          caption: '`generated by default as identity` matches `GenerationType.IDENTITY`. With `SEQUENCE` you would add `create sequence tasks_seq increment by 50` instead.',
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'V2__add_task_priority.sql',
          code: `alter table tasks add column priority varchar(10) not null default 'NORMAL';
alter table tasks add constraint ck_tasks_priority check (priority in ('LOW', 'NORMAL', 'HIGH'));`,
          caption: 'Adding a `NOT NULL` column needs a default (or a backfill) because existing rows must get a value.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.tasks;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "tasks")
public class Task {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, length = 20)
    private String status = "TODO";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Priority priority = Priority.NORMAL; // added together with V2

    private LocalDate dueDate;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    private long version;

    protected Task() {}

    public Priority getPriority() { return priority; }
}

enum Priority { LOW, NORMAL, HIGH }`,
          caption: 'The entity change and the migration belong in the same commit. With `ddl-auto=validate`, forgetting the migration fails startup with `Schema validation: missing column [priority] in table [tasks]`.',
        },
        {
          type: 'p',
          text: 'A **repeatable migration** suits objects you redefine as a whole: views, functions, reference data. Edit the file and Flyway re-runs it on the next start.',
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'R__task_board_view.sql',
          code: `create or replace view task_board as
select t.id, t.title, t.status, p.code as project_code, u.display_name as assignee
from tasks t
join projects p on p.id = t.project_id
left join users u on u.id = t.assignee_id;`,
        },
      ],
    },
    {
      id: 'history-and-checksums',
      title: 'The schema history table and checksums',
      blocks: [
        {
          type: 'p',
          text: 'Flyway records every applied migration in `flyway_schema_history`: its version, description, script name, a **checksum** of the file\'s content, who ran it, when, and whether it succeeded. On every start it compares the files it finds with this table.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `installed_rank | version | description           | type | script                                          | checksum   | success
-1             | null    | << Flyway Schema History table created >> | TABLE |                        | null       | true
1              | 1       | init                  | SQL  | V1__init.sql                                    | 423804693  | true
2              | 2       | add task priority     | SQL  | V2__add_task_priority.sql                       | 1531107232 | true
3              | 3       | backfill task numbers | JDBC | com.taskflow.migrations.V3__backfill_task_numbers | null     | true
4              | null    | task board view       | SQL  | R__task_board_view.sql                          | 865171793  | true`,
          caption: 'The rows after the first start (some columns omitted). Repeatable migrations have no version, Java migrations no checksum unless they provide one, and Flyway 12 writes a first row recording the creation of the table itself.',
        },
        {
          type: 'p',
          text: 'Edit `V1` after it has been applied (here, shortening `display_name` to `varchar(120)`) and the next start stops with a validation error. That is by design: the file no longer describes what is in the database, and other environments may already have run the old version.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `org.flywaydb.core.api.exception.FlywayValidateException: Validate failed: Migrations have failed validation
Migration checksum mismatch for migration version 1
-> Applied to database : 423804693
-> Resolved locally    : 1628044842
Either revert the changes to the migration, or run repair to update the schema history.`,
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'An applied migration is immutable',
          text: 'Once a migration has run anywhere outside your laptop, never edit, rename or delete it: write a new one. `flyway repair` (which rewrites the stored checksums and removes failed entries) is for repairing the history after an accident, not a way to change the past. Before the first merge, on your own machine, editing is fine.',
        },
        {
          type: 'list',
          items: [
            '`spring.flyway.validate-on-migrate` (default `true`) is what performs this check. Keep it on.',
            '`spring.flyway.out-of-order` (default `false`): if a branch merges `V5` after production reached `V6`, Flyway refuses to apply `V5` unless you enable this. Timestamps as versions make this rarer.',
            '`spring.flyway.clean-disabled` (default `true`) protects you from `clean`, which drops every object in the schema. Never enable it against a shared database.',
          ],
        },
      ],
    },
    {
      id: 'rolling-forward',
      title: 'Rollbacks in reality: roll forward, expand and contract',
      blocks: [
        {
          type: 'p',
          text: 'Prisma Migrate has no down migrations either, and Flyway\'s undo scripts are a paid feature. That is less of a loss than it sounds. A down migration that drops a column also drops the data written since; in production you **roll forward**: you fix the problem with a new migration. On PostgreSQL, DDL is transactional, so a migration that fails halfway is rolled back completely and leaves no row in the history table: fix the file and the next start runs it again. On MySQL each DDL statement commits on its own, so Flyway records the migration as failed and you may have to clean up by hand, then run `repair`.',
        },
        {
          type: 'p',
          text: 'The real constraint is that during a rolling deploy the old version of the application runs against the new schema. Destructive changes are therefore split into steps, often called **expand and contract**. Renaming `tasks.title` to `tasks.summary`:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Expand** (release 1): `V7__add_task_summary.sql` adds `summary` and copies `title` into it. The code writes both columns and reads `summary`.',
            '**Migrate**: backfill any rows written by old instances during the deploy.',
            '**Contract** (release 2, once no old instance runs): `V8__drop_task_title.sql` drops `title`, and the code stops writing it.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Locks on big tables',
          text: 'Some DDL locks a table while it rewrites it. On PostgreSQL, build indexes on large tables with `create index concurrently`, which cannot run inside a transaction: put it in its own migration with a script config file `V9__index_tasks_due_date.sql.conf` containing `executeInTransaction=false`, and set `spring.flyway.postgresql.transactional-lock=false`, as the Flyway PostgreSQL documentation recommends for this statement.',
        },
      ],
    },
    {
      id: 'existing-databases-and-java',
      title: 'Existing databases, Java migrations and tests',
      blocks: [
        {
          type: 'p',
          text: 'Adopting Flyway on a database that already has tables (one created by `ddl-auto=update`, or migrated from Prisma) is called **baselining**. Write `V1__baseline.sql` with the current schema for new environments, and tell Flyway that existing databases are already at version 1: it then records a baseline row and applies only later migrations.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application-prod.yml',
          code: `spring:
  flyway:
    baseline-on-migrate: true   # non-empty schema without history: baseline instead of failing
    baseline-version: 1         # V1 is considered applied`,
          caption: '`baseline-on-migrate` is off by default and `baseline-version` defaults to 1, written out here for readers. Remove `baseline-on-migrate` once every environment has a history table.',
        },
        {
          type: 'p',
          text: 'Some changes are easier in Java than in SQL, such as computing values with application logic. A class extending `BaseJavaMigration`, named like a SQL file, runs in the same sequence. Boot registers every `JavaMigration` bean with Flyway, so it can be a Spring component; keep it independent of your entities and repositories, which describe the *latest* schema, not the one at that version.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'V3__backfill_task_numbers.java',
          code: `package com.taskflow.migrations;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.stereotype.Component;

/** Gives every task a per-project number: API-1, API-2, ... */
@Component
public class V3__backfill_task_numbers extends BaseJavaMigration {

    @Override
    public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        try (var add = connection.createStatement()) {
            add.execute("alter table tasks add column number integer");
        }
        String select = "select id, project_id from tasks order by project_id, id";
        try (var rows = connection.createStatement().executeQuery(select);
             PreparedStatement update = connection.prepareStatement(
                     "update tasks set number = ? where id = ?")) {
            long currentProject = -1;
            int number = 0;
            while (rows.next()) {
                long projectId = rows.getLong("project_id");
                number = projectId == currentProject ? number + 1 : 1;
                currentProject = projectId;
                update.setInt(1, number);
                update.setLong(2, rows.getLong("id"));
                update.addBatch();
            }
            update.executeBatch();
        }
        try (var notNull = connection.createStatement()) {
            notNull.execute("alter table tasks alter column number set not null");
        }
    }
}`,
          caption: 'Flyway reads the version and description from the class name, exactly as for SQL files. A window function in SQL could do this too; Java migrations shine when the logic is real code.',
        },
        {
          type: 'p',
          text: 'Tests should run the real migrations against the real database engine, so that a broken migration fails the build and not the deployment. With Testcontainers, a `@DataJpaTest` against PostgreSQL applies every migration, then Hibernate validates the entities against the result:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'MigrationsTest.java',
          code: `package com.taskflow.migrations;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers
class MigrationsTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    @Autowired
    JdbcClient jdbc;

    @Test
    void allMigrationsApplySuccessfully() {
        int failed = jdbc.sql("select count(*) from flyway_schema_history where not success")
                .query(Integer.class).single();
        assertThat(failed).isZero();
    }
}`,
          caption: 'Testcontainers 2.0 moved the container to `org.testcontainers.postgresql`. Details in [Integration tests and Testcontainers](/spring/integration-tests-testcontainers/).',
        },
      ],
    },
  ],
  takeaways: [
    'In Boot 4, add `spring-boot-starter-flyway` (plus `flyway-database-postgresql`); `flyway-core` alone no longer triggers auto-configuration.',
    'Migrations live in `classpath:db/migration`; versioned files are `V<version>__<description>.sql`, repeatable ones `R__<description>.sql`.',
    'Boot runs Flyway before Hibernate starts; set `ddl-auto=validate` so entities that drift from the schema fail fast.',
    'Flyway stores a checksum per migration in `flyway_schema_history`; never edit an applied migration, add a new one.',
    'Roll forward instead of rolling back, and split destructive changes into expand and contract steps across releases.',
    'Use `baseline-on-migrate` to adopt an existing database, and run migrations in tests against the real engine.',
  ],
  interview: [
    {
      q: 'How do you manage schema changes in a Spring Boot application?',
      a: 'With a migration tool, usually Flyway: versioned SQL scripts in `db/migration`, reviewed like code, applied in order by Boot at startup or by a pipeline step. Flyway records each applied script and its checksum in `flyway_schema_history`, so every environment converges on the same schema. Hibernate does not touch the schema; I set `ddl-auto` to `validate` so a missing migration fails at startup instead of at the first query.',
    },
    {
      q: 'What happens if someone edits a migration that has already been applied?',
      a: 'On the next start Flyway\'s validation sees that the checksum of the file no longer matches the one stored in the history table and fails with a checksum mismatch, so the application doesn\'t start. The right fix is to revert the edit and put the change in a new migration. `flyway repair` can realign the stored checksum, but only when you are sure the database already matches the new content, for example after fixing a comment.',
    },
    {
      q: 'How do you roll back a bad migration in production?',
      a: 'I roll forward: write a new migration that corrects the change, because a down script would lose data written since and Flyway undo is a paid feature anyway. To make that safe, migrations are backward compatible with the previous application version: add columns as nullable or with defaults, and split renames or drops into expand and contract steps across two releases. On PostgreSQL a migration that fails halfway is rolled back automatically thanks to transactional DDL, so nothing is left half-applied.',
    },
    {
      q: 'What is the difference between a versioned and a repeatable migration?',
      a: 'A versioned migration, `V3__add_index.sql`, has a version, runs exactly once and must never change after it is applied. A repeatable migration, `R__task_board_view.sql`, has no version: Flyway runs it after the pending versioned migrations whenever its checksum changes. Repeatables suit objects you redefine as a whole, like views, functions or reference data.',
    },
  ],
  quiz: [
    {
      q: 'Which file will Flyway pick up as version 2 with the default settings?',
      options: [
        '`src/main/resources/db/migration/V2_add_priority.sql`',
        '`src/main/resources/db/migration/V2__add_priority.sql`',
        '`src/main/resources/migrations/V2__add_priority.sql`',
        '`src/main/resources/db/migration/2__add_priority.sql`',
      ],
      answer: 1,
      explain: 'The default location is `classpath:db/migration`, and the separator between version and description is **two** underscores. With one underscore the file doesn\'t follow the naming convention, and Flyway skips it with only an INFO log line; `spring.flyway.validate-migration-naming=true` turns that into a startup failure.',
    },
    {
      q: 'You upgraded a project from Boot 3 to Boot 4. It has `flyway-core` on the classpath and migrations in `db/migration`, but they no longer run. Why?',
      options: [
        'Boot 4 moved the default location to `db/flyway`',
        'Boot 4 needs `spring-boot-starter-flyway`; the auto-configuration is in its own module',
        'Flyway 12 requires an explicit `spring.flyway.enabled=true`',
        'Hibernate 7 runs before Flyway now',
      ],
      answer: 1,
      explain: 'Boot 4\'s modular auto-configuration means the Flyway support lives in `spring-boot-flyway`, pulled in by the starter. The location, the enabled flag and the ordering are unchanged.',
    },
    {
      q: 'A teammate fixes a typo in `V4__add_comments.sql`, which production applied last week. What happens at the next deployment?',
      options: [
        'Flyway re-runs V4 with the fix',
        'Nothing, Flyway only looks at new files',
        'Startup fails with a checksum mismatch for version 4',
        'Flyway applies the fix as version 4.1',
      ],
      answer: 2,
      explain: '`validate-on-migrate` compares each applied migration\'s checksum with the file. Versioned migrations never re-run; only repeatable ones do when their checksum changes.',
    },
    {
      q: 'Which `spring.jpa.hibernate.ddl-auto` value goes with Flyway?',
      options: ['`update`', '`create`', '`validate`', '`create-drop`'],
      answer: 2,
      explain: '`validate` lets Hibernate check the entities against the schema Flyway produced, without changing it. The others would make Hibernate fight Flyway over the schema.',
    },
  ],
  sources: [
    { title: 'Spring Boot how-to: execute Flyway database migrations on startup', url: 'https://docs.spring.io/spring-boot/how-to/data-initialization.html' },
    { title: 'Spring Boot 4.0 migration guide (modular starters)', url: 'https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide' },
    { title: 'Flyway documentation: versioned migrations', url: 'https://documentation.red-gate.com/flyway/flyway-concepts/migrations/versioned-migrations' },
    { title: 'Flyway documentation: migration transaction handling', url: 'https://documentation.red-gate.com/flyway/flyway-concepts/migrations/migration-transaction-handling' },
    { title: 'Flyway release notes (Flyway 12)', url: 'https://documentation.red-gate.com/flyway/release-notes-and-older-versions/release-notes-for-flyway-engine' },
  ],
  related: ['spring/jpa-entities', 'spring/relationships', 'spring/integration-tests-testcontainers', 'build/domain-and-migrations'],
  glossary: [
    {
      term: 'Migration',
      definition: 'A versioned script that changes the database schema (or data) from one version to the next, applied once per environment.',
    },
    {
      term: 'Schema history table',
      definition: 'Flyway\'s `flyway_schema_history`: the record of applied migrations with their versions, checksums and outcomes.',
    },
    {
      term: 'Baseline',
      definition: 'Marking an existing database as already being at a given migration version, so Flyway applies only later ones.',
    },
    {
      term: 'Expand and contract',
      definition: 'Making a breaking schema change in backward-compatible steps across releases: add the new structure, migrate, then remove the old.',
    },
  ],
};

export default lesson;

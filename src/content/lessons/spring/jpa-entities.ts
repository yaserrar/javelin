import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'jpa-entities',
  title: 'JPA entities',
  summary: 'Map TaskFlow tables to Java classes with Jakarta Persistence: ids and generation strategies, columns, enums, dates and embeddables, the persistence context that tracks your changes, and why entities are not records.',
  level: 'intermediate',
  minutes: 14,
  objectives: [
    'Say what JPA, Hibernate and Spring Data each do, and which one you are talking to',
    'Write an entity with the right id strategy, column rules, `EnumType.STRING`, `java.time` types and an embeddable',
    'Explain the persistence context, the four entity states and dirty checking',
    'Implement `equals` and `hashCode` for an entity without breaking `HashSet`',
    'Choose a `ddl-auto` value per environment, and know why production uses migrations',
  ],
  prerequisites: ['java/classes-and-objects', 'java/records', 'spring/dtos-and-mapping'],
  sections: [
    {
      id: 'who-does-what',
      title: 'JPA, Hibernate and Spring Data: who does what',
      blocks: [
        {
          type: 'p',
          text: 'With Prisma you have one tool: a schema file, a generated client and a migration engine. In Java the same job is split across three layers, and interviewers like to check that you can tell them apart.',
        },
        {
          type: 'table',
          head: ['Layer', 'What it is', 'What you touch'],
          rows: [
            ['**Jakarta Persistence** (JPA) 3.2', 'A specification: annotations (`@Entity`, `@Id`, `@OneToMany`...), the `EntityManager` API and the JPQL query language. No code that runs.', '`jakarta.persistence.*` imports'],
            ['**Hibernate ORM** 7.4', 'The implementation of JPA that Spring Boot uses by default. It generates SQL, tracks changes, manages proxies and caches. It adds its own extras (`@BatchSize`, `@UuidGenerator`...).', '`org.hibernate.*` imports, `hibernate.*` properties, its SQL in the logs'],
            ['**Spring Data JPA** 4.2', 'A layer on top of JPA: repository interfaces whose implementation is generated at startup, query methods derived from method names, paging.', '`JpaRepository`, `@Query`, `Pageable`'],
            ['**Spring Boot**', 'Auto-configuration: a `DataSource` (HikariCP), an `EntityManagerFactory`, a transaction manager, and the `spring.jpa.*` properties.', '`spring-boot-starter-data-jpa`, `application.yml`'],
          ],
        },
        {
          type: 'p',
          text: 'The closest NestJS picture is TypeORM: the decorators are JPA, the TypeORM runtime is Hibernate, and `@InjectRepository(Task)` is Spring Data. The difference is that JPA is a standard with several implementations (Hibernate, EclipseLink), so you code against `jakarta.persistence` and only reach for Hibernate-specific features when you need them.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'An ORM that tracks objects',
          text: 'Prisma is a query builder: every call is a SQL statement you asked for. JPA is a **stateful** ORM: it loads objects, remembers them, and decides itself when to write your changes back. Most JPA surprises (updates you did not ask for, lazy loading errors, N+1) come from that one difference.',
        },
      ],
    },
    {
      id: 'first-entity',
      title: 'A first entity',
      blocks: [
        {
          type: 'p',
          text: 'An **entity** is a class whose instances are rows of a table. It needs `@Entity`, an `@Id`, and a no-argument constructor that Hibernate can call when it builds an object from a row. The constructor can be `protected`, so your own code still has to use the real one.',
        },
        {
          type: 'compare',
          title: 'The TaskFlow `projects` table, in Prisma and in JPA',
          left: {
            label: 'schema.prisma',
            lang: 'ts',
            code: `enum ProjectStatus {
  ACTIVE
  ARCHIVED
}

model Project {
  id        BigInt        @id @default(autoincrement())
  code      String        @unique @db.VarChar(10)
  name      String
  status    ProjectStatus @default(ACTIVE)
  createdAt DateTime      @default(now()) @map("created_at")

  @@map("projects")
}`,
          },
          right: {
            label: 'Project.java',
            lang: 'java',
            verify: 'spring',
            file: 'Project.java',
            code: `package com.taskflow.projects;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 10)
    private String code;

    @Column(nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ProjectStatus status = ProjectStatus.ACTIVE;

    @Embedded
    private Money budget;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Project() {} // for Hibernate

    public Project(String code, String name, Instant createdAt) {
        this.code = code;
        this.name = name;
        this.createdAt = createdAt;
    }

    public void rename(String newName) { this.name = newName; }
    public void archive() { this.status = ProjectStatus.ARCHIVED; }
    public void plan(Money budget) { this.budget = budget; }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public ProjectStatus getStatus() { return status; }
    public Money getBudget() { return budget; }
    public Instant getCreatedAt() { return createdAt; }
}

enum ProjectStatus { ACTIVE, ARCHIVED }`,
          },
          note: 'Prisma generates a client from the schema. In JPA the class *is* the schema description, and Hibernate reads its annotations at startup. Boot\'s naming strategy maps `createdAt` to `created_at`, so `@Column(name = ...)` is only needed when the names differ.',
        },
        {
          type: 'list',
          items: [
            '**Field access**: because `@Id` is on a field, Hibernate reads and writes the fields directly. Getters are for your code; no setters are required.',
            '**Behaviour, not setters**: `rename` and `archive` say what happens in the domain. A setter for every field turns the entity into a bag of data anyone can corrupt.',
            '**Not `final`**: Hibernate creates lazy-loading proxies by subclassing the entity, so the class and its public methods must not be `final`.',
            '`@Column(nullable = false, length = 10)` describes the column for schema generation and validation. It is not input validation: use Bean Validation on the request DTO for that (see [Validation](/spring/validation/)).',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Why an entity is not a record',
          text: 'A record is final, immutable, has no no-arg constructor and defines equality as "all fields equal". An entity is the opposite on every point: Hibernate instantiates it empty, fills and changes its fields, subclasses it for proxies, and its identity is the row id. Keep entities as classes, and use [records](/java/records/) for the DTOs and projections around them.',
        },
      ],
    },
    {
      id: 'ids',
      title: 'Identifiers and generation strategies',
      blocks: [
        {
          type: 'p',
          text: '`@GeneratedValue` says who produces the id. The choice matters more than in Prisma, because it changes *when* Hibernate talks to the database.',
        },
        {
          type: 'table',
          head: ['Strategy', 'How it works', 'Trade-off'],
          rows: [
            ['`IDENTITY`', 'An auto-increment / `generated as identity` column. The database assigns the id during the `INSERT`.', 'Simple, matches Prisma\'s `autoincrement()`. Hibernate must run the `INSERT` immediately on `persist` to learn the id, so it can\'t batch inserts.'],
            ['`SEQUENCE`', 'Hibernate calls `next value for tasks_seq` and assigns the id itself before inserting.', 'Allows JDBC batching. By default the sequence increments by **50** and Hibernate hands out 50 ids per round trip, so your migration must create it with `increment by 50`.'],
            ['`UUID`', 'Hibernate generates a `java.util.UUID` in memory (version 4, random).', 'No round trip, safe to expose in URLs, ids known before saving. 16 bytes per key and random index inserts.'],
            ['`AUTO` (the default)', 'Hibernate picks; with Hibernate 7 that means `SEQUENCE` for numeric ids on PostgreSQL.', 'Be explicit instead: the migration has to match it.'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'IdStrategies.java',
          code: `package com.taskflow.projects;

import jakarta.persistence.*;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "tasks")
class Task {
    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "task_ids")
    @SequenceGenerator(name = "task_ids", sequenceName = "tasks_seq", allocationSize = 50)
    private Long id;

    private String title;

    protected Task() {}
}

@Entity
@Table(name = "attachments")
class Attachment {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID) // random, version 4
    private UUID id;

    private String fileName;

    protected Attachment() {}
}

@Entity
@Table(name = "comments")
class Comment {
    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7) // Hibernate: time-ordered UUID
    private UUID id;

    private String body;

    protected Comment() {}
}`,
          highlight: [11, 12, 23, 34],
          caption: '`allocationSize = 50` is the default; writing it out documents the contract with the `CREATE SEQUENCE` in your migration.',
        },
        {
          type: 'p',
          text: 'Hibernate\'s own schema generation, on H2, shows the contract: one sequence per table, named after it, incrementing by 50.',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `-- generated by Hibernate 7.4 for @GeneratedValue(strategy = SEQUENCE) on the tasks entity
create sequence tasks_seq start with 1 increment by 50
create table tasks (id bigint not null, title varchar(255), primary key (id))`,
          caption: 'Seen with `spring.jpa.show-sql=true` against H2. On PostgreSQL the DDL is the same idea.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'A good default for a new API: `IDENTITY` (or `SEQUENCE`) `Long` ids inside the database, plus a UUID or a short code (`TF-42`) when the id is shown to users. If you pick UUIDs as primary keys, prefer the time-ordered version 7 (`@UuidGenerator(style = VERSION_7)`): random version 4 keys scatter inserts across the B-tree index.',
        },
      ],
    },
    {
      id: 'columns-and-types',
      title: 'Columns, enums, dates and embeddables',
      blocks: [
        {
          type: 'p',
          text: 'Every non-static, non-`@Transient` field of an entity is a column. Hibernate infers the SQL type from the Java type; `@Column` adjusts the name, nullability, length, uniqueness and whether the column is part of `INSERT` and `UPDATE` statements (`insertable`, `updatable`).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Enums are stored as numbers by default',
          text: 'Without `@Enumerated`, JPA stores an enum as its **ordinal**: `ACTIVE` is `0`, `ARCHIVED` is `1`. Insert `ON_HOLD` between them one day and every archived project silently becomes on hold. Always write `@Enumerated(EnumType.STRING)`, which stores the name. Renaming a constant then needs a data migration, which is at least visible. See [Enums](/java/enums/).',
        },
        {
          type: 'table',
          head: ['Java type', 'Column type (PostgreSQL)', 'Use for'],
          rows: [
            ['`Instant`', '`timestamp(6) with time zone`', 'A moment: `createdAt`, `completedAt`'],
            ['`LocalDate`', '`date`', 'A calendar date with no time: `dueDate`'],
            ['`LocalDateTime`', '`timestamp(6)`', 'A wall-clock time with no zone; rarely right for events'],
            ['`OffsetDateTime`', '`timestamp(6) with time zone`', 'A moment when the offset matters to the API'],
            ['`BigDecimal`', '`numeric(p, s)`', 'Money and exact decimals (set `precision` and `scale`)'],
          ],
          caption: 'Never `java.util.Date` or `Calendar` in new code. See [Date and time](/java/date-and-time/).',
        },
        {
          type: 'p',
          text: 'An **embeddable** groups several columns into a value object that lives inside the entity\'s table, with no id of its own. Since Jakarta Persistence 3.2 it can be a record, which is exactly what a value like money should be.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Money.java',
          code: `package com.taskflow.projects;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

@Embeddable
public record Money(
        @Column(name = "budget_cents") long cents,
        @Column(name = "budget_currency", length = 3) String currency) {

    public Money {
        if (cents < 0) throw new IllegalArgumentException("Negative amount");
    }

    public static Money mad(long cents) {
        return new Money(cents, "MAD");
    }
}`,
          caption: '`@Embedded private Money budget;` in `Project` adds `budget_cents` and `budget_currency` columns to `projects`. Two `Money` fields in one entity need `@AttributeOverride` to rename the columns of the second.',
        },
      ],
    },
    {
      id: 'persistence-context',
      title: 'The persistence context and entity states',
      blocks: [
        {
          type: 'p',
          text: 'The heart of JPA is the **persistence context**: a per-transaction map from `(entity type, id)` to the one Java object that represents that row. The `EntityManager` (Hibernate\'s `Session`) owns it. In a Spring app you get one persistence context per transaction, opened and closed by `@Transactional` (see [Transactions](/spring/transactions/)).',
        },
        {
          type: 'table',
          head: ['State', 'Meaning', 'How you get there'],
          rows: [
            ['**Transient**', 'A plain object Hibernate knows nothing about', '`new Project(...)`'],
            ['**Managed**', 'In the persistence context; changes are tracked', '`persist`, `find`, a query result, the return value of `merge`'],
            ['**Detached**', 'Has an id, but its persistence context is closed', 'The transaction ended, or `detach`/`clear`'],
            ['**Removed**', 'Scheduled for `DELETE` at the next flush', '`remove` on a managed entity'],
          ],
        },
        {
          type: 'p',
          text: 'Two consequences follow. Inside one transaction, loading the same id twice returns the **same instance** (and the second load runs no SQL). And when the transaction commits, Hibernate compares every managed entity with the snapshot it took when loading it, and writes an `UPDATE` for each one that changed. That is **dirty checking**, and it is why this service has no `save` call:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectService.java',
          code: `package com.taskflow.projects;

import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectService {

    private final EntityManager em;

    public ProjectService(EntityManager em) {
        this.em = em;
    }

    @Transactional
    public void rename(long projectId, String newName) {
        Project project = em.find(Project.class, projectId); // managed
        project.rename(newName);                              // only changes a field
    }                                                         // commit: flush, UPDATE
}`,
          highlight: [18, 19, 20],
          output: `select p1_0.id,p1_0.budget_cents,p1_0.budget_currency,p1_0.code,p1_0.created_at,p1_0.name,p1_0.status from projects p1_0 where p1_0.id=?
update projects set budget_cents=?,budget_currency=?,code=?,name=?,status=? where id=?`,
          caption: 'SQL logged by Hibernate 7.4 with `spring.jpa.show-sql=true`. The `UPDATE` lists every updatable column, not only `name`; `created_at` is missing because it is `updatable = false`.',
        },
        {
          type: 'p',
          text: 'Writing changes is called **flushing**. Hibernate flushes at commit, before running a query whose result could depend on pending changes, and when you call `flush()`. Until then, `persist` and modifications are only in memory, which is why a constraint violation often surfaces at commit time rather than on the line that caused it.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Unexpected updates',
          text: 'A TypeORM or Prisma habit is to load an entity, change it "just to build the response", and return. In JPA that change is written to the database at commit. Map entities to DTOs instead of mutating them for display, and use `@Transactional(readOnly = true)` on read paths, which lets Hibernate skip dirty checking.',
        },
      ],
    },
    {
      id: 'equals-hashcode',
      title: 'equals and hashCode for entities',
      blocks: [
        {
          type: 'p',
          text: 'Within one persistence context, Java identity already equals row identity, so the inherited `Object.equals` works. Problems start when you mix instances from different transactions, or put new entities in a `HashSet`. The tempting fix, `Objects.hash(id)`, breaks as soon as the id is assigned on save: the object\'s hash changes while it sits in a hash bucket.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'EntityHashDemo.java',
          code: `import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class EntityHashDemo {
    static class BadTask {
        Long id; // null until saved
        @Override public boolean equals(Object o) {
            return o instanceof BadTask other && Objects.equals(id, other.id);
        }
        @Override public int hashCode() { return Objects.hash(id); }
    }

    static class GoodTask {
        Long id;
        @Override public boolean equals(Object o) {
            return o instanceof GoodTask other && id != null && id.equals(other.id);
        }
        @Override public int hashCode() { return GoodTask.class.hashCode(); }
    }

    public static void main(String[] args) {
        var bad = new BadTask();
        Set<BadTask> badSet = new HashSet<>(Set.of(bad));
        bad.id = 42L; // what persist does
        System.out.println("bad still found: " + badSet.contains(bad));

        var good = new GoodTask();
        Set<GoodTask> goodSet = new HashSet<>(Set.of(good));
        good.id = 42L;
        System.out.println("good still found: " + goodSet.contains(good));
        System.out.println("two new tasks equal: " + new GoodTask().equals(new GoodTask()));
    }
}`,
          output: `bad still found: false
good still found: true
two new tasks equal: false`,
          caption: 'A constant hash code makes every entity land in the same bucket. That is fine for the small sets an entity holds, and it never changes.',
        },
        {
          type: 'p',
          text: 'The rules for the id-based version: two entities are equal only if both have an id and the ids match; two unsaved entities are never equal; the hash code never changes. Use `instanceof` rather than `getClass() ==`, because a Hibernate proxy is a subclass of your entity, and read the other side\'s id through its getter, because a proxy\'s fields are empty until it is initialised.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Label.java',
          code: `package com.taskflow.projects;

import jakarta.persistence.*;

@Entity
@Table(name = "labels")
public class Label {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 40)
    private String name;

    protected Label() {}

    public Label(String name) { this.name = name; }

    public Long getId() { return id; }
    public String getName() { return name; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Label other)) return false;
        return id != null && id.equals(other.getId());
    }

    @Override
    public int hashCode() {
        return Label.class.hashCode();
    }

    @Override
    public String toString() {
        return "Label[id=" + id + ", name=" + name + "]"; // no associations here
    }
}`,
          highlight: [26, 27, 28, 32, 33],
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'The Hibernate guide\'s own advice is that you may not need `equals`/`hashCode` at all; implement them when entities go into `Set`s or are compared across transactions. A **natural key** that never changes (an ISO country code, a project `code` if it is immutable) is an even better basis. Never include lazy associations in `equals`, `hashCode` or `toString`: you would trigger queries, or recursion between two sides of a relationship. Lombok\'s `@Data` does exactly that, which is why it is banned on entities in most teams.',
        },
      ],
    },
    {
      id: 'ddl-auto',
      title: 'ddl-auto, and why production uses migrations',
      blocks: [
        {
          type: 'p',
          text: 'Hibernate can create the schema from your entities. Boot exposes it as `spring.jpa.hibernate.ddl-auto` (a shortcut for `hibernate.hbm2ddl.auto`). Its default is `create-drop` for an embedded database such as H2 when no Flyway or Liquibase is on the classpath, and `none` otherwise.',
        },
        {
          type: 'table',
          head: ['Value', 'What Hibernate does at startup', 'Where it belongs'],
          rows: [
            ['`create-drop`', 'Drops and creates every table; drops them again on shutdown', 'Throwaway demos and some tests'],
            ['`create`', 'Drops and creates, keeps data until next start', 'Rarely useful'],
            ['`update`', 'Adds missing tables and columns; never drops or renames, never fixes types', 'Nowhere you care about the data'],
            ['`validate`', 'Compares entities with the schema; fails startup on a missing table or column', 'Every environment that uses migrations'],
            ['`none`', 'Nothing', 'Production, if you prefer no check at all'],
          ],
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  jpa:
    hibernate:
      ddl-auto: validate      # Flyway owns the schema, Hibernate only checks it
    open-in-view: false       # see "Fetching and the N+1 problem"
    show-sql: false           # true locally to see every statement`,
        },
        {
          type: 'p',
          text: '`update` is the JPA equivalent of `prisma db push`: handy while prototyping, unsafe for a shared database. It cannot rename a column (it adds a new empty one), it does not drop anything, it leaves no history, and two instances starting at once can race. Production schemas change through reviewed, versioned SQL scripts that run in the same order everywhere: that is [Database migrations with Flyway](/spring/flyway-migrations/), Java\'s `prisma migrate`.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Use `ddl-auto` once to *draft* SQL: run against an empty H2 with `show-sql`, copy the `create table` statements into `V1__init.sql`, then fix them by hand (real types, constraints, indexes, names). From then on, migrations are the source of truth and `validate` catches entities that drift from them.',
        },
      ],
    },
  ],
  takeaways: [
    'JPA is the specification, Hibernate the implementation that generates SQL, Spring Data the repository layer, and Boot wires them together.',
    'An entity is a non-final class with `@Entity`, an `@Id` and a no-arg constructor; expose behaviour (`rename`, `archive`) rather than setters, and keep records for DTOs.',
    'Pick the id strategy on purpose: `IDENTITY` is simple, `SEQUENCE` allows batching (and increments by 50), UUIDs suit public ids; always map enums with `EnumType.STRING`.',
    'Managed entities live in a per-transaction persistence context; changes to them are flushed automatically by dirty checking, without a `save` call.',
    'If you override `equals`/`hashCode`, base equality on a non-null id or an immutable natural key and keep `hashCode` constant.',
    'Let Flyway own the schema and set `ddl-auto` to `validate`; `update` is a prototyping tool.',
  ],
  interview: [
    {
      q: 'What is the difference between JPA, Hibernate and Spring Data JPA?',
      a: 'JPA (Jakarta Persistence) is a specification: the annotations, the `EntityManager` API and JPQL. Hibernate is the most used implementation of it, and the default in Spring Boot; it does the real work of generating SQL, dirty checking and lazy loading, and adds extensions of its own. Spring Data JPA sits on top and generates repository implementations from interfaces, including queries derived from method names. In a Spring Boot app you write repositories with Spring Data, map entities with JPA annotations, and tune behaviour with Hibernate properties.',
    },
    {
      q: 'What is the persistence context, and what is dirty checking?',
      a: 'The persistence context is the first-level cache attached to an `EntityManager`, usually one per transaction: it holds exactly one managed instance per row it has loaded. At flush time, normally at commit or before a query, Hibernate compares each managed entity with the snapshot taken when it was loaded and issues `UPDATE` statements for those that changed. That is why changing a field of a loaded entity inside a `@Transactional` method is enough to update the row, with no `save` call.',
    },
    {
      q: 'What are the entity states in JPA?',
      a: 'Transient: created with `new`, unknown to Hibernate. Managed: attached to an open persistence context, so changes are tracked; you get there with `persist`, `find`, a query, or the result of `merge`. Detached: it has an id but its persistence context has closed, for example after the transaction ended; changes to it are not tracked until you `merge` it, which copies its state onto a managed instance. Removed: scheduled for deletion at the next flush.',
    },
    {
      q: 'IDENTITY or SEQUENCE for ids with Hibernate?',
      a: 'With `IDENTITY` the database assigns the id during the insert, so Hibernate has to execute the insert as soon as you persist and cannot batch inserts. With `SEQUENCE` Hibernate fetches ids from a sequence, by default 50 at a time with the pooled optimizer, so it can assign ids in memory and batch inserts. On PostgreSQL `SEQUENCE` is the more scalable choice; `IDENTITY` is simpler and fine for most CRUD APIs. Whatever you pick, the migration must match it, including the sequence increment.',
    },
  ],
  quiz: [
    {
      q: 'A `Task` entity has `private TaskStatus status;` with no annotation. What is stored in the column?',
      options: [
        'The enum name, for example `TODO`',
        'The ordinal, for example `0`',
        'A PostgreSQL enum type created by Hibernate',
        'Nothing: enums need a converter',
      ],
      answer: 1,
      explain: 'The JPA default is `EnumType.ORDINAL`. That is why you add `@Enumerated(EnumType.STRING)`: with ordinals, reordering or inserting a constant silently changes the meaning of existing rows.',
    },
    {
      q: 'Inside a `@Transactional` method you load a project with `em.find`, call `project.rename("Billing")` and return. What happens?',
      options: [
        'Nothing is written, because `save` was never called',
        'An `UPDATE` is executed when the transaction commits',
        'An exception, because the entity was modified outside a repository',
        'The change is written only if the entity has a `@Version` field',
      ],
      answer: 1,
      explain: 'The entity is managed, so dirty checking detects the change at flush time and writes it. The Prisma intuition "no call, no write" does not apply to a stateful ORM.',
    },
    {
      q: 'Which `equals`/`hashCode` implementation is safe for an entity with a generated id?',
      options: [
        '`Objects.hash(id)` and `Objects.equals(id, other.id)`',
        'Lombok `@Data`',
        'Equal when both ids are non-null and equal; `hashCode` returns a constant',
        'All fields compared, like a record',
      ],
      answer: 2,
      explain: 'The id is null before saving, so a hash based on it changes when the entity is persisted and the object gets lost in a `HashSet`. All-fields equality changes whenever the entity changes, and `@Data` also pulls lazy associations into `equals` and `toString`.',
    },
    {
      q: 'Which `spring.jpa.hibernate.ddl-auto` value fits an app whose schema is managed by Flyway?',
      options: ['`update`', '`create-drop`', '`validate`', '`create`'],
      answer: 2,
      explain: '`validate` checks the entities against the schema Flyway built and fails fast on a mismatch, without changing anything. `update` would compete with Flyway, and it cannot rename or drop anything anyway.',
    },
  ],
  sources: [
    { title: 'Spring Boot reference: SQL databases (JPA and Spring Data JPA)', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html' },
    { title: 'Spring Boot how-to: database initialization (ddl-auto defaults)', url: 'https://docs.spring.io/spring-boot/how-to/data-initialization.html' },
    { title: 'Hibernate ORM 7.4 User Guide', url: 'https://docs.hibernate.org/orm/7.4/userguide/html_single/' },
    { title: 'Spring Data JPA reference: persisting entities', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html' },
    { title: 'Jakarta Persistence 3.2 specification', url: 'https://jakarta.ee/specifications/persistence/3.2/' },
  ],
  related: ['spring/spring-data-repositories', 'spring/relationships', 'spring/transactions', 'spring/flyway-migrations', 'java/equals-hashcode-tostring'],
  glossary: [
    {
      term: 'Entity',
      definition: 'A class annotated with `@Entity` whose instances are mapped to rows of a table and identified by an `@Id`.',
    },
    {
      term: 'Persistence context',
      definition: 'The set of managed entity instances attached to an `EntityManager`, with at most one instance per row; usually one per transaction.',
    },
    {
      term: 'Dirty checking',
      definition: 'Hibernate comparing managed entities with their loaded snapshot at flush time and issuing `UPDATE`s for the ones that changed.',
    },
    {
      term: 'Embeddable',
      definition: 'A value type (`@Embeddable`, possibly a record) whose fields are stored as columns of the owning entity\'s table.',
    },
  ],
};

export default lesson;

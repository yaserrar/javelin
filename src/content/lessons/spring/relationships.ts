import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'relationships',
  title: 'Relationships',
  summary: 'Map TaskFlow\'s projects, tasks, labels and members with @ManyToOne, @OneToMany and @ManyToMany: the owning side, helper methods, cascades and orphanRemoval, why every to-one should be LAZY, when a join entity beats @ManyToMany, and why entities with relations make bad JSON.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Map a foreign key with `@ManyToOne` and `@JoinColumn`, and its mirror with `@OneToMany(mappedBy)`',
    'Explain the owning side and keep both sides in sync with helper methods',
    'Choose cascade types and `orphanRemoval` deliberately, and know their SQL cost',
    'Replace `@ManyToMany` with a join entity when the link has data of its own',
    'Avoid infinite recursion and lazy-loading errors by returning DTOs, not entities',
  ],
  prerequisites: ['spring/jpa-entities', 'spring/spring-data-repositories'],
  sections: [
    {
      id: 'owning-side',
      title: 'Foreign keys and the owning side',
      blocks: [
        {
          type: 'p',
          text: 'In the database a relationship is one thing: a `project_id` column in `tasks`. In Java you can see it from both ends, `task.getProject()` and `project.getTasks()`. JPA needs to know which of the two fields controls the column. That one is the **owning side**; the other is the **inverse side**, declared with `mappedBy` and ignored when Hibernate writes SQL.',
        },
        {
          type: 'compare',
          title: 'A task belongs to a project',
          left: {
            label: 'schema.prisma',
            lang: 'ts',
            code: `model Project {
  id    BigInt @id @default(autoincrement())
  name  String
  tasks Task[]                 // virtual, no column
}

model Task {
  id        BigInt  @id @default(autoincrement())
  title     String
  projectId BigInt  @map("project_id")
  project   Project @relation(fields: [projectId], references: [id])
}`,
          },
          right: {
            label: 'Task.java',
            lang: 'java',
            verify: 'spring',
            file: 'Task.java',
            code: `package com.taskflow.projects;

import jakarta.persistence.*;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "tasks")
public class Task {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    // Owning side: this field controls tasks.project_id
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @ManyToMany
    @JoinTable(name = "task_labels",
            joinColumns = @JoinColumn(name = "task_id"),
            inverseJoinColumns = @JoinColumn(name = "label_id"))
    private Set<Label> labels = new HashSet<>();

    protected Task() {}

    public Task(String title) { this.title = title; }

    void setProject(Project project) { this.project = project; } // used by Project's helpers

    public void addLabel(Label label) { labels.add(label); }
    public void removeLabel(Label label) { labels.remove(label); }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public Project getProject() { return project; }
    public Set<Label> getLabels() { return Set.copyOf(labels); }
}`,
          },
          note: 'Prisma\'s `@relation(fields: ...)` side is JPA\'s owning side, and `tasks Task[]` is the `mappedBy` side. The difference: Prisma writes the foreign key from `projectId` or `connect`; JPA writes it only from the `project` field.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Setting only the inverse side',
          text: 'Add a task to `project.getTasks()` without setting `task.project` and Hibernate inserts the task with `project_id = null` (or fails on the `NOT NULL` constraint). The collection is a read-only mirror for writes. That is why the next sections add helper methods that set both sides at once.',
        },
      ],
    },
    {
      id: 'many-to-one',
      title: '@ManyToOne: make it LAZY',
      blocks: [
        {
          type: 'p',
          text: '`@ManyToOne` maps the foreign key column; `@JoinColumn` names it (the default would be `project_id` anyway, from the field name plus the referenced id). `optional = false` tells Hibernate the column is never null, which lets it use inner joins.',
        },
        {
          type: 'table',
          head: ['Annotation', 'Default fetch', 'What you should use'],
          rows: [
            ['`@ManyToOne`', '**EAGER**', '`fetch = FetchType.LAZY`'],
            ['`@OneToOne`', '**EAGER**', '`LAZY` (on the owning side)'],
            ['`@OneToMany`', 'LAZY', 'Keep LAZY'],
            ['`@ManyToMany`', 'LAZY', 'Keep LAZY'],
          ],
          caption: 'The JPA defaults: to-one associations are eager, collections are lazy.',
        },
        {
          type: 'p',
          text: '**EAGER** means "whenever you load a task, load its project too, always". On `findById` Hibernate adds a join; on a query such as `findAll()` it runs the query, then one extra `SELECT` per distinct project to honour the promise. You pay that on every screen, including those that never show the project, and you cannot turn eager loading off for one query. **LAZY** puts a proxy in the field and loads the project only if you call a method on it; when a query does need the project, you ask for it explicitly with a fetch join (see [Fetching and the N+1 problem](/spring/fetching-and-n-plus-one/)).',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Every association LAZY, fetch per use case',
          text: 'Mapping decides what *can* be loaded; each query decides what *is* loaded. Write `fetch = FetchType.LAZY` on every `@ManyToOne` and `@OneToOne`, the line reviewers look for first in a JPA codebase.',
        },
      ],
    },
    {
      id: 'one-to-many',
      title: '@OneToMany(mappedBy) and helper methods',
      blocks: [
        {
          type: 'p',
          text: 'The collection side is optional. Many entities only need the `@ManyToOne`: you get a project\'s tasks with `taskRepository.findByProjectId(id)` or a paginated query, which is often better than loading a collection of unknown size. Add `@OneToMany` when the project really owns its tasks as an aggregate: created with it, changed through it, deleted with it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Project.java',
          code: `package com.taskflow.projects;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<Task> tasks = new ArrayList<>();

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ProjectMember> members = new ArrayList<>();

    protected Project() {}

    public Project(String name) { this.name = name; }

    public Task addTask(String title) {
        var task = new Task(title);
        tasks.add(task);
        task.setProject(this); // both sides, every time
        return task;
    }

    public void removeTask(Task task) {
        tasks.remove(task);
        task.setProject(null);
    }

    public void addMember(AppUser user, ProjectRole role, java.time.Instant joinedAt) {
        members.add(new ProjectMember(this, user, role, joinedAt));
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public List<Task> getTasks() { return Collections.unmodifiableList(tasks); }
    public List<ProjectMember> getMembers() { return Collections.unmodifiableList(members); }
}`,
          highlight: [20, 21, 31, 32, 33, 34, 35, 38, 39, 40, 41],
          caption: '`mappedBy = "project"` names the field in `Task` that owns the relationship. Returning an unmodifiable view forces callers through `addTask`/`removeTask`.',
        },
        {
          type: 'list',
          items: [
            'Initialise collections (`= new ArrayList<>()`), never leave them `null`, and never replace the collection object Hibernate gave you (`this.tasks = newList`): Hibernate tracks changes through its own collection wrapper.',
            'Without `mappedBy`, a `@OneToMany` is **unidirectional** and Hibernate maps it with an extra join table (`projects_tasks`), which is rarely what you want. Add `@JoinColumn(name = "project_id")` if you really need a unidirectional one-to-many.',
            '`@OrderBy("id")` sorts the collection in SQL when it is loaded. `List` versus `Set` matters for `@ManyToMany` (next sections) much more than here.',
          ],
        },
      ],
    },
    {
      id: 'cascade-and-orphans',
      title: 'Cascades and orphanRemoval',
      blocks: [
        {
          type: 'p',
          text: 'A **cascade** propagates an `EntityManager` operation from a parent to the entities in an association. With `cascade = CascadeType.ALL` on `Project.tasks`, persisting a new project also persists the tasks you added with `addTask`, and removing the project removes them.',
        },
        {
          type: 'table',
          head: ['Setting', 'Effect'],
          rows: [
            ['`PERSIST`', '`persist(project)` also persists new tasks in the collection'],
            ['`MERGE`', '`merge(project)` also merges the tasks'],
            ['`REMOVE`', '`remove(project)` also removes each task (one `DELETE` per task)'],
            ['`REFRESH`, `DETACH`', 'Propagate `refresh` and `detach`'],
            ['`ALL`', 'All of the above'],
            ['`orphanRemoval = true`', 'A task *removed from the collection* is deleted, even though the project lives on'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectCommands.java',
          code: `package com.taskflow.projects;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

interface ProjectRepository extends JpaRepository<Project, Long> {}

@Service
public class ProjectCommands {

    private final ProjectRepository projects;

    public ProjectCommands(ProjectRepository projects) {
        this.projects = projects;
    }

    @Transactional
    public Long createWithBacklog(String name) {
        var project = new Project(name);
        project.addTask("Write the README");
        project.addTask("Set up CI");
        return projects.save(project).getId(); // one save: cascade PERSIST inserts the tasks
    }

    @Transactional
    public void dropFirstTask(Long projectId) {
        var project = projects.findById(projectId).orElseThrow();
        project.removeTask(project.getTasks().getFirst()); // orphanRemoval: DELETE at commit
    }
}`,
          output: `-- createWithBacklog
insert into projects (name,id) values (?,default)
insert into tasks (project_id,title,id) values (?,?,default)
insert into tasks (project_id,title,id) values (?,?,default)
-- dropFirstTask
select p1_0.id,p1_0.name from projects p1_0 where p1_0.id=?
select t1_0.project_id,t1_0.id,t1_0.title from tasks t1_0 where t1_0.project_id=? order by t1_0.id
delete from task_labels where task_id=?
delete from tasks where id=?`,
          caption: 'SQL logged by Hibernate 7.4. Removing the task also cleans up its rows in the `task_labels` join table.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Cascades go from parent to child only',
          text: 'Never put `cascade = CascadeType.REMOVE` (or `ALL`) on a `@ManyToOne`: deleting one task would delete its project, and through the project\'s cascade every other task. Also remember that cascaded removal loads the whole collection and deletes rows one by one; for a project with 20,000 tasks, use a bulk `delete` query or `ON DELETE CASCADE` on the foreign key in your migration.',
        },
      ],
    },
    {
      id: 'many-to-many',
      title: '@ManyToMany, and why a join entity is often better',
      blocks: [
        {
          type: 'p',
          text: 'Tasks have labels and a label is on many tasks: a `task_labels` table with two foreign keys. `@ManyToMany` with `@JoinTable` (in `Task` above) maps it without a Java class for the link. Use a `Set`. With a `List`, Hibernate treats the collection as a "bag" with no identity per row: removing one label from a task with three makes it delete all three rows and insert two back. With a `Set`, it deletes exactly one row.',
        },
        {
          type: 'code',
          lang: 'sql',
          code: `-- task.removeLabel(...) with List<Label> labels
delete from task_labels where task_id=?
insert into task_labels (task_id,label_id) values (?,?)
insert into task_labels (task_id,label_id) values (?,?)

-- the same with Set<Label> labels
delete from task_labels where task_id=? and label_id=?`,
          caption: 'Observed with Hibernate 7.4 on H2.',
        },
        {
          type: 'p',
          text: 'The moment the link carries data, `@ManyToMany` stops fitting. Project membership has a role and a join date; you will soon want "members who joined this month" or "remove Karim\'s admin role". Model the link as an entity with two `@ManyToOne`s. It is also easier to query, paginate and audit.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectMember.java',
          code: `package com.taskflow.projects;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "project_members",
        uniqueConstraints = @UniqueConstraint(columnNames = {"project_id", "user_id"}))
public class ProjectMember {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id")
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private AppUser user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ProjectRole role;

    @Column(nullable = false)
    private Instant joinedAt;

    protected ProjectMember() {}

    ProjectMember(Project project, AppUser user, ProjectRole role, Instant joinedAt) {
        this.project = project;
        this.user = user;
        this.role = role;
        this.joinedAt = joinedAt;
    }

    public void promote() { this.role = ProjectRole.ADMIN; }

    public AppUser getUser() { return user; }
    public ProjectRole getRole() { return role; }
    public Instant getJoinedAt() { return joinedAt; }
}

enum ProjectRole { VIEWER, MEMBER, ADMIN }

@Entity
@Table(name = "users")
class AppUser {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String displayName;

    protected AppUser() {}

    public Long getId() { return id; }
    public String getDisplayName() { return displayName; }
}

@Entity
@Table(name = "labels")
class Label {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 40)
    private String name;

    protected Label() {}

    public Long getId() { return id; }
    public String getName() { return name; }
}`,
          highlight: [15, 16, 17, 19, 20, 21],
          caption: 'The surrogate `id` keeps the mapping simple; the unique constraint still forbids the same user twice in a project. A composite key with `@EmbeddedId` and `@MapsId` is the alternative when you want `(project_id, user_id)` as the primary key.',
        },
      ],
    },
    {
      id: 'dtos-not-entities',
      title: 'Returning relations from an API: DTOs, not entities',
      blocks: [
        {
          type: 'p',
          text: 'Return a `Project` from a controller and Jackson walks every getter: `tasks`, then each task\'s `project`, then its `tasks` again. Jackson 3 (Boot 4) stops the loop with a limit rather than a stack overflow, but the request still fails. And if the transaction is over, the first lazy proxy it touches fails too.',
        },
        {
          type: 'code',
          lang: 'text',
          code: `tools.jackson.core.exc.StreamConstraintsException: Document nesting depth (501) exceeds
the maximum allowed (500, from \`StreamWriteConstraints.getMaxNestingDepth()\`)
(through reference chain: Project["tasks"]->ArrayList[0]->Task["project"]->Project["tasks"]->...)

tools.jackson.databind.DatabindException: Could not initialize proxy [com.taskflow.projects.Project#1] - no session`,
          caption: 'The two errors Jackson 3.1 raised when serialising these entities directly: a bidirectional cycle, then a lazy proxy outside a transaction.',
        },
        {
          type: 'p',
          text: 'Annotations such as `@JsonIgnore` or `@JsonManagedReference`/`@JsonBackReference` hide the symptom, but they tie your HTTP contract to the table layout and keep the lazy-loading problem. The fix is the one from [DTOs and mapping](/spring/dtos-and-mapping/): map entities to records inside a read-only transaction, choosing exactly which relations the response contains.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectQueries.java',
          code: `package com.taskflow.projects;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

record TaskItem(Long id, String title, List<String> labels) {}

record ProjectDetails(Long id, String name, List<TaskItem> tasks) {}

@Service
public class ProjectQueries {

    private final ProjectRepository projects;

    public ProjectQueries(ProjectRepository projects) {
        this.projects = projects;
    }

    @Transactional(readOnly = true)
    public ProjectDetails details(Long projectId) {
        var project = projects.findById(projectId).orElseThrow();
        var tasks = project.getTasks().stream()
                .map(t -> new TaskItem(
                        t.getId(),
                        t.getTitle(),
                        t.getLabels().stream().map(Label::getName).sorted().toList()))
                .toList();
        return new ProjectDetails(project.getId(), project.getName(), tasks);
    }
}`,
          caption: 'The records are plain data, so Jackson can\'t loop or hit a proxy. This version still runs one query per task for the labels: the next lesson fixes that.',
        },
      ],
    },
  ],
  takeaways: [
    'The `@ManyToOne` side owns the foreign key; `@OneToMany(mappedBy = ...)` is a mirror that Hibernate ignores when writing.',
    'Keep both sides in sync with helper methods (`addTask`, `removeTask`) and expose collections read-only.',
    'Write `fetch = FetchType.LAZY` on every `@ManyToOne` and `@OneToOne`: their default is EAGER.',
    'Cascade only from parent to child; `orphanRemoval` deletes children removed from the collection, one statement per row.',
    'Use a `Set` for `@ManyToMany`, and switch to a join entity as soon as the link has its own data.',
    'Never serialise entities with relations; map them to DTO records inside a transaction.',
  ],
  interview: [
    {
      q: 'What is the owning side of a relationship, and why does it matter?',
      a: 'It is the side whose field maps the foreign key column, normally the `@ManyToOne` (or the side without `mappedBy` in a one-to-one or many-to-many). Hibernate only looks at the owning side when it writes SQL, so if you add a child to the parent\'s `@OneToMany(mappedBy)` collection without setting the child\'s parent field, the foreign key is written as null. That is why bidirectional associations get helper methods that update both sides.',
    },
    {
      q: 'Why should `@ManyToOne` be lazy?',
      a: 'Its JPA default is EAGER, which means the associated entity is always loaded: with a join on `find`, and with an extra select per distinct parent after a query, so a list of tasks can trigger many project queries even when nobody needs them. Eager loading can\'t be switched off per query, while lazy loading can be switched on per query with a fetch join or an entity graph. So I map every to-one association as LAZY and fetch what each use case needs.',
    },
    {
      q: 'What is the difference between `CascadeType.REMOVE` and `orphanRemoval = true`?',
      a: 'Both delete children, in different situations. `CascadeType.REMOVE` deletes the children when the parent itself is removed. `orphanRemoval` also deletes a child when it is removed from the parent\'s collection, or when the reference to it is set to null, while the parent stays. It fits compositions such as an order and its lines, where a child can\'t exist without its parent.',
    },
    {
      q: 'When would you avoid `@ManyToMany`?',
      a: 'As soon as the association has attributes, such as a member\'s role and join date in a project, because a `@ManyToMany` join table cannot hold them. I then map the join table as an entity with two `@ManyToOne` associations, which can also be queried, paginated and constrained directly. Even for plain links I use a `Set` rather than a `List`, because Hibernate rewrites a whole `List`-based join table collection on a single removal.',
    },
  ],
  quiz: [
    {
      q: 'You run `project.getTasks().add(task); taskRepository.save(task);` where `tasks` is `@OneToMany(mappedBy = "project")` and `task.project` was never set. What is stored in `tasks.project_id`?',
      options: ['The project\'s id', '`null`', 'Hibernate throws `TransientObjectException`', 'It depends on the cascade setting'],
      answer: 1,
      explain: 'The `mappedBy` collection is the inverse side and is ignored for writes. Only `task.project`, the owning side, sets the column. Cascade settings decide which entities are persisted, not which foreign key is written. (With `optional = false` or a `NOT NULL` column, as in this lesson\'s `Task`, the null makes the insert fail instead.)',
    },
    {
      q: 'What is the default fetch type of `@ManyToOne`?',
      options: ['`LAZY`', '`EAGER`', 'It depends on the database dialect', '`LAZY` in Hibernate, `EAGER` in EclipseLink'],
      answer: 1,
      explain: 'JPA makes to-one associations (`@ManyToOne`, `@OneToOne`) EAGER and collections LAZY by default. Hibernate follows the specification, so you have to write `FetchType.LAZY` yourself.',
    },
    {
      q: 'A task has three labels in a `@ManyToMany List<Label>`. You remove one. What SQL does Hibernate run on the join table?',
      options: [
        'One `DELETE ... where task_id=? and label_id=?`',
        'A `DELETE` of all the task\'s rows, then two `INSERT`s',
        'An `UPDATE` of the removed row',
        'Nothing until `orphanRemoval` is enabled',
      ],
      answer: 1,
      explain: 'A `List` without an index column is a bag: Hibernate cannot identify a single row, so it recreates the collection. With a `Set` it deletes exactly the removed pair.',
    },
    {
      q: 'Which mapping is dangerous?',
      options: [
        '`@OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)` on `Project.tasks`',
        '`@ManyToOne(fetch = FetchType.LAZY, cascade = CascadeType.REMOVE)` on `Task.project`',
        '`@ManyToMany Set<Label> labels` on `Task`',
        '`@ManyToOne(fetch = FetchType.LAZY, optional = false)` on `Task.project`',
      ],
      answer: 1,
      explain: 'Cascading removal from a child to its parent means deleting one task deletes the whole project, and with the project\'s own cascade every sibling task. The other mappings are standard.',
    },
  ],
  sources: [
    { title: 'Hibernate ORM 7.4 User Guide: associations', url: 'https://docs.hibernate.org/orm/7.4/userguide/html_single/' },
    { title: 'Jakarta Persistence 3.2 specification', url: 'https://jakarta.ee/specifications/persistence/3.2/' },
    { title: 'Hibernate ORM 7.0 migration guide (persist and cascade changes)', url: 'https://docs.hibernate.org/orm/7.0/migration-guide/' },
    { title: 'Spring Boot reference: SQL databases', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html' },
  ],
  related: ['spring/jpa-entities', 'spring/fetching-and-n-plus-one', 'spring/dtos-and-mapping', 'spring/flyway-migrations'],
  glossary: [
    {
      term: 'Owning side',
      definition: 'The side of a JPA relationship whose field maps the foreign key; Hibernate reads only this side when writing.',
    },
    {
      term: 'Cascade',
      definition: 'Propagation of an `EntityManager` operation (persist, merge, remove...) from an entity to the entities it references.',
    },
    {
      term: 'Orphan removal',
      definition: 'Deleting a child entity when it is removed from its parent\'s collection (`orphanRemoval = true`).',
    },
    {
      term: 'Join entity',
      definition: 'An entity mapped to a link table, with two `@ManyToOne` associations, used instead of `@ManyToMany` when the link has data.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'pagination-and-sorting',
  title: 'Pagination and sorting',
  summary: 'Page through TaskFlow\'s tasks with Pageable, Page and Slice, bind page, size and sort from the query string safely, return a stable JSON shape with PagedModel, understand what counting and deep offsets cost, and switch to keyset pagination with Window and ScrollPosition.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Use `Pageable`, `PageRequest.of` and `Sort` with repository methods, and choose between `Page` and `Slice`',
    'Bind `page`, `size` and `sort` in a controller, with defaults, a maximum page size and a sort whitelist',
    'Return a stable JSON shape with `PagedModel` and the `VIA_DTO` serialization mode',
    'Explain the cost of the count query and of large offsets',
    'Implement cursor pagination with Spring Data\'s `Window` and `ScrollPosition`',
  ],
  prerequisites: ['spring/spring-data-repositories', 'spring/request-data'],
  sections: [
    {
      id: 'pageable-and-page',
      title: 'Pageable, Page and Slice',
      blocks: [
        {
          type: 'p',
          text: 'In Prisma you paginate with `skip` and `take` and run a separate `count` if you need the total. Spring Data packs the request into a **`Pageable`** (page number, page size, sort) and the answer into a **`Page<T>`** (the content plus the total). Page numbers are **zero-based**: `PageRequest.of(0, 20)` is the first page.',
        },
        {
          type: 'compare',
          title: 'Page 3 of a project\'s tasks, 20 per page, newest first',
          left: {
            label: 'Prisma',
            lang: 'ts',
            code: `const where = { projectId };
const [items, total] = await prisma.$transaction([
  prisma.task.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: 2 * 20,
    take: 20,
  }),
  prisma.task.count({ where }),
]);`,
          },
          right: {
            label: 'Spring Data',
            lang: 'java',
            verify: 'spring',
            file: 'TaskPages.java',
            code: `package com.taskflow.paging;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskPages {
    private final TaskRepository tasks;

    public TaskPages(TaskRepository tasks) { this.tasks = tasks; }

    @Transactional(readOnly = true)
    public Page<TaskItem> thirdPage(Long projectId) {
        Pageable pageable = PageRequest.of(2, 20,
                Sort.by("createdAt").descending().and(Sort.by("id").descending()));
        return tasks.findByProjectId(projectId, pageable)
                .map(TaskItem::from); // Page<Task> to Page<TaskItem>, totals kept
    }
}`,
          },
          note: 'The repository runs both queries for you. Always sort on something unique at the end (`id`): with ties, the database may order equal rows differently on each query and an item can show up on two pages, or none.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepository.java',
          code: `package com.taskflow.paging;

import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Slice;
import org.springframework.data.domain.Window;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TaskRepository extends JpaRepository<Task, Long> {

    Page<Task> findByProjectId(Long projectId, Pageable pageable);

    Slice<Task> findByProjectIdAndStatus(Long projectId, TaskStatus status, Pageable pageable);

    @Query(value = "select t from Task t where t.project.id = :projectId and t.title ilike %:text%",
           countQuery = "select count(t) from Task t where t.project.id = :projectId and t.title ilike %:text%")
    Page<Task> search(Long projectId, String text, Pageable pageable);

    // keyset pagination, last section
    Window<Task> findByProjectIdOrderByIdDesc(Long projectId, ScrollPosition position, Limit limit);
}`,
          caption: '`findAll(Pageable)` comes from `JpaRepository`. `countQuery` lets you give a cheaper count than the one derived from a complex query.',
        },
        {
          type: 'table',
          head: ['Return type', 'Queries', 'Knows', 'Use for'],
          rows: [
            ['`Page<T>`', 'content + `count(*)`', '`getTotalElements()`, `getTotalPages()`', 'Tables with page numbers'],
            ['`Slice<T>`', 'content only, fetching `size + 1` rows', '`hasNext()`', '"Load more" buttons, infinite scroll'],
            ['`List<T>`', 'content only', 'Nothing about other pages', 'A sorted, limited list (`findTop10By...`)'],
            ['`Window<T>`', 'content only, keyset or offset', '`hasNext()`, `positionAt(i)`', 'Cursor-based APIs, large tables'],
          ],
        },
        {
          type: 'code',
          lang: 'sql',
          code: `-- Page, page 1 of size 2: content, then the count
select t1_0.id,... from tasks t1_0 where t1_0.project_id=? order by ... offset ? rows fetch first ? rows only
select count(t1_0.id) from tasks t1_0 where t1_0.project_id=?

-- Page, page 0 of size 20, only 5 rows: no offset, and the count is skipped (the total is known)
select t1_0.id,... from tasks t1_0 where t1_0.project_id=? order by ... fetch first ? rows only

-- Slice of size 2: one query, limit bound to 3
select t1_0.id,... from tasks t1_0 where t1_0.project_id=? and t1_0.status=? fetch first ? rows only`,
          caption: 'Observed with Hibernate 7.4 on H2 and the bind values logged by `org.hibernate.orm.jdbc.bind`.',
        },
        {
          type: 'p',
          text: 'The domain types used here are a reduced version of the TaskFlow model from the previous lessons:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.taskflow.paging;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "tasks")
public class Task {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TaskStatus status = TaskStatus.TODO;

    @Column(nullable = false)
    private Instant createdAt;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id")
    private Project project;

    protected Task() {}

    public Task(Project project, String title, Instant createdAt) {
        this.project = project;
        this.title = title;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public TaskStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
}

@Entity
@Table(name = "projects")
class Project {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    protected Project() {}

    Project(String name) { this.name = name; }

    public Long getId() { return id; }
}

enum TaskStatus { TODO, IN_PROGRESS, DONE }

record TaskItem(Long id, String title, TaskStatus status, Instant createdAt) {
    static TaskItem from(Task task) {
        return new TaskItem(task.getId(), task.getTitle(), task.getStatus(), task.getCreatedAt());
    }
}`,
        },
      ],
    },
    {
      id: 'controller-binding',
      title: 'Binding page, size and sort in a controller',
      blocks: [
        {
          type: 'p',
          text: 'With Spring Data on the classpath, Boot registers an argument resolver: declare a `Pageable` parameter and Spring MVC builds it from the `page`, `size` and `sort` query parameters. `sort` can repeat, and takes `property,direction`. `@PageableDefault` sets what an empty query string means.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET /api/projects/1/tasks?page=0&size=20&sort=createdAt,desc&sort=id,desc
# -> Page request [number: 0, size 20, sort: createdAt: DESC,id: DESC]

GET /api/projects/1/tasks?size=5000
# -> size silently capped at spring.data.web.pageable.max-page-size (default 2000)

GET /api/projects/1/tasks?page=-1&size=0
# -> invalid values fall back to the defaults: page 0, the @PageableDefault size`,
          caption: 'Behaviour checked against Spring Data 4.2.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.taskflow.paging;

import java.util.Set;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.data.web.PagedModel;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/projects/{projectId}/tasks")
class TaskController {

    private static final Set<String> SORTABLE = Set.of("createdAt", "title", "status", "id");

    private final TaskRepository tasks;

    TaskController(TaskRepository tasks) { this.tasks = tasks; }

    @GetMapping
    PagedModel<TaskItem> list(
            @PathVariable Long projectId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC)
            Pageable pageable) {
        for (Sort.Order order : pageable.getSort()) {
            if (!SORTABLE.contains(order.getProperty())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Cannot sort by " + order.getProperty());
            }
        }
        return new PagedModel<>(tasks.findByProjectId(projectId, pageable).map(TaskItem::from));
    }
}`,
          highlight: [29, 30, 32, 33, 34, 35, 36, 37, 39],
          caption: 'In a real app the `@Transactional(readOnly = true)` query lives in a service; the controller here keeps the example short.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Sorting by anything the client sends',
          text: 'Without a whitelist, `?sort=nope` reaches the repository and fails with `PropertyReferenceException: No property \'nope\' found for type \'Task\'` (package `org.springframework.data.core` in Spring Data 4), which ends up as a **500**. Worse, a valid but unindexed property lets any client trigger slow sorts on a big table, and sorting by a property path such as `project.owner.email` can leak information through the order. Validate sort properties and answer 400.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  data:
    web:
      pageable:
        default-page-size: 20        # default 20
        max-page-size: 100           # default 2000: lower it for public APIs
        one-indexed-parameters: false # true makes ?page=1 the first page`,
        },
      ],
    },
    {
      id: 'json-shape',
      title: 'The JSON shape: PagedModel and VIA_DTO',
      blocks: [
        {
          type: 'p',
          text: 'Returning a `Page` from a controller serialises Spring Data\'s `PageImpl` class as it is: a dozen fields, a nested `pageable` and `sort` objects, all implementation details that can change between versions. In Boot 4.2 that is still the default (`spring.data.web.pageable.serialization-mode=direct`), and Spring Data warns about it on the first request:',
        },
        {
          type: 'code',
          lang: 'text',
          code: `WARN ...PageModule$WarningLoggingModifier : Serializing PageImpl instances as-is is not supported, meaning that there is no guarantee about the stability of the resulting JSON structure!
	For a stable JSON structure, please use Spring Data's PagedModel (globally via @EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO))
	or Spring HATEOAS and Spring Data's PagedResourcesAssembler as documented in https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html#core.web.pageables.`,
        },
        {
          type: 'code',
          lang: 'json',
          code: `// direct (default): PageImpl as-is
{"content":[{"id":5,"title":"note 5"},{"id":4,"title":"note 4"}],"empty":false,"first":true,"last":false,
 "number":0,"numberOfElements":2,
 "pageable":{"offset":0,"pageNumber":0,"pageSize":2,"paged":true,"sort":{"empty":false,"sorted":true,"unsorted":false},"unpaged":false},
 "size":2,"sort":{"empty":false,"sorted":true,"unsorted":false},"totalElements":5,"totalPages":3}

// via-dto, or returning new PagedModel<>(page)
{"content":[{"id":5,"title":"note 5"},{"id":4,"title":"note 4"}],
 "page":{"size":2,"number":0,"totalElements":5,"totalPages":3}}`,
          caption: 'The same page, serialised by Boot 4.2 and Jackson 3.1 in both modes.',
        },
        {
          type: 'p',
          text: 'Pick one of two equivalent fixes: return `PagedModel<T>` explicitly, as the controller above does, or switch the whole application to the DTO mode so that every `Page` return value is wrapped in a `PagedModel` for you:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  data:
    web:
      pageable:
        serialization-mode: via-dto`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'WebConfig.java',
          code: `package com.taskflow.paging;

import org.springframework.context.annotation.Configuration;
import org.springframework.data.web.config.EnableSpringDataWebSupport;
import org.springframework.data.web.config.EnableSpringDataWebSupport.PageSerializationMode;

// The annotation equivalent of serialization-mode: via-dto
@Configuration
@EnableSpringDataWebSupport(pageSerializationMode = PageSerializationMode.VIA_DTO)
class WebConfig {}`,
        },
        {
          type: 'callout',
          kind: 'note',
          text: '`VIA_DTO` only wraps `Page`. A `Slice` is still serialised as-is, with the same unstable fields. For "load more" endpoints, return your own record, such as `record TaskSlice(List<TaskItem> items, boolean hasNext)`, which also documents the contract in OpenAPI.',
        },
      ],
    },
    {
      id: 'cost',
      title: 'The cost of counting and of deep offsets',
      blocks: [
        {
          type: 'p',
          text: 'Offset pagination has two costs that grow with the data, and interviewers like candidates who know them:',
        },
        {
          type: 'list',
          items: [
            '**The count.** Every `Page` request (except a first page shorter than the page size) runs `select count(...)` with the same filters. On PostgreSQL a count scans every matching row or index entry, so on a large, filtered table it can cost more than the page itself. Use a `Slice` if the UI doesn\'t show totals, write a cheaper `countQuery`, or cache the total.',
            '**The offset.** `offset 100000 rows fetch first 20 rows only` makes the database produce and throw away 100,000 rows before returning 20. Page 5,000 is slow even with a perfect index. And while users page, inserts shift rows between pages, so items repeat or go missing.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Paginate on an index',
          text: 'Whatever the style, the sort must match an index: `create index ix_tasks_project_created on tasks (project_id, created_at desc, id desc)` serves both `where project_id = ? order by created_at desc, id desc` pages and the keyset queries below. Add it in a Flyway migration (see [Database migrations with Flyway](/spring/flyway-migrations/)).',
        },
      ],
    },
    {
      id: 'keyset',
      title: 'Keyset (cursor) pagination with Window and ScrollPosition',
      blocks: [
        {
          type: 'p',
          text: '**Keyset pagination** (also called cursor or seek pagination) remembers the sort key of the last row and asks for the rows after it: `where id < :lastId order by id desc`. The database jumps straight there through the index, so page 5,000 costs the same as page 1, and concurrent inserts don\'t shift anything. The price: no "jump to page 37" and no total, which is exactly what feeds, activity logs and exports need. Prisma users know this as `cursor` + `take`.',
        },
        {
          type: 'p',
          text: 'Spring Data models it with `ScrollPosition` (where to start: `ScrollPosition.keyset()` for the beginning) and `Window<T>` (the results, `hasNext()`, and the position after any element). The repository method is in `TaskRepository` above; it needs a deterministic sort, here `OrderByIdDesc`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskFeed.java',
          code: `package com.taskflow.paging;

import java.util.List;
import java.util.Map;
import org.springframework.data.domain.KeysetScrollPosition;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Window;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

record FeedPage(List<TaskItem> items, Long nextCursor) {}

@Service
public class TaskFeed {
    private final TaskRepository tasks;

    public TaskFeed(TaskRepository tasks) { this.tasks = tasks; }

    @Transactional(readOnly = true)
    public FeedPage page(Long projectId, Long cursor, int size) {
        ScrollPosition position = cursor == null
                ? ScrollPosition.keyset()                      // from the start
                : ScrollPosition.forward(Map.of("id", cursor)); // after this id

        Window<Task> window = tasks.findByProjectIdOrderByIdDesc(projectId, position, Limit.of(size));

        Long next = null;
        if (window.hasNext()) {
            var last = (KeysetScrollPosition) window.positionAt(window.size() - 1);
            next = (Long) last.getKeys().get("id");
        }
        return new FeedPage(window.getContent().stream().map(TaskItem::from).toList(), next);
    }
}`,
          highlight: [22, 23, 24, 26, 29, 30, 31],
          output: `-- first page, size 2
select t1_0.id,... from tasks t1_0 where t1_0.project_id=? order by t1_0.id desc fetch first ? rows only
-- next page, cursor = 4 (the id of the last task returned)
select t1_0.id,... from tasks t1_0 where (t1_0.project_id=?) and (t1_0.id<?) order by t1_0.id desc fetch first ? rows only`,
          caption: 'Spring Data turns the keyset into a `where` condition that follows the sort direction. The client receives `nextCursor` and sends it back as `?cursor=4`.',
        },
        {
          type: 'list',
          items: [
            'Expose the cursor as an opaque string (Base64 of the keys) if you may change the sort later; clients should only echo it back.',
            'With a multi-column sort (`createdAt desc, id desc`), every sort property goes into the keyset map, and the last one must be unique.',
            '`ScrollPosition.offset()` gives a `Window` with offset semantics, handy to keep one return type while you migrate an endpoint.',
          ],
        },
      ],
    },
  ],
  takeaways: [
    '`Pageable` carries page (zero-based), size and sort; `PageRequest.of(page, size, sort)` builds one, and repository methods accept it.',
    '`Page` adds a count query to know totals; `Slice` fetches `size + 1` rows to know if there is more; both run on offset pagination.',
    'In controllers, bind `Pageable` with `@PageableDefault`, lower `max-page-size`, and whitelist sort properties so `?sort=` can\'t cause a 500 or a slow scan.',
    'Return `PagedModel` (or set `serialization-mode: via-dto`): Boot 4.2 still serialises `PageImpl` directly by default, with an unstable shape.',
    'Large offsets and counts get slow; keyset pagination with `Window` and `ScrollPosition` costs the same on every page.',
  ],
  interview: [
    {
      q: 'What is the difference between `Page` and `Slice` in Spring Data?',
      a: 'Both hold one chunk of results for a `Pageable`. A `Page` also knows the total number of elements and pages, so Spring Data runs an extra count query, skipped only when the first page is already shorter than the page size. A `Slice` only knows whether a next chunk exists, which Spring Data finds out by fetching one row more than the page size. I use `Page` for tables that show page numbers and `Slice` for "load more" or infinite scroll, where the count would be wasted work.',
    },
    {
      q: 'Why can offset pagination be slow, and what is the alternative?',
      a: 'With `OFFSET n`, the database still has to produce and discard the first n rows, so deep pages get slower linearly, and the matching count query scans all matching rows. Results also shift when rows are inserted between requests. Keyset pagination instead filters on the last seen sort key, `where (created_at, id) < (?, ?) order by created_at desc, id desc`, which an index serves directly at constant cost. In Spring Data that is `ScrollPosition.keyset()` with a `Window` return type; the trade-off is no random page access and no total.',
    },
    {
      q: 'How do you expose pagination in a Spring REST API?',
      a: 'The controller takes a `Pageable` bound from `page`, `size` and `sort`, with `@PageableDefault` for defaults and a lowered `spring.data.web.pageable.max-page-size`. I validate the sort properties against a whitelist, because unknown properties throw `PropertyReferenceException` and arbitrary ones allow expensive sorts. For the response I return `PagedModel` or enable `VIA_DTO`, so the JSON is `content` plus a small `page` object instead of the internal `PageImpl` structure.',
    },
  ],
  quiz: [
    {
      q: 'Counting rows from 1, what does `PageRequest.of(1, 20)` select?',
      options: ['Rows 1 to 20', 'Rows 21 to 40', 'Rows 20 to 39', 'The first page of 20 rows'],
      answer: 1,
      explain: 'Page numbers are zero-based in Spring Data, so page 1 is the second page: offset 20, 20 rows. `one-indexed-parameters` only changes how the web layer reads `?page=`; `PageRequest` stays zero-based.',
    },
    {
      q: 'A client calls `GET /tasks?size=10000` on an app with default settings. What size does the `Pageable` get?',
      options: ['10000', '2000', '20', 'The request fails with 400'],
      answer: 1,
      explain: '`spring.data.web.pageable.max-page-size` defaults to 2000 and larger values are capped silently. Lower it for public APIs.',
    },
    {
      q: 'In Boot 4.2 with default settings, a controller returns `Page<TaskItem>`. What happens?',
      options: [
        'It is wrapped in a `PagedModel` automatically',
        '`PageImpl` is serialised as-is, and Spring Data logs a warning about the unstable JSON structure',
        'Serialisation fails: `Page` is not supported by Jackson 3',
        'Only the `content` array is written',
      ],
      answer: 1,
      explain: 'The default `serialization-mode` is still `direct`. Set it to `via-dto`, or return `PagedModel`, to get the stable `{content, page}` shape.',
    },
    {
      q: 'Which pagination style keeps the same cost on page 1 and on page 10,000?',
      options: ['`Page` with `PageRequest`', '`Slice` with `PageRequest`', 'Keyset pagination with `ScrollPosition.keyset()`', 'Sorting by a random column'],
      answer: 2,
      explain: '`Page` and `Slice` both use `OFFSET`, which makes the database skip all earlier rows. Keyset pagination seeks to the last key through an index.',
    },
  ],
  sources: [
    { title: 'Spring Data Commons reference: web support (Pageable, PagedModel)', url: 'https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html' },
    { title: 'Spring Data JPA reference: query methods (paging, scrolling)', url: 'https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html' },
    { title: 'Spring Data Commons reference: scrolling', url: 'https://docs.spring.io/spring-data/commons/reference/repositories/scrolling.html' },
    { title: 'Spring Boot reference: Spring Data web support properties', url: 'https://docs.spring.io/spring-boot/appendix/application-properties/index.html' },
  ],
  related: ['spring/spring-data-repositories', 'spring/request-data', 'spring/fetching-and-n-plus-one', 'principles/rest-api-design', 'build/pagination-and-filtering'],
  glossary: [
    {
      term: 'Pageable',
      definition: 'Spring Data\'s description of a page request: zero-based page number, page size and sort.',
    },
    {
      term: 'Slice',
      definition: 'A chunk of results that knows whether more exist (by fetching one extra row) but not the total.',
    },
    {
      term: 'Keyset pagination',
      definition: 'Pagination that filters on the sort key of the last row seen instead of skipping an offset; also called cursor or seek pagination.',
    },
  ],
};

export default lesson;

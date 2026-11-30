import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'rest-api-design',
  title: 'REST API design',
  summary: 'Design a REST API an interviewer will respect: resource URLs, methods with their safety and idempotency, status codes, filtering, sorting and pagination, RFC 9457 errors, versioning with Spring Framework 7, and idempotency keys for POST.',
  level: 'intermediate',
  minutes: 15,
  objectives: [
    'Name resources and URLs, and model actions without verbs in the path',
    'State which HTTP methods are safe and idempotent, and why it matters for retries',
    'Pick the right status code, including 201, 204, 401 versus 403, 409 and 422',
    'Design filtering, sorting and pagination parameters and a stable page response',
    'Compare versioning strategies, configure Spring Framework 7 API versioning, and make POST retry-safe with idempotency keys',
  ],
  prerequisites: ['spring/rest-controllers', 'spring/responses-and-status-codes'],
  sections: [
    {
      id: 'resources-and-urls',
      title: 'Resources and URLs',
      blocks: [
        {
          type: 'p',
          text: 'A REST API exposes **resources** (things: projects, tasks, comments) and lets clients act on them with the standard HTTP methods. The URL names the resource; the method says what to do. So URLs are **nouns**, usually plural, and the verb is never in the path.',
        },
        {
          type: 'table',
          head: ['Instead of', 'Prefer', 'Why'],
          rows: [
            ['`GET /getTasks`', '`GET /tasks`', 'The method already says "get"'],
            ['`POST /tasks/create`', '`POST /tasks`', 'Creating is what POST on a collection means'],
            ['`GET /task/7`', '`GET /tasks/7`', 'One collection name, plural, for the list and its items'],
            ['`GET /tasks?projectId=3` for ownership', '`GET /projects/3/tasks`', 'Nesting shows that tasks belong to a project'],
            ['`GET /projects/3/tasks/7/comments/12/author`', '`GET /comments/12` and `GET /users/{id}`', 'Keep nesting to one or two levels'],
            ['`POST /tasks/7/complete`', '`POST /tasks/7/completion` or `PATCH /tasks/7 {"status":"DONE"}`', 'Model actions as a state change or as a sub-resource'],
            ['`/projectTasks`, `/project_tasks`', '`/project-tasks`', 'Lower-case kebab-case in paths; camelCase in JSON fields'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectTaskController.java',
          code: `package com.taskflow.api;

import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

record TaskResponse(long id, String title, String status) {}
record CreateTaskRequest(String title) {}
record TaskPatch(String title, String status) {}

@RestController
@RequestMapping("/api")
class ProjectTaskController {

    @GetMapping("/projects/{projectId}/tasks")            // list a project's tasks
    List<TaskResponse> list(@PathVariable long projectId) {
        return List.of(new TaskResponse(7, "Write the spec", "OPEN"));
    }

    @PostMapping("/projects/{projectId}/tasks")           // create in that project
    ResponseEntity<TaskResponse> create(@PathVariable long projectId, @RequestBody CreateTaskRequest body) {
        var created = new TaskResponse(8, body.title(), "OPEN");
        return ResponseEntity.created(URI.create("/api/tasks/" + created.id())).body(created);
    }

    @GetMapping("/tasks/{id}")                            // a task has its own URL
    TaskResponse get(@PathVariable long id) {
        return new TaskResponse(id, "Write the spec", "OPEN");
    }

    @PatchMapping("/tasks/{id}")                          // partial update, including status
    TaskResponse patch(@PathVariable long id, @RequestBody TaskPatch patch) {
        return new TaskResponse(id, patch.title(), patch.status());
    }

    @DeleteMapping("/tasks/{id}")
    ResponseEntity<Void> delete(@PathVariable long id) {
        return ResponseEntity.noContent().build();
    }
}`,
          caption: 'Create under the parent, then address the item by its own URL. The `Location` header of the 201 points to it.',
        },
      ],
    },
    {
      id: 'methods',
      title: 'Methods, safety and idempotency',
      blocks: [
        {
          type: 'p',
          text: 'RFC 9110 defines two properties that clients, proxies and your own retry logic rely on. A method is **safe** if it is read-only in meaning: the client does not ask for any change. It is **idempotent** if sending the same request twice has the same effect on the server as sending it once. Idempotent requests can be retried automatically after a timeout; non-idempotent ones can\'t, because the first attempt may have succeeded.',
        },
        {
          type: 'table',
          head: ['Method', 'Meaning', 'Safe', 'Idempotent', 'Typical success'],
          rows: [
            ['`GET`', 'Read a resource or a collection', 'Yes', 'Yes', '200'],
            ['`HEAD`', 'Like GET, headers only', 'Yes', 'Yes', '200'],
            ['`OPTIONS`', 'Which methods are allowed (CORS preflight)', 'Yes', 'Yes', '200 / 204'],
            ['`PUT`', 'Replace the resource with this representation (or create it at a known URL)', 'No', 'Yes', '200 / 204 (201 if created)'],
            ['`DELETE`', 'Remove the resource', 'No', 'Yes', '204'],
            ['`POST`', 'Create in a collection, or run a process', 'No', 'No', '201 + `Location` / 200 / 202'],
            ['`PATCH`', 'Apply a partial change (RFC 5789)', 'No', 'Not guaranteed', '200 / 204'],
          ],
          caption: 'Safe and idempotent are about the *intended* effect. Logging or metrics on a GET don\'t make it unsafe.',
        },
        {
          type: 'list',
          items: [
            '**PUT versus PATCH.** PUT sends the whole resource; a missing field means "set it to empty". PATCH sends only what changes. With JSON Merge Patch (`application/merge-patch+json`) a `null` means "remove". Partial updates in Spring are covered in [DTOs and mapping](/spring/dtos-and-mapping/).',
            '**DELETE twice** returns 204 then 404, and is still idempotent: the *state* after both calls is the same, only the response differs.',
            '**PATCH can be idempotent** ("set status to DONE") or not ("add 1 hour to the estimate"). Don\'t promise more than your operation does.',
            '**GET must never change data.** Crawlers, prefetching browsers and retries call GETs freely.',
          ],
        },
      ],
    },
    {
      id: 'status-codes',
      title: 'Status codes',
      blocks: [
        {
          type: 'table',
          head: ['Code', 'Use it when', 'Common mistake'],
          rows: [
            ['`200 OK`', 'A read or update returns a body', 'Returning 200 with `{"error": ...}` in the body'],
            ['`201 Created`', 'POST created a resource; include `Location`', 'Returning 200 for a creation'],
            ['`202 Accepted`', 'The work was queued and will finish later', 'Using it for synchronous work'],
            ['`204 No Content`', 'Success with no body (DELETE, some PUT/PATCH)', 'Sending a body with it'],
            ['`400 Bad Request`', 'Malformed JSON, wrong types, failed validation', 'Using it for business rule conflicts'],
            ['`401 Unauthorized`', 'Not authenticated: no or invalid credentials', 'Confusing it with 403'],
            ['`403 Forbidden`', 'Authenticated, but not allowed', 'Leaking existence: some APIs answer 404 to hide resources'],
            ['`404 Not Found`', 'The resource does not exist (for this caller)', ''],
            ['`405`, `415`, `406`', 'Wrong method, unsupported `Content-Type`, unacceptable `Accept`', 'Spring returns these for you'],
            ['`409 Conflict`', 'Valid request that conflicts with the current state: duplicate key, task already done', ''],
            ['`412 Precondition Failed`', 'An `If-Match` ETag did not match (optimistic locking)', ''],
            ['`422 Unprocessable Content`', 'Well-formed but semantically invalid; some teams use it for validation errors', 'Mixing 400 and 422 for the same kind of error'],
            ['`429 Too Many Requests`', 'Rate limit hit; add `Retry-After`', ''],
            ['`500`, `503`', 'Server bug; temporarily unavailable', 'Returning 500 for client errors'],
          ],
          caption: 'Spring answers 400 for validation failures by default; pick 400 or 422 once and use it everywhere. See [Responses and status codes](/spring/responses-and-status-codes/).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '401 is about who you are, 403 about what you may do',
          text: 'The names are historical: `401 Unauthorized` really means *unauthenticated* (and should carry a `WWW-Authenticate` header), while `403 Forbidden` means the server knows who you are and refuses. Spring Security follows this: a missing or expired JWT gives 401, a valid token without the role gives 403. It is a favourite quick interview question.',
        },
      ],
    },
    {
      id: 'collections',
      title: 'Filtering, sorting and pagination',
      blocks: [
        {
          type: 'p',
          text: 'Collections get their options from the **query string**. Spring Data has conventions for sorting and paging, so following them gives you parsing for free: `page` (zero-based), `size`, and one `sort` parameter per field, `field,direction`.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET /api/projects/3/tasks?status=OPEN&assignee=42&due-before=2026-12-31&page=1&size=2&sort=dueDate,asc&sort=title HTTP/1.1
Accept: application/json

HTTP/1.1 200
Content-Type: application/json

{"content":[{"id":7,"title":"Write spec"},{"id":8,"title":"Review PR"}],
 "page":{"size":2,"number":1,"totalElements":42,"totalPages":21}}`,
          caption: 'The response shape of Spring Data\'s `PagedModel`, checked against Spring Data 4.2: content plus a small, stable `page` object.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskSearchController.java',
          code: `package com.taskflow.search;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.data.web.PagedModel;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

record TaskSummary(long id, String title) {}

enum TaskStatus { OPEN, DONE }

@RestController
class TaskSearchController {

    @GetMapping("/api/projects/{projectId}/tasks")
    PagedModel<TaskSummary> search(
            @PathVariable long projectId,
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) Long assignee,
            @RequestParam(name = "due-before", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueBefore,
            @PageableDefault(size = 20, sort = "dueDate") Pageable pageable) {
        // a real implementation calls a service with a Specification; see the pagination lesson
        var page = new PageImpl<>(List.of(new TaskSummary(7, "Write spec")), pageable, 1);
        return new PagedModel<>(page);
    }
}`,
          highlight: [29, 32],
        },
        {
          type: 'list',
          items: [
            '**Cap the page size** (`spring.data.web.pageable.max-page-size`, 2000 by default; set something like 100) so `size=1000000` can\'t hurt the database.',
            '**Whitelist sort fields.** Sorting by any client-supplied property exposes internal fields and unindexed columns; map allowed names explicitly.',
            '**Return `PagedModel`, not `Page`.** Serialising a `PageImpl` directly produces a large, unstable JSON structure, and Spring Data logs a warning saying so. Alternatively set `spring.data.web.pageable.serialization-mode=via-dto` (the default is `direct`) to get the stable shape for every `Page`.',
            '**Offset pagination degrades** on deep pages and shifts when rows are inserted. For feeds and large tables, use cursor (keyset) pagination: `?after=<opaque cursor>`, which Spring Data supports with `Window` and `ScrollPosition`.',
          ],
        },
        {
          type: 'p',
          text: 'The query side (Specifications, projections, keyset scrolling) is in [Pagination and sorting](/spring/pagination-and-sorting/).',
        },
      ],
    },
    {
      id: 'errors',
      title: 'Errors as Problem Details',
      blocks: [
        {
          type: 'p',
          text: 'Every error should have the same shape, so clients write one error handler. **RFC 9457** Problem Details is the standard: media type `application/problem+json` and the members `type` (a URI naming the kind of problem), `title`, `status`, `detail` and `instance`, plus any extension members you need. Spring has it built in (`ProblemDetail`); the implementation is in [Error handling](/spring/error-handling/).',
        },
        {
          type: 'code',
          lang: 'http',
          code: `HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://taskflow.example/problems/task-already-done",
  "title": "Task already done",
  "status": 409,
  "detail": "Task 7 was completed on 2026-11-20 and can't be reassigned.",
  "taskId": 7
}`,
          caption: 'Clients branch on `type`, which is stable; `detail` is for humans and may change.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Errors are part of the contract',
          text: 'Document the `type` URIs like endpoints, never put stack traces or SQL in `detail`, and give validation errors an `errors` array with one entry per field.',
        },
      ],
    },
    {
      id: 'versioning',
      title: 'Versioning',
      blocks: [
        {
          type: 'p',
          text: 'First, avoid needing a version: adding fields and endpoints is backward compatible, as long as clients ignore unknown fields. You need a new version only to remove, rename or change the meaning of something. When you do, there are four common places to put the version:',
        },
        {
          type: 'table',
          head: ['Strategy', 'Example', 'For', 'Against'],
          rows: [
            ['Path segment', '`/api/v2/tasks/7`', 'Visible, easy to route and cache, easy to try in a browser', 'The URL of a resource changes between versions'],
            ['Request header', '`API-Version: 2.0`', 'Stable URLs; versions per request', 'Invisible in links; caches need `Vary: API-Version`'],
            ['Query parameter', '`/api/tasks/7?version=2.0`', 'Simple to send', 'Mixes versioning with filtering'],
            ['Media type', '`Accept: application/json;version=2.0`', 'Most "RESTful": the representation is what changes', 'Least convenient for clients and tools'],
          ],
          caption: 'Path versioning is the most common in practice; header versioning is a close second.',
        },
        {
          type: 'p',
          text: 'Spring Framework 7 added **first-class API versioning** to Spring MVC. You choose where the version comes from, once, and mappings declare the versions they serve with the `version` attribute. A fixed version (`"1.0"`) matches only that version; a **baseline** (`"2.0+"`) matches that version and every later supported one, so a 2.1 release only needs new mappings for what changed. Versions are parsed as semantic versions: `2` means `2.0.0`.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  mvc:
    apiversion:
      use:
        header: API-Version
      supported: 1.0, 2.0, 2.1`,
          caption: 'Boot 4 properties. The same can be done in a `WebMvcConfigurer` with `configureApiVersioning`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'VersionedTaskController.java',
          code: `package com.taskflow.versioning;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/tasks")
class VersionedTaskController {

    record TaskV1(long id, String title, String assignee) {}
    record Person(String id, String name) {}
    record TaskV2(long id, String title, Person assignee) {}

    @GetMapping(path = "/{id}", version = "1.0")
    TaskV1 v1(@PathVariable long id) {
        return new TaskV1(id, "Write spec", "Amal");
    }

    @GetMapping(path = "/{id}", version = "2.0+")   // 2.0, 2.1 and later supported versions
    TaskV2 v2(@PathVariable long id) {
        return new TaskV2(id, "Write spec", new Person("u-7", "Amal"));
    }
}`,
          highlight: [16, 21],
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET /api/tasks/42   API-Version: 1.0  →  200 {"id":42,"title":"Write spec","assignee":"Amal"}
GET /api/tasks/42   API-Version: 2.1  →  200 {"id":42,"title":"Write spec","assignee":{"id":"u-7","name":"Amal"}}
GET /api/tasks/42   API-Version: 3.0  →  400 {"detail":"Invalid API version: '3.0.0'.","status":400,"title":"Bad Request"}
GET /api/tasks/42   (no header)       →  400 {"detail":"API version is required.","status":400,"title":"Bad Request"}`,
          caption: 'Real responses from a Boot 4.2 app with the configuration above and `spring.mvc.problemdetails.enabled=true`. Set `spring.mvc.apiversion.default` to accept requests without a version.',
        },
        {
          type: 'p',
          text: 'For retiring a version, Spring can send the standard `Deprecation` and `Sunset` response headers (RFC 9745 and RFC 8594) through an `ApiVersionDeprecationHandler`, and `RestClient` can send a version on every request. How to evolve the DTOs themselves is in [DTOs and mapping](/spring/dtos-and-mapping/#versioning-dtos).',
        },
      ],
    },
    {
      id: 'idempotency-keys',
      title: 'Idempotency keys for POST, and HATEOAS',
      blocks: [
        {
          type: 'p',
          text: 'A mobile client sends `POST /payments`, the network drops the response, and the client retries. Did Karim just pay 450 MAD twice? POST is not idempotent, so the server can\'t tell a retry from a second payment. The fix is an **idempotency key**: the client generates a unique key (a UUID) per logical operation and sends it in an `Idempotency-Key` header, the same on every retry. The IETF HTTPAPI working group is standardising this header (draft-ietf-httpapi-idempotency-key-header); Stripe and other payment APIs have used it for years.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'First request with a key: process it, store the key with a fingerprint (hash) of the body and the response.',
            'Same key, same body, original finished: return the stored response; do not process again.',
            'Same key while the original is still running: `409 Conflict`.',
            'Same key, different body: `422`, the key was reused for a different request.',
            'Missing key on an endpoint that requires one: `400`, with a Problem Details body pointing to the documentation.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentService.java',
          code: `package com.taskflow.payments;

import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

record PaymentRequest(long invoiceId, long amountCents, String currency) {}
record PaymentResponse(String paymentId, String status) {}

record StoredResult(String fingerprint, PaymentResponse response) {}

interface IdempotencyStore {   // a table with a UNIQUE constraint on the key
    Optional<StoredResult> find(String key);
    void save(String key, StoredResult result);
}

interface PaymentGateway {
    PaymentResponse charge(PaymentRequest request);
}

class IdempotencyKeyReusedException extends RuntimeException { // mapped to 422
    IdempotencyKeyReusedException(String key) {
        super("Idempotency key " + key + " was used for a different request");
    }
}

@Service
public class PaymentService {
    private final IdempotencyStore store;
    private final PaymentGateway gateway;

    PaymentService(IdempotencyStore store, PaymentGateway gateway) {
        this.store = store;
        this.gateway = gateway;
    }

    @Transactional
    public PaymentResponse pay(String idempotencyKey, PaymentRequest request) {
        var fingerprint = Integer.toHexString(request.hashCode()); // use a SHA-256 of the body in practice
        var previous = store.find(idempotencyKey);
        if (previous.isPresent()) {
            if (!previous.get().fingerprint().equals(fingerprint)) {
                throw new IdempotencyKeyReusedException(idempotencyKey);
            }
            return previous.get().response();            // a retry: same answer, no second charge
        }
        var response = gateway.charge(request);
        store.save(idempotencyKey, new StoredResult(fingerprint, response));
        return response;
    }
}`,
          highlight: [40, 41, 42, 45, 47, 48],
          caption: 'The controller reads the key with `@RequestHeader("Idempotency-Key")`. The UNIQUE constraint makes two concurrent first requests fail on one side instead of charging twice.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST /api/payments HTTP/1.1
Content-Type: application/json
Idempotency-Key: "8e03978e-40d5-43e8-bc93-6894a57f9324"

{"invoiceId": 1042, "amountCents": 45000, "currency": "MAD"}`,
          caption: 'The draft defines the value as a quoted string and recommends a UUID.',
        },
        {
          type: 'p',
          text: '**HATEOAS** (hypermedia as the engine of application state) is the last level of the Richardson maturity model: responses carry links to related resources and allowed actions (`"_links": {"complete": {"href": "/api/tasks/7/completion"}}`), so clients follow links instead of building URLs. Spring HATEOAS supports it. Most real APIs stop at resources plus correct methods and status codes; know the term, and say you would add links where clients genuinely benefit.',
        },
      ],
    },
  ],
  takeaways: [
    'URLs name resources with plural nouns; methods carry the verb; nest only to show ownership, one or two levels deep.',
    'GET, HEAD, OPTIONS are safe; those plus PUT and DELETE are idempotent; POST and PATCH are not, so they need care on retry.',
    'Use precise status codes: 201 with `Location`, 204, 400 or 422 for validation, 401 versus 403, 404, 409, 412, 429.',
    'Collections take filters, `sort` and `page`/`size` in the query string; cap the size and return a stable `PagedModel`.',
    'Errors are RFC 9457 Problem Details; version only for breaking changes (Spring Framework 7 has built-in API versioning); make POST retry-safe with an `Idempotency-Key`.',
  ],
  interview: [
    {
      q: 'What is the difference between PUT and PATCH, and which HTTP methods are idempotent?',
      a: 'PUT replaces the whole resource with the representation in the body, so sending it twice leaves the same state; PATCH applies a partial change, which may or may not be idempotent depending on the operation. GET, HEAD, OPTIONS, PUT and DELETE are idempotent per RFC 9110, and GET, HEAD and OPTIONS are also safe. POST is neither, which is why retrying it can create duplicates unless you use idempotency keys.',
    },
    {
      q: 'How would you version a REST API, and what does Spring offer?',
      a: 'I try not to: additive changes are backward compatible, and clients should ignore unknown fields. For breaking changes, a version in the path is the most visible and cache-friendly; a header like `API-Version` keeps URLs stable. Spring Framework 7 supports this natively: you configure the strategy once (header, path segment, query parameter or media type parameter), declare `version = "1.0"` or a baseline `"2.0+"` on mappings, and unsupported versions get a 400. It can also emit `Deprecation` and `Sunset` headers when retiring a version.',
    },
    {
      q: 'A client retries a `POST /payments` after a timeout. How do you prevent a double charge?',
      a: 'With an idempotency key. The client generates a UUID per payment and sends it in the `Idempotency-Key` header on every attempt. The server stores the key with a fingerprint of the request and the response, under a unique constraint; a retry with the same key and body returns the stored response without charging again, a reuse with a different body gets 422, and a concurrent duplicate gets 409. This follows the IETF idempotency-key draft and what payment APIs like Stripe do.',
    },
    {
      q: 'Design the endpoints for listing, creating and completing tasks in a project.',
      a: '`GET /projects/{id}/tasks` with query parameters for filters such as `status` and `assignee`, plus `page`, `size` and `sort`, returning a page object. `POST /projects/{id}/tasks` returns 201 with a `Location` of `/tasks/{taskId}`. Each task is addressable at `/tasks/{taskId}` for GET, PATCH and DELETE. Completing is a state change, so either `PATCH /tasks/{taskId}` with `{"status":"DONE"}` or a sub-resource `POST /tasks/{taskId}/completion`; a task that is already done gets a 409 Problem Details response.',
    },
  ],
  quiz: [
    {
      q: 'Which of these methods is idempotent but not safe?',
      options: ['`GET`', '`POST`', '`DELETE`', '`PATCH`'],
      answer: 2,
      explain: 'DELETE changes state, so it is not safe, but deleting twice leaves the same state as deleting once. GET is safe (and idempotent); POST and PATCH are not guaranteed to be idempotent.',
    },
    {
      q: 'A request carries a valid JWT for a user who lacks the ADMIN role required by the endpoint. What status should the API return?',
      options: ['400', '401', '403', '404'],
      answer: 2,
      explain: 'The user is authenticated, so 401 is wrong; they are not allowed, which is 403. 401 is for missing or invalid credentials. Some APIs return 404 to hide a resource\'s existence, but that is a deliberate exception.',
    },
    {
      q: 'Which URL design is best for creating a task in project 3?',
      options: [
        '`POST /createTask?project=3`',
        '`POST /projects/3/tasks`',
        '`GET /projects/3/tasks/new`',
        '`PUT /tasks`',
      ],
      answer: 1,
      explain: 'POST on the collection creates a member, and nesting under the project expresses ownership. A verb in the path duplicates the method, and GET must never create anything.',
    },
    {
      q: 'With Spring Framework 7 API versioning, a mapping declares `version = "2.0+"` and supported versions are 1.0, 2.0 and 2.1. Which request versions does it serve?',
      options: ['Only 2.0', '2.0 and 2.1', '1.0, 2.0 and 2.1', 'Any version, including 3.0'],
      answer: 1,
      explain: 'A baseline version matches itself and later supported versions. 1.0 is below the baseline, and 3.0 is not supported, so it is rejected with 400 "Invalid API version".',
    },
    {
      q: 'Why send an `Idempotency-Key` with a POST?',
      options: [
        'To make the request cacheable',
        'So the server can recognise a retry of the same operation and return the original result instead of repeating it',
        'To authenticate the client',
        'Because POST requests are rejected without it',
      ],
      answer: 1,
      explain: 'POST is not idempotent, so a retry after a lost response could repeat the side effect. The key identifies the logical operation; it does nothing for caching or authentication.',
    },
  ],
  sources: [
    { title: 'RFC 9110: HTTP Semantics, Common Method Properties', url: 'https://www.rfc-editor.org/rfc/rfc9110.html#name-common-method-properties' },
    { title: 'RFC 9457: Problem Details for HTTP APIs', url: 'https://www.rfc-editor.org/rfc/rfc9457.html' },
    { title: 'Spring Framework reference: API Versioning', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html' },
    { title: 'Spring Framework reference: Mapping Requests (API Version)', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html' },
    { title: 'IETF draft: The Idempotency-Key HTTP Header Field', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/' },
  ],
  related: ['spring/rest-controllers', 'spring/responses-and-status-codes', 'spring/error-handling', 'spring/pagination-and-sorting'],
  glossary: [
    {
      term: 'Idempotent method',
      definition: 'An HTTP method for which sending the same request several times has the same effect on the server as sending it once (GET, HEAD, OPTIONS, PUT, DELETE).',
    },
    {
      term: 'Safe method',
      definition: 'An HTTP method whose semantics are read-only, so clients may call it without asking for any change (GET, HEAD, OPTIONS).',
    },
    {
      term: 'Idempotency key',
      definition: 'A unique value a client sends with a non-idempotent request, the same on every retry, so the server can detect duplicates and replay the first result.',
    },
    {
      term: 'HATEOAS',
      definition: 'Hypermedia as the engine of application state: responses include links that tell the client which related resources and actions are available.',
    },
  ],
};

export default lesson;

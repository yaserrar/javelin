import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'optional',
  title: 'Optional',
  summary: 'A return type that says "there may be no result": how to transform and unwrap it, the orElse eager-evaluation trap, the anti-patterns, and Spring Data\'s findById.',
  level: 'core',
  minutes: 11,
  objectives: [
    'Explain what `Optional` is for, and why it is meant for **return types**',
    'Transform values with `map`, `flatMap` and `filter`, and unwrap them with `orElse`, `orElseGet` and `orElseThrow`',
    'Spot the `orElse` eager-evaluation trap and the common anti-patterns',
    'Use `findById` and `Optional` finders in a Spring Data service',
  ],
  prerequisites: ['java/lambdas'],
  sections: [
    {
      id: 'why-optional',
      title: 'What Optional is for',
      blocks: [
        {
          type: 'p',
          text: 'With `strictNullChecks`, TypeScript tells you that `users.find(...)` returns `User | undefined`, and the compiler makes you handle the missing case. Java has no such thing: any reference can be `null`, and nothing in `User findByEmail(String email)` says it might return one. The result is the most common Java exception, `NullPointerException`.',
        },
        {
          type: 'p',
          text: '`Optional<T>` (Java 8) is a small container that holds either one value or nothing. A method that returns `Optional<User>` says in its signature that there may be no user, and the caller has to decide what to do. Its own documentation is explicit about the intended use: "primarily intended for use as a method return type where there is a clear need to represent \'no result\'".',
        },
        {
          type: 'compare',
          title: 'Finding a user and reading a field',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type User = { email: string; city?: string };

const users: User[] = [{ email: 'amal@example.com', city: 'Rabat' }];

const city = users
  .find((u) => u.email === 'karim@example.com')
  ?.city ?? 'unknown';

console.log(city); // unknown`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'FindUser.java',
            code: `import java.util.List;
import java.util.Optional;

public class FindUser {
    record User(String email, String city) {}

    static final List<User> USERS = List.of(new User("amal@example.com", "Rabat"));

    static Optional<User> findByEmail(String email) {
        return USERS.stream().filter(u -> u.email().equals(email)).findFirst();
    }

    public static void main(String[] args) {
        String city = findByEmail("karim@example.com")
                .map(User::city)
                .orElse("unknown");
        System.out.println(city);
        System.out.println(findByEmail("amal@example.com").map(User::city).orElse("unknown"));
    }
}`,
            highlight: [9, 15, 16],
            output: `unknown
Rabat`,
          },
          note: '`map` plays the role of `?.` and `orElse` the role of `??`. `Stream.findFirst`, `max` and `min` already return `Optional`.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Optional is not a null-safety system',
          text: 'It doesn\'t remove `null` from Java. It is a way for one method to say "maybe nothing" in its return type. A variable of type `Optional` should itself never be `null`: return `Optional.empty()`, never `null`, from a method declared to return `Optional`.',
        },
      ],
    },
    {
      id: 'create-and-unwrap',
      title: 'Creating and unwrapping',
      blocks: [
        {
          type: 'table',
          head: ['Method', 'Meaning'],
          rows: [
            ['`Optional.of(value)`', 'a present value; throws `NullPointerException` if `value` is `null`'],
            ['`Optional.ofNullable(value)`', 'present if not `null`, empty otherwise: the bridge from nullable APIs'],
            ['`Optional.empty()`', 'no value'],
            ['`isPresent()`, `isEmpty()`', 'test (prefer the methods below)'],
            ['`ifPresent(consumer)`, `ifPresentOrElse(consumer, runnable)`', 'run code only if present / handle both cases'],
            ['`orElse(other)`', 'the value, or `other`'],
            ['`orElseGet(supplier)`', 'the value, or call `supplier` to compute one'],
            ['`orElseThrow()`, `orElseThrow(supplier)`', 'the value, or throw `NoSuchElementException` / your exception'],
            ['`get()`', 'same as `orElseThrow()`; avoid it, the name hides the throw'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Unwrap.java',
          code: `import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;

public class Unwrap {
    static final Map<String, String> PHONES = Map.of("Sara", "+212 600 000 001");

    static Optional<String> phoneOf(String name) {
        return Optional.ofNullable(PHONES.get(name)); // Map.get returns null when absent
    }

    public static void main(String[] args) {
        phoneOf("Sara").ifPresent(p -> System.out.println("SMS to " + p));
        phoneOf("Youssef").ifPresentOrElse(
                p -> System.out.println("SMS to " + p),
                () -> System.out.println("no phone, send an email instead"));

        try {
            phoneOf("Youssef").orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println(e.getMessage());
        }

        try {
            Optional.of(PHONES.get("Youssef"));
        } catch (NullPointerException e) {
            System.out.println("Optional.of(null) throws");
        }
    }
}`,
          highlight: [9, 14, 25],
          output: `SMS to +212 600 000 001
no phone, send an email instead
No value present
Optional.of(null) throws`,
        },
      ],
    },
    {
      id: 'transform',
      title: 'map, flatMap, filter',
      blocks: [
        {
          type: 'p',
          text: 'Like a stream of at most one element, an `Optional` can be transformed without unwrapping it. `map` applies a function if the value is present (and turns a `null` result into empty). `flatMap` is for a function that itself returns an `Optional`, so you don\'t end up with `Optional<Optional<T>>`. `filter` empties the `Optional` when the value doesn\'t match. `or` (Java 9) supplies another `Optional` when empty.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Transform.java',
          code: `import java.util.Optional;

public class Transform {
    record Address(String city) {}

    record Customer(String name, Address address, String couponCode) {
        Optional<String> coupon() { return Optional.ofNullable(couponCode); }
    }

    static Optional<Customer> findCustomer(String name) {
        return switch (name) {
            case "Amal" -> Optional.of(new Customer("Amal", new Address("Fes"), "WELCOME10"));
            case "Karim" -> Optional.of(new Customer("Karim", null, null));
            default -> Optional.empty();
        };
    }

    static String shippingCity(String name) {
        return findCustomer(name)
                .map(Customer::address)   // null address -> empty
                .map(Address::city)
                .orElse("pickup point");
    }

    static String discount(String name) {
        return findCustomer(name)
                .flatMap(Customer::coupon) // coupon() already returns Optional
                .filter(code -> code.startsWith("WELCOME"))
                .map(code -> "10% off")
                .orElse("no discount");
    }

    public static void main(String[] args) {
        System.out.println(shippingCity("Amal") + ", " + discount("Amal"));
        System.out.println(shippingCity("Karim") + ", " + discount("Karim"));
        System.out.println(shippingCity("Sara") + ", " + discount("Sara"));
    }
}`,
          highlight: [20, 27, 28],
          output: `Fes, 10% off
pickup point, no discount
pickup point, no discount`,
          caption: 'With `map(Customer::coupon)` instead of `flatMap`, the type would be `Optional<Optional<String>>`.',
        },
      ],
    },
    {
      id: 'orelse-trap',
      title: 'orElse versus orElseGet',
      blocks: [
        {
          type: 'p',
          text: '`orElse(x)` is an ordinary method call, so Java evaluates the argument `x` **before** calling it, whether the `Optional` is empty or not. If `x` is a constant, that doesn\'t matter. If it is a method call that hits the database, sends a request or creates an object, it runs every time. `orElseGet(supplier)` takes a lambda and only calls it when the value is missing.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Eager.java',
          code: `import java.util.Optional;

public class Eager {
    static String loadDefaultTheme() {
        System.out.println("  (query: SELECT theme FROM defaults)");
        return "light";
    }

    public static void main(String[] args) {
        Optional<String> saved = Optional.of("dark");

        System.out.println("orElse:");
        String a = saved.orElse(loadDefaultTheme());        // runs anyway
        System.out.println("  -> " + a);

        System.out.println("orElseGet:");
        String b = saved.orElseGet(Eager::loadDefaultTheme); // not called
        System.out.println("  -> " + b);
    }
}`,
          highlight: [13, 17],
          output: `orElse:
  (query: SELECT theme FROM defaults)
  -> dark
orElseGet:
  -> dark`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A real bug',
          text: '`userRepository.findByEmail(email).orElse(userRepository.save(new User(email)))` saves a new user on **every** call, even when one already exists. It must be `orElseGet(() -> userRepository.save(new User(email)))`. Interviewers love this one.',
        },
      ],
    },
    {
      id: 'anti-patterns',
      title: 'Anti-patterns',
      blocks: [
        {
          type: 'list',
          items: [
            '**`isPresent()` then `get()`.** It is a null check with extra steps. Use `map`, `orElse`, `orElseThrow` or `ifPresentOrElse`.',
            '**`get()` without a check.** It throws `NoSuchElementException`, which is no better than a `NullPointerException`. If absence is a bug, write `orElseThrow()` so the intent is visible.',
            '**Optional fields.** `Optional` is not `Serializable`, JPA and many libraries don\'t expect it, and it costs an extra object. Keep the field nullable and offer an `Optional` getter if useful.',
            '**Optional parameters.** Callers must wrap their arguments, and can still pass `null`. Use an overload or a nullable parameter instead.',
            '**`Optional<List<T>>`.** An empty list already means "nothing". Return `List.of()`.',
            '**Returning `null` from an `Optional` method.** It defeats the whole purpose.',
            '**`Optional<Integer>` for numbers.** Use `OptionalInt`, `OptionalLong` or `OptionalDouble`, as primitive streams do.',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `import java.util.List;
import java.util.Optional;

public class BookingQueries {
    public record Booking(String id, String guest, String note) {
        // nullable component, Optional accessor for callers
        public Optional<String> noteIfAny() {
            return Optional.ofNullable(note);
        }
    }

    private final List<Booking> bookings;

    public BookingQueries(List<Booking> bookings) {
        this.bookings = List.copyOf(bookings);
    }

    public Optional<Booking> findById(String id) {      // maybe one: Optional
        return bookings.stream().filter(b -> b.id().equals(id)).findFirst();
    }

    public List<Booking> findByGuest(String guest) {     // maybe many: empty list
        return bookings.stream().filter(b -> b.guest().equals(guest)).toList();
    }

    public List<Booking> search(String guest) {          // overload, not Optional parameter
        return search(guest, 20);
    }

    public List<Booking> search(String guest, int limit) {
        return findByGuest(guest).stream().limit(limit).toList();
    }
}`,
          highlight: [7, 18, 22, 26],
        },
      ],
    },
    {
      id: 'spring-data',
      title: 'Optional in Spring Data',
      blocks: [
        {
          type: 'p',
          text: 'Spring Data repositories use `Optional` exactly as intended. `CrudRepository.findById` returns `Optional<T>`, and your own query methods can declare `Optional<T>` for "zero or one" results: Spring Data returns `Optional.empty()` when nothing matches. Collections are returned empty, never `null`. In the service, turn absence into a domain exception with `orElseThrow`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.example.taskflow.tasks;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;

@Entity
public class Task {
    @Id
    @GeneratedValue
    private Long id;
    private String code;
    private String title;

    protected Task() {
    }

    public Task(String code, String title) {
        this.code = code;
        this.title = title;
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getTitle() { return title; }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskRepository.java',
          code: `package com.example.taskflow.tasks;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaskRepository extends JpaRepository<Task, Long> {
    Optional<Task> findByCode(String code); // zero or one row
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.example.taskflow.tasks;

import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.ResponseStatus;

@Service
public class TaskService {

    @ResponseStatus(HttpStatus.NOT_FOUND)
    public static class TaskNotFoundException extends RuntimeException {
        public TaskNotFoundException(Object key) {
            super("Task " + key + " not found");
        }
    }

    private final TaskRepository tasks;

    public TaskService(TaskRepository tasks) {
        this.tasks = tasks;
    }

    @Transactional(readOnly = true)
    public Task get(long id) {
        return tasks.findById(id).orElseThrow(() -> new TaskNotFoundException(id));
    }

    @Transactional(readOnly = true)
    public Optional<String> titleOf(String code) {
        return tasks.findByCode(code).map(Task::getTitle);
    }
}`,
          highlight: [27, 32],
          caption: 'Constructor injection, and `orElseThrow` with a supplier: the exception is only created when the task is missing.',
        },
        {
          type: 'p',
          text: 'At the web layer you rarely return an `Optional` from a controller. Either let the service throw (and map the exception to 404 in one place, see [Error handling](/spring/error-handling/)), or use `ResponseEntity.of(optional)`, which answers 200 with the body or 404 when empty.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.example.taskflow.tasks;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/tasks")
class TaskController {
    record TaskResponse(long id, String title) {}

    private final TaskService service;

    TaskController(TaskService service) {
        this.service = service;
    }

    @GetMapping("/{id}")
    TaskResponse get(@PathVariable long id) {
        Task task = service.get(id); // throws -> 404
        return new TaskResponse(task.getId(), task.getTitle());
    }

    @GetMapping("/by-code/{code}/title")
    ResponseEntity<String> title(@PathVariable String code) {
        return ResponseEntity.of(service.titleOf(code)); // 200 or 404
    }
}`,
          highlight: [22, 28],
        },
      ],
    },
  ],
  takeaways: [
    '`Optional` is for return types: it says "there may be no result" in the method signature.',
    'Transform with `map`, `flatMap` and `filter`; unwrap with `orElse`, `orElseGet` or `orElseThrow`, not `isPresent()` + `get()`.',
    '`orElse(x)` always evaluates `x`; use `orElseGet(() -> ...)` when the fallback is expensive or has side effects.',
    'Don\'t use `Optional` for fields, parameters or collections, and never return `null` from a method that returns `Optional`.',
    'Spring Data\'s `findById` returns `Optional`; turn absence into a domain exception with `orElseThrow` in the service.',
  ],
  interview: [
    {
      q: 'What is the difference between `orElse` and `orElseGet`?',
      a: '`orElse` takes a value, so its argument is evaluated before the call even when the `Optional` has a value. `orElseGet` takes a `Supplier` and only calls it when the `Optional` is empty. For a constant there is no difference, but for anything with a cost or a side effect, like a database call or creating and saving an entity, `orElse` runs it every time, so `orElseGet` is the correct choice.',
    },
    {
      q: 'Where should you use Optional, and where not?',
      a: 'As the return type of a method that may legitimately have no result, like a lookup by id. Not as a field, because it isn\'t serializable, JPA can\'t map it, and it costs an extra object per field; not as a parameter, because overloads or nullable parameters are clearer; and not around collections, because an empty collection already means "nothing". A method that returns `Optional` must never return `null`.',
    },
    {
      q: 'Why is `optional.get()` considered a code smell?',
      a: 'It throws `NoSuchElementException` when the value is absent, so used without a check it is just a hidden null dereference, and used after `isPresent()` it is a verbose null check. Java 10 added `orElseThrow()` with the same behaviour and a name that says it can throw. Most of the time `map`, `orElse` or `orElseThrow(() -> new NotFoundException(...))` express the intent better.',
    },
  ],
  quiz: [
    {
      q: 'What does `Optional.of(null)` do?',
      options: ['Returns `Optional.empty()`', 'Throws `NullPointerException`', 'Returns an `Optional` containing `null`', 'Doesn\'t compile'],
      answer: 1,
      explain: '`Optional.of` requires a non-null value. Use `Optional.ofNullable` to turn a possibly-null value into an empty or present `Optional`.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizOrElse.java',
        code: `import java.util.Optional;

public class QuizOrElse {
    static int calls = 0;

    static String fallback() {
        calls++;
        return "guest";
    }

    public static void main(String[] args) {
        Optional<String> user = Optional.of("amal");
        user.orElse(fallback());
        user.orElseGet(QuizOrElse::fallback);
        System.out.println(calls);
    }
}`,
        output: '1',
      },
      options: ['`0`', '`1`', '`2`', 'It throws'],
      answer: 1,
      explain: '`orElse(fallback())` evaluates `fallback()` before the call, even though the value is present. `orElseGet` only calls the supplier when the `Optional` is empty, so it doesn\'t run here.',
    },
    {
      q: '`findCustomer(id)` returns `Optional<Customer>`, and `Customer.coupon()` returns `Optional<String>`. How do you get an `Optional<String>` of the coupon?',
      options: [
        '`findCustomer(id).map(Customer::coupon)`',
        '`findCustomer(id).flatMap(Customer::coupon)`',
        '`findCustomer(id).get().coupon().get()`',
        '`findCustomer(id).filter(Customer::coupon)`',
      ],
      answer: 1,
      explain: '`map` would wrap the result again, giving `Optional<Optional<String>>`. `flatMap` is for functions that already return an `Optional`. Option 3 throws when either value is missing.',
    },
    {
      q: 'A repository method should return all tasks of a project, possibly none. What is the best return type?',
      options: ['`Optional<List<Task>>`', '`List<Task>` (empty when none)', '`List<Optional<Task>>`', '`Task[]` or `null`'],
      answer: 1,
      explain: 'An empty list already represents "no results", and Spring Data never returns `null` for collections. Wrapping a list in `Optional` gives callers two ways to say the same thing.',
    },
  ],
  sources: [
    { title: 'Optional (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html' },
    { title: 'Spring Data JPA: Null Handling of Repository Methods', url: 'https://docs.spring.io/spring-data/jpa/reference/repositories/null-handling.html' },
    { title: 'CrudRepository (Spring Data Commons API)', url: 'https://docs.spring.io/spring-data/commons/docs/current/api/org/springframework/data/repository/CrudRepository.html' },
  ],
  related: ['java/streams', 'java/lambdas', 'spring/spring-data-repositories', 'spring/error-handling'],
  glossary: [
    { term: 'Optional', definition: 'A container that holds one value or none, used as a method return type to signal that a result may be absent.' },
    { term: 'Eager evaluation', definition: 'Computing an expression before it is needed, as Java does for every method argument, including the argument of `orElse`.' },
  ],
};

export default lesson;

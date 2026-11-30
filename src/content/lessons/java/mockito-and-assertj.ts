import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'mockito-and-assertj',
  title: 'Mockito and AssertJ',
  summary: 'Readable assertions with AssertJ and test doubles with Mockito: stubbing, verifying, argument captors, `@Mock`/`@InjectMocks`, strict stubs, and what you should not mock, compared with Jest.',
  level: 'core',
  minutes: 14,
  objectives: [
    'Write fluent AssertJ assertions on values, collections and exceptions, including soft assertions',
    'Create mocks, stub them with `when(...).thenReturn(...)` and check interactions with `verify`',
    'Use `MockitoExtension` with `@Mock`, `@InjectMocks` and `@Captor`, and understand strict stubs',
    'Map Jest\'s `jest.fn()`, `mockReturnValue` and `toHaveBeenCalledWith` to Mockito',
    'Decide what to mock and what to use for real',
  ],
  prerequisites: ['java/testing-junit', 'spring/ioc-and-dependency-injection'],
  sections: [
    {
      id: 'the-code-under-test',
      title: 'The code under test',
      blocks: [
        {
          type: 'p',
          text: 'Unit tests of a service replace its collaborators (a repository, an email sender) with **test doubles**, so the test is fast and only exercises the service\'s own logic. This lesson tests a small TaskFlow service that assigns a task to someone and notifies them. Because the service receives its dependencies through the constructor, a test can pass in anything that implements the interfaces. That is constructor injection paying off.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Task.java',
          code: `package com.example.taskflow.tasks;

public record Task(long id, String title, String assignee, Status status) {
    public enum Status { TODO, IN_PROGRESS, DONE }

    public Task assignTo(String newAssignee) {
        return new Task(id, title, newAssignee, status);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskService.java',
          code: `package com.example.taskflow.tasks;

import java.util.List;
import java.util.Optional;

interface TaskRepository {
    Optional<Task> findById(long id);
    Task save(Task task);
    List<Task> findByAssignee(String assignee);
}

interface Notifier {
    void taskAssigned(String assignee, String taskTitle);
}

class TaskNotFoundException extends RuntimeException {
    TaskNotFoundException(long id) {
        super("Task " + id + " not found");
    }
}

public class TaskService {
    private final TaskRepository tasks;
    private final Notifier notifier;

    public TaskService(TaskRepository tasks, Notifier notifier) {
        this.tasks = tasks;
        this.notifier = notifier;
    }

    public Task assign(long taskId, String assignee) {
        Task task = tasks.findById(taskId).orElseThrow(() -> new TaskNotFoundException(taskId));
        if (task.status() == Task.Status.DONE) {
            throw new IllegalStateException("Task " + taskId + " is already done");
        }
        Task saved = tasks.save(task.assignTo(assignee));
        notifier.taskAssigned(assignee, saved.title());
        return saved;
    }

    public List<String> openTitlesFor(String assignee) {
        return tasks.findByAssignee(assignee).stream()
                .filter(t -> t.status() != Task.Status.DONE)
                .map(Task::title)
                .sorted()
                .toList();
    }
}`,
          caption: 'The collaborators sit in one file to keep the lesson short; in a real project each has its own file, and `TaskRepository` would be a Spring Data interface.',
        },
      ],
    },
    {
      id: 'assertj',
      title: 'AssertJ: assertions that read like sentences',
      blocks: [
        {
          type: 'p',
          text: '**AssertJ** (included in Spring Boot\'s test starters) starts every assertion with `assertThat(actual)` and continues with methods that depend on the type: string methods for a `String`, collection methods for a `List`. Your IDE completes them, the order is always actual-then-expected, and failure messages describe the values in full. It is the closest thing to Jest\'s `expect`.',
        },
        {
          type: 'compare',
          title: 'expect vs assertThat',
          left: {
            label: 'Jest',
            lang: 'ts',
            code: `expect(task.title).toBe('Fix login');
expect(task.title).toContain('login');
expect(tasks).toHaveLength(3);
expect(tasks.map((t) => t.title))
  .toEqual(['Deploy', 'Fix login', 'Review PR']);
expect(task).toEqual({ id: 1, title: 'Fix login', assignee: 'amal', status: 'TODO' });
expect(() => Object.freeze([task]).push(task)).toThrow(TypeError);`,
          },
          right: {
            label: 'AssertJ',
            lang: 'java',
            verify: 'spring',
            file: 'AssertjTourTest.java',
            code: `package com.example.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.taskflow.tasks.Task.Status;
import java.util.List;
import org.junit.jupiter.api.Test;

class AssertjTourTest {
    final Task task = new Task(1, "Fix login", "amal", Status.TODO);
    final List<Task> tasks = List.of(
            task,
            new Task(2, "Review PR", "karim", Status.DONE),
            new Task(3, "Deploy", "amal", Status.IN_PROGRESS));

    @Test
    void tour() {
        assertThat(task.title()).isEqualTo("Fix login").contains("login");
        assertThat(tasks).hasSize(3);
        assertThat(tasks).extracting(Task::title)
                .containsExactlyInAnyOrder("Deploy", "Fix login", "Review PR");
        assertThat(task).isEqualTo(new Task(1, "Fix login", "amal", Status.TODO));
        assertThatThrownBy(() -> List.of(task).add(task))
                .isInstanceOf(UnsupportedOperationException.class);
    }
}`,
          },
          note: 'Records give value equality, so `isEqualTo` compares all components. For classes without `equals`, use `usingRecursiveComparison().isEqualTo(expected)`. The test passes, and the last line shows that `List.of` lists are unmodifiable.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CollectionAssertionsTest.java',
          code: `package com.example.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.tuple;

import com.example.taskflow.tasks.Task.Status;
import java.util.List;
import org.assertj.core.api.SoftAssertions;
import org.junit.jupiter.api.Test;

class CollectionAssertionsTest {
    final List<Task> tasks = List.of(
            new Task(1, "Fix login", "amal", Status.TODO),
            new Task(2, "Review PR", "karim", Status.DONE),
            new Task(3, "Deploy", "amal", Status.IN_PROGRESS));

    @Test
    void collections() {
        assertThat(tasks)
                .filteredOn(t -> t.assignee().equals("amal"))
                .extracting(Task::title, Task::status)
                .containsExactly(tuple("Fix login", Status.TODO), tuple("Deploy", Status.IN_PROGRESS));

        assertThat(tasks).allSatisfy(t -> assertThat(t.id()).isPositive());
        assertThat(tasks).anyMatch(t -> t.status() == Status.DONE);
    }

    @Test
    void exceptions() {
        assertThatExceptionOfType(TaskNotFoundException.class)
                .isThrownBy(() -> { throw new TaskNotFoundException(42); })
                .withMessage("Task 42 not found");
    }

    @Test
    void softAssertions() {
        Task task = tasks.get(0);
        SoftAssertions.assertSoftly(softly -> {
            softly.assertThat(task.title()).isEqualTo("Fix login");
            softly.assertThat(task.assignee()).isEqualTo("amal");
            softly.assertThat(task.status()).isEqualTo(Status.TODO);
        }); // reports every failed line at once, not only the first
    }
}`,
          highlight: [20, 21, 22, 23, 31, 32, 33, 39],
          caption: 'All three tests pass. `containsExactly` checks order too; `containsExactlyInAnyOrder` doesn\'t.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'An assertion that asserts nothing',
          text: '`assertThat(tasks.isEmpty());` compiles and always passes: it creates an assertion object and never calls a check on it. Always finish with a method such as `isTrue()`, or better `assertThat(tasks).isEmpty()`. Two imports also look alike: use `org.assertj.core.api.Assertions.assertThat`, not the deprecated `org.junit.Assert.assertThat` from JUnit 4.',
        },
      ],
    },
    {
      id: 'mockito-basics',
      title: 'Mockito: stub, then verify',
      blocks: [
        {
          type: 'p',
          text: '**Mockito** creates a **mock**: an object that implements an interface (or extends a class) and records every call made on it. By default each method returns an "empty" value: `null`, `0`, `false`, an empty `Optional` or an empty collection. You **stub** the calls the test needs with `when(...).thenReturn(...)`, run the code, then **verify** the calls that matter.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskServicePlainMockitoTest.java',
          code: `package com.example.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.taskflow.tasks.Task.Status;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class TaskServicePlainMockitoTest {
    final TaskRepository tasks = mock(TaskRepository.class);
    final Notifier notifier = mock(Notifier.class);
    final TaskService service = new TaskService(tasks, notifier);

    @Test
    void assignsAndNotifies() {
        when(tasks.findById(1L)).thenReturn(Optional.of(new Task(1, "Fix login", null, Status.TODO)));
        when(tasks.save(any(Task.class))).thenAnswer(call -> call.getArgument(0)); // return what was saved

        Task result = service.assign(1L, "amal");

        assertThat(result.assignee()).isEqualTo("amal");
        verify(notifier).taskAssigned("amal", "Fix login");
    }

    @Test
    void doesNotSaveADoneTask() {
        when(tasks.findById(2L)).thenReturn(Optional.of(new Task(2, "Review PR", "karim", Status.DONE)));

        assertThatThrownBy(() -> service.assign(2L, "amal"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("Task 2 is already done");
        verify(tasks, never()).save(any());
    }
}`,
          highlight: [22, 23, 27, 28, 35, 38],
          caption: 'Both tests pass. `verify(mock)` means "called exactly once with these arguments"; `times(2)`, `never()`, `atLeastOnce()` change the count.',
        },
        {
          type: 'list',
          items: [
            '`thenThrow(new X())` makes a stub throw; `thenReturn(a, b)` returns `a` then `b` on consecutive calls.',
            'For `void` methods, the form is reversed: `doThrow(new X()).when(notifier).taskAssigned(any(), any())`.',
            '**Argument matchers** (`any()`, `eq(...)`, `anyLong()`, `argThat(...)`) match flexibly. If one argument uses a matcher, all must: write `taskAssigned(eq("amal"), any())`, not `taskAssigned("amal", any())`, or Mockito throws `InvalidUseOfMatchersException`.',
            '`BDDMockito` offers the same API in given-when-then words: `given(tasks.findById(1L)).willReturn(...)` and `then(notifier).should().taskAssigned(...)`.',
          ],
        },
      ],
    },
    {
      id: 'mockito-extension',
      title: '@Mock, @InjectMocks and strict stubs',
      blocks: [
        {
          type: 'p',
          text: 'With JUnit Jupiter, register `MockitoExtension` and let annotations do the wiring: `@Mock` creates a fresh mock per test, `@InjectMocks` builds the class under test and passes the mocks to its **constructor** (the biggest one), and `@Captor` creates an `ArgumentCaptor` to grab the exact object passed to a mock.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskServiceTest.java',
          code: `package com.example.taskflow.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.example.taskflow.tasks.Task.Status;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class TaskServiceTest {
    @Mock TaskRepository tasks;
    @Mock Notifier notifier;
    @InjectMocks TaskService service;
    @Captor ArgumentCaptor<Task> savedTask;

    @Test
    void savesTheTaskWithTheNewAssignee() {
        when(tasks.findById(7L)).thenReturn(Optional.of(new Task(7, "Deploy", "amal", Status.IN_PROGRESS)));
        when(tasks.save(any())).thenAnswer(call -> call.getArgument(0));

        service.assign(7L, "karim");

        verify(tasks).save(savedTask.capture());
        assertThat(savedTask.getValue())
                .isEqualTo(new Task(7, "Deploy", "karim", Status.IN_PROGRESS));
    }

    @Test
    void unknownTaskIsRejectedAndNobodyIsNotified() {
        when(tasks.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.assign(99L, "sara"))
                .isInstanceOf(TaskNotFoundException.class)
                .hasMessage("Task 99 not found");
        verifyNoInteractions(notifier);
    }

    @Test
    void openTitlesAreSortedAndSkipDoneTasks() {
        when(tasks.findByAssignee("amal")).thenReturn(List.of(
                new Task(1, "Write tests", "amal", Status.TODO),
                new Task(2, "Archive board", "amal", Status.DONE),
                new Task(3, "Deploy", "amal", Status.IN_PROGRESS)));

        assertThat(service.openTitlesFor("amal")).containsExactly("Deploy", "Write tests");
    }
}`,
          highlight: [21, 23, 24, 25, 26, 35, 36],
          caption: 'All three tests pass. The captor checks the object that was *saved*, which is the behaviour that matters, not only the return value.',
        },
        {
          type: 'p',
          text: '`MockitoExtension` uses **strict stubs** by default. A test fails with `UnnecessaryStubbingException` if it stubs a call that the code never makes, and Mockito reports a `PotentialStubbingProblem` when the code calls a stubbed method with different arguments than the stub. Both usually point at a real mistake: a stale test, or code that passes the wrong id. When a stub is legitimately optional (a shared setup used by only some tests), mark it with `lenient().when(...)`.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Mockito 5 on Java 21',
          text: 'Since Mockito 5 the **inline mock maker** is the default, so final classes can be mocked too. It instruments classes through a Java agent that Mockito attaches at runtime, and Java 21 prints a warning about dynamically loaded agents (JEP 451). The Mockito documentation shows how to add `mockito-core` as a `-javaagent` in Maven or Gradle to remove the warning.',
        },
      ],
    },
    {
      id: 'what-not-to-mock',
      title: 'What not to mock',
      blocks: [
        {
          type: 'p',
          text: 'Mocks make tests fast and isolated, but every mock is an assumption about how the real thing behaves. Too many, and the test only proves that the code calls methods in the order the test expects; it breaks on every refactoring and catches no real bugs.',
        },
        {
          type: 'list',
          items: [
            '**Don\'t mock values.** Records, DTOs, `String`, `LocalDate`, `List`: create real ones. Mocking a `Task` record is more code and less truth.',
            '**Don\'t mock the class under test**, and avoid `spy()` on it. If you need to, the class probably does too much.',
            '**Don\'t mock types you don\'t own** (a `RestClient`, a JPA `EntityManager`). Wrap them in your own small interface, mock that in service tests, and test the wrapper against the real thing (an HTTP stub server, Testcontainers).',
            '**Don\'t verify everything.** Verify the interactions that are the behaviour (an email is sent, a payment is captured), not every query a method happens to make.',
            '**Mock at the boundary:** repositories, clients of other services, the clock (pass a `java.time.Clock`), message publishers.',
          ],
        },
        {
          type: 'table',
          head: ['Jest', 'Mockito'],
          rows: [
            ['`const repo = { findById: jest.fn() }`', '`TaskRepository repo = mock(TaskRepository.class)` or `@Mock`'],
            ['`repo.findById.mockReturnValue(task)`', '`when(repo.findById(1L)).thenReturn(Optional.of(task))`'],
            ['`mockResolvedValue` / `mockRejectedValue`', '`thenReturn(...)` / `thenThrow(...)` (calls are synchronous)'],
            ['`mockImplementation(fn)`', '`thenAnswer(call -> ...)`'],
            ['`expect(fn).toHaveBeenCalledWith(a, b)`', '`verify(mock).method(a, b)`'],
            ['`expect(fn).toHaveBeenCalledTimes(2)`', '`verify(mock, times(2)).method(...)`'],
            ['`fn.mock.calls[0][0]`', '`ArgumentCaptor` / `@Captor`'],
            ['`jest.spyOn(obj, \'m\')`', '`spy(obj)` (use rarely)'],
            ['`jest.mock(\'./module\')`', 'no direct equivalent (`mockStatic` exists for static methods, use it rarely): inject the dependency through the constructor'],
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Mocks inside a Spring test context',
          text: 'In `@WebMvcTest` and `@SpringBootTest` you replace a bean with a Mockito mock using `@MockitoBean` (from Spring Framework, `org.springframework.test.context.bean.override.mockito`). The older `@MockBean` from Spring Boot was deprecated in Boot 3.4 and is gone in Boot 4. For a plain service, prefer the fast `MockitoExtension` test above. See [Web layer tests](/spring/web-layer-tests/).',
        },
      ],
    },
  ],
  takeaways: [
    'AssertJ: `assertThat(actual)` then type-specific checks; `extracting`, `containsExactly`, `assertThatThrownBy`, `assertSoftly`.',
    'Always end an AssertJ chain with a check; `assertThat(x);` alone asserts nothing.',
    'Mockito: `mock` or `@Mock`, stub with `when(...).thenReturn(...)`, check with `verify`, inspect arguments with `ArgumentCaptor`.',
    '`MockitoExtension` + `@InjectMocks` uses constructor injection and strict stubs: unused or mismatched stubs fail the test.',
    'Mock boundaries you own (repositories, clients, notifiers), never values or the class under test.',
    'In Spring Boot 4 test contexts, use `@MockitoBean`; `@MockBean` no longer exists.',
  ],
  interview: [
    {
      q: 'What is the difference between a mock, a stub and a spy?',
      a: 'A stub returns canned answers so the code under test can run; a mock also records calls so the test can verify interactions. In Mockito one `mock()` object plays both roles: `when(...).thenReturn(...)` is stubbing and `verify(...)` is mock-style checking. A spy wraps a real object and calls its real methods unless you stub them; I use spies rarely, mostly for legacy code, because partial mocking usually signals a class doing too much.',
    },
    {
      q: 'What does `@InjectMocks` do, and why is constructor injection important for it?',
      a: 'With `MockitoExtension`, `@InjectMocks` creates the class under test and injects the `@Mock` fields into it, trying the biggest constructor first, then setters, then fields. With constructor injection the dependencies are explicit and final, so injection is predictable, and I can also skip the annotation and call `new TaskService(repo, notifier)` myself. With field injection Mockito has to fall back to reflection, and a missing mock silently leaves a `null` field.',
    },
    {
      q: 'What are Mockito strict stubs?',
      a: 'It is the default strictness of `MockitoExtension`. The test fails with `UnnecessaryStubbingException` if a stub is never used, and Mockito reports a `PotentialStubbingProblem` when the code calls a stubbed method with different arguments. That keeps tests clean and catches real bugs, like passing the wrong id. When a stub is legitimately optional I mark it `lenient()`, rather than lowering strictness for the whole class.',
    },
    {
      q: 'What should you not mock?',
      a: 'Values and data objects, such as records, DTOs, collections and dates: real instances are simpler and more truthful. The class under test itself. And types I don\'t own, like an HTTP client or the `EntityManager`, because my mock encodes my guess about their behaviour; I wrap them behind an interface of mine and test the wrapper with an integration test. I mock at architectural boundaries and verify only the interactions that are the actual behaviour.',
    },
  ],
  quiz: [
    {
      q: 'A mock\'s method returning `Optional<Task>` was not stubbed. What does it return when called?',
      options: ['`null`', '`Optional.empty()`', 'It throws `UnsupportedOperationException`', 'A mock `Optional`'],
      answer: 1,
      explain: 'Mockito returns "empty" values for common types: `Optional.empty()`, empty collections, `0`, `false`, and `null` for other objects. That is why an unstubbed `findById` makes the service throw `TaskNotFoundException` rather than a `NullPointerException`.',
    },
    {
      q: 'Which stubbing is valid?',
      options: [
        '`when(notifier.taskAssigned("amal", any())).thenReturn(true)`',
        '`doThrow(new IllegalStateException()).when(notifier).taskAssigned(eq("amal"), any())`',
        '`when(notifier).taskAssigned(any(), any()).thenThrow(...)`',
        '`notifier.taskAssigned(any(), any()).thenThrow(...)`',
      ],
      answer: 1,
      explain: '`taskAssigned` returns `void`, so it can\'t be passed to `when(...)`: use the `doThrow(...).when(mock).method(...)` form. The first option also mixes a raw value with a matcher; all arguments must be matchers once one is, hence `eq("amal")`.',
    },
    {
      q: 'With `MockitoExtension`, a test stubs `when(repo.findById(1L))` but the code under test never calls `findById`. What happens?',
      options: [
        'Nothing, the stub is ignored',
        'The test fails with `UnnecessaryStubbingException`',
        'A warning is printed and the test passes',
        'The stub is applied to the next test',
      ],
      answer: 1,
      explain: 'The extension\'s default strictness is `STRICT_STUBS`, which fails tests with unused stubs. Mocks are fresh for each test, so nothing carries over. Use `lenient()` for a stub that is legitimately optional.',
    },
    {
      q: 'What does `assertThat(tasks.isEmpty());` check?',
      options: [
        'That `tasks` is empty',
        'That `tasks` is not empty',
        'Nothing: no assertion method is called, so it always passes',
        'It doesn\'t compile',
      ],
      answer: 2,
      explain: '`assertThat(boolean)` only creates an assertion object. Without `.isTrue()` nothing is checked. Write `assertThat(tasks).isEmpty()`, which also prints the list\'s contents if it fails.',
    },
  ],
  sources: [
    { title: 'Mockito Javadoc (Mockito class, current)', url: 'https://site.mockito.org/javadoc/current/org/mockito/Mockito.html' },
    { title: 'AssertJ documentation', url: 'https://assertj.github.io/doc/' },
    { title: 'JUnit User Guide', url: 'https://docs.junit.org/current/user-guide/' },
    {
      title: 'Spring Boot reference: Testing',
      url: 'https://docs.spring.io/spring-boot/reference/testing/index.html',
    },
  ],
  related: ['java/testing-junit', 'spring/testing-strategy', 'spring/web-layer-tests', 'principles/dependency-inversion'],
  glossary: [
    {
      term: 'Mock',
      definition: 'A test double that records the calls made on it and returns stubbed or default values, so a test can stub behaviour and verify interactions.',
    },
    {
      term: 'Strict stubs',
      definition: 'Mockito\'s default strictness with `MockitoExtension`: unused stubs and stubs called with different arguments are reported as errors.',
    },
    {
      term: 'Argument captor',
      definition: 'A Mockito `ArgumentCaptor` that records the argument passed to a mock so the test can assert on it.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'template-method',
  title: 'Template method',
  summary: 'Fix the steps of an algorithm in one place and let the details vary: the abstract skeleton with hooks, the template-plus-callback style Spring uses in `JdbcTemplate` and `TransactionTemplate`, and `AbstractList` in the JDK.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Write a template method: a `final` skeleton calling abstract steps and optional hooks',
    'Replace the inheritance version with composition and lambdas when that is simpler',
    'Explain what `JdbcTemplate`, `TransactionTemplate` and `RestClient.exchange` do for you, and why they take callbacks',
    'Recognise template methods in `AbstractList`, `HttpServlet` and `OncePerRequestFilter`, and know when inheritance is the wrong tool',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'java/lambdas'],
  sections: [
    {
      id: 'the-problem',
      title: 'The problem: the same steps, written twice',
      blocks: [
        {
          type: 'p',
          text: 'TaskFlow imports tasks from a CSV file and from a Trello export. Both imports do the same thing: parse the input, skip invalid rows, save the valid ones, build a report, notify someone. Only parsing and a couple of rules differ. Written as two independent classes, the shared flow is copied, and the day someone fixes "count skipped rows" in one importer, the other one keeps the bug.',
        },
        {
          type: 'p',
          text: 'The **Template method** pattern (Gang of Four) puts the skeleton of the algorithm in one method of a base class, and defers some steps to subclasses. The base class calls the subclass, not the other way around; this inversion is sometimes called the *Hollywood principle*: "don\'t call us, we\'ll call you".',
        },
        {
          type: 'list',
          items: [
            'The **template method** itself: the fixed sequence of steps, usually `final` so no subclass can reorder it.',
            '**Primitive operations**: `abstract` steps every subclass must provide (here, `parse`).',
            '**Hooks**: steps with a default (often empty) implementation that subclasses *may* override (here, `accept` and `afterImport`).',
          ],
        },
      ],
    },
    {
      id: 'skeleton-and-hooks',
      title: 'The abstract skeleton',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ImportDemo.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class ImportDemo {
    record TaskRow(String title, String assignee) {}

    record ImportReport(String source, int imported, int skipped) {}

    abstract static class TaskImporter {
        private final List<TaskRow> saved = new ArrayList<>();

        // the template method: final, so the order of the steps can't change
        public final ImportReport importAll(String input) {
            int skipped = 0;
            for (TaskRow row : parse(input)) {
                if (row.title().isBlank() || !accept(row)) {
                    skipped++;
                    continue;
                }
                saved.add(row);
            }
            var report = new ImportReport(sourceName(), saved.size(), skipped);
            afterImport(report);
            return report;
        }

        protected abstract String sourceName();                 // primitive operation
        protected abstract List<TaskRow> parse(String input);   // primitive operation

        protected boolean accept(TaskRow row) { return true; }  // hook with a default
        protected void afterImport(ImportReport report) {}      // empty hook
    }

    static final class CsvImporter extends TaskImporter {
        protected String sourceName() { return "csv"; }

        protected List<TaskRow> parse(String input) {
            return input.lines().skip(1)               // skip the header
                    .map(line -> line.split(",", -1))
                    .map(cols -> new TaskRow(cols[0].trim(), cols[1].trim()))
                    .toList();
        }
    }

    static final class TrelloImporter extends TaskImporter {
        protected String sourceName() { return "trello"; }

        protected List<TaskRow> parse(String input) {
            return input.lines()
                    .map(line -> line.split("[|]", -1))
                    .map(cols -> new TaskRow(cols[0].trim(), cols[1].trim()))
                    .toList();
        }

        @Override
        protected boolean accept(TaskRow row) {
            return !row.assignee().isEmpty();          // unassigned cards stay in Trello
        }

        @Override
        protected void afterImport(ImportReport report) {
            System.out.println("trello: " + report.imported() + " cards imported, notifying the board owner");
        }
    }

    public static void main(String[] args) {
        var csv = """
                title,assignee
                Plan sprint,Amal
                ,Karim
                Review PR,Sara""";
        var trello = """
                Fix login redirect | Youssef
                Write release notes |
                Deploy 2.4 | Sara""";

        System.out.println(new CsvImporter().importAll(csv));
        System.out.println(new TrelloImporter().importAll(trello));
    }
}`,
          highlight: [13, 27, 28, 30, 31],
          output: `ImportReport[source=csv, imported=2, skipped=1]
trello: 2 cards imported, notifying the board owner
ImportReport[source=trello, imported=2, skipped=1]`,
          caption: 'The skipping, counting and reporting exist once. A subclass supplies only what differs.',
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Access modifiers carry the design',
          text: 'Make the template method `public final` and the steps `protected`: callers can only run the whole algorithm, and subclasses can only fill in the blanks. This is also where `final` on a method earns its keep (see [static and final](/java/static-and-final/)).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Don\'t call overridable steps from a constructor',
          text: 'If the base class constructor calls `parse()` or a hook, the subclass\'s override runs **before the subclass\'s fields are initialised**, and sees `null`s. Call steps from the template method, never from constructors.',
        },
      ],
    },
    {
      id: 'composition-with-lambdas',
      title: 'Template plus callback: the composition version',
      blocks: [
        {
          type: 'p',
          text: 'Inheritance is not the only way to vary a step. Keep the skeleton in a concrete class and pass the varying step as an object, often a lambda. This **template + callback** style is what Spring\'s `*Template` classes do: the template owns the boring, error-prone part (open, try, commit or roll back, close, translate exceptions) and you pass only the interesting part.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'CallbackTemplateDemo.java',
          code: `public class CallbackTemplateDemo {
    interface Tx {
        void execute(String sql);
    }

    @FunctionalInterface
    interface TxCallback<T> {
        T doInTransaction(Tx tx);
    }

    static final class TxTemplate {
        <T> T execute(TxCallback<T> callback) {
            System.out.println("open connection, BEGIN");
            try {
                T result = callback.doInTransaction(sql -> System.out.println("  " + sql));
                System.out.println("COMMIT");
                return result;
            } catch (RuntimeException e) {
                System.out.println("ROLLBACK (" + e.getMessage() + ")");
                throw e;
            } finally {
                System.out.println("close connection");
            }
        }
    }

    public static void main(String[] args) {
        var template = new TxTemplate();

        int moved = template.execute(tx -> {
            tx.execute("UPDATE tasks SET project_id = 2 WHERE project_id = 1");
            tx.execute("DELETE FROM projects WHERE id = 1");
            return 3;
        });
        System.out.println("moved " + moved + " tasks");

        try {
            template.execute(tx -> {
                tx.execute("INSERT INTO tasks (title) VALUES ('Archive me')");
                throw new IllegalStateException("project is archived");
            });
        } catch (IllegalStateException e) {
            System.out.println("caller sees: " + e.getMessage());
        }
    }
}`,
          highlight: [12, 15, 18, 19, 20, 21, 22],
          output: `open connection, BEGIN
  UPDATE tasks SET project_id = 2 WHERE project_id = 1
  DELETE FROM projects WHERE id = 1
COMMIT
close connection
moved 3 tasks
open connection, BEGIN
  INSERT INTO tasks (title) VALUES ('Archive me')
ROLLBACK (project is archived)
close connection
caller sees: project is archived`,
          caption: 'A toy `TransactionTemplate`: the skeleton is fixed, the callback is the variable step, and the caller can\'t forget to commit, roll back or close.',
        },
        {
          type: 'compare',
          title: 'You have used this shape with Prisma',
          left: {
            label: 'Prisma (TypeScript)',
            lang: 'ts',
            code: `const moved = await prisma.$transaction(async (tx) => {
  const { count } = await tx.task.updateMany({
    where: { projectId: 1 },
    data: { projectId: 2 },
  });
  await tx.project.delete({ where: { id: 1 } });
  return count;
});`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `int moved = transactionTemplate.execute(status -> {
    int count = jdbc.update(
            "UPDATE tasks SET project_id = 2 WHERE project_id = 1");
    jdbc.update("DELETE FROM projects WHERE id = 1");
    return count;
});`,
          },
          note: 'A higher-order function in TypeScript, a template class taking a functional interface in Java. In both, a thrown exception inside the callback rolls the transaction back.',
        },
      ],
    },
    {
      id: 'spring-templates',
      title: 'Templates in Spring',
      blocks: [
        {
          type: 'p',
          text: 'In the reference documentation\'s words, `JdbcTemplate` "executes the core JDBC workflow, leaving application code to provide SQL and extract results". It gets a connection, prepares the statement, binds parameters, iterates the `ResultSet`, translates `SQLException` into Spring\'s `DataAccessException` hierarchy and closes everything, even on failure. You pass a `RowMapper` callback for one row. `TransactionTemplate` "adopts the same approach": you pass a `TransactionCallback` and it begins, commits or rolls back.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectMaintenance.java',
          code: `package com.example.projects;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class ProjectMaintenance {

    record TaskSummary(long id, String title, boolean done) {}

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    ProjectMaintenance(JdbcTemplate jdbc, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.tx = tx;
    }

    List<TaskSummary> openTasks(long projectId) {
        return jdbc.query(
                "SELECT id, title, done FROM tasks WHERE project_id = ? AND done = false ORDER BY id",
                (rs, rowNum) -> new TaskSummary(rs.getLong("id"), rs.getString("title"), rs.getBoolean("done")),
                projectId);
    }

    int mergeInto(long fromProjectId, long toProjectId) {
        Integer moved = tx.execute(status -> {
            int count = jdbc.update("UPDATE tasks SET project_id = ? WHERE project_id = ?",
                    toProjectId, fromProjectId);
            jdbc.update("DELETE FROM projects WHERE id = ?", fromProjectId);
            return count;
        });
        return moved == null ? 0 : moved;
    }
}`,
          highlight: [22, 23, 24, 25, 29, 30, 31, 32, 33, 34],
          caption: 'Both templates are thread-safe singletons that Boot auto-configures. In new code, `JdbcClient` offers the same workflow with a fluent API; for most transactions, `@Transactional` is simpler (see [Transactions](/spring/transactions/)).',
        },
        {
          type: 'p',
          text: '`RestTemplate` was the HTTP member of the family; it is now deprecated for removal (Framework 7.1). Its replacement `RestClient` keeps the callback idea where you need full control: `exchange((request, response) -> ...)` hands you the raw response and still closes it for you.',
        },
        {
          type: 'p',
          text: 'Spring also uses the classic **inheritance** version. `OncePerRequestFilter` implements `doFilter` once (skip if already applied for this request, handle async dispatches) and asks you for one step, `doFilterInternal`. Actuator\'s `AbstractHealthIndicator` catches exceptions and turns them into `DOWN` around your `doHealthCheck`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'RequestIdFilter.java',
          code: `package com.example.projects;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
class RequestIdFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        var requestId = request.getHeader("X-Request-Id");
        response.setHeader("X-Request-Id", requestId != null ? requestId : UUID.randomUUID().toString());
        chain.doFilter(request, response);
    }
}`,
          caption: 'You write one step; the base class\'s `doFilter` is the template method around it.',
        },
      ],
    },
    {
      id: 'jdk-templates',
      title: 'Templates in the JDK: AbstractList',
      blocks: [
        {
          type: 'p',
          text: '`java.util.AbstractList` is the textbook example. Implement two primitive operations, `get(int)` and `size()`, and you inherit a working `iterator()`, `contains`, `indexOf`, `subList`, `equals`, `hashCode`, `toString` and streams, all written in terms of those two. Mutators like `add` are hooks that throw `UnsupportedOperationException` until you override them.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'SprintDays.java',
          code: `import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.AbstractList;
import java.util.Objects;

public class SprintDays {
    static final class Days extends AbstractList<LocalDate> {
        private final LocalDate start;
        private final int length;

        Days(LocalDate start, int length) {
            this.start = start;
            this.length = length;
        }

        @Override
        public LocalDate get(int index) {
            Objects.checkIndex(index, length);
            return start.plusDays(index);
        }

        @Override
        public int size() {
            return length;
        }
    }

    public static void main(String[] args) {
        var sprint = new Days(LocalDate.of(2026, 12, 1), 14);

        System.out.println(sprint.get(13));
        System.out.println(sprint.contains(LocalDate.of(2026, 12, 5)));
        System.out.println(sprint.indexOf(LocalDate.of(2026, 12, 3)));
        System.out.println(sprint.subList(0, 3));
        System.out.println(sprint.stream().filter(d -> d.getDayOfWeek() == DayOfWeek.MONDAY).toList());
        try {
            sprint.add(LocalDate.of(2026, 12, 15));
        } catch (UnsupportedOperationException e) {
            System.out.println("add() is a hook this list doesn't implement");
        }
    }
}`,
          highlight: [17, 23],
          output: `2026-12-14
true
2
[2026-12-01, 2026-12-02, 2026-12-03]
[2026-12-07, 2026-12-14]
add() is a hook this list doesn't implement`,
          caption: 'Fourteen dates, no array: every inherited method is built on `get` and `size`.',
        },
        {
          type: 'p',
          text: 'Other JDK examples: `InputStream.read(byte[], int, int)` is implemented on top of the abstract single-byte `read()`, and `HttpServlet.service()` dispatches to the `doGet`/`doPost` hooks you override.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'When not to use inheritance for it',
      blocks: [
        {
          type: 'table',
          head: ['Abstract class with hooks', 'Template + callback (composition)'],
          rows: [
            ['steps fixed at compile time, by subclass', 'steps chosen at run time, per call'],
            ['uses up the single superclass slot', 'the caller can extend anything'],
            ['subclasses see `protected` internals (fragile base class)', 'callbacks see only what is passed in'],
            ['good when a framework gives a clear base class (`OncePerRequestFilter`)', 'good for resource handling (`JdbcTemplate`, `TransactionTemplate`)'],
          ],
        },
        {
          type: 'list',
          items: [
            '**Many hooks** (`beforeParse`, `afterParse`, `beforeSave`, ...) mean the base class is guessing at future needs. Split it, or switch to [strategies](/principles/strategy/).',
            '**Subclasses that override most steps** aren\'t sharing a skeleton; they are different algorithms.',
            '**One variable step** is almost always a lambda parameter, not a subclass. That is the lesson of [composition over inheritance](/principles/composition-over-inheritance/).',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Same goal, two mechanisms',
          text: 'Template method and strategy both separate "what stays the same" from "what varies". Template method varies a step by **subclassing**; strategy varies it by **passing an object**. Spring\'s `*Template` classes are a hybrid: a fixed skeleton (template) with the step passed in (strategy), which is why the docs call them callback-based.',
        },
      ],
    },
  ],
  takeaways: [
    'A template method fixes the order of steps in a `final` method and lets subclasses supply abstract steps and optional hooks.',
    'The base class calls the subclass ("don\'t call us, we\'ll call you"); never call overridable steps from a constructor.',
    'Spring\'s `JdbcTemplate`, `TransactionTemplate` and `RestClient.exchange` own the resource handling and take a callback for the variable part.',
    '`AbstractList`, `InputStream`, `HttpServlet` and `OncePerRequestFilter` are inheritance-based template methods.',
    'Prefer a callback or strategy when only one step varies or when the step should be chosen at run time.',
  ],
  interview: [
    {
      q: 'What is the template method pattern? Where is it in the JDK?',
      a: 'A base class implements the skeleton of an algorithm in one method, usually `final`, and calls abstract steps and hooks that subclasses implement. The subclass can change the details but not the order. `AbstractList` is the classic JDK example: you implement `get` and `size` and inherit iteration, search, `equals` and `hashCode`. `HttpServlet.service` dispatching to `doGet`/`doPost` is another.',
    },
    {
      q: 'Is `JdbcTemplate` an example of the template method pattern?',
      a: 'In spirit, yes, but through composition rather than inheritance. `JdbcTemplate` owns the fixed workflow: get a connection, create and execute the statement, iterate the result set, translate `SQLException`s and close resources. The variable step is a callback such as a `RowMapper`, which you pass in as a lambda. Spring\'s docs call this the callback approach, and `TransactionTemplate` uses the same shape.',
    },
    {
      q: 'Template method or strategy: how do you choose?',
      a: 'Both separate the stable algorithm from the varying part. Template method uses inheritance, so the choice is fixed per subclass and the subclass is coupled to the base class\'s internals. Strategy passes an object, so it can change at run time and is easier to test. I use template method mostly when a framework provides the base class, like `OncePerRequestFilter`, and prefer strategies or lambdas in my own code.',
    },
  ],
  quiz: [
    {
      q: 'Why is the template method usually declared `final`?',
      options: [
        'For performance',
        'So subclasses can fill in steps but can\'t change the order of the algorithm',
        'Because abstract classes require it',
        'So it can be called from a constructor',
      ],
      answer: 1,
      explain: 'The point of the pattern is a fixed skeleton. `final` stops a subclass from overriding the sequence itself while still letting it implement the `protected` steps.',
    },
    {
      q: 'You extend `AbstractList<String>` and implement only `get` and `size`. What does `list.add("x")` do?',
      options: [
        'Adds the element',
        'Throws `UnsupportedOperationException`',
        'Doesn\'t compile',
        'Silently does nothing',
      ],
      answer: 1,
      explain: '`add` is a hook whose default implementation throws `UnsupportedOperationException`. Your list is read-only until you override `add` (and `set` / `remove`). It compiles because `add` is not abstract.',
    },
    {
      q: 'What does `JdbcTemplate` do that your `RowMapper` lambda doesn\'t?',
      options: [
        'Maps each row to an object',
        'Opens and closes the connection and statement, iterates the result set and translates `SQLException`',
        'Writes the SQL',
        'Validates the entity',
      ],
      answer: 1,
      explain: 'The template owns the fixed, error-prone workflow; the `RowMapper` is the one variable step: turning the current row into an object. You still write the SQL.',
    },
    {
      q: 'A base class constructor calls an abstract `init()` step that a subclass implements using one of its own fields. What happens?',
      options: [
        'It works; fields are initialised first',
        'The subclass\'s `init()` runs before the subclass\'s field initialisers, so it sees default values like `null`',
        'It doesn\'t compile',
        'Java calls the base class version instead',
      ],
      answer: 1,
      explain: 'The superclass constructor runs before the subclass\'s field initialisers, yet the overridden method is dispatched to the subclass. This is why template steps must be called from the template method, not from constructors.',
    },
  ],
  sources: [
    { title: 'Template Method (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/template-method' },
    {
      title: 'Spring Framework reference: Using JdbcTemplate',
      url: 'https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html',
    },
    {
      title: 'Spring Framework reference: Programmatic transaction management (TransactionTemplate)',
      url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/programmatic.html',
    },
    {
      title: 'AbstractList (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/AbstractList.html',
    },
  ],
  related: ['principles/strategy', 'principles/composition-over-inheritance', 'java/abstract-classes-and-interfaces', 'spring/transactions'],
  glossary: [
    {
      term: 'Template method',
      definition: 'A method that fixes the steps of an algorithm and delegates some of them to abstract methods or hooks implemented by subclasses.',
    },
    {
      term: 'Hook method',
      definition: 'A step in a template method with a default (often empty) implementation that subclasses may override.',
    },
    {
      term: 'Hollywood principle',
      definition: '"Don\'t call us, we\'ll call you": framework or base-class code calls your code at defined points, instead of your code driving the flow.',
    },
  ],
};

export default lesson;

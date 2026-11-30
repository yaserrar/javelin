import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'liskov-substitution',
  title: 'Liskov substitution',
  summary: 'A subtype must keep every promise its parent makes: contracts, preconditions and postconditions, the Rectangle/Square trap, and the version you will actually meet, `UnsupportedOperationException` from `List.of`.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'State the Liskov substitution principle as a rule about **behaviour**, not signatures',
    'Explain why `Square extends Rectangle` breaks callers, and fix it',
    'Apply the contract rules: don\'t strengthen preconditions, don\'t weaken postconditions, keep invariants',
    'Recognise LSP violations in real Java code (`List.of`, read-only repositories, gateways that throw) and design around them',
  ],
  prerequisites: ['java/inheritance-and-polymorphism', 'java/collections', 'principles/open-closed'],
  sections: [
    {
      id: 'definition',
      title: 'Substitutable means "keeps the promises"',
      blocks: [
        {
          type: 'p',
          text: 'Barbara Liskov introduced the idea in a 1987 keynote, and with Jeannette Wing formalised it in 1994 ("A Behavioral Notion of Subtyping"). The short version: **if code works with a `T`, it must keep working when you hand it any subtype of `T`**, without knowing which one it got.',
        },
        {
          type: 'p',
          text: 'The Java compiler already checks the *shape*: an override must have a compatible signature, can\'t reduce visibility and can\'t throw broader checked exceptions. What it can\'t check is the **behaviour** the caller relies on: "after `setWidth(5)` the width is 5", "`add` adds the element", "`refund` accepts a partial amount". Those promises are the type\'s **contract**, usually written in its Javadoc, and LSP says every subtype must honour it.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Why it matters for OCP',
          text: 'The [open/closed principle](/principles/open-closed/) depends on LSP. A `NotificationService` can only stay closed for modification if every new `NotificationChannel` behaves the way the service expects. One subtype that breaks the contract forces an `if (channel instanceof SmsChannel)` back into the closed code.',
        },
        {
          type: 'table',
          head: ['Part of the contract', 'A subtype may…', 'A subtype must not…'],
          rows: [
            ['**Preconditions** (what the caller must provide)', 'accept more (weaken them)', 'demand more (strengthen them)'],
            ['**Postconditions** (what the method guarantees)', 'guarantee more (strengthen them)', 'guarantee less (weaken them)'],
            ['**Invariants** (always true about the object)', 'add its own', 'break the parent\'s'],
            ['**Exceptions**', 'throw fewer, or subtypes of the declared ones', 'throw new kinds the caller can\'t expect'],
          ],
          caption: 'Design by contract, from Bertrand Meyer. "Require no more, promise no less."',
        },
      ],
    },
    {
      id: 'rectangle-square',
      title: 'The Rectangle/Square trap',
      blocks: [
        {
          type: 'p',
          text: 'Every interviewer knows this one. Geometry says a square *is a* rectangle, so `Square extends Rectangle` seems right. To keep its sides equal, `Square` overrides both setters:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RectangleSquare.java',
          code: `public class RectangleSquare {
    static class Rectangle {
        protected int width;
        protected int height;

        void setWidth(int width) { this.width = width; }
        void setHeight(int height) { this.height = height; }
        int area() { return width * height; }
    }

    static class Square extends Rectangle {
        @Override void setWidth(int side) { width = side; height = side; }
        @Override void setHeight(int side) { width = side; height = side; }
    }

    // Written against Rectangle, and correct for every honest Rectangle
    static void layoutBanner(Rectangle r) {
        r.setWidth(5);
        r.setHeight(4);
        var name = r.getClass().getSimpleName();
        System.out.println(name + " area: " + r.area() + (r.area() == 20 ? " (ok)" : " (expected 20)"));
    }

    public static void main(String[] args) {
        layoutBanner(new Rectangle());
        layoutBanner(new Square());
    }
}`,
          highlight: [12, 13],
          output: `Rectangle area: 20 (ok)
Square area: 16 (expected 20)`,
          caption: '`Rectangle.setWidth` promises "the width changes and the height doesn\'t". `Square` weakens that postcondition.',
        },
        {
          type: 'p',
          text: 'The lesson isn\'t about geometry. **"Is-a" in the real world is not "is substitutable for" in code.** A square is a rectangle as a *value*. A *mutable* square is not a mutable rectangle, because the operations a rectangle offers (change one side) are not operations a square can support. Mutability is what breaks the relationship.',
        },
        {
          type: 'p',
          text: 'The fix is to stop pretending. Make shapes immutable values that share only what is true of all of them:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Shapes.java',
          code: `import java.util.List;

public class Shapes {
    sealed interface Shape permits Rect, Square {
        int area();
    }

    record Rect(int width, int height) implements Shape {
        public int area() { return width * height; }
        Rect withWidth(int newWidth) { return new Rect(newWidth, height); }
    }

    record Square(int side) implements Shape {
        public int area() { return side * side; }
    }

    public static void main(String[] args) {
        List<Shape> shapes = List.of(new Rect(5, 4), new Square(4), new Rect(5, 4).withWidth(2));
        shapes.forEach(s -> System.out.println(s + " -> " + s.area()));
    }
}`,
          output: `Rect[width=5, height=4] -> 20
Square[side=4] -> 16
Rect[width=2, height=4] -> 8`,
          caption: 'The only shared promise is `area()`, and every shape keeps it. Resizing exists only where it makes sense.',
        },
      ],
    },
    {
      id: 'list-of',
      title: 'The one you will meet: UnsupportedOperationException',
      blocks: [
        {
          type: 'p',
          text: 'The JDK itself bends LSP. `List` declares `add`, `remove` and `set`, but marks them as **optional operations**: an implementation may throw `UnsupportedOperationException` instead. `List.of(...)` and `List.copyOf(...)` return unmodifiable lists, and `Arrays.asList(...)` returns a fixed-size one. All three are `List`s, and none of them can be passed to code that adds elements.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'OptionalOperations.java',
          code: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class OptionalOperations {
    // Mutates its parameter: relies on a promise List doesn't make
    static void addDefaultTag(List<String> tags) {
        tags.add("taskflow");
    }

    // Returns a new list instead: works with every List
    static List<String> withDefaultTag(List<String> tags) {
        var result = new ArrayList<>(tags);
        result.add("taskflow");
        return List.copyOf(result);
    }

    public static void main(String[] args) {
        Map<String, List<String>> inputs = new LinkedHashMap<>();
        inputs.put("new ArrayList<>(...)", new ArrayList<>(List.of("backend")));
        inputs.put("Arrays.asList(...)", Arrays.asList("backend"));
        inputs.put("List.of(...)", List.of("backend"));

        inputs.forEach((label, tags) -> {
            try {
                addDefaultTag(tags);
                System.out.println(label + ": " + tags);
            } catch (UnsupportedOperationException e) {
                System.out.println(label + ": UnsupportedOperationException");
            }
        });

        System.out.println(withDefaultTag(List.of("backend")));
    }
}`,
          highlight: [10, 15, 16, 17],
          output: `new ArrayList<>(...): [backend, taskflow]
Arrays.asList(...): UnsupportedOperationException
List.of(...): UnsupportedOperationException
[backend, taskflow]`,
        },
        {
          type: 'p',
          text: 'Is this a violation? Technically the `Collection` contract *documents* that mutators may throw, so `List.of` keeps the letter of the contract. In practice it shows exactly the cost LSP warns about: the type `List<String>` no longer tells the caller whether `add` is safe. The JDK designers knew. Their Collections design FAQ calls optional operations "the most controversial design decision in the whole API", chosen because separate `ModifiableList`, `FixedSizeList`, `AppendOnlyList`... interfaces would have exploded the hierarchy.',
        },
        {
          type: 'list',
          items: [
            '**Don\'t mutate collections you received as parameters.** Return a new collection, as `withDefaultTag` does. This also avoids surprising the caller.',
            '**Return unmodifiable collections** from your own APIs (`List.copyOf`), so callers who try to mutate fail fast instead of corrupting your state.',
            'In a TypeScript codebase the same idea is `ReadonlyArray<T>` versus `T[]`. Java has no read-only list *type* in the JDK, so the discipline is on you. See [Immutability](/java/immutability/).',
          ],
        },
      ],
    },
    {
      id: 'repositories',
      title: 'Read-only and mutable repositories',
      blocks: [
        {
          type: 'p',
          text: 'The same trap appears in your own interfaces. TaskFlow keeps archived tasks in a read-only store. Someone makes it implement the general `TaskStore` and throws on writes:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'ArchivedTaskStore.java',
          code: `import java.util.List;
import java.util.Optional;

interface TaskStore {
    Optional<String> findTitle(long id);
    List<String> findAllTitles();
    void save(long id, String title);
    void delete(long id);
}

public class ArchivedTaskStore implements TaskStore {
    public Optional<String> findTitle(long id) { return Optional.empty(); }
    public List<String> findAllTitles() { return List.of(); }

    public void save(long id, String title) {
        throw new UnsupportedOperationException("Archive is read-only");
    }

    public void delete(long id) {
        throw new UnsupportedOperationException("Archive is read-only");
    }
}`,
          caption: 'Before: an implementation that refuses half of its interface. Any code that takes a `TaskStore` and saves will fail at runtime.',
        },
        {
          type: 'p',
          text: 'The fix is to make the type tell the truth. Split the interface so the archive only claims what it can do. Code that only reads asks for `ReadableTaskStore`; code that writes asks for `TaskStore`, and the compiler stops anyone from passing the archive there.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'ArchivedTaskStore.java',
          code: `import java.util.List;
import java.util.Optional;

interface ReadableTaskStore {
    Optional<String> findTitle(long id);
    List<String> findAllTitles();
}

interface TaskStore extends ReadableTaskStore {
    void save(long id, String title);
    void delete(long id);
}

public class ArchivedTaskStore implements ReadableTaskStore {
    public Optional<String> findTitle(long id) { return Optional.empty(); }
    public List<String> findAllTitles() { return List.of(); }
}`,
          caption: 'After: the error moved from runtime to compile time. This is also [interface segregation](/principles/interface-segregation/).',
        },
        {
          type: 'p',
          text: 'Spring Data supports this directly. Instead of extending `CrudRepository` (which brings `save` and `delete`), extend the marker interface `Repository` and declare only the methods you want. A shared base interface needs `@NoRepositoryBean` so Spring Data doesn\'t try to create a bean for it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ReadOnlyRepository.java',
          code: `package com.taskflow.archive;

import java.util.List;
import java.util.Optional;
import org.springframework.data.repository.NoRepositoryBean;
import org.springframework.data.repository.Repository;

@NoRepositoryBean
public interface ReadOnlyRepository<T, ID> extends Repository<T, ID> {
    Optional<T> findById(ID id);

    List<T> findAll();
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ArchivedTaskRepository.java',
          code: `package com.taskflow.archive;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.util.List;

@Entity
class ArchivedTask {
    @Id
    private Long id;
    private String title;

    protected ArchivedTask() {}

    public Long getId() { return id; }
    public String getTitle() { return title; }
}

public interface ArchivedTaskRepository extends ReadOnlyRepository<ArchivedTask, Long> {
    List<ArchivedTask> findByTitleContainingIgnoreCase(String text);
}`,
          caption: 'There is no `save` to call. The read-only nature is in the type, not in an exception.',
        },
      ],
    },
    {
      id: 'contracts',
      title: 'Preconditions and postconditions in practice',
      blocks: [
        {
          type: 'p',
          text: 'Most real LSP bugs are quieter than Rectangle/Square. A subtype accepts less input than its parent promised (a strengthened precondition) or returns less than promised (a weakened postcondition). Here the `PaymentGateway` contract says partial refunds are allowed. A legacy bank integration only supports full refunds:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'RefundContract.java',
          code: `public class RefundContract {
    interface PaymentGateway {
        /**
         * Refunds part or all of a captured payment.
         * Requires 0 < amount <= captured. Returns a non-blank refund reference.
         */
        String refund(String paymentId, long capturedCentimes, long amountCentimes);
    }

    static class StripeGateway implements PaymentGateway {
        public String refund(String paymentId, long captured, long amount) {
            if (amount <= 0 || amount > captured) throw new IllegalArgumentException("Bad refund amount");
            return "re_" + paymentId + "_" + amount;
        }
    }

    static class LegacyBankGateway implements PaymentGateway {
        public String refund(String paymentId, long captured, long amount) {
            if (amount != captured) {                            // stronger precondition
                throw new IllegalStateException("Partial refunds not supported");
            }
            return "BANK-" + paymentId;
        }
    }

    // Written against the interface: refund 100 MAD of a 956.40 MAD order
    static void refundLateDelivery(PaymentGateway gateway) {
        var name = gateway.getClass().getSimpleName();
        try {
            System.out.println(name + ": " + gateway.refund("pay_81", 95640, 10000));
        } catch (RuntimeException e) {
            System.out.println(name + " broke the contract: " + e.getMessage());
        }
    }

    public static void main(String[] args) {
        refundLateDelivery(new StripeGateway());
        refundLateDelivery(new LegacyBankGateway());
    }
}`,
          highlight: [19, 20, 21],
          output: `StripeGateway: re_pay_81_10000
LegacyBankGateway broke the contract: Partial refunds not supported`,
        },
        {
          type: 'p',
          text: 'There are three honest fixes, from best to worst. **Make the subtype keep the contract** (issue a full refund and a new charge for the difference). **Change the contract** so it is true for everyone: split `PaymentGateway` and a `PartialRefunds` capability interface, and let callers ask for the one they need. Or, as a last resort, **document a capability query** (`supportsPartialRefunds()`), which works but pushes `if`s into every caller.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Smells that point to an LSP violation',
          text: 'An override that throws `UnsupportedOperationException` or does nothing; `instanceof` checks on subtypes in client code; comments like "don\'t call this on X"; a subclass that only overrides to *disable* behaviour; tests that pass for the base class and fail for a subtype. Also `equals` overridden in a subclass that adds a field, which breaks symmetry (see [equals, hashCode and toString](/java/equals-hashcode-tostring/)).',
        },
      ],
    },
    {
      id: 'contract-tests',
      title: 'Enforcing it: contract tests, and why Spring needs LSP',
      blocks: [
        {
          type: 'p',
          text: 'The practical way to keep implementations substitutable is a **contract test**: an abstract JUnit class that tests the interface\'s promises, with one small subclass per implementation. Every new implementation inherits the whole suite for free.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'NotificationChannel.java',
          code: `package com.taskflow.notify;

public interface NotificationChannel {
    /** Sends the text. Rejects a blank recipient. Returns a non-blank delivery id. */
    String send(String to, String text);
}

class EmailChannel implements NotificationChannel {
    @Override
    public String send(String to, String text) {
        if (to == null || to.isBlank()) throw new IllegalArgumentException("Recipient required");
        return "mail-" + Math.abs((to + text).hashCode());
    }
}

class SmsChannel implements NotificationChannel {
    @Override
    public String send(String to, String text) {
        if (to == null || to.isBlank()) throw new IllegalArgumentException("Recipient required");
        return "sms-" + to.length() + "-" + text.length();
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'NotificationChannelContract.java',
          code: `package com.taskflow.notify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

abstract class NotificationChannelContract {
    protected abstract NotificationChannel channel();

    @Test
    void returnsADeliveryId() {
        assertThat(channel().send("amal@taskflow.ma", "TF-12 is due")).isNotBlank();
    }

    @Test
    void rejectsABlankRecipient() {
        assertThatThrownBy(() -> channel().send(" ", "TF-12 is due"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}

class EmailChannelTest extends NotificationChannelContract {
    @Override
    protected NotificationChannel channel() { return new EmailChannel(); }
}

class SmsChannelTest extends NotificationChannelContract {
    @Override
    protected NotificationChannel channel() { return new SmsChannel(); }
}`,
          caption: 'JUnit runs the inherited `@Test` methods for each concrete subclass. A third channel adds three lines and gets every check.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Spring is built on substitution',
          text: 'When you mark a bean `@Transactional`, Spring injects a **proxy** in its place: a subclass (CGLIB) or an interface implementation (JDK proxy) that adds a transaction around each call. That only works because the proxy is substitutable for your class. It is also why class-based (CGLIB) proxies, Spring Boot\'s default, fail on `final` methods: the subclass can\'t override them, so the contract can\'t be wrapped.',
        },
      ],
    },
  ],
  takeaways: [
    'LSP: code written against a type must keep working with any subtype. It is about behaviour (the contract), not signatures.',
    'Subtypes may require less and promise more, never require more or promise less, and must keep the parent\'s invariants.',
    'Rectangle/Square fails because of mutability: real-world "is-a" is not code-level substitutability.',
    '`List.of` and `Arrays.asList` throw `UnsupportedOperationException` on `add`: don\'t mutate collections you receive, and return unmodifiable ones.',
    'An override that throws "not supported" means the interface is too wide: split it so the type tells the truth, and guard it with contract tests.',
  ],
  interview: [
    {
      q: 'What is the Liskov substitution principle?',
      a: 'If code works with a type `T`, it must keep working when given any subtype of `T`, without knowing which one. The compiler checks signatures, but LSP is about behaviour: a subtype must not demand more from callers (stronger preconditions), must not deliver less (weaker postconditions), and must keep the parent\'s invariants. It is what makes polymorphism, and the open/closed principle, safe.',
    },
    {
      q: 'Why does `Square extends Rectangle` violate LSP?',
      a: 'Because `Rectangle` promises that `setWidth` changes only the width. To stay square, `Square` must change both sides, so a caller that sets width 5 and height 4 and expects area 20 gets 16. A square is a rectangle as an immutable value, but a mutable square can\'t support a rectangle\'s operations. The fix is immutable shapes that share only what is true for all of them, like `area()`.',
    },
    {
      q: 'Does `List.of(...)` violate LSP?',
      a: 'It keeps the letter of the contract, because `Collection` documents `add` and `remove` as optional operations that may throw `UnsupportedOperationException`. But it shows the cost: the `List` type doesn\'t tell you whether mutation is safe. The JDK designers chose it deliberately to avoid an explosion of `ModifiableList`-style interfaces. My rule is never to mutate a collection I received and to return unmodifiable copies from my own APIs.',
    },
    {
      q: 'How do you prevent LSP violations in a team?',
      a: 'Write the contract down in the interface Javadoc, then enforce it with contract tests: an abstract JUnit class that tests the promises, extended once per implementation. In review I look for overrides that throw `UnsupportedOperationException` or do nothing, and for `instanceof` checks on subtypes, which usually mean the interface is too wide and should be split.',
    },
  ],
  quiz: [
    {
      q: 'An interface method accepts any amount from 1 to 10,000. An implementation rejects amounts above 1,000. Which rule does it break?',
      options: [
        'It weakens a postcondition',
        'It strengthens a precondition',
        'It breaks an invariant',
        'None: implementations may validate input however they like',
      ],
      answer: 1,
      explain: 'Callers written against the interface may legally pass 5,000. Demanding more than the parent promised to accept is a stronger precondition. Validating input is fine only within the parent\'s contract.',
    },
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizAsList.java',
        code: `import java.util.Arrays;
import java.util.List;

public class QuizAsList {
    public static void main(String[] args) {
        List<String> tags = Arrays.asList("api", "bug");
        tags.set(0, "web");
        System.out.println(tags);
        try {
            tags.add("urgent");
        } catch (UnsupportedOperationException e) {
            System.out.println("add not supported");
        }
    }
}`,
        output: `[web, bug]
add not supported`,
      },
      options: [
        '`[web, bug]` then `add not supported`',
        '`[web, bug, urgent]`',
        '`add not supported` twice',
        'It doesn\'t compile',
      ],
      answer: 0,
      explain: '`Arrays.asList` returns a **fixed-size** list backed by the array: `set` works, `add` and `remove` throw. `List.of` would throw on `set` too, because it is unmodifiable.',
    },
    {
      q: 'An `ArchivedTaskStore` implements `TaskStore` and throws `UnsupportedOperationException` from `save`. What is the best fix?',
      options: [
        'Catch `UnsupportedOperationException` wherever `save` is called',
        'Make `save` silently do nothing',
        'Split the interface: the archive implements a read-only interface, and writers depend on the interface that has `save`',
        'Add `isReadOnly()` to `TaskStore` and check it before every save',
      ],
      answer: 2,
      explain: 'Splitting moves the error to compile time: the archive can\'t be passed where writing is needed. Doing nothing hides data loss; catching or checking a flag pushes the problem into every caller.',
    },
    {
      q: 'Which is a postcondition of `Rectangle.setWidth(w)` that `Square` breaks?',
      options: [
        'The width must be positive',
        'After the call, the width is `w` and the height is unchanged',
        'The method must be public',
        'The area is always even',
      ],
      answer: 1,
      explain: 'Callers rely on setting one side without moving the other. `Square` changes both. Visibility is a signature rule the compiler checks, and the other two are not part of the contract.',
    },
  ],
  sources: [
    {
      title: 'Barbara Liskov and Jeannette Wing: A Behavioral Notion of Subtyping (1994)',
      url: 'https://www.cs.cmu.edu/~wing/publications/LiskovWing94.pdf',
    },
    {
      title: 'Java SE 21 API: List (unmodifiable lists, optional operations)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html',
    },
    {
      title: 'Java Collections API Design FAQ (why optional operations exist)',
      url: 'https://docs.oracle.com/javase/8/docs/technotes/guides/collections/designfaq.html',
    },
    {
      title: 'Spring Data reference: Defining repository interfaces (selective exposure, @NoRepositoryBean)',
      url: 'https://docs.spring.io/spring-data/commons/reference/repositories/definition.html',
    },
  ],
  related: ['principles/interface-segregation', 'principles/open-closed', 'principles/composition-over-inheritance', 'java/inheritance-and-polymorphism'],
  glossary: [
    {
      term: 'Liskov substitution principle',
      definition: 'Objects of a subtype must be usable wherever the parent type is expected, without breaking the behaviour callers rely on.',
    },
    {
      term: 'Contract',
      definition: 'The documented behaviour of a type: what callers must provide (preconditions), what it guarantees (postconditions) and what is always true (invariants).',
    },
    {
      term: 'Optional operation',
      definition: 'A `Collection` method such as `add` that an implementation may refuse by throwing `UnsupportedOperationException`.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'composition-over-inheritance',
  title: 'Composition over inheritance',
  summary: 'Why reusing code by extending a class couples you to its internals (the Effective Java `HashSet` bug), how forwarding and decorators give the same reuse safely, and when inheritance is still the right tool.',
  level: 'intermediate',
  minutes: 13,
  objectives: [
    'Explain the difference between `is-a` (inheritance) and `has-a` (composition) and what each couples you to',
    'Reproduce and explain the fragile base class bug of extending `HashSet` to count additions',
    'Fix it with a forwarding wrapper, and stack behaviour with **decorators**',
    'Use composition in Spring (decorator beans, `@Embedded` instead of base entities) and know when inheritance is fine',
  ],
  prerequisites: ['java/inheritance-and-polymorphism', 'principles/liskov-substitution'],
  sections: [
    {
      id: 'is-a-has-a',
      title: 'Is-a or has-a',
      blocks: [
        {
          type: 'p',
          text: 'There are two ways to reuse a class. **Inheritance** (`extends`) says the new class *is a* kind of the old one and inherits its implementation. **Composition** says the new class *has a* reference to the old one and calls it. The Gang of Four book (*Design Patterns*, 1994) put the advice in one line: "Favor object composition over class inheritance." Joshua Bloch\'s *Effective Java* repeats it as Item 18.',
        },
        {
          type: 'table',
          head: ['', 'Inheritance (`extends`)', 'Composition (a field)'],
          rows: [
            ['Relationship', '`is-a`: a `PremiumCustomer` is a `Customer`', '`has-a`: an `Order` has a `PaymentGateway`'],
            ['What you depend on', 'the parent\'s **implementation**, including which methods call which', 'the other object\'s **public contract** only'],
            ['When it is fixed', 'at compile time, forever', 'at runtime: swap the field, wrap it, mock it'],
            ['How many', 'one parent class', 'as many collaborators as you need'],
            ['GoF name', 'white-box reuse', 'black-box reuse'],
          ],
        },
        {
          type: 'p',
          text: 'If you come from React, you already know the idea: React\'s documentation has long recommended composition (components that take children and props) over component inheritance. Java developers learned the same lesson earlier, mostly the hard way.',
        },
      ],
    },
    {
      id: 'fragile-base-class',
      title: 'The fragile base class: counting additions to a HashSet',
      blocks: [
        {
          type: 'p',
          text: 'This is the example from *Effective Java*. TaskFlow wants to know how many tags were ever added to a task, so someone extends `HashSet` and counts in `add` and `addAll`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InstrumentedHashSetDemo.java',
          code: `import java.util.Collection;
import java.util.HashSet;
import java.util.List;

public class InstrumentedHashSetDemo {
    static class InstrumentedHashSet<E> extends HashSet<E> {
        private int addCount = 0;

        @Override
        public boolean add(E e) {
            addCount++;
            return super.add(e);
        }

        @Override
        public boolean addAll(Collection<? extends E> c) {
            addCount += c.size();
            return super.addAll(c);
        }

        int getAddCount() {
            return addCount;
        }
    }

    public static void main(String[] args) {
        var tags = new InstrumentedHashSet<String>();
        tags.addAll(List.of("backend", "urgent", "billing"));
        System.out.println("added: " + tags.getAddCount() + " (expected 3)");
    }
}`,
          highlight: [17, 18],
          output: 'added: 6 (expected 3)',
        },
        {
          type: 'p',
          text: 'Why 6? `HashSet` inherits `addAll` from `AbstractCollection`, whose implementation loops over the argument and calls `add` for each element. `add` is overridden, so each element is counted once in `addAll` and again in `add`. This behaviour is called **self-use**: a class calling its own overridable methods. It is an implementation detail, and the subclass silently depends on it.',
        },
        {
          type: 'list',
          items: [
            '**Removing the `addAll` override "fixes" it**, but now correctness depends on `addAll` calling `add`. A future JDK could implement `addAll` differently and the count would be wrong again.',
            '**New methods in the parent can bypass you.** If you extended a collection to enforce "no blank tags" in `add`, a new insertion method added to the parent in a later release would let blank tags in without touching your code.',
            '**You inherit everything**, including methods that make no sense for you, and you are stuck with them as public API.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Inheritance breaks encapsulation',
          text: 'A subclass depends on how its parent is implemented, not only on what it promises. That is why a harmless change in the parent can break the child: the **fragile base class problem**. See also [Inheritance and polymorphism](/java/inheritance-and-polymorphism/#fragile-base-class).',
        },
      ],
    },
    {
      id: 'forwarding',
      title: 'The fix: wrap, don\'t extend',
      blocks: [
        {
          type: 'p',
          text: 'Instead of extending `HashSet`, hold any `Set` in a private field and **forward** each call to it. *Effective Java* splits this in two: a reusable `ForwardingSet` that only forwards, and the `InstrumentedSet` that adds the counting. The wrapper depends only on the `Set` interface, so self-use inside `HashSet` can\'t reach it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'InstrumentedSetDemo.java',
          code: `import java.util.Collection;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class InstrumentedSetDemo {
    // Reusable forwarding class: every call goes to the wrapped set
    static class ForwardingSet<E> implements Set<E> {
        private final Set<E> s;
        ForwardingSet(Set<E> s) { this.s = s; }

        public int size() { return s.size(); }
        public boolean isEmpty() { return s.isEmpty(); }
        public boolean contains(Object o) { return s.contains(o); }
        public Iterator<E> iterator() { return s.iterator(); }
        public Object[] toArray() { return s.toArray(); }
        public <T> T[] toArray(T[] a) { return s.toArray(a); }
        public boolean add(E e) { return s.add(e); }
        public boolean remove(Object o) { return s.remove(o); }
        public boolean containsAll(Collection<?> c) { return s.containsAll(c); }
        public boolean addAll(Collection<? extends E> c) { return s.addAll(c); }
        public boolean retainAll(Collection<?> c) { return s.retainAll(c); }
        public boolean removeAll(Collection<?> c) { return s.removeAll(c); }
        public void clear() { s.clear(); }
        @Override public boolean equals(Object o) { return s.equals(o); }
        @Override public int hashCode() { return s.hashCode(); }
        @Override public String toString() { return s.toString(); }
    }

    // The wrapper adds behaviour; it never sees HashSet's internals
    static class InstrumentedSet<E> extends ForwardingSet<E> {
        private int addCount = 0;
        InstrumentedSet(Set<E> s) { super(s); }

        @Override public boolean add(E e) { addCount++; return super.add(e); }
        @Override public boolean addAll(Collection<? extends E> c) { addCount += c.size(); return super.addAll(c); }
        int getAddCount() { return addCount; }
    }

    public static void main(String[] args) {
        var tags = new InstrumentedSet<String>(new HashSet<>());
        tags.addAll(List.of("backend", "urgent", "billing"));
        System.out.println("added: " + tags.getAddCount());

        var sorted = new InstrumentedSet<String>(new TreeSet<>());   // works with any Set
        sorted.addAll(List.of("urgent", "backend"));
        sorted.add("api");
        System.out.println("added: " + sorted.getAddCount() + " " + sorted);
    }
}`,
          highlight: [11, 37, 38],
          output: `added: 3
added: 3 [api, backend, urgent]`,
          caption: '`HashSet.addAll` still calls `HashSet.add` internally, but that is the *inner* set\'s `add`, not the wrapper\'s.',
        },
        {
          type: 'p',
          text: '`InstrumentedSet` still uses `extends`, but from `ForwardingSet`, a class you own that is designed for it: it has no self-use, so overriding is safe. The extra flexibility comes for free: the same wrapper instruments a `HashSet`, a `TreeSet` or a `LinkedHashSet`, chosen at runtime.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'Forwarding is more typing than `extends`. Your IDE can generate it ("Generate delegate methods" in IntelliJ). Kotlin builds it into the language (`class InstrumentedSet<E>(s: MutableSet<E>) : MutableSet<E> by s`), and Lombok has an experimental `@Delegate`. Plain Java has neither, so write it once and reuse it.',
        },
      ],
    },
    {
      id: 'decorators',
      title: 'Decorators: stacking behaviour',
      blocks: [
        {
          type: 'p',
          text: 'A wrapper that implements the same interface as the object it wraps is a **decorator**. Decorators compose: you can wrap a wrapper. With inheritance, adding logging and retries to two gateways means classes like `LoggingRetryingCmiGateway`, one per combination. With decorators, each concern is one class, and you assemble the combination you need.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'GatewayDecorators.java',
          code: `import java.util.ArrayList;
import java.util.List;

public class GatewayDecorators {
    interface PaymentGateway {
        String charge(String orderId, long centimes);
    }

    static class FlakyCmiGateway implements PaymentGateway {    // fails the first call
        private int calls = 0;

        public String charge(String orderId, long centimes) {
            if (++calls == 1) throw new IllegalStateException("timeout");
            return "CMI-" + orderId + "-ok";
        }
    }

    record Logging(PaymentGateway inner, List<String> log) implements PaymentGateway {
        public String charge(String orderId, long centimes) {
            log.add("charge " + orderId + " " + centimes);
            try {
                var reference = inner.charge(orderId, centimes);
                log.add("  -> " + reference);
                return reference;
            } catch (RuntimeException e) {
                log.add("  -> failed: " + e.getMessage());
                throw e;
            }
        }
    }

    record Retrying(PaymentGateway inner, int attempts) implements PaymentGateway {
        public String charge(String orderId, long centimes) {
            RuntimeException last = null;
            for (int i = 1; i <= attempts; i++) {
                try {
                    return inner.charge(orderId, centimes);
                } catch (RuntimeException e) {
                    last = e;
                }
            }
            throw last;
        }
    }

    public static void main(String[] args) {
        var log = new ArrayList<String>();
        PaymentGateway gateway = new Retrying(new Logging(new FlakyCmiGateway(), log), 3);

        System.out.println(gateway.charge("ORD-7", 95640));
        log.forEach(System.out::println);
    }
}`,
          highlight: [48],
          output: `CMI-ORD-7-ok
charge ORD-7 95640
  -> failed: timeout
charge ORD-7 95640
  -> CMI-ORD-7-ok`,
          caption: 'Logging sits inside the retry, so each attempt is logged. Swap the two wrappers and you log once per charge: the order is a design decision.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Retrying a payment',
          text: 'A timeout doesn\'t mean the charge failed; it may have succeeded on the provider\'s side. Only retry a charge if the provider supports an **idempotency key** and you send the same key on every attempt. Otherwise Karim pays twice.',
        },
        {
          type: 'p',
          text: 'Spring uses this pattern everywhere. A `@Transactional`, `@Cacheable` or `@Retryable` bean is wrapped in a **proxy** that adds the behaviour around your method: the decorator\'s wrapping shape, generated for you (why it is still called a proxy is in [Decorator and proxy](/principles/decorator-and-proxy/#proxy)). (`@Retryable` is built into Spring Framework 7 in `org.springframework.resilience.annotation`, enabled with `@EnableResilientMethods`.) When you need your own decorators, assemble them in a `@Configuration` class:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentConfig.java',
          code: `package com.taskflow.payments;

import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

interface PaymentGateway {
    String charge(String orderId, long centimes);
}

class CmiGateway implements PaymentGateway {
    public String charge(String orderId, long centimes) { return "CMI-" + orderId; }
}

record MeteredGateway(PaymentGateway inner, MeterRegistry meters) implements PaymentGateway {
    public String charge(String orderId, long centimes) {
        meters.counter("payments.charges", "gateway", "cmi").increment();
        return inner.charge(orderId, centimes);
    }
}

@Configuration
class PaymentConfig {
    @Bean
    PaymentGateway paymentGateway(MeterRegistry meters) {
        return new MeteredGateway(new CmiGateway(), meters);   // only the decorated one is a bean
    }
}`,
          caption: 'Registering only the outer object as a bean avoids two `PaymentGateway` candidates. If the inner one must be a bean too, inject it with a `@Qualifier` and mark the decorator `@Primary`.',
        },
      ],
    },
    {
      id: 'spring-entities',
      title: 'In Spring code: base classes you don\'t need',
      blocks: [
        {
          type: 'p',
          text: 'The most common inheritance in Spring projects is a `BaseEntity` or `AuditableEntity` that every entity extends for `id`, `createdAt` and `createdBy`. `@MappedSuperclass` makes that work, and for one or two technical fields it is acceptable. It goes wrong when the base class starts collecting behaviour (soft delete, tenant id, versioning) that only some entities want, because Java gives each entity a single parent. An `@Embeddable` value is the composition alternative: the entity *has* audit information.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Invoice.java',
          code: `package com.taskflow.billing;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import java.time.Instant;

@Embeddable
record Audit(@Column(name = "created_at") Instant createdAt,
             @Column(name = "created_by") String createdBy) {}

@Entity
public class Invoice {
    @Id
    @GeneratedValue
    private Long id;

    private String number;

    @Embedded
    private Audit audit;                        // has-a, instead of extends AuditableEntity

    protected Invoice() {}

    public Invoice(String number, Audit audit) {
        this.number = number;
        this.audit = audit;
    }

    public Audit audit() { return audit; }
}`,
          caption: 'Jakarta Persistence 3.2 (Hibernate 7) accepts records as embeddables. Another entity can embed `Audit` and also embed a `SoftDelete` value: no single-parent limit.',
        },
        {
          type: 'p',
          text: 'The same goes for services: an `AbstractCrudService<T, ID>` that every service extends is inheritance used for code reuse, with hooks multiplying as resources diverge (see [DRY, KISS and YAGNI](/principles/dry-kiss-yagni/#wrong-abstraction)). Inject small collaborators instead.',
        },
      ],
    },
    {
      id: 'when-inheritance',
      title: 'When inheritance is the right tool',
      blocks: [
        {
          type: 'p',
          text: 'Composition over inheritance is a preference, not a ban. *Effective Java* Item 19 gives the rule: **design and document for inheritance, or else prohibit it.** Inheritance is safe when the parent was built to be extended and says exactly how.',
        },
        {
          type: 'list',
          items: [
            '**A true subtype that keeps the contract**: the child can be used anywhere the parent is ([Liskov](/principles/liskov-substitution/)), and the relationship won\'t change.',
            '**Classes designed for extension**: `AbstractList` documents its self-use ("this implementation calls `get`..."); Spring\'s `OncePerRequestFilter` gives you one method to implement. These are [template methods](/principles/template-method/).',
            '**Inheritance of type, not implementation**: implementing interfaces, sealed interfaces with record implementations, default methods for small shared behaviour.',
            '**Inside one module you control**, where parent and children change together and are tested together.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Make the default safe',
          text: 'Make classes `final` unless they are designed for extension; records and enums already are. Note the Spring caveat: beans that need class-based proxies (`@Transactional`, `@Cacheable`) can\'t be `final`, so in Spring the convention is "don\'t extend services" rather than `final` on every bean.',
        },
      ],
    },
  ],
  takeaways: [
    'Inheritance (`is-a`) couples you to the parent\'s implementation; composition (`has-a`) only to its public contract.',
    'Extending `HashSet` to count additions double counts, because `addAll` calls `add` internally (self-use): the fragile base class problem.',
    'Wrap and forward instead: the wrapper works with any implementation and can\'t be broken by the parent\'s internals.',
    'Decorators stack behaviour (logging, retries, metrics) without a class per combination; Spring\'s proxies use the same wrapping, generated for you.',
    'Use inheritance for real subtypes and for classes designed and documented for extension; otherwise make classes `final` or don\'t extend them.',
  ],
  interview: [
    {
      q: 'Why favour composition over inheritance?',
      a: 'Inheritance couples a subclass to the parent\'s implementation, including which methods call which, so the parent can break the child without changing its contract. It is also fixed at compile time and limited to one parent. Composition depends only on the other object\'s public interface, can be swapped or wrapped at runtime, and lets you combine behaviours freely, which is why patterns like strategy and decorator are built on it.',
    },
    {
      q: 'Explain the `InstrumentedHashSet` problem from Effective Java.',
      a: 'A subclass of `HashSet` overrides `add` and `addAll` to count insertions. Calling `addAll` with three elements reports six, because `HashSet` inherits `addAll` from `AbstractCollection`, which calls `add` for each element, and `add` is overridden. The bug comes from depending on self-use, an undocumented implementation detail. The fix is a forwarding wrapper that implements `Set` and delegates to any set in a field, so the inner set\'s internal calls never reach the counting code.',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'SelfUse.java',
        code: `import java.util.Collection;
import java.util.HashSet;
import java.util.List;

public class SelfUse {
    public static void main(String[] args) {
        var calls = new int[1];
        var set = new HashSet<String>() {
            @Override public boolean add(String s) { calls[0]++; return super.add(s); }
        };
        Collection<String> three = List.of("a", "b", "c");
        set.addAll(three);
        System.out.println("add() called " + calls[0] + " times by addAll()");
    }
}`,
        output: 'add() called 3 times by addAll()',
      },
    },
    {
      q: 'When would you still use inheritance?',
      a: 'When the child is a genuine subtype that keeps the parent\'s contract, and the parent is designed and documented for extension, such as `AbstractList` or Spring\'s `OncePerRequestFilter`, which are template methods with clear hooks. Also for inheritance of type: interfaces, and sealed interfaces implemented by records. For plain code reuse, like a base service or base controller, I prefer injecting collaborators.',
    },
  ],
  quiz: [
    {
      q: 'An `InstrumentedHashSet` overrides `add` and `addAll` to count elements. After `addAll(List.of("a", "b"))`, what does the count show?',
      options: ['2', '4', '0', 'It throws `UnsupportedOperationException`'],
      answer: 1,
      explain: '`addAll` adds 2, then the inherited implementation calls the overridden `add` twice, adding 2 more. That double counting is the classic fragile base class bug.',
    },
    {
      q: 'Why does the forwarding `InstrumentedSet` count correctly?',
      options: [
        'Because it extends `TreeSet` instead of `HashSet`',
        'Because the inner set\'s `addAll` calls the inner set\'s own `add`, not the wrapper\'s',
        'Because `Set.addAll` is final',
        'Because it uses a `synchronized` counter',
      ],
      answer: 1,
      explain: 'The wrapper delegates to a separate object. Whatever that object does internally stays inside it; only calls made on the wrapper are counted.',
    },
    {
      q: 'You need logging and retries on two payment gateways. Which design scales best?',
      options: [
        'Four subclasses: `LoggingCmiGateway`, `RetryingCmiGateway`, `LoggingRetryingCmiGateway`, ... for each gateway',
        'A `BaseGateway` abstract class with `boolean logging` and `boolean retry` fields',
        '`Logging` and `Retrying` decorators that implement `PaymentGateway` and wrap any gateway',
        'Copy the logging and retry code into each gateway',
      ],
      answer: 2,
      explain: 'Decorators give one class per concern, combined at runtime in any order. Subclasses multiply per combination, and flags in a base class are the wrong abstraction.',
    },
    {
      q: 'Which use of inheritance is most defensible?',
      options: [
        'Extending `ArrayList` to add a `totalHours()` method for tasks',
        'Extending Spring\'s `OncePerRequestFilter` and implementing `doFilterInternal`',
        'An `AbstractCrudService<T, ID>` that every service extends',
        'Extending a third-party SDK client to change one private behaviour',
      ],
      answer: 1,
      explain: '`OncePerRequestFilter` is designed and documented for extension: a template method with one hook. Extending `ArrayList` or an SDK depends on internals, and a base CRUD service is inheritance for code reuse.',
    },
  ],
  sources: [
    { title: 'Joshua Bloch: Effective Java, 3rd edition, Items 18 and 19 (Pearson)', url: 'https://www.informit.com/store/effective-java-9780134685991' },
    {
      title: 'Gamma, Helm, Johnson, Vlissides: Design Patterns (Pearson)',
      url: 'https://www.informit.com/store/design-patterns-elements-of-reusable-object-oriented-9780201633610',
    },
    {
      title: 'Java SE 21 API: AbstractCollection (documents that addAll calls add)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/AbstractCollection.html',
    },
    { title: 'Spring Framework reference: Resilience features (@Retryable)', url: 'https://docs.spring.io/spring-framework/reference/core/resilience.html' },
  ],
  related: ['principles/decorator-and-proxy', 'principles/liskov-substitution', 'principles/template-method', 'java/inheritance-and-polymorphism'],
  glossary: [
    {
      term: 'Composition',
      definition: 'Reusing behaviour by holding a reference to another object and calling it (`has-a`), instead of extending its class.',
    },
    {
      term: 'Fragile base class problem',
      definition: 'A change to a parent class\'s implementation breaks subclasses that depended on it, even though the parent\'s contract did not change.',
    },
    {
      term: 'Forwarding (delegation)',
      definition: 'A wrapper implements an interface by passing each call to a wrapped object, adding behaviour only where needed.',
    },
  ],
};

export default lesson;

import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'strategy',
  title: 'Strategy',
  summary: 'Replace a growing `if`/`switch` with interchangeable algorithms behind one interface: strategies as classes or lambdas, `Comparator` as the strategy you already use, and choosing a strategy by key with Spring injecting a `Map` or `List` of beans.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Spot the conditional that wants to be a strategy, and refactor it into an interface with implementations',
    'Write strategies as lambdas when they are one function, and recognise `Comparator` as a strategy',
    'Select a strategy by key in Spring by injecting `Map<String, PaymentProvider>` or a `List` of beans',
    'Connect Strategy to the open/closed principle, and say when a plain `switch` is better',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'java/lambdas'],
  sections: [
    {
      id: 'the-problem',
      title: 'The problem: one method, every rule',
      blocks: [
        {
          type: 'p',
          text: 'A checkout computes a discount. At first there is one rule. Then marketing adds a student discount, then a bulk discount, then Black Friday. Each rule is a new branch in the same method, each branch needs its own test setup, and every change risks the other rules.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'PricingService.java',
          code: `public class PricingService {

    public long discountCents(String policy, long subtotalCents, int items) {
        if (policy.equals("STUDENT")) {
            return subtotalCents * 10 / 100;
        } else if (policy.equals("BULK")) {
            return items >= 5 ? 15_000 : 0;
        } else if (policy.equals("BLACK_FRIDAY")) {
            return Math.min(subtotalCents * 30 / 100, 50_000);
        } else if (policy.equals("NONE")) {
            return 0;
        }
        throw new IllegalArgumentException("Unknown policy " + policy);
    }
}`,
          caption: 'Without the pattern: the class changes for every new rule, and a typo in `"STUDNET"` only fails at run time.',
        },
        {
          type: 'p',
          text: 'The **Strategy** pattern (Gang of Four) defines a family of algorithms, puts each in its own object behind a common interface, and makes them interchangeable. The code that uses the algorithm, called the **context**, holds a reference to the interface and never knows which implementation it got.',
        },
      ],
    },
    {
      id: 'strategy-as-interface',
      title: 'Strategy as an interface',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'DiscountDemo.java',
          code: `import java.util.List;

public class DiscountDemo {
    record Order(String customer, long subtotalCents, int items) {}

    // the strategy
    interface DiscountPolicy {
        long discountCents(Order order);
    }

    record NoDiscount() implements DiscountPolicy {
        public long discountCents(Order order) { return 0; }
    }

    record PercentOff(int percent) implements DiscountPolicy {
        public long discountCents(Order order) {
            return order.subtotalCents() * percent / 100;
        }
    }

    record BulkDiscount(int minItems, long flatCents) implements DiscountPolicy {
        public long discountCents(Order order) {
            return order.items() >= minItems ? flatCents : 0;
        }
    }

    // the context: depends only on the interface
    record Checkout(DiscountPolicy policy) {
        long totalCents(Order order) {
            return order.subtotalCents() - policy.discountCents(order);
        }
    }

    public static void main(String[] args) {
        var order = new Order("Karim", 120_000, 6);
        var policies = List.of(new NoDiscount(), new PercentOff(10), new BulkDiscount(5, 15_000));
        for (var policy : policies) {
            System.out.println(policy + " -> " + new Checkout(policy).totalCents(order));
        }
    }
}`,
          highlight: [7, 8, 9, 28, 29, 30, 31, 32],
          output: `NoDiscount[] -> 120000
PercentOff[percent=10] -> 108000
BulkDiscount[minItems=5, flatCents=15000] -> 105000`,
        },
        {
          type: 'list',
          items: [
            'Each rule is a small class you can test alone with a plain `new`.',
            'A new rule is a **new class**, not an edit to `Checkout`. That is the [open/closed principle](/principles/open-closed/) in its most practical form.',
            'Strategies can carry their own configuration (`percent`, `minItems`), which a `switch` branch can\'t without extra parameters.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Composition, not inheritance',
          text: 'The context *has* a strategy; it doesn\'t *extend* one. You can change the behaviour of a `Checkout` by giving it a different object, even at run time. The [template method](/principles/template-method/) solves the same "vary one step" problem with inheritance; strategy is usually the more flexible choice. See [Composition over inheritance](/principles/composition-over-inheritance/).',
        },
      ],
    },
    {
      id: 'strategy-as-lambda',
      title: 'Strategy as a lambda',
      blocks: [
        {
          type: 'p',
          text: '`DiscountPolicy` has a single abstract method, so it is a **functional interface** and any lambda with the right shape is a strategy. For stateless one-line rules, lambdas remove the class ceremony. For rules with a name, configuration and tests of their own, classes or records are clearer.',
        },
        {
          type: 'compare',
          title: 'Passing behaviour: a function in TypeScript, a lambda in Java',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type DiscountPolicy = (order: Order) => number;

const blackFriday: DiscountPolicy = (o) =>
  Math.min(o.subtotalCents * 0.3, 50_000);

checkout(order, blackFriday);`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'LambdaPolicy.java',
            code: `public class LambdaPolicy {
    record Order(long subtotalCents) {}

    interface DiscountPolicy {
        long discountCents(Order order);
    }

    public static void main(String[] args) {
        DiscountPolicy blackFriday = o ->
                Math.min(o.subtotalCents() * 30 / 100, 50_000);
        DiscountPolicy none = o -> 0;

        var order = new Order(200_000);
        System.out.println(blackFriday.discountCents(order));
        System.out.println(none.discountCents(order));
    }
}`,
            output: `50000
0`,
          },
          note: 'In TypeScript you rarely say "strategy pattern" because passing functions is ordinary. Java needs the named interface as the function\'s type, which is also what makes the strategy discoverable.',
        },
        {
          type: 'p',
          text: 'The strategy you already use every day is `Comparator`: `List.sort` and `Stream.sorted` are the context, and the comparison algorithm is plugged in. Choosing a sort order from a request parameter is a strategy lookup:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'SortStrategies.java',
          code: `import java.time.LocalDate;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class SortStrategies {
    record Task(String title, int priority, LocalDate due) {}

    static final Map<String, Comparator<Task>> SORTS = new LinkedHashMap<>();
    static {
        SORTS.put("due", Comparator.comparing(Task::due));
        SORTS.put("urgent", Comparator.comparingInt(Task::priority).reversed()
                .thenComparing(Task::due));
        SORTS.put("title", Comparator.comparing(Task::title, String.CASE_INSENSITIVE_ORDER));
    }

    public static void main(String[] args) {
        var tasks = List.of(
                new Task("Review PR", 3, LocalDate.of(2026, 12, 3)),
                new Task("deploy hotfix", 3, LocalDate.of(2026, 12, 2)),
                new Task("Plan sprint", 1, LocalDate.of(2026, 12, 1)));

        SORTS.forEach((key, comparator) -> System.out.println(
                key + ": " + tasks.stream().sorted(comparator).map(Task::title).toList()));
    }
}`,
          output: `due: [Plan sprint, deploy hotfix, Review PR]
urgent: [deploy hotfix, Review PR, Plan sprint]
title: [deploy hotfix, Plan sprint, Review PR]`,
          caption: 'Three strategies, one context. Without `CASE_INSENSITIVE_ORDER`, `"deploy hotfix"` would sort last, because uppercase letters come first in `String`\'s natural order. See [Comparators and sorting](/java/comparators-and-sorting/) for the API.',
        },
      ],
    },
    {
      id: 'selecting-by-key',
      title: 'Selecting a strategy by key in Spring',
      blocks: [
        {
          type: 'p',
          text: 'The real-world case: a checkout supports several payment providers (CMI for Moroccan cards, Stripe for international ones), and the client sends which one to use. Make each provider a bean that implements one interface, and let Spring collect them. Spring can inject **all beans of a type** as a `List<T>`, or as a `Map<String, T>` whose keys are the **bean names**.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentProvider.java',
          code: `package com.example.payments;

import org.springframework.stereotype.Component;

public interface PaymentProvider {
    String key();
    PaymentResult charge(PaymentRequest request);
}

record PaymentRequest(String orderId, long amountCents, String currency) {}

record PaymentResult(String provider, String reference) {}

@Component("cmi")
class CmiPaymentProvider implements PaymentProvider {
    public String key() { return "cmi"; }

    public PaymentResult charge(PaymentRequest request) {
        return new PaymentResult("cmi", "CMI-" + request.orderId());
    }
}

@Component("stripe")
class StripePaymentProvider implements PaymentProvider {
    public String key() { return "stripe"; }

    public PaymentResult charge(PaymentRequest request) {
        return new PaymentResult("stripe", "pi_" + request.orderId());
    }
}`,
          caption: 'One bean per strategy. `@Component("cmi")` sets the bean name; without it the name would be `cmiPaymentProvider`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CheckoutService.java',
          code: `package com.example.payments;

import java.util.Map;
import org.springframework.stereotype.Service;

@Service
class CheckoutService {

    private final Map<String, PaymentProvider> providers; // bean name -> bean

    CheckoutService(Map<String, PaymentProvider> providers) {
        this.providers = providers;
    }

    PaymentResult pay(String providerKey, PaymentRequest request) {
        var provider = providers.get(providerKey);
        if (provider == null) {
            throw new IllegalArgumentException("Unsupported payment provider: " + providerKey);
        }
        return provider.charge(request);
    }
}`,
          highlight: [9, 11, 16],
        },
        {
          type: 'p',
          text: 'Bean names as keys are convenient but fragile: renaming a class or forgetting the `@Component("...")` value silently changes the key. A sturdier version injects a `List`, asks each strategy for its own key, and builds the map at startup. `Collectors.toUnmodifiableMap` throws on a duplicate key, so two providers claiming `"cmi"` fail the boot instead of a payment.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentRouter.java',
          code: `package com.example.payments;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
class PaymentRouter {

    private final Map<String, PaymentProvider> byKey;

    PaymentRouter(List<PaymentProvider> providers) {
        this.byKey = providers.stream()
                .collect(Collectors.toUnmodifiableMap(PaymentProvider::key, Function.identity()));
    }

    PaymentProvider forKey(String key) {
        var provider = byKey.get(key);
        if (provider == null) {
            throw new IllegalArgumentException("Unsupported payment provider: " + key);
        }
        return provider;
    }
}`,
          highlight: [14, 15, 16],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'Strategies that pick themselves',
          text: 'Another common shape: each strategy has `boolean supports(X)` and the context loops over a `List` until one says yes. Spring Security\'s `ProviderManager` walks its `AuthenticationProvider`s this way, and Spring MVC asks each `HandlerMethodArgumentResolver` whether it `supportsParameter(...)`. Order the list with `@Order` when more than one could match.',
        },
        {
          type: 'compare',
          title: 'The same idea in NestJS',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `// providers registered under one token
{
  provide: PAYMENT_PROVIDERS,
  useFactory: (cmi: CmiProvider, stripe: StripeProvider) =>
    new Map([['cmi', cmi], ['stripe', stripe]]),
  inject: [CmiProvider, StripeProvider],
}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `// nothing to register: every PaymentProvider bean is collected
PaymentRouter(List<PaymentProvider> providers) { ... }`,
          },
          note: 'Nest needs you to assemble the collection by hand (or find them with `DiscoveryService`). Spring collects all beans of a type automatically, so adding a provider is adding one `@Component` class.',
        },
      ],
    },
    {
      id: 'in-jdk-and-spring',
      title: 'Strategies in the JDK and Spring',
      blocks: [
        {
          type: 'p',
          text: 'Spring\'s own Javadoc calls dozens of its interfaces "strategy interfaces". Knowing a few makes a good interview answer:',
        },
        {
          type: 'table',
          head: ['Strategy interface', 'Context that uses it', 'Swapped implementations'],
          rows: [
            ['`Comparator<T>`', '`List.sort`, `TreeMap`, `Stream.sorted`', 'any ordering'],
            ['`RejectedExecutionHandler`', '`ThreadPoolExecutor` when the queue is full', '`AbortPolicy`, `CallerRunsPolicy`, ...'],
            ['`PasswordEncoder`', 'Spring Security authentication', 'BCrypt, Argon2, PBKDF2; `DelegatingPasswordEncoder` picks one by the `{bcrypt}` prefix of the stored hash'],
            ['`PlatformTransactionManager`', '`@Transactional`, `TransactionTemplate`', 'JPA, JDBC, JTA'],
            ['`CacheManager`', '`@Cacheable`', 'Caffeine, Redis, in-memory map'],
            ['`TaskExecutor`', '`@Async`, Spring events', 'thread pool, virtual threads'],
          ],
          caption: '`DelegatingPasswordEncoder` is strategy-selection-by-key in production: the key is stored with each hash, so old and new algorithms coexist.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'When a switch is better',
      blocks: [
        {
          type: 'p',
          text: 'Strategy pays off when the set of algorithms grows over time, when algorithms need their own dependencies (a payment provider needs an HTTP client), or when they are chosen by configuration. It is overkill for two stable branches.',
        },
        {
          type: 'list',
          items: [
            '**A small, closed set of cases** that rarely changes: a `switch` expression over an enum or a sealed type is shorter, exhaustive and checked by the compiler (see [Sealed types and pattern matching](/java/sealed-and-pattern-matching/)).',
            '**New operations, not new variants.** If you keep adding *operations* over the same fixed cases (price, tax, label for each shipping type), a sealed hierarchy with `switch` keeps each operation in one place. Strategy optimises for adding *variants*.',
            '**One implementation.** An interface with one class and no plan for a second is indirection, not flexibility ([YAGNI](/principles/dry-kiss-yagni/)).',
          ],
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Strategy vs State',
          text: 'The **State** pattern has the same structure (an object delegating to an interface), but the delegate changes *itself* as the object moves between states (a task going from `TODO` to `DONE`). In a strategy, the client chooses the algorithm and it doesn\'t switch on its own.',
        },
      ],
    },
  ],
  takeaways: [
    'Strategy puts each algorithm behind one interface; the context depends on the interface and receives an implementation.',
    'A growing `if`/`else` on a type code is the smell; a new rule becomes a new class instead of an edit (open/closed).',
    'A single-method strategy is a functional interface, so lambdas and method references work; `Comparator` is the textbook example.',
    'In Spring, inject `List<T>` or `Map<String, T>` (bean names as keys) to select a strategy by key; building the map from a `key()` method is sturdier.',
    'For a small, closed set of cases, an exhaustive `switch` over an enum or sealed type is simpler.',
  ],
  interview: [
    {
      q: 'What is the Strategy pattern? Give an example from the JDK or Spring.',
      a: 'It encapsulates interchangeable algorithms behind a common interface, so the code that uses them depends on the interface and the algorithm is chosen by whoever configures it. `Comparator` is the JDK example: `List.sort` is the context and the comparator is the strategy. In Spring, `PasswordEncoder` is a strategy, and `DelegatingPasswordEncoder` chooses among BCrypt, Argon2 and others based on the `{id}` prefix stored with each hash.',
    },
    {
      q: 'How would you pick a payment provider at run time in a Spring app?',
      a: 'Define a `PaymentProvider` interface, make each provider a `@Component`, and inject the collection. Spring can inject `Map<String, PaymentProvider>` keyed by bean name, but I prefer injecting `List<PaymentProvider>`, giving each provider a `key()` and building an unmodifiable map in the constructor, so duplicates fail at startup and renaming a class doesn\'t change the key. The service looks up the key from the request and throws a clear error for unknown values.',
    },
    {
      q: 'How does Strategy relate to the open/closed principle?',
      a: 'It is one of the main ways to achieve it. The context is closed for modification because it only talks to the interface, and the behaviour is open for extension because a new algorithm is a new implementation. In Spring that can literally mean adding one class with `@Component`, with no other file changed.',
    },
    {
      q: 'When would you not use Strategy?',
      a: 'When the cases are few and stable, an exhaustive `switch` over an enum or sealed interface is simpler and the compiler checks it. Also when you mostly add new operations over a fixed set of cases, because each strategy implementation would need to change. And not for a single implementation: an interface with one class is just indirection.',
    },
  ],
  quiz: [
    {
      q: 'In `tasks.sort(Comparator.comparing(Task::due))`, which part is the strategy?',
      options: ['`tasks`', '`sort`', 'The `Comparator`', '`Task::due` alone, as a field'],
      answer: 2,
      explain: '`sort` is the context, fixed algorithm included; the `Comparator` is the pluggable strategy that decides the order. `Task::due` is only a key extractor used to build that comparator.',
    },
    {
      q: 'A Spring service has `CheckoutService(Map<String, PaymentProvider> providers)`. What are the map keys?',
      options: [
        'The class names, fully qualified',
        'The bean names, for example `cmi` from `@Component("cmi")`',
        'Whatever `toString()` returns',
        'Spring can\'t inject a `Map` of beans',
      ],
      answer: 1,
      explain: 'Spring fills a `Map<String, T>` with every bean of type `T`, keyed by bean name. Without an explicit name, the name is the class name with a lowercase first letter (`cmiPaymentProvider`).',
    },
    {
      q: 'What is the main structural difference between Strategy and Template method?',
      options: [
        'Strategy uses inheritance; template method uses composition',
        'Strategy uses composition (the context holds an object); template method uses inheritance (subclasses override steps)',
        'They are the same pattern with two names',
        'Template method can only be used with lambdas',
      ],
      answer: 1,
      explain: 'A strategy is an object passed to the context and can change at run time. A template method fixes the skeleton in a superclass and varies steps by subclassing, decided at compile time.',
    },
    {
      q: 'You have three shipping types that haven\'t changed in years, and you keep adding operations (price, label, delivery estimate). What fits best?',
      options: [
        'A strategy interface with three implementations',
        'A sealed interface or enum with exhaustive `switch` expressions, one per operation',
        'A `Map<String, Object>` of lambdas',
        'A singleton per shipping type',
      ],
      answer: 1,
      explain: 'With a closed set of cases and growing operations, each new operation is one exhaustive `switch`, and the compiler flags missing cases. With strategies, each new operation would change every implementation.',
    },
  ],
  sources: [
    { title: 'Strategy (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/strategy' },
    {
      title: 'Spring Framework reference: Using @Autowired (collections and maps of beans)',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html',
    },
    {
      title: 'Comparator (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html',
    },
    {
      title: 'Design Patterns: Elements of Reusable Object-Oriented Software (publisher page)',
      url: 'https://www.informit.com/store/design-patterns-elements-of-reusable-object-oriented-9780201633610',
    },
  ],
  related: ['principles/open-closed', 'principles/template-method', 'java/comparators-and-sorting', 'java/lambdas'],
  glossary: [
    {
      term: 'Strategy pattern',
      definition: 'A family of interchangeable algorithms behind one interface, chosen and passed to the code that uses them.',
    },
    {
      term: 'Context (Strategy)',
      definition: 'The object that uses a strategy through its interface, without knowing which implementation it holds.',
    },
  ],
};

export default lesson;

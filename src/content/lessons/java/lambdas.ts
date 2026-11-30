import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'lambdas',
  title: 'Lambdas and functional interfaces',
  summary: 'Java has no function types: a lambda is an instance of a functional interface. The core interfaces, the four kinds of method references, and what a lambda may capture.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Explain what a **functional interface** is and why every lambda needs one',
    'Use `Function`, `Predicate`, `Supplier`, `Consumer`, `BiFunction` and `UnaryOperator`, and compose them',
    'Read and write the four kinds of **method references**',
    'Explain "effectively final" capture and how `this` behaves inside a lambda',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'java/generics'],
  sections: [
    {
      id: 'no-function-types',
      title: 'A lambda is an object of an interface',
      blocks: [
        {
          type: 'p',
          text: 'In TypeScript a function is a value with a function type: `(t: Task) => boolean`. Java has no function types. Instead it has **functional interfaces**: interfaces with exactly one abstract method. A lambda expression is a short way to create an object that implements one. The compiler works out which interface from the context (the variable type, or the parameter type of the method you pass it to), which is called the **target type**.',
        },
        {
          type: 'compare',
          title: 'The same predicate in both languages',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `type Task = { title: string; done: boolean };

const isOpen = (t: Task): boolean => !t.done;
const shout = (s: string) => s.toUpperCase();

const task = { title: 'Fix login', done: false };
console.log(isOpen(task));        // call it directly
console.log(shout(task.title));`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'run',
            file: 'FirstLambda.java',
            code: `import java.util.function.Function;
import java.util.function.Predicate;

public class FirstLambda {
    record Task(String title, boolean done) {}

    public static void main(String[] args) {
        Predicate<Task> isOpen = t -> !t.done();
        Function<String, String> shout = s -> s.toUpperCase();

        var task = new Task("Fix login", false);
        System.out.println(isOpen.test(task));      // call the interface method
        System.out.println(shout.apply(task.title()));
    }
}`,
            highlight: [8, 9, 12, 13],
            output: `true
FIX LOGIN`,
          },
          note: 'You call a lambda through its interface method: `test` for a `Predicate`, `apply` for a `Function`. There is no `isOpen(task)` syntax.',
        },
        {
          type: 'p',
          text: 'The syntax has a few forms: `x -> expr` for one parameter, `(a, b) -> expr` for several, `() -> expr` for none, and a block body with braces and `return` when you need statements. Parameter types are usually inferred, but you can write them: `(Task t) -> t.done()`, or `(var t) -> ...` to add an annotation.',
        },
        {
          type: 'callout',
          kind: 'note',
          text: 'Interfaces you already know are functional too: `Runnable` (`run()`), `Callable<V>` (`call()`), `Comparator<T>` (`compare`). That is why you can pass a lambda to `new Thread(...)` or `list.sort(...)`. Lambdas arrived in Java 8 (2014); before that, the same code needed an anonymous inner class.',
        },
      ],
    },
    {
      id: 'core-interfaces',
      title: 'The core functional interfaces',
      blocks: [
        {
          type: 'p',
          text: 'The package `java.util.function` has 43 interfaces, but six shapes cover almost everything. Learn their method names: you will read them in every Spring codebase.',
        },
        {
          type: 'table',
          head: ['Interface', 'Method', 'Shape (TypeScript)', 'Typical use'],
          rows: [
            ['`Function<T, R>`', '`R apply(T t)`', '`(t: T) => R`', 'map a value: `stream.map`, `Optional.map`'],
            ['`BiFunction<T, U, R>`', '`R apply(T t, U u)`', '`(t: T, u: U) => R`', 'combine two values: `Map.merge`'],
            ['`UnaryOperator<T>`', '`T apply(T t)`', '`(t: T) => T`', 'transform in place: `List.replaceAll`'],
            ['`Predicate<T>`', '`boolean test(T t)`', '`(t: T) => boolean`', 'filter: `stream.filter`, `removeIf`'],
            ['`Supplier<T>`', '`T get()`', '`() => T`', 'lazy or repeated creation: `orElseGet`'],
            ['`Consumer<T>`', '`void accept(T t)`', '`(t: T) => void`', 'side effect: `forEach`, `ifPresent`'],
          ],
          caption: '`BinaryOperator<T>` is a `BiFunction<T, T, T>`, used by `reduce`. `BiConsumer` and `BiPredicate` exist too.',
        },
        {
          type: 'p',
          text: 'Because type arguments must be objects, `Function<Integer, Integer>` boxes every number. **Primitive specialisations** avoid that: `IntPredicate`, `IntFunction<R>`, `ToIntFunction<T>`, `IntUnaryOperator`, `IntSupplier`, and the same for `Long` and `Double`. `Comparator.comparingInt(Task::priority)` takes a `ToIntFunction`.',
        },
        {
          type: 'p',
          text: 'The interfaces also have **default methods** to combine them, so small rules can be assembled into bigger ones:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Compose.java',
          code: `import java.util.List;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;

public class Compose {
    record Invoice(String customer, long cents, boolean paid) {}

    public static void main(String[] args) {
        Predicate<Invoice> unpaid = Predicate.not(Invoice::paid);
        Predicate<Invoice> large = i -> i.cents() >= 100_000;
        Predicate<Invoice> toChase = unpaid.and(large);

        Function<Long, Long> withVat = cents -> cents * 120 / 100;
        Function<Long, String> format = cents -> cents / 100 + " MAD";
        Function<Long, String> display = withVat.andThen(format);

        UnaryOperator<String> trim = String::strip;
        Supplier<List<String>> defaults = () -> List.of("Amal", "Karim");

        var invoices = List.of(
                new Invoice("Atlas SARL", 250_000, false),
                new Invoice("Riad Café", 40_000, false),
                new Invoice("Sahara Tech", 900_000, true));

        for (Invoice i : invoices) {
            System.out.println(i.customer() + " chase=" + toChase.test(i) + " total=" + display.apply(i.cents()));
        }
        System.out.println(trim.apply("  report.pdf ") + " " + defaults.get());
    }
}`,
          highlight: [11, 13, 17],
          output: `Atlas SARL chase=true total=3000 MAD
Riad Café chase=false total=480 MAD
Sahara Tech chase=false total=10800 MAD
report.pdf [Amal, Karim]`,
          caption: '`f.andThen(g)` runs `f` then `g`; `f.compose(g)` runs `g` then `f`. `Predicate.not` (Java 11) negates a method reference.',
        },
      ],
    },
    {
      id: 'method-references',
      title: 'Method references',
      blocks: [
        {
          type: 'p',
          text: 'When a lambda only calls an existing method, a **method reference** says the same thing shorter: `Task::title` instead of `t -> t.title()`. There are four kinds, and interviewers like to ask for all of them. The tricky one is the third: the object the method is called on becomes the *first parameter*.',
        },
        {
          type: 'table',
          head: ['Kind', 'Example', 'Equivalent lambda'],
          rows: [
            ['Static method', '`Integer::parseInt`', '`s -> Integer.parseInt(s)`'],
            ['Instance method of a particular object (bound)', '`System.out::println`, `prefix::concat`', '`x -> System.out.println(x)`'],
            ['Instance method of an arbitrary object of a type (unbound)', '`String::toUpperCase`', '`s -> s.toUpperCase()`'],
            ['Constructor', '`ArrayList::new`, `Task::new`', '`() -> new ArrayList<>()`'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'MethodRefs.java',
          code: `import java.util.ArrayList;
import java.util.List;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.function.Supplier;

public class MethodRefs {
    record Tag(String name) {}

    public static void main(String[] args) {
        Function<String, Integer> parse = Integer::parseInt;      // static
        String prefix = "TF-";
        Function<String, String> withPrefix = prefix::concat;     // bound
        Function<String, String> upper = String::toUpperCase;     // unbound
        BiFunction<String, String, Boolean> starts = String::startsWith; // unbound, 2 params
        Function<String, Tag> toTag = Tag::new;                   // constructor
        Supplier<List<Tag>> newList = ArrayList::new;             // constructor

        System.out.println(parse.apply("42") + 1);
        System.out.println(withPrefix.apply("17"));
        System.out.println(upper.apply("urgent"));
        System.out.println(starts.apply("invoice-12", "invoice"));

        List<Tag> tags = newList.get();
        tags.add(toTag.apply("backend"));
        System.out.println(tags);
    }
}`,
          output: `43
TF-17
URGENT
true
[Tag[name=backend]]`,
          caption: '`String::startsWith` as a `BiFunction`: the first argument is the string the method runs on, the second is the method\'s parameter.',
        },
      ],
    },
    {
      id: 'capture',
      title: 'Capturing variables, and this',
      blocks: [
        {
          type: 'p',
          text: 'Like a TypeScript closure, a lambda can use variables from the enclosing method. Unlike TypeScript, those local variables must be **effectively final**: never reassigned after initialisation (you don\'t have to write `final`). The lambda captures the *value*, not the variable, so Java forbids changes that would make the two disagree. Fields are not restricted, because they are reached through `this`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Capture.java',
          code: `import java.util.List;
import java.util.function.Predicate;

public class Capture {
    record Booking(String guest, int nights) {}

    public static void main(String[] args) {
        int minNights = 3; // effectively final: never reassigned
        Predicate<Booking> longStay = b -> b.nights() >= minNights;

        var bookings = List.of(new Booking("Sara", 2), new Booking("Youssef", 5), new Booking("Amal", 4));

        // int count = 0;
        // bookings.forEach(b -> { if (longStay.test(b)) count++; });
        // error: local variables referenced from a lambda expression
        //        must be final or effectively final

        long count = bookings.stream().filter(longStay).count(); // say what you mean
        System.out.println(count);
    }
}`,
          highlight: [8, 9, 18],
          output: '2',
          caption: 'The usual workaround for a counter is not an `AtomicInteger` or a one-element array: it is a stream that returns the value.',
        },
        {
          type: 'p',
          text: 'Inside a lambda, `this` means the enclosing object, exactly like an arrow function in TypeScript. In an anonymous inner class, `this` is the anonymous object itself. A lambda also doesn\'t introduce a new scope for names: declaring a parameter with the same name as a local variable is a compile error.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'ThisInLambda.java',
          code: `public class ThisInLambda {
    private final String name = "ReportService";

    void run() {
        Runnable lambda = () -> System.out.println("lambda: " + this.name);
        Runnable anonymous = new Runnable() {
            @Override
            public void run() {
                System.out.println("anonymous: " + (this instanceof Runnable));
            }
        };
        lambda.run();
        anonymous.run();
    }

    public static void main(String[] args) {
        new ThisInLambda().run();
    }
}`,
          output: `lambda: ReportService
anonymous: true`,
        },
      ],
    },
    {
      id: 'your-own',
      title: 'Your own functional interfaces, and checked exceptions',
      blocks: [
        {
          type: 'p',
          text: 'Use the standard interfaces when they fit. Declare your own when a name makes the code clearer, when you need more than two parameters, or when the method must throw a checked exception. Annotate it with `@FunctionalInterface`: the compiler then rejects a second abstract method. Default and static methods don\'t count.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `import java.math.BigDecimal;

@FunctionalInterface
public interface PricingRule {
    BigDecimal apply(BigDecimal price);

    default PricingRule then(PricingRule next) {
        return price -> next.apply(apply(price));
    }

    static PricingRule percentOff(int percent) {
        return price -> price.multiply(BigDecimal.valueOf(100 - percent)).movePointLeft(2);
    }
}`,
          highlight: [3, 5],
        },
        {
          type: 'p',
          text: 'The standard interfaces declare no checked exceptions, so a lambda passed to `map` or `forEach` can\'t throw `IOException`. You either catch it inside the lambda and wrap it in an unchecked exception, or declare an interface whose method `throws` it. See [Exceptions](/java/exceptions/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          code: `import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public class ReportReader {
    @FunctionalInterface
    interface IoFunction<T, R> {
        R apply(T t) throws IOException;
    }

    static <T, R> java.util.function.Function<T, R> unchecked(IoFunction<T, R> f) {
        return t -> {
            try {
                return f.apply(t);
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        };
    }

    List<String> readAll(List<Path> files) {
        // files.stream().map(Files::readString)  would not compile: readString throws IOException
        return files.stream().map(unchecked(Files::readString)).toList();
    }
}`,
          highlight: [10, 25],
        },
        {
          type: 'p',
          text: 'Spring\'s configuration DSLs are built on lambdas: each method takes a `Customizer<T>`, a functional interface whose lambda receives a builder to configure. Reading it is easier once you know that `auth -> auth...` is just a `Consumer`-like object.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package com.example.taskflow.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        return http
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health").permitAll()
                        .anyRequest().authenticated())
                .httpBasic(Customizer.withDefaults())
                .build();
    }
}`,
          highlight: [15, 18],
          caption: 'Each lambda is a `Customizer`; `Customizer.withDefaults()` is one that does nothing. See [How Spring Security works](/spring/security-architecture/).',
        },
      ],
    },
  ],
  takeaways: [
    'Java has no function types: a lambda implements a functional interface, an interface with one abstract method.',
    'Know the core six by their methods: `Function.apply`, `BiFunction.apply`, `UnaryOperator.apply`, `Predicate.test`, `Supplier.get`, `Consumer.accept`.',
    'Method references come in four kinds: static, bound instance, unbound instance (the receiver becomes the first parameter) and constructor.',
    'Captured local variables must be effectively final; `this` in a lambda is the enclosing object, as in a TypeScript arrow function.',
    'Standard functional interfaces can\'t throw checked exceptions: wrap them or declare your own `@FunctionalInterface`.',
  ],
  interview: [
    {
      q: 'What is a functional interface?',
      a: 'An interface with exactly one abstract method, such as `Runnable`, `Comparator` or `Function`. Lambdas and method references can only be used where such an interface is expected, and the compiler turns them into an implementation of that method. Default and static methods are allowed, and `@FunctionalInterface` makes the compiler check that there is only one abstract method.',
    },
    {
      q: 'Name the four kinds of method references.',
      a: 'A reference to a static method (`Integer::parseInt`), to an instance method of a particular object (`System.out::println`), to an instance method of an arbitrary object of a type (`String::toUpperCase`, where the object becomes the first parameter), and to a constructor (`ArrayList::new`). Which lambda they are equivalent to depends on the target functional interface.',
    },
    {
      q: 'Why must variables captured by a lambda be effectively final?',
      a: 'A lambda captures the value of a local variable, not the variable itself, because the lambda may run after the method has returned and its stack frame is gone, possibly on another thread. If the variable could change afterwards, the lambda and the method would see different values, and mutation from several threads would be a data race. Java avoids the whole problem by only allowing variables that are never reassigned. Fields are accessed through `this` and have no such restriction.',
    },
    {
      q: 'What is the difference between a lambda and an anonymous inner class?',
      a: 'Both can implement a functional interface, but a lambda is not a new scope: `this` refers to the enclosing instance and you can\'t shadow local variables. An anonymous class is a real class with its own `this`, can have fields and implement interfaces with several methods. Lambdas are also compiled differently, with `invokedynamic`, so no extra class file is generated for each one.',
    },
  ],
  quiz: [
    {
      q: 'Which functional interface fits `() -> new ArrayList<String>()`?',
      options: ['`Function<String, List<String>>`', '`Consumer<List<String>>`', '`Supplier<List<String>>`', '`Predicate<List<String>>`'],
      answer: 2,
      explain: 'It takes nothing and returns a value: that is `Supplier.get()`. A `Consumer` takes a value and returns nothing, the opposite shape.',
    },
    {
      q: 'Given `BiFunction<String, String, Boolean> f = String::startsWith;`, what is `f.apply("TF-12", "TF")`?',
      options: ['`true`', '`false`', 'It doesn\'t compile', '`NullPointerException`'],
      answer: 0,
      explain: 'For an unbound reference the first argument is the receiver: `"TF-12".startsWith("TF")`, which is `true`.',
    },
    {
      q: 'Why doesn\'t this compile?',
      code: {
        lang: 'java',
        verify: 'fragment',
        code: `String label = "Task";
if (urgent) {
    label = "URGENT task";
}
Runnable r = () -> System.out.println(label);`,
      },
      options: [
        '`Runnable` can\'t print',
        '`label` is reassigned, so it isn\'t effectively final',
        'Lambdas can\'t use local variables at all',
        '`label` must be declared `static`',
      ],
      answer: 1,
      explain: 'Lambdas may read local variables, but only effectively final ones. Assign the final value to a new variable (`String text = label;`) or compute it in one expression with the ternary operator.',
    },
    {
      q: 'Inside a lambda in an instance method, what does `this` refer to?',
      options: ['The lambda object', 'The enclosing instance', 'The functional interface', 'It is a compile error to use `this`'],
      answer: 1,
      explain: 'Lambdas are lexically scoped, like TypeScript arrow functions, so `this` is the instance of the enclosing class. In an anonymous inner class, `this` would be the anonymous object.',
    },
  ],
  sources: [
    { title: 'Lambda Expressions (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/lambdaexpressions.html' },
    { title: 'Method References (Java Tutorials)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/methodreferences.html' },
    { title: 'Package java.util.function (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/function/package-summary.html' },
    { title: 'Java Language Specification, §15.27 Lambda Expressions (Java SE 21)', url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.27' },
  ],
  related: ['java/streams', 'java/optional', 'java/comparators-and-sorting', 'principles/strategy'],
  glossary: [
    { term: 'Functional interface', definition: 'An interface with exactly one abstract method; lambdas and method references implement it.' },
    { term: 'Method reference', definition: 'A compact lambda that names an existing method or constructor, such as `Task::title` or `ArrayList::new`.' },
    { term: 'Effectively final', definition: 'A local variable that is never reassigned after initialisation, which lets lambdas and inner classes capture it.' },
  ],
};

export default lesson;

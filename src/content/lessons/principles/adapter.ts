import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'adapter',
  title: 'Adapter',
  summary: 'Make an incompatible interface fit the one your code expects: wrap a third-party payment SDK behind your own `PaymentGateway` port, the JDK\'s `Arrays.asList` and `InputStreamReader`, Spring MVC\'s `HandlerAdapter`, and adapters as the outer ring of hexagonal architecture.',
  level: 'intermediate',
  minutes: 12,
  objectives: [
    'Write an object adapter that translates requests, responses and errors between your port and a third-party SDK',
    'Choose between an object adapter, a class adapter and a lambda adapter',
    'Name adapters in the JDK (`Arrays.asList`, `InputStreamReader`, `Executors.callable`) and in Spring MVC (`HandlerAdapter`)',
    'Place adapters in hexagonal architecture, and recognise an adapter that adds nothing',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'principles/dependency-inversion'],
  sections: [
    {
      id: 'the-problem',
      title: 'The problem: someone else\'s interface everywhere',
      blocks: [
        {
          type: 'p',
          text: 'TaskFlow sells paid plans through a payment provider, "PayFast". Its Java SDK takes a `Map<String, String>` of parameters, wants amounts as decimal strings (`"199.99"`), lowercase currencies, and reports problems with a checked `PayFastException` carrying a string code. If services call the SDK directly, all of that leaks into your code:',
        },
        {
          type: 'list',
          items: [
            'every service that charges imports SDK classes, builds parameter maps and catches `PayFastException`;',
            'amount conversion (cents to `"199.99"` and back) is repeated, and somewhere it is done with `double` and loses a cent;',
            'unit tests need the SDK, or a mock of a class you don\'t own;',
            'switching to another provider, or adding CMI for Moroccan cards, means editing every caller.',
          ],
        },
        {
          type: 'p',
          text: 'The **Adapter** pattern (Gang of Four) converts the interface of a class into another interface clients expect. Your code defines the interface it wants, the **target**, in its own words. The adapter implements it and translates each call to the **adaptee**, the class with the incompatible interface.',
        },
      ],
    },
    {
      id: 'object-adapter',
      title: 'An adapter for a payment SDK',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'PaymentAdapterDemo.java',
          code: `import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

public class PaymentAdapterDemo {
    // ---- our port: our words, our types
    record Money(long cents, String currency) {}

    record PaymentReceipt(String reference, Money charged) {}

    static final class PaymentDeclined extends RuntimeException {
        PaymentDeclined(String message) { super(message); }
    }

    interface PaymentGateway {
        PaymentReceipt charge(String customerId, Money amount, String idempotencyKey);
    }

    // ---- a third-party SDK we can't change (simplified)
    static final class PayFastException extends Exception {
        final String code;

        PayFastException(String code) {
            super("PayFast error " + code);
            this.code = code;
        }
    }

    static final class PayFastClient {
        Map<String, String> createCharge(Map<String, String> params) throws PayFastException {
            if (params.get("customer").equals("cus_blocked")) {
                throw new PayFastException("card_declined");
            }
            return Map.of("id", "ch_" + params.get("idempotency_key"),
                    "amount", params.get("amount"), "currency", params.get("currency"));
        }
    }

    // ---- the adapter: implements our port, translates to the SDK
    static final class PayFastPaymentGateway implements PaymentGateway {
        private final PayFastClient client;

        PayFastPaymentGateway(PayFastClient client) {
            this.client = client;
        }

        @Override
        public PaymentReceipt charge(String customerId, Money amount, String idempotencyKey) {
            var params = new LinkedHashMap<String, String>();
            params.put("customer", "cus_" + customerId);
            params.put("amount", BigDecimal.valueOf(amount.cents(), 2).toPlainString()); // 19999 -> "199.99"
            params.put("currency", amount.currency().toLowerCase(Locale.ROOT));
            params.put("idempotency_key", idempotencyKey);
            try {
                var response = client.createCharge(params);
                long cents = new BigDecimal(response.get("amount")).movePointRight(2).longValueExact();
                var currency = response.get("currency").toUpperCase(Locale.ROOT);
                return new PaymentReceipt(response.get("id"), new Money(cents, currency));
            } catch (PayFastException e) {
                if (e.code.equals("card_declined")) {
                    throw new PaymentDeclined("Card declined for customer " + customerId);
                }
                throw new IllegalStateException("Payment provider failure", e);
            }
        }
    }

    // ---- application code: knows only the port
    static String checkout(PaymentGateway payments, String customerId, long cents) {
        try {
            var receipt = payments.charge(customerId, new Money(cents, "MAD"), "order-" + customerId);
            return "paid " + receipt.charged().cents() + " " + receipt.charged().currency()
                    + " (" + receipt.reference() + ")";
        } catch (PaymentDeclined e) {
            return "declined: " + e.getMessage();
        }
    }

    public static void main(String[] args) {
        PaymentGateway payments = new PayFastPaymentGateway(new PayFastClient());
        System.out.println(checkout(payments, "amal", 19_999));
        System.out.println(checkout(payments, "blocked", 5_000));
    }
}`,
          highlight: [16, 17, 18, 41, 49, 50, 51, 52, 56, 57, 60, 61, 62, 63],
          output: `paid 19999 MAD (ch_order-amal)
declined: Card declined for customer blocked`,
          caption: '`checkout` never sees a `Map`, a decimal string or a `PayFastException`. Swap the adapter and nothing else changes.',
        },
        {
          type: 'p',
          text: 'An adapter translates three things, and the third is the one people forget:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Requests**: your types to theirs (cents to a decimal string, `MAD` to `mad`, your customer id to theirs).',
            '**Responses**: their types back to yours, so the SDK\'s classes never leave the adapter.',
            '**Errors**: their exceptions to your exceptions. A declined card is a business outcome (`PaymentDeclined`); a provider outage is a technical failure. Callers should never catch a vendor\'s exception type.',
          ],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'The port belongs to you',
          text: 'Design `PaymentGateway` from what your application needs, not by copying the SDK\'s methods. If the interface mirrors the SDK one to one, the vendor\'s model has leaked into your domain anyway. Domain-driven design calls a thick adapter of this kind an **anti-corruption layer**.',
        },
      ],
    },
    {
      id: 'adapter-shapes',
      title: 'Object, class and lambda adapters',
      blocks: [
        {
          type: 'p',
          text: 'The adapter above is an **object adapter**: it *holds* the adaptee. The GoF book also describes a **class adapter**, which *extends* the adaptee and implements the target. In Java, with single inheritance, the object adapter is almost always the right choice: it can adapt any subclass of the adaptee, doesn\'t expose the adaptee\'s public methods, and leaves the superclass slot free.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'TaxPolicy.java',
          code: `class LegacyTvaCalculator {
    // vendor code: works in dirhams as double, returns the TVA amount
    public double computeTva(double amountExclTax) {
        return amountExclTax * 0.20;
    }
}

public interface TaxPolicy {
    long taxCents(long netCents);
}

// class adapter: IS-A LegacyTvaCalculator, so computeTva() is public on it too
class TvaClassAdapter extends LegacyTvaCalculator implements TaxPolicy {
    public long taxCents(long netCents) {
        return Math.round(computeTva(netCents / 100.0) * 100);
    }
}

// object adapter: HAS-A LegacyTvaCalculator, exposes only TaxPolicy
final class TvaObjectAdapter implements TaxPolicy {
    private final LegacyTvaCalculator calculator;

    TvaObjectAdapter(LegacyTvaCalculator calculator) {
        this.calculator = calculator;
    }

    public long taxCents(long netCents) {
        return Math.round(calculator.computeTva(netCents / 100.0) * 100);
    }
}`,
          caption: 'Same translation, two shapes. Morocco\'s standard TVA rate is 20%.',
        },
        {
          type: 'p',
          text: 'When the target is a **functional interface**, the adapter can be a lambda. This is the most common adapter in modern Java, and the one you write without noticing:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'LambdaAdapter.java',
          code: `import java.util.Map;

public class LambdaAdapter {
    interface Notifier {                       // our port
        void notify(String userId, String message);
    }

    static final class LegacySmsGateway {      // vendor code
        void sendSms(String msisdn, String text, int priority) {
            System.out.println("SMS to " + msisdn + " [p" + priority + "]: " + text);
        }
    }

    public static void main(String[] args) {
        var gateway = new LegacySmsGateway();
        var phones = Map.of("amal", "+212600000001");

        Notifier sms = (userId, message) -> gateway.sendSms(phones.get(userId), message, 1);

        sms.notify("amal", "Task 'Review PR' is due tomorrow");
    }
}`,
          highlight: [18],
          output: `SMS to +212600000001 [p1]: Task 'Review PR' is due tomorrow`,
        },
        {
          type: 'compare',
          title: 'In TypeScript the compiler often does the adapting for you',
          left: {
            label: 'TypeScript',
            lang: 'ts',
            code: `interface Notifier {
  notify(userId: string, message: string): void;
}

// structural typing: any object with a matching
// notify method IS a Notifier, no adapter needed
const consoleNotifier = {
  notify: (u: string, m: string) => console.log(u, m),
};`,
          },
          right: {
            label: 'Java',
            lang: 'java',
            verify: 'compile',
            file: 'ConsoleNotifier.java',
            code: `// nominal typing: a class is a Notifier only if it says so
interface Notifier {
    void notify(String userId, String message);
}

class ConsoleLogger {
    void log(String line) { System.out.println(line); }
}

public class ConsoleNotifier implements Notifier {
    private final ConsoleLogger logger = new ConsoleLogger();

    public void notify(String userId, String message) {
        logger.log(userId + ": " + message);
    }
}`,
          },
          note: 'TypeScript accepts any object of the right shape. Java needs `implements`, so adapting a class you don\'t own always means a wrapper (or a lambda for a functional interface). That is why adapters are so visible in Java codebases.',
        },
      ],
    },
    {
      id: 'jdk-adapters',
      title: 'Adapters in the JDK',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'JdkAdapters.java',
          code: `import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

public class JdkAdapters {
    public static void main(String[] args) throws Exception {
        // Arrays.asList: an array seen through the List interface (a fixed-size, write-through view)
        String[] statuses = {"TODO", "DOING", "DONE"};
        List<String> asList = Arrays.asList(statuses);
        asList.set(1, "IN_PROGRESS");
        System.out.println(statuses[1]);
        try {
            asList.add("ARCHIVED");
        } catch (UnsupportedOperationException e) {
            System.out.println("fixed size: can't add");
        }

        // InputStreamReader: a byte stream adapted to a character reader
        byte[] utf8 = "Caf\\u00e9 Marrakech".getBytes(StandardCharsets.UTF_8);
        try (var reader = new BufferedReader(new InputStreamReader(
                new ByteArrayInputStream(utf8), StandardCharsets.UTF_8))) {
            System.out.println(reader.readLine().length() + " chars from " + utf8.length + " bytes");
        }

        // Executors.callable: a Runnable adapted to a Callable
        Callable<String> job = Executors.callable(() -> System.out.println("reindexing tasks"), "done");
        System.out.println(job.call());

        // legacy Enumeration adapted to a List, and back
        Enumeration<String> legacy = Collections.enumeration(List.of("amal", "karim"));
        System.out.println(Collections.list(legacy));
    }
}`,
          highlight: [16, 27, 28, 33, 37],
          output: `IN_PROGRESS
fixed size: can't add
14 chars from 15 bytes
reindexing tasks
done
[amal, karim]`,
          caption: '`Arrays.asList` writes through to the array and can\'t grow: a classic interview trap. `List.of` and `new ArrayList<>(...)` are the usual alternatives.',
        },
        {
          type: 'p',
          text: 'Notice that `InputStreamReader` sits next to the stream *decorators* from [Decorator and proxy](/principles/decorator-and-proxy/). The difference is the interface: `BufferedReader` wraps a `Reader` and is a `Reader` (same interface, more behaviour); `InputStreamReader` wraps an `InputStream` and is a `Reader` (a different interface).',
        },
      ],
    },
    {
      id: 'spring-adapters',
      title: 'Adapters in Spring',
      blocks: [
        {
          type: 'p',
          text: 'Spring MVC\'s `DispatcherServlet` can call very different kinds of handlers: an annotated `@RestController` method, a functional `HandlerFunction`, an old `HttpRequestHandler`. It doesn\'t know how to call any of them. For each handler it asks its list of **`HandlerAdapter`s** which one `supports` it, then calls `handle`. The reference describes the purpose: to "help the `DispatcherServlet` to invoke a handler mapped to a request, regardless of how the handler is actually invoked".',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'MiniDispatcher.java',
          code: `package com.example.web;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import org.springframework.web.servlet.HandlerAdapter;
import org.springframework.web.servlet.ModelAndView;

// a simplified version of what DispatcherServlet does for every request
class MiniDispatcher {

    private final List<HandlerAdapter> adapters;

    MiniDispatcher(List<HandlerAdapter> adapters) {
        this.adapters = adapters;
    }

    ModelAndView dispatch(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {
        for (HandlerAdapter adapter : adapters) {
            if (adapter.supports(handler)) {
                return adapter.handle(request, response, handler);
            }
        }
        throw new ServletException("No adapter for handler " + handler);
    }
}`,
          highlight: [21, 22, 23],
          caption: '`RequestMappingHandlerAdapter` handles `@RequestMapping` methods (resolving arguments, converting the return value to JSON); `HandlerFunctionAdapter`, `HttpRequestHandlerAdapter` and `SimpleControllerHandlerAdapter` handle the other handler types.',
        },
        {
          type: 'p',
          text: 'In your own Spring code, an adapter is a bean that implements your port and talks to the outside world. Here the external system is CMI\'s HTTP API, called with `RestClient`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentGateway.java',
          code: `package com.example.billing;

public interface PaymentGateway {

    record Money(long cents, String currency) {}

    record PaymentReceipt(String reference, Money charged) {}

    PaymentReceipt charge(String customerId, Money amount, String idempotencyKey);
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CmiPaymentGateway.java',
          code: `package com.example.billing;

import java.math.BigDecimal;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
class CmiPaymentGateway implements PaymentGateway {

    // CMI's wire format stays private to the adapter
    record CmiChargeRequest(String merchantRef, String customer, String amount, String currency) {}
    record CmiChargeResponse(String transactionId, String amount, String currency) {}

    static final class PaymentDeclined extends RuntimeException {
        PaymentDeclined(String message) { super(message); }
    }

    private final RestClient cmi;

    CmiPaymentGateway(RestClient.Builder builder) {
        this.cmi = builder.baseUrl("https://payment.cmi.example").build();
    }

    @Override
    public PaymentReceipt charge(String customerId, Money amount, String idempotencyKey) {
        var request = new CmiChargeRequest(idempotencyKey, customerId,
                BigDecimal.valueOf(amount.cents(), 2).toPlainString(), amount.currency());
        var response = cmi.post()
                .uri("/v1/charges")
                .header("Idempotency-Key", idempotencyKey)
                .body(request)
                .retrieve()
                .onStatus(HttpStatusCode::is4xxClientError, (req, res) -> {
                    throw new PaymentDeclined("Payment declined for " + customerId);
                })
                .body(CmiChargeResponse.class);
        if (response == null) {
            throw new IllegalStateException("Empty response from CMI");
        }
        long cents = new BigDecimal(response.amount()).movePointRight(2).longValueExact();
        return new PaymentReceipt(response.transactionId(), new Money(cents, response.currency()));
    }
}`,
          highlight: [9, 12, 13, 34, 35, 36],
          caption: 'Requests, responses and errors translated in one class. Server errors (5xx) still surface as Spring\'s `RestClientException`; map them too if callers need a domain exception. See [Calling other APIs](/spring/http-clients/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SubscriptionServiceTest.java',
          code: `package com.example.billing;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.billing.PaymentGateway.Money;
import com.example.billing.PaymentGateway.PaymentReceipt;
import org.junit.jupiter.api.Test;

class SubscriptionServiceTest {

    static final class SubscriptionService {
        private final PaymentGateway payments;

        SubscriptionService(PaymentGateway payments) {
            this.payments = payments;
        }

        String upgradeToPro(String customerId) {
            var receipt = payments.charge(customerId, new Money(19_900, "MAD"), "pro-" + customerId);
            return "pro plan active, receipt " + receipt.reference();
        }
    }

    @Test
    void chargesTheProPriceAndReturnsTheReceipt() {
        PaymentGateway fake = (customer, amount, key) -> new PaymentReceipt("test-" + key, amount);

        var result = new SubscriptionService(fake).upgradeToPro("sara");

        assertThat(result).isEqualTo("pro plan active, receipt test-pro-sara");
    }
}`,
          highlight: [26],
          caption: 'Because the port is yours and has one method, the test fake is a lambda: no SDK, no HTTP, no Mockito.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Not every "Adapter" in a class name is the pattern',
          text: 'Old Spring code extended `WebMvcConfigurerAdapter`: a base class with empty methods, so you override only the ones you need. That is a convenience class, not a GoF adapter (it converts nothing), and it is gone from current Spring: implement `WebMvcConfigurer`, whose methods are `default`. Swing\'s `MouseAdapter` is the same idea.',
        },
      ],
    },
    {
      id: 'hexagonal',
      title: 'Adapters in hexagonal architecture',
      blocks: [
        {
          type: 'p',
          text: 'Alistair Cockburn\'s *hexagonal architecture*, also called **ports and adapters**, makes this pattern the structure of the whole application. The core (domain and use cases) defines **ports**: interfaces in its own language. Everything technical sits outside as **adapters** that plug into them. See [Hexagonal architecture](/principles/hexagonal-architecture/).',
        },
        {
          type: 'table',
          head: ['', 'Driving (primary) adapters', 'Driven (secondary) adapters'],
          rows: [
            ['Direction', 'call into the application', 'are called by the application'],
            ['Port', 'a use-case interface or service (`AssignTask`)', 'an interface the core needs (`PaymentGateway`, `TaskRepository`)'],
            ['Spring examples', '`@RestController`, a Kafka listener, a CLI runner', '`CmiPaymentGateway`, a JPA repository, an email sender'],
          ],
        },
        {
          type: 'list',
          items: [
            '**Dependencies point inward.** The adapter depends on the port; the core never imports an SDK or Spring web class. That is [dependency inversion](/principles/dependency-inversion/).',
            '**Tests swap adapters.** In-memory or lambda fakes for unit tests, the real adapter with Testcontainers or a mock server for integration tests.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'When an adapter adds nothing',
          text: 'Don\'t wrap what is already an abstraction you control. A Spring Data repository interface *is* a port with a generated adapter; wrapping it in a `TaskRepositoryAdapter` that forwards every method only adds a file. Write an adapter when there is something to translate (types, units, errors) or a vendor to keep out of your core.',
        },
      ],
    },
  ],
  takeaways: [
    'An adapter implements the interface your code expects (the target) and translates calls to a class with an incompatible interface (the adaptee).',
    'Translate requests, responses **and errors**; vendor types and exceptions should never leave the adapter.',
    'Prefer object adapters (composition) over class adapters in Java; for functional interfaces a lambda is an adapter.',
    'JDK adapters: `Arrays.asList` (fixed-size, write-through), `InputStreamReader`, `Executors.callable`, `Collections.list`; Spring MVC: `HandlerAdapter`.',
    'In hexagonal architecture, adapters plug into ports defined by the core; an adapter that only forwards calls adds nothing.',
  ],
  interview: [
    {
      q: 'What is the adapter pattern, and when have you used it?',
      a: 'It converts the interface of an existing class into the interface the client expects, by wrapping it. I use it at every integration boundary: for a payment provider I define a `PaymentGateway` port in my own terms, and a `PayFastPaymentGateway` adapter translates amounts and currencies, maps responses back to my records, and turns the vendor\'s exceptions into my own `PaymentDeclined` or a technical failure. Services and tests depend only on the port, so switching or adding a provider touches one class.',
    },
    {
      q: 'Adapter, decorator, proxy: what is the difference?',
      a: 'All three wrap an object. An adapter changes the interface, so the client can use something it otherwise couldn\'t (`InputStreamReader` makes an `InputStream` look like a `Reader`). A decorator keeps the interface and adds behaviour (`BufferedReader` around a `Reader`). A proxy keeps the interface and controls access to the real object, like Spring\'s transactional proxy or a Hibernate lazy-loading proxy.',
    },
    {
      q: 'What is a `HandlerAdapter` in Spring MVC?',
      a: 'It lets the `DispatcherServlet` invoke any type of handler without knowing how. For each request, the servlet finds the handler, then asks each `HandlerAdapter` whether it `supports` it and calls `handle`. `RequestMappingHandlerAdapter` handles annotated controller methods: it resolves the arguments (`@PathVariable`, `@RequestBody`) and converts the return value; other adapters handle functional endpoints and `HttpRequestHandler`s. Adding a new handler style means adding an adapter, not changing the servlet.',
    },
    {
      q: 'What is the catch with `Arrays.asList`?',
      a: 'It is an adapter that presents the array as a `List`, not a copy. It has a fixed size, so `add` and `remove` throw `UnsupportedOperationException`, and `set` writes through to the array (and changes to the array show in the list). For an independent, growable list use `new ArrayList<>(Arrays.asList(array))`; for an unmodifiable one, `List.of(...)`.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'AsListQuiz.java',
        code: `import java.util.Arrays;

public class AsListQuiz {
    public static void main(String[] args) {
        String[] names = {"Amal", "Karim"};
        var list = Arrays.asList(names);
        list.set(0, "Sara");
        System.out.println(names[0]);
    }
}`,
        output: 'Sara',
      },
      options: ['`Amal`', '`Sara`', 'It throws `UnsupportedOperationException`', 'It doesn\'t compile'],
      answer: 1,
      explain: '`Arrays.asList` adapts the array; it doesn\'t copy it. `set` is supported and writes through to the array. Only size-changing operations (`add`, `remove`) throw.',
    },
    {
      q: 'Your adapter for a payment SDK catches the SDK\'s `PayFastException`. What should it do?',
      options: [
        'Rethrow it unchanged so callers can handle it',
        'Translate it into your own exception types (a business `PaymentDeclined`, or a technical failure)',
        'Log it and return `null`',
        'Declare `throws PayFastException` on the port',
      ],
      answer: 1,
      explain: 'Letting the vendor\'s exception escape, or putting it in the port\'s signature, couples every caller to the SDK, which is what the adapter exists to prevent. Returning `null` hides the failure.',
    },
    {
      q: 'Why is the object adapter usually preferred over the class adapter in Java?',
      options: [
        'Class adapters are not allowed in Java',
        'Composition keeps the adaptee\'s methods hidden, works with any subclass of it and leaves the single superclass slot free',
        'Object adapters are faster',
        'Class adapters can\'t implement interfaces',
      ],
      answer: 1,
      explain: 'A class adapter is legal (extend the adaptee, implement the target), but it exposes all of the adaptee\'s public methods and uses up single inheritance. Composition avoids both.',
    },
    {
      q: 'In hexagonal architecture, which of these is a **driven** (secondary) adapter?',
      options: [
        'A `@RestController` that calls a use case',
        'A `CmiPaymentGateway` implementing the core\'s `PaymentGateway` port',
        'The `AssignTask` use case',
        'A domain entity',
      ],
      answer: 1,
      explain: 'Driven adapters are called by the application through ports it defines (payments, persistence, email). A REST controller is a driving adapter: it calls into the application. Use cases and entities are the core.',
    },
  ],
  sources: [
    { title: 'Adapter (Refactoring.Guru)', url: 'https://refactoring.guru/design-patterns/adapter' },
    {
      title: 'Spring Framework reference: Special bean types (HandlerAdapter)',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/special-bean-types.html',
    },
    {
      title: 'Arrays (Java SE 21 API)',
      url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html',
    },
    { title: 'Hexagonal architecture (Alistair Cockburn)', url: 'https://alistair.cockburn.us/hexagonal-architecture/' },
    { title: 'Gateway (Martin Fowler, Patterns of Enterprise Application Architecture)', url: 'https://martinfowler.com/eaaCatalog/gateway.html' },
  ],
  related: ['principles/hexagonal-architecture', 'principles/decorator-and-proxy', 'principles/dependency-inversion', 'spring/http-clients'],
  glossary: [
    {
      term: 'Adapter',
      definition: 'A wrapper that implements the interface a client expects and translates each call to an object with an incompatible interface.',
    },
    {
      term: 'Port',
      definition: 'In hexagonal architecture, an interface defined by the application core in its own terms, implemented or called by adapters.',
    },
    {
      term: 'Anti-corruption layer',
      definition: 'A translation layer (often a set of adapters) that keeps an external system\'s model and terminology out of your domain.',
    },
  ],
};

export default lesson;

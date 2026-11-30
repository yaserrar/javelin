import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'principles',
  slug: 'open-closed',
  title: 'Open/closed',
  summary: 'Add behaviour by adding code, not by editing code that works: replace growing switch statements with strategies, let Spring inject every plug-in, and know when a sealed switch is the better answer.',
  level: 'core',
  minutes: 12,
  objectives: [
    'Explain "open for extension, closed for modification" with a concrete Java example',
    'Spot the repeated-switch smell and refactor it into a strategy interface',
    'Build a plug-in point in Spring by injecting `List<Strategy>` and indexing it by id',
    'Choose between polymorphism and a sealed-type `switch`, and know when OCP is not worth it',
  ],
  prerequisites: ['java/abstract-classes-and-interfaces', 'principles/single-responsibility'],
  sections: [
    {
      id: 'the-principle',
      title: 'What "open for extension, closed for modification" means',
      blocks: [
        {
          type: 'p',
          text: 'The **open/closed principle** (OCP) comes from Bertrand Meyer\'s *Object-Oriented Software Construction* (1988): a module should be **open** for extension and **closed** for modification. Robert C. Martin later gave it the form everyone quotes today: you should be able to change what a module does **without changing its source code**.',
        },
        {
          type: 'p',
          text: 'That sounds impossible until you see the mechanism: a stable piece of code talks to an **abstraction** (an interface), and new behaviour arrives as a **new implementation** of that interface. The code that uses the interface is closed: it is written, tested and deployed, and nobody touches it. The system is open: you extend it by adding a class.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Add code, don\'t edit code',
          text: 'Every edit to working code risks breaking the cases it already handles. If a new requirement can be met by adding a class instead, the old cases can\'t regress, and their tests don\'t need to change.',
        },
        {
          type: 'p',
          text: 'Martin describes the end state as a **plug-in architecture**: the core of the system doesn\'t know which plug-ins exist, and new ones can be added without rebuilding it. Your IDE, your browser and Spring Boot itself are built this way.',
        },
      ],
    },
    {
      id: 'switch-smell',
      title: 'The smell: the same switch in many places',
      blocks: [
        {
          type: 'p',
          text: 'TaskFlow sends reminders by email, SMS and Slack. The first version switches on the channel, once to send and once to compute the cost:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'SwitchNotifier.java',
          code: `import java.util.List;

public class SwitchNotifier {
    enum Channel { EMAIL, SMS, SLACK }

    record Notification(Channel channel, String to, String text) {}

    static class NotificationService {
        String send(Notification n) {
            return switch (n.channel()) {
                case EMAIL -> "email to " + n.to() + ": " + n.text();
                case SMS -> "sms to " + n.to() + ": " + shorten(n.text(), 20);
                case SLACK -> "slack #" + n.to() + ": " + n.text();
            };
        }

        int costInCentimes(Notification n) {
            return switch (n.channel()) {
                case EMAIL, SLACK -> 0;
                case SMS -> 35;
            };
        }

        private static String shorten(String text, int max) {
            return text.length() <= max ? text : text.substring(0, max - 3) + "...";
        }
    }

    public static void main(String[] args) {
        var service = new NotificationService();
        var batch = List.of(
                new Notification(Channel.EMAIL, "amal@taskflow.ma", "Task TF-12 is due tomorrow"),
                new Notification(Channel.SMS, "+212600000001", "Task TF-12 is due tomorrow"),
                new Notification(Channel.SLACK, "backend", "Task TF-12 is due tomorrow"));

        int cost = 0;
        for (var n : batch) {
            System.out.println(service.send(n));
            cost += service.costInCentimes(n);
        }
        System.out.println("cost: " + cost + " centimes");
    }
}`,
          highlight: [10, 18],
          output: `email to amal@taskflow.ma: Task TF-12 is due tomorrow
sms to +212600000001: Task TF-12 is due...
slack #backend: Task TF-12 is due tomorrow
cost: 35 centimes`,
        },
        {
          type: 'p',
          text: 'Now product wants WhatsApp. You add `WHATSAPP` to the enum and edit both switches, plus the retry policy, the rate limiter and the admin screen that also switch on `Channel`. Every channel lives in the same class, so a change for SMS is a change to the file that sends emails. That is the smell OCP names: **one new variant forces edits in many places** (Fowler calls it *shotgun surgery*).',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Java 21 softens this, a little',
          text: 'A `switch` *expression* over an enum must be exhaustive, so adding `WHATSAPP` makes every such switch fail to compile until you handle it. That\'s far better than a JavaScript `switch` with a silent `default`. But it still means editing every switch, and only the ones in the same build: a `default ->` branch or a switch in another service hides the gap.',
        },
      ],
    },
    {
      id: 'strategy',
      title: 'The refactoring: one interface, one class per variant',
      blocks: [
        {
          type: 'p',
          text: 'Move everything that varies by channel behind an interface. Each channel becomes a class that knows how to send and what it costs. The service keeps a map from id to channel and never mentions a specific one. This is the **strategy** pattern (see [Strategy](/principles/strategy/)), and it is the most common way to apply OCP in Java.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'PluggableNotifier.java',
          code: `import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

public class PluggableNotifier {
    record Notification(String channel, String to, String text) {}

    interface NotificationChannel {
        String id();
        String send(String to, String text);
        default int costInCentimes() { return 0; }
    }

    static class EmailChannel implements NotificationChannel {
        public String id() { return "email"; }
        public String send(String to, String text) { return "email to " + to + ": " + text; }
    }

    static class SmsChannel implements NotificationChannel {
        public String id() { return "sms"; }
        public String send(String to, String text) {
            var body = text.length() <= 20 ? text : text.substring(0, 17) + "...";
            return "sms to " + to + ": " + body;
        }
        @Override public int costInCentimes() { return 35; }
    }

    // Added later. Nothing above this line changed.
    static class WhatsAppChannel implements NotificationChannel {
        public String id() { return "whatsapp"; }
        public String send(String to, String text) { return "whatsapp to " + to + ": " + text; }
        @Override public int costInCentimes() { return 12; }
    }

    static class NotificationService {                 // closed: never edited for a new channel
        private final Map<String, NotificationChannel> channels;

        NotificationService(List<NotificationChannel> channels) {
            this.channels = channels.stream()
                    .collect(Collectors.toMap(NotificationChannel::id, Function.identity()));
        }

        String send(Notification n) {
            return channel(n.channel()).send(n.to(), n.text());
        }

        int costInCentimes(Notification n) {
            return channel(n.channel()).costInCentimes();
        }

        private NotificationChannel channel(String id) {
            var channel = channels.get(id);
            if (channel == null) throw new IllegalArgumentException("Unknown channel: " + id);
            return channel;
        }
    }

    public static void main(String[] args) {
        var service = new NotificationService(List.of(new EmailChannel(), new SmsChannel(), new WhatsAppChannel()));
        var batch = List.of(
                new Notification("email", "amal@taskflow.ma", "Task TF-12 is due tomorrow"),
                new Notification("sms", "+212600000001", "Task TF-12 is due tomorrow"),
                new Notification("whatsapp", "+212600000002", "Task TF-12 is due tomorrow"));

        int cost = 0;
        for (var n : batch) {
            System.out.println(service.send(n));
            cost += service.costInCentimes(n);
        }
        System.out.println("cost: " + cost + " centimes");
    }
}`,
          highlight: [29, 30, 31, 32, 33, 34],
          output: `email to amal@taskflow.ma: Task TF-12 is due tomorrow
sms to +212600000001: Task TF-12 is due...
whatsapp to +212600000002: Task TF-12 is due tomorrow
cost: 47 centimes`,
          caption: 'WhatsApp arrived as a new class. `NotificationService` and the other channels were not edited, so their tests still hold.',
        },
        {
          type: 'p',
          text: 'Notice what moved: the knowledge "SMS costs 35 centimes" now lives next to the code that sends SMS. That is also better [single responsibility](/principles/single-responsibility/): the SMS provider\'s pricing change touches one class.',
        },
      ],
    },
    {
      id: 'spring-plugins',
      title: 'Plug-ins in Spring: inject the whole list',
      blocks: [
        {
          type: 'p',
          text: 'In the plain Java version, `main` still builds the list by hand. Spring removes that last edit. If a constructor asks for `List<PaymentGateway>`, Spring injects **every bean** that implements `PaymentGateway`, ordered by `@Order` (or `Ordered`) when present. A `Map<String, PaymentGateway>` gets all of them keyed by bean name. Adding a gateway becomes: write one `@Component`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentGateway.java',
          code: `package com.taskflow.payments;

public interface PaymentGateway {
    String id();

    PaymentResult charge(String orderId, long amountCentimes);

    record PaymentResult(String gateway, String reference, boolean accepted) {}
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CmiGateway.java',
          code: `package com.taskflow.payments;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Order(1)
class CmiGateway implements PaymentGateway {        // Moroccan card payments
    @Override
    public String id() {
        return "cmi";
    }

    @Override
    public PaymentResult charge(String orderId, long amountCentimes) {
        // call the CMI API here
        return new PaymentResult(id(), "CMI-" + orderId, true);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentRouter.java',
          code: `package com.taskflow.payments;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
public class PaymentRouter {
    private final Map<String, PaymentGateway> gateways = new LinkedHashMap<>();

    public PaymentRouter(List<PaymentGateway> all) {        // every PaymentGateway bean, in @Order
        for (var gateway : all) {
            if (gateways.putIfAbsent(gateway.id(), gateway) != null) {
                throw new IllegalStateException("Two gateways with id " + gateway.id());
            }
        }
    }

    public PaymentGateway.PaymentResult charge(String gatewayId, String orderId, long amountCentimes) {
        var gateway = gateways.get(gatewayId);
        if (gateway == null) {
            throw new IllegalArgumentException("Unsupported gateway: " + gatewayId);
        }
        return gateway.charge(orderId, amountCentimes);
    }

    public Set<String> available() {
        return gateways.keySet();
    }
}`,
          highlight: [13],
          caption: 'Failing fast on duplicate ids at startup beats routing a payment to the wrong provider at runtime.',
        },
        {
          type: 'p',
          text: 'Because the router depends only on a list of interfaces, its unit test needs no Spring and no mocks: pass fakes in a `List.of(...)`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'PaymentRouterTest.java',
          code: `package com.taskflow.payments;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;

class PaymentRouterTest {
    record FakeGateway(String id) implements PaymentGateway {
        @Override
        public PaymentResult charge(String orderId, long amountCentimes) {
            return new PaymentResult(id, "fake-" + orderId, true);
        }
    }

    @Test
    void routesToTheRequestedGateway() {
        var router = new PaymentRouter(List.of(new FakeGateway("cmi"), new FakeGateway("stripe")));

        assertThat(router.charge("stripe", "ORD-7", 95640).reference()).isEqualTo("fake-ORD-7");
        assertThat(router.available()).containsExactly("cmi", "stripe");
    }

    @Test
    void rejectsDuplicateIds() {
        assertThatThrownBy(() -> new PaymentRouter(List.of(new FakeGateway("cmi"), new FakeGateway("cmi"))))
                .isInstanceOf(IllegalStateException.class);
    }
}`,
        },
        {
          type: 'table',
          head: ['Spring extension point', 'What you add instead of editing Spring'],
          rows: [
            ['`HandlerInterceptor`, `Filter`', 'Cross-cutting web behaviour (auth headers, request ids)'],
            ['`Converter`, `HandlerMethodArgumentResolver`', 'New parameter types for controller methods'],
            ['`@ControllerAdvice`', 'Error mapping for every controller, without touching them'],
            ['Auto-configuration with `@ConditionalOnMissingBean`', 'Your own bean replaces Boot\'s default'],
            ['`HealthIndicator`', 'A new check on `/actuator/health`'],
          ],
          caption: 'Spring is itself closed for modification and open for extension: you never fork the framework to change its behaviour.',
        },
        {
          type: 'compare',
          title: 'Collecting all implementations',
          left: {
            label: 'NestJS',
            lang: 'ts',
            code: `// No built-in "all providers of a type":
// register a token and list them yourself.
@Module({
  providers: [CmiGateway, StripeGateway,
    { provide: 'GATEWAYS',
      useFactory: (...g: PaymentGateway[]) => g,
      inject: [CmiGateway, StripeGateway] },
  ],
})
export class PaymentsModule {}`,
          },
          right: {
            label: 'Spring',
            lang: 'java',
            verify: 'fragment',
            code: `// Every bean that implements the interface,
// found by component scanning.
public PaymentRouter(List<PaymentGateway> all) {
    ...
}`,
          },
          note: 'In Nest the factory\'s `inject` array is one more place to edit for each gateway. In Spring the list is built from the beans that exist, so adding a `@Component` is the whole change.',
        },
      ],
    },
    {
      id: 'when-not',
      title: 'When a switch is the better design',
      blocks: [
        {
          type: 'p',
          text: 'No code is closed against every change. Polymorphism makes it cheap to add **new types** (a new channel) but expensive to add **new operations** (every channel class must implement the new method). A switch over a closed set is the reverse: adding an operation is one new method, adding a type means editing every switch. This trade-off is known as the *expression problem*.',
        },
        {
          type: 'p',
          text: 'Java 21 gives the switch side a safety net: **sealed interfaces** with records and pattern matching. The compiler knows every permitted subtype, so a `switch` without `default` is checked for exhaustiveness. Adding a fourth discount kind fails the build at every switch that forgot it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'SealedDiscounts.java',
          code: `import java.util.List;

public class SealedDiscounts {
    sealed interface Discount permits Percentage, FixedAmount, NoDiscount {}
    record Percentage(int percent) implements Discount {}
    record FixedAmount(long centimes) implements Discount {}
    record NoDiscount() implements Discount {}

    static long apply(Discount discount, long totalCentimes) {
        return switch (discount) {
            case Percentage p -> totalCentimes - totalCentimes * p.percent() / 100;
            case FixedAmount f -> Math.max(0, totalCentimes - f.centimes());
            case NoDiscount n -> totalCentimes;
        };
    }

    static String describe(Discount discount) {
        return switch (discount) {
            case Percentage p -> p.percent() + "% off";
            case FixedAmount f -> f.centimes() / 100 + " MAD off";
            case NoDiscount n -> "full price";
        };
    }

    public static void main(String[] args) {
        for (var d : List.of(new Percentage(10), new FixedAmount(5000), new NoDiscount())) {
            System.out.printf("%s: %.2f MAD%n", describe(d), apply(d, 95640) / 100.0);
        }
    }
}`,
          output: `10% off: 860.76 MAD
50 MAD off: 906.40 MAD
full price: 956.40 MAD`,
          caption: 'A closed set of data shapes, with operations added freely. See [Sealed types and pattern matching](/java/sealed-and-pattern-matching/).',
        },
        {
          type: 'table',
          head: ['Choose polymorphism (strategy) when…', 'Choose a sealed type + switch when…'],
          rows: [
            ['new variants arrive often, maybe from other teams', 'the set of variants is fixed by the domain'],
            ['each variant has its own dependencies (an SMS API, a payment SDK)', 'variants are plain data (records)'],
            ['you want plug-ins discovered at runtime', 'you add new operations more often than new types'],
            ['variants are owned by different people', 'one team owns all of it and wants the compiler to check every case'],
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Speculative openness',
          text: 'An interface with one implementation "in case we add more" is not OCP, it is a guess. Martin calls the right approach **strategic closure**: close the code against the kinds of change you have actually seen. Wait for the second payment provider before you build the router. See [DRY, KISS and YAGNI](/principles/dry-kiss-yagni/).',
        },
      ],
    },
  ],
  takeaways: [
    'OCP: extend behaviour by adding code (a new implementation), not by editing code that already works.',
    'The smell is a switch on the same type repeated in several places; one new variant means edits everywhere.',
    'The usual fix is a strategy interface plus one class per variant, indexed by id.',
    'In Spring, inject `List<Strategy>` (ordered by `@Order`) or `Map<String, Strategy>`: a new `@Component` is the whole change.',
    'A sealed interface with an exhaustive `switch` is the right choice for a closed set of data shapes; don\'t build plug-in points on speculation.',
  ],
  interview: [
    {
      q: 'Explain the open/closed principle with an example.',
      a: 'A module should be open for extension and closed for modification: you add behaviour by adding code, not by editing working code. For example, a notification service that switched on email, SMS and Slack had to be edited for every new channel. We introduced a `NotificationChannel` interface with one class per channel, injected as a list, so adding WhatsApp was one new class and the existing channels and their tests never changed.',
    },
    {
      q: 'Does every switch statement violate OCP?',
      a: 'No. A switch is a problem when the same switch on a growing set of variants is repeated across the code. When the set is closed by the domain, a sealed interface with an exhaustive `switch` expression is often better: the compiler checks every case, and adding an operation is one method. Polymorphism makes new types cheap and new operations expensive; the switch is the opposite. I choose based on which axis actually changes.',
    },
    {
      q: 'How does Spring help you follow OCP?',
      a: 'Spring can inject every bean of a type as a `List` (ordered by `@Order`) or a `Map` keyed by bean name, so a router or registry discovers its strategies and a new implementation is just a new `@Component`. The framework itself is built that way: interceptors, converters, `@ControllerAdvice`, health indicators and auto-configuration with `@ConditionalOnMissingBean` let you change behaviour without editing Spring.',
    },
  ],
  quiz: [
    {
      q: 'What does "closed for modification" mean in practice?',
      options: [
        'Classes should be declared `final`',
        'New behaviour is added through new code (for example a new implementation), without editing the code that uses the abstraction',
        'Code must never be changed after release, even to fix bugs',
        'Fields should be private',
      ],
      answer: 1,
      explain: 'OCP is about how you add features. Bug fixes still happen, and `final` or private fields are unrelated encapsulation tools. The point is that existing, tested code doesn\'t have to be edited to support a new variant.',
    },
    {
      q: 'A Spring bean has a constructor parameter `List<PaymentGateway> gateways`. Three classes implement `PaymentGateway` and are `@Component`s. What does Spring inject?',
      options: [
        'It fails at startup: three candidates for one injection point',
        'Only the bean marked `@Primary`',
        'A list containing all three beans, ordered by `@Order` if present',
        'An empty list unless you declare a `@Bean` of type `List`',
      ],
      answer: 2,
      explain: 'For a collection or array injection point, Spring collects every matching bean. "Too many candidates" errors only happen for a single-valued `PaymentGateway` parameter, where `@Primary` or `@Qualifier` decide.',
    },
    {
      q: 'When is a sealed interface with an exhaustive `switch` a better choice than a strategy interface?',
      options: [
        'When new variants are added often by other teams',
        'When each variant needs its own Spring dependencies',
        'When the set of variants is fixed by the domain and new operations are added more often',
        'Never: switches always violate OCP',
      ],
      answer: 2,
      explain: 'Polymorphism makes new types cheap; a sealed switch makes new operations cheap and has the compiler check every case. Pick the side that matches how the code actually changes.',
    },
    {
      q: 'You are writing the first payment integration (CMI only). What does OCP suggest?',
      options: [
        'Create a `PaymentGateway` interface, a factory and a router now, to be ready',
        'Write the CMI integration plainly, and introduce the interface when a second provider is real',
        'Use reflection to load gateways from a config file',
        'Put the CMI code in the controller',
      ],
      answer: 1,
      explain: 'Martin\'s "strategic closure": close the code against changes you have seen. With one provider you don\'t know the right abstraction yet; extracting it when the second one arrives is cheap and better informed.',
    },
  ],
  sources: [
    {
      title: 'Robert C. Martin: The Open Closed Principle (Clean Coder Blog, 2014)',
      url: 'https://blog.cleancoder.com/uncle-bob/2014/05/12/TheOpenClosedPrinciple.html',
    },
    {
      title: 'Spring Framework reference: Using @Autowired (collections, maps, @Order)',
      url: 'https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html',
    },
    { title: 'JEP 441: Pattern Matching for switch (Java 21)', url: 'https://openjdk.org/jeps/441' },
    { title: 'JEP 409: Sealed Classes (Java 17)', url: 'https://openjdk.org/jeps/409' },
  ],
  related: ['principles/strategy', 'principles/single-responsibility', 'principles/dependency-inversion', 'java/sealed-and-pattern-matching'],
  glossary: [
    {
      term: 'Open/closed principle',
      definition: 'A module should be open for extension and closed for modification: new behaviour comes from new code, not edits to working code.',
    },
    {
      term: 'Shotgun surgery',
      definition: 'A code smell where one change forces small edits in many different places, such as a new enum value that every switch must handle.',
    },
    {
      term: 'Expression problem',
      definition: 'The trade-off between adding new types (easy with polymorphism) and adding new operations (easy with a switch over a closed set).',
    },
  ],
};

export default lesson;

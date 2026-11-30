import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'java',
  slug: 'types-and-variables',
  title: 'Types and variables',
  summary: 'The eight primitive types, wrappers and autoboxing, `var`, literals, casting, integer division and overflow, `BigDecimal` for money, and constants.',
  level: 'core',
  minutes: 13,
  objectives: [
    'Choose the right primitive type and know its size, range and default value',
    'Predict the result of integer division, overflow and narrowing casts',
    'Explain autoboxing and why `==` on two `Integer`s works for 127 but not for 128',
    'Represent money with `BigDecimal` (or cents in a `long`), never with `double`',
    'Use `var`, `final` and `static final` constants the way Java teams expect',
  ],
  prerequisites: ['java/java-for-ts-devs'],
  sections: [
    {
      id: 'primitives',
      title: 'Eight primitive types',
      blocks: [
        {
          type: 'p',
          text: 'TypeScript has one `number`, a 64-bit floating-point value. Java has eight **primitive** types with fixed sizes, the same on every platform. Primitives are plain values: they live directly in the variable, they have no methods, and they can\'t be `null`.',
        },
        {
          type: 'table',
          head: ['Type', 'Size', 'Range / values', 'Default', 'Literal'],
          rows: [
            ['`byte`', '8 bits', '-128 to 127', '`0`', '`(byte) 10`'],
            ['`short`', '16 bits', '-32,768 to 32,767', '`0`', '`(short) 10`'],
            ['**`int`**', '32 bits', 'about ±2.1 billion', '`0`', '`42`, `1_000_000`, `0xFF`, `0b1010`'],
            ['**`long`**', '64 bits', 'about ±9.2 × 10¹⁸', '`0L`', '`42L`'],
            ['`float`', '32 bits', 'about 7 significant digits', '`0.0f`', '`1.5f`'],
            ['**`double`**', '64 bits', 'about 15–16 significant digits (same as JS `number`)', '`0.0`', '`1.5`, `2e-3`'],
            ['`char`', '16 bits', 'one UTF-16 code unit, `\\u0000` to `\\uffff`', '`\\u0000`', '`\'A\'`, `\'\\n\'`'],
            ['**`boolean`**', 'not specified', '`true` or `false`', '`false`', '`true`'],
          ],
          caption: 'Defaults apply to fields and array elements. Local variables have no default: the compiler requires an assignment before use.',
        },
        {
          type: 'p',
          text: 'In practice you use `int` for counts and indexes, `long` for ids, timestamps and anything that can exceed two billion, `double` for measurements, and `boolean` for flags. `byte`, `short` and `float` appear in binary formats and large numeric arrays. An integer literal is an `int` unless it ends in `L`; a decimal literal is a `double` unless it ends in `f`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Ranges.java',
          code: `public class Ranges {
    public static void main(String[] args) {
        System.out.println("byte:  " + Byte.MIN_VALUE + " to " + Byte.MAX_VALUE);
        System.out.println("int:   " + Integer.MIN_VALUE + " to " + Integer.MAX_VALUE);
        System.out.println("long:  " + Long.MAX_VALUE);
        System.out.println("char:  " + (int) Character.MAX_VALUE);
        System.out.println("double:" + Double.MAX_VALUE);

        long userId = 9_007_199_254_740_993L; // above JavaScript's MAX_SAFE_INTEGER
        System.out.println(userId);
    }
}`,
          output: `byte:  -128 to 127
int:   -2147483648 to 2147483647
long:  9223372036854775807
char:  65535
double:1.7976931348623157E308
9007199254740993`,
          caption: 'A `long` holds every 64-bit integer exactly. In JavaScript, `9007199254740993` silently becomes `9007199254740992`, which is why APIs often send Java `long` ids as strings to browsers.',
        },
      ],
    },
    {
      id: 'var',
      title: 'Declaring variables, and var',
      blocks: [
        {
          type: 'p',
          text: 'A variable declaration names a type, then the variable: `int count = 0;`. Since Java 10 you can write `var` instead of the type of a **local** variable, and the compiler infers it from the initialiser. It is still static typing: the variable\'s type is fixed at that point, exactly like `let x = 1` in TypeScript infers `number`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'VarDemo.java',
          code: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class VarDemo {
    public static void main(String[] args) {
        var title = "Prepare invoice";                    // String
        var estimate = 3;                                 // int
        var tasksByProject = new HashMap<String, List<String>>();

        tasksByProject.put("TaskFlow", new ArrayList<>(List.of(title)));
        // title = 42;  -> compile error: int can't be converted to String

        for (var entry : tasksByProject.entrySet()) {
            System.out.println(entry.getKey() + " -> " + entry.getValue() + " (" + estimate + "h)");
        }

        Map<String, Integer> declared = new HashMap<>(); // no var: the declared type is the interface
        declared.put("Amal", 2);
        System.out.println(declared);
    }
}`,
          output: `TaskFlow -> [Prepare invoice] (3h)
{Amal=2}`,
        },
        {
          type: 'list',
          items: [
            '`var` works only for local variables (and loop variables, and lambda parameters). Fields, method parameters and return types always state their type.',
            'It needs an initialiser that has a type: `var x;` and `var x = null;` don\'t compile.',
            'Use it when the type is obvious from the right-hand side (`var orders = new ArrayList<Order>()`). Write the type when it helps the reader (`Duration timeout = config.timeout()`).',
            '`var` infers the *concrete* type: `var list = new ArrayList<String>()` is an `ArrayList<String>`, not a `List<String>`. Usually harmless for locals.',
          ],
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'var plus the diamond',
          text: '`var ids = new ArrayList<>();` compiles, but with nothing to infer from, the element type becomes `Object`: you get an `ArrayList<Object>` and lose type checking. With `var`, put the type argument on the right: `new ArrayList<Long>()`.',
        },
      ],
    },
    {
      id: 'arithmetic',
      title: 'Integer division and overflow',
      blocks: [
        {
          type: 'p',
          text: 'In JavaScript `7 / 2` is `3.5`. In Java, if both operands are integers, `/` is **integer division**: it truncates toward zero. The type of an arithmetic expression is the widest type among its operands (and at least `int`), decided at compile time, not by the value.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Division.java',
          code: `public class Division {
    public static void main(String[] args) {
        System.out.println(7 / 2);                 // int / int
        System.out.println(-7 / 2);                // truncates toward zero
        System.out.println(-7 % 2);                // remainder keeps the sign of the left side
        System.out.println(Math.floorDiv(-7, 2));  // rounds toward negative infinity
        System.out.println(7 / 2.0);               // one double operand: double division

        int minutes = 90;
        double wrong = minutes / 60;               // int division first, then widened
        double right = minutes / 60.0;
        System.out.println(wrong + " vs " + right);

        System.out.println(0.1 + 0.2);
        System.out.println(1.0 / 0);
        try {
            System.out.println(1 / 0);
        } catch (ArithmeticException e) {
            System.out.println("ArithmeticException: " + e.getMessage());
        }
    }
}`,
          highlight: [10, 11],
          output: `3
-3
-1
-4
3.5
1.0 vs 1.5
0.30000000000000004
Infinity
ArithmeticException: / by zero`,
          caption: 'Floating-point division by zero gives `Infinity` (or `NaN`), as in JavaScript. Integer division by zero throws.',
        },
        {
          type: 'p',
          text: 'Integers have a fixed size, so they **overflow**: `Integer.MAX_VALUE + 1` silently wraps around to `Integer.MIN_VALUE`. No exception, no warning. The classic bug is multiplying two `int`s and storing the result in a `long`: the multiplication overflows *before* the widening.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Overflow.java',
          code: `public class Overflow {
    public static void main(String[] args) {
        int max = Integer.MAX_VALUE;
        System.out.println(max + 1);

        long wrong = 1_000_000 * 1_000_000;   // int * int overflows, then widens
        long right = 1_000_000L * 1_000_000;  // long * int: long arithmetic
        System.out.println(wrong);
        System.out.println(right);

        try {
            Math.addExact(max, 1);            // throws instead of wrapping
        } catch (ArithmeticException e) {
            System.out.println(e.getMessage());
        }
    }
}`,
          highlight: [6, 7],
          output: `-2147483648
-727379968
1000000000000
integer overflow`,
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Use `Math.addExact`, `multiplyExact` and `toIntExact` where overflow would be a bug (quantities, money in cents, sizes), so it fails loudly instead of producing a negative invoice.',
        },
      ],
    },
    {
      id: 'casting',
      title: 'Widening and narrowing casts',
      blocks: [
        {
          type: 'p',
          text: 'Java converts **widening** conversions automatically: `int` to `long`, `long` to `double`, `char` to `int`. A **narrowing** conversion, which can lose information, needs an explicit cast `(type)`. A cast is a promise to the compiler; it never rounds and never throws. An integer cast keeps the low bits; a `double` cast to `int` drops the fraction, and a value too large for an `int` becomes `Integer.MAX_VALUE`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Casting.java',
          code: `public class Casting {
    public static void main(String[] args) {
        double price = 19.99;
        System.out.println((int) price);          // drops the fraction
        System.out.println((int) -19.99);         // toward zero, not down
        System.out.println(Math.round(price));    // rounds, returns a long

        System.out.println((byte) 200);           // keeps the low 8 bits
        long bytesUploaded = 3_000_000_000L;
        System.out.println((int) bytesUploaded);  // keeps the low 32 bits

        char grade = 'A';
        System.out.println(grade + 1);            // char + int is an int
        System.out.println((char) (grade + 1));

        int big = 16_777_217;
        float approx = big;                       // widening, but float has 24 bits of precision
        System.out.println((int) approx);
    }
}`,
          output: `19
-19
20
-56
-1294967296
66
B
16777216`,
          caption: 'Even a widening conversion can lose precision for large values: `int` to `float`, and `long` to `float` or `double`. (`int` to `double` is always exact.)',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'short + short is an int',
          text: 'Arithmetic on `byte`, `short` and `char` is done in `int`. So `short total = a + b;` doesn\'t compile without a cast. But `total += b;` does: compound assignment operators (`+=`, `*=`, ...) include a hidden narrowing cast, which can overflow silently. A favourite trick question.',
        },
      ],
    },
    {
      id: 'wrappers',
      title: 'Wrappers and autoboxing',
      blocks: [
        {
          type: 'p',
          text: 'Generics and collections work with objects only, so each primitive has a **wrapper** class: `Integer`, `Long`, `Double`, `Boolean`, `Character`, `Byte`, `Short`, `Float`. The compiler converts between them automatically: **boxing** (`int` to `Integer`) and **unboxing** (`Integer` to `int`). Wrappers are objects: they can be `null`, and `==` compares their references.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Boxing.java',
          code: `import java.util.HashMap;
import java.util.Map;

public class Boxing {
    public static void main(String[] args) {
        Integer a = 127, b = 127;
        Integer c = 128, d = 128;
        System.out.println(a == b);       // same cached object
        System.out.println(c == d);       // two different objects
        System.out.println(c.equals(d));  // compares the values

        Map<String, Integer> stock = new HashMap<>();
        stock.put("keyboard", 12);
        try {
            int mice = stock.get("mouse"); // null unboxed to int
            System.out.println(mice);
        } catch (NullPointerException e) {
            System.out.println(e.getMessage());
        }

        System.out.println(Integer.parseInt("42") + 1);  // String -> int
        System.out.println(Integer.valueOf("42"));       // String -> Integer
    }
}`,
          highlight: [8, 9, 15],
          output: `true
false
true
Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null
43
42`,
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'The Integer cache',
          text: 'Boxing calls `Integer.valueOf`, which returns cached objects for values from -128 to 127 (the language guarantees that range). Outside it, each boxing may create a new object. So `==` on two `Integer`s "works" in tests with small ids and breaks in production with id 128. **Never compare wrappers with `==`**: use `equals`, or unbox to `int` first. The same applies to `Long` ids in JPA entities.',
        },
        {
          type: 'p',
          text: 'Prefer primitives for fields, parameters and loop counters: they can\'t be `null` and they don\'t allocate. Use a wrapper when `null` is a meaningful value (a nullable database column, an optional request field) or when generics require it. See [equals, hashCode and toString](/java/equals-hashcode-tostring/) for the rules behind `equals`.',
        },
      ],
    },
    {
      id: 'money',
      title: 'Money: BigDecimal, not double',
      blocks: [
        {
          type: 'p',
          text: '`double` stores binary fractions, so it can\'t represent `0.1` exactly. That is fine for physics and fatal for invoices. For money use `java.math.BigDecimal`, an arbitrary-precision decimal with a **scale** (the number of digits after the point), or store minor units (centimes) in a `long`. In PostgreSQL the matching column type is `numeric(12, 2)`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'run',
          file: 'Money.java',
          code: `import java.math.BigDecimal;
import java.math.RoundingMode;

public class Money {
    public static void main(String[] args) {
        System.out.println(new BigDecimal(0.1));    // the double's real value
        System.out.println(new BigDecimal("0.1"));  // what you meant

        var unitPrice = new BigDecimal("199.99");
        var subtotal = unitPrice.multiply(BigDecimal.valueOf(3));
        var vat = subtotal.multiply(new BigDecimal("0.20")).setScale(2, RoundingMode.HALF_UP);
        System.out.println(subtotal + " + " + vat + " = " + subtotal.add(vat) + " MAD");

        var a = new BigDecimal("2.50");
        var b = new BigDecimal("2.5");
        System.out.println(a.equals(b));          // scale differs
        System.out.println(a.compareTo(b) == 0);  // numeric comparison

        try {
            BigDecimal.TEN.divide(new BigDecimal("3"));
        } catch (ArithmeticException e) {
            System.out.println(e.getMessage());
        }
        System.out.println(BigDecimal.TEN.divide(new BigDecimal("3"), 2, RoundingMode.HALF_EVEN));
    }
}`,
          output: `0.1000000000000000055511151231257827021181583404541015625
0.1
599.97 + 119.99 = 719.96 MAD
false
true
Non-terminating decimal expansion; no exact representable decimal result.
3.33`,
        },
        {
          type: 'list',
          items: [
            'Create from a `String` or with `BigDecimal.valueOf(long)` / `valueOf(double)`, never with `new BigDecimal(double)`.',
            '`BigDecimal` is immutable: `add`, `multiply`, `setScale` return a new value. `total.add(x);` on its own line does nothing.',
            '`equals` compares value **and** scale (`2.50` is not `2.5`); use `compareTo` for amounts. This also matters for `HashSet` and `HashMap` keys.',
            '`divide` needs a scale and a `RoundingMode` when the result doesn\'t terminate. `HALF_EVEN` (banker\'s rounding) avoids systematic bias over many operations.',
          ],
        },
      ],
    },
    {
      id: 'constants',
      title: 'final and constants',
      blocks: [
        {
          type: 'p',
          text: '`final` on a variable means it can be assigned once, like `const` in TypeScript. Like `const`, it freezes the **reference**, not the object: a `final List` can still be modified. A constant in the Java sense is a `static final` field with an immutable value, named in `UPPER_SNAKE_CASE`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'compile',
          file: 'Billing.java',
          code: `import java.math.BigDecimal;
import java.util.List;

public final class Billing {
    public static final int MAX_LINES_PER_INVOICE = 200;          // compile-time constant
    public static final BigDecimal VAT_RATE = new BigDecimal("0.20");
    public static final List<String> CURRENCIES = List.of("MAD", "EUR");

    private Billing() {
    }

    public static BigDecimal vatFor(BigDecimal amount) {
        final BigDecimal vat = amount.multiply(VAT_RATE);         // final local
        return vat;
    }
}`,
          caption: '`List.of` is unmodifiable, so `CURRENCIES` really is constant. A `static final ArrayList` would not be.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Compile-time constants are inlined',
          text: 'A `static final` primitive or `String` initialised with a constant expression is copied into every class that uses it at compile time. If a library changes `MAX_LINES_PER_INVOICE` and your code isn\'t recompiled, you keep the old value. Rarely a problem inside one project, a real one across JARs.',
        },
      ],
    },
  ],
  takeaways: [
    'Java has eight fixed-size primitives; use `int`, `long`, `double` and `boolean` day to day, and `long` for ids.',
    'Integer `/` truncates toward zero, and `int` arithmetic overflows silently; use `Math.*Exact` where overflow is a bug.',
    'Narrowing casts never round or throw: `double` to `int` drops the fraction, integer casts keep the low bits.',
    'Wrappers can be `null` and are compared with `equals`: `==` on `Integer` only "works" inside the -128 to 127 cache.',
    'Money is `BigDecimal` built from strings (or cents in a `long`); compare amounts with `compareTo`.',
    '`var` infers a local variable\'s static type; `final` freezes a reference, not the object.',
  ],
  interview: [
    {
      q: 'Why does `Integer a = 128, b = 128; a == b` return false while the same code with 127 returns true?',
      a: 'Autoboxing calls `Integer.valueOf`, which returns cached instances for values from -128 to 127, a range the language specification guarantees. Outside the cache each boxing can create a new object, and `==` on objects compares references, so the two 128s are different objects. The fix is to compare wrappers with `equals` or to work with primitives. The cache upper bound can even be raised with a JVM flag, which is one more reason not to depend on it.',
    },
    {
      q: 'Why shouldn\'t you use `double` for money, and what do you use instead?',
      a: '`double` is binary floating point, so most decimal fractions like 0.1 can\'t be represented exactly, and errors accumulate across additions and roundings. I use `BigDecimal`, created from strings, with an explicit scale and `RoundingMode` at the points where the business defines rounding, or I store minor units such as centimes in a `long`. In the database it maps to `numeric` with a fixed precision and scale.',
    },
    {
      q: 'What is the difference between `int` and `Integer`, and when do you use each?',
      a: '`int` is a primitive: a 32-bit value with no identity, no methods and no `null`. `Integer` is an immutable object that wraps an `int`; it can be `null`, it is required in generics such as `List<Integer>`, and comparing two of them with `==` compares references. I use `int` by default and `Integer` when absence is meaningful or a generic type needs it, keeping in mind that unboxing a `null` throws a `NullPointerException`.',
    },
    {
      q: 'What does `long total = 1_000_000 * 1_000_000;` contain?',
      a: 'A negative number, -727379968. Both literals are `int`, so the multiplication is done in 32-bit arithmetic and overflows before the result is widened to `long`. Making one operand a `long`, as in `1_000_000L * 1_000_000`, makes the whole expression `long` and gives 10¹². `Math.multiplyExact` would have thrown instead of wrapping.',
    },
  ],
  quiz: [
    {
      q: 'What does this print?',
      code: {
        lang: 'java',
        verify: 'run',
        file: 'QuizAverage.java',
        code: `public class QuizAverage {
    public static void main(String[] args) {
        int done = 3;
        int total = 4;
        double ratio = done / total;
        System.out.println(ratio);
    }
}`,
        output: '0.0',
      },
      options: ['`0.75`', '`0.0`', '`0`', 'Compile error'],
      answer: 1,
      explain: '`done / total` is integer division (`0`), computed before the assignment widens it to `double`. Write `(double) done / total` to get `0.75`.',
    },
    {
      q: 'Which comparison of two `Long` ids is correct?',
      options: ['`id1 == id2`', '`id1.equals(id2)`', '`id1 === id2`', '`id1.compareTo(id2) == 1`'],
      answer: 1,
      explain: '`==` compares references and only seems to work for small cached values. Java has no `===`, and `compareTo` returns a negative, zero or positive number, not specifically 1.',
    },
    {
      q: 'What is `new BigDecimal("1.10").equals(new BigDecimal("1.1"))`?',
      options: ['`true`', '`false`', 'It throws `ArithmeticException`', 'Compile error'],
      answer: 1,
      explain: '`BigDecimal.equals` compares the value and the scale, and `1.10` has scale 2 while `1.1` has scale 1. `compareTo` returns `0` for them, which is what you want for amounts.',
    },
    {
      q: 'Which of these does **not** compile?',
      options: [
        '`var orders = new ArrayList<String>();`',
        '`long id = 42;`',
        '`var total = null;`',
        '`double d = 10;`',
      ],
      answer: 2,
      explain: '`var` needs an initialiser with a type, and `null` has none. Assigning an `int` literal to a `long` or a `double` is a widening conversion, which is automatic.',
    },
  ],
  sources: [
    {
      title: 'Java Language Specification, Chapter 4: Types, Values, and Variables (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html',
    },
    {
      title: 'Java Language Specification, Chapter 5: Conversions and Contexts, §5.1.7 Boxing (Java SE 21)',
      url: 'https://docs.oracle.com/javase/specs/jls/se21/html/jls-5.html',
    },
    {
      title: 'Local Variable Type Inference (Java SE 21 guide)',
      url: 'https://docs.oracle.com/en/java/javase/21/language/local-variable-type-inference.html',
    },
    { title: 'BigDecimal (Java SE 21 API)', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html' },
  ],
  related: ['java/strings', 'java/methods', 'java/equals-hashcode-tostring', 'java/static-and-final', 'java/immutability'],
  glossary: [
    {
      term: 'Primitive type',
      definition: 'One of Java\'s eight built-in value types (`int`, `long`, `double`, `boolean`, `char`, `byte`, `short`, `float`), which are not objects and can\'t be `null`.',
    },
    {
      term: 'Autoboxing',
      definition: 'The automatic conversion between a primitive and its wrapper object, such as `int` to `Integer` and back.',
    },
    {
      term: 'BigDecimal',
      definition: 'An immutable arbitrary-precision decimal number with a scale, used for money and other exact decimal values.',
    },
  ],
};

export default lesson;

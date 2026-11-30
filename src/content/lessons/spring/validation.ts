import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'validation',
  title: 'Validation',
  summary: 'Jakarta Bean Validation on records, @Valid and @Validated, built-in method validation for path and query parameters, nested and custom constraints, and what Spring answers when input is invalid.',
  level: 'core',
  minutes: 13,
  objectives: [
    'Declare constraints on request records and know how each one treats `null`',
    'Trigger validation with `@Valid` on bodies and with constraints directly on path and query parameters',
    'Tell `MethodArgumentNotValidException` from `HandlerMethodValidationException`',
    'Validate nested objects and collection elements, and write a custom cross-field constraint',
    'Describe the default error response and why you will want to customise it',
  ],
  prerequisites: ['spring/request-data', 'spring/dtos-and-mapping'],
  sections: [
    {
      id: 'bean-validation',
      title: 'Constraints on records',
      blocks: [
        {
          type: 'p',
          text: '**Jakarta Bean Validation** (formerly JSR 380, `jakarta.validation`) is the standard: you put constraint annotations on fields or record components, and a validator checks an object against them. Hibernate Validator is the implementation; `spring-boot-starter-validation` brings it in. Without that starter, `@Valid` silently does nothing, which is a classic "why is my validation ignored?" bug.',
        },
        {
          type: 'compare',
          title: 'class-validator and Bean Validation look alike',
          left: {
            label: 'NestJS (class-validator)',
            lang: 'ts',
            code: `export class CreateTaskDto {
  @IsNotEmpty() @MaxLength(120)
  title: string;

  @IsOptional() @MaxLength(2000)
  description?: string;

  @IsOptional() @IsInt() @IsPositive()
  estimateHours?: number;

  @IsOptional() @IsEmail()
  watcherEmail?: string;
}
// app.useGlobalPipes(new ValidationPipe({ whitelist: true }))`,
          },
          right: {
            label: 'Spring Boot (Bean Validation)',
            lang: 'java',
            verify: 'spring',
            file: 'CreateTaskRequest.java',
            code: `package com.taskflow.tasks;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

public record CreateTaskRequest(
        @NotBlank @Size(max = 120) String title,
        @Size(max = 2000) String description,
        @Positive Integer estimateHours,
        @Email String watcherEmail,
        @FutureOrPresent LocalDate dueDate,
        @Size(max = 10) List<@NotBlank @Size(max = 30) String> tags,
        List<@Valid ChecklistItem> checklist) {

    public record ChecklistItem(@NotBlank String label, boolean done) {}
}`,
          },
          note: 'No `@IsOptional` in Java: most constraints treat `null` as valid, so a field is optional unless it has `@NotNull`, `@NotBlank` or `@NotEmpty`. There is no global pipe either: validation runs where you ask for it.',
        },
        {
          type: 'table',
          head: ['Constraint', 'Valid when', '`null`'],
          rows: [
            ['`@NotNull`', 'not `null`', 'invalid'],
            ['`@NotEmpty`', 'not `null` and size/length > 0', 'invalid'],
            ['`@NotBlank`', 'a string with at least one non-whitespace character', 'invalid'],
            ['`@Size(min, max)`', 'string length or collection size in range', 'valid'],
            ['`@Min`, `@Max`, `@Positive`, `@PositiveOrZero`', 'number in range', 'valid'],
            ['`@Email`, `@Pattern(regexp)`', 'string matches', 'valid'],
            ['`@Past`, `@Future`, `@FutureOrPresent`', 'date/time relative to now', 'valid'],
            ['`@Digits`, `@DecimalMin`', 'decimal precision or bound (money)', 'valid'],
          ],
          caption: '"Required and at most 120 characters" is therefore `@NotBlank @Size(max = 120)`: two annotations, each with one job.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: '@NotNull vs @NotEmpty vs @NotBlank',
          text: 'An interview favourite. For `"   "`: `@NotNull` passes, `@NotEmpty` passes (length 3), `@NotBlank` fails. For `""`: `@NotNull` passes, the other two fail. Use `@NotBlank` for text a human types, `@NotEmpty` for collections, `@NotNull` for everything else.',
        },
      ],
    },
    {
      id: 'valid-on-bodies',
      title: '@Valid on request bodies',
      blocks: [
        {
          type: 'p',
          text: 'Annotate the `@RequestBody` parameter with `@Valid` (or Spring\'s `@Validated`). After Jackson builds the record, Spring validates it; if anything fails, the method is not called and Spring throws **`MethodArgumentNotValidException`**, which becomes a 400.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskController.java',
          code: `package com.taskflow.tasks;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Positive;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/tasks")
class TaskController {

    record TaskResponse(long id, String title) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TaskResponse create(@PathVariable @Positive long projectId,
                        @Valid @RequestBody CreateTaskRequest request) {
        return new TaskResponse(43, request.title());
    }

    @GetMapping
    List<TaskResponse> list(@PathVariable @Positive long projectId,
                            @RequestParam(defaultValue = "20") @Positive @Max(100) int size) {
        return List.of();
    }
}`,
          highlight: [25, 26, 31, 32],
          caption: 'Constraints directly on `@PathVariable` and `@RequestParam` are checked by Spring MVC\'s built-in method validation (Spring Framework 6.1+), with no extra annotation on the class.',
        },
        {
          type: 'p',
          text: '`@Valid` is not itself a constraint. It means "cascade into this object and check its constraints". It is what makes nested validation work: `List<@Valid ChecklistItem> checklist` validates every item, and `List<@NotBlank String> tags` applies a constraint to each element (a **container element constraint**). Put `@Valid` on the type argument, not in front of `List`: Hibernate Validator 9.1 still accepts `@Valid List<ChecklistItem>` but logs a deprecation warning (HV000271).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ValidateByHand.java',
          code: `package com.taskflow.tasks;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

public class ValidateByHand {

    public static void main(String[] args) {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            Validator validator = factory.getValidator();

            var request = new CreateTaskRequest(
                    "  ", null, -2, "karim-at-example.com", LocalDate.of(2020, 1, 1),
                    List.of("backend", ""),
                    List.of(new CreateTaskRequest.ChecklistItem("", false)));

            validator.validate(request).stream()
                    .sorted(Comparator.comparing(v -> v.getPropertyPath().toString()))
                    .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                    .forEach(System.out::println);
        }
    }
}`,
          output: `checklist[0].label: must not be blank
dueDate: must be a date in the present or in the future
estimateHours: must be greater than 0
tags[1].<list element>: must not be blank
title: must not be blank
watcherEmail: must be a well-formed email address`,
          caption: 'The same validator Spring uses, called directly. In a Spring bean, inject `jakarta.validation.Validator` instead of building a factory.',
        },
      ],
    },
    {
      id: 'method-validation',
      title: 'Method validation and the two exceptions',
      blocks: [
        {
          type: 'p',
          text: 'Since Spring Framework 6.1, Spring MVC validates controller method parameters itself whenever a parameter carries a **constraint** annotation (`@Positive long projectId`). It then raises **`HandlerMethodValidationException`**, which covers *all* parameters of the method, including any `@Valid` body. If the only thing to validate is a `@Valid` object, Spring validates that object alone and raises `MethodArgumentNotValidException`.',
        },
        {
          type: 'table',
          head: ['Signature', 'Invalid input raises'],
          rows: [
            ['`create(@Valid @RequestBody CreateTaskRequest r)`', '`MethodArgumentNotValidException` (one object, a `BindingResult` with field errors)'],
            ['`get(@PathVariable @Positive long id)`', '`HandlerMethodValidationException` (results grouped per parameter)'],
            ['`create(@PathVariable @Positive long projectId, @Valid @RequestBody ... r)`', '`HandlerMethodValidationException` for either failure: method validation covers the body too'],
          ],
          caption: 'Both become 400 by default. An error handler must handle both, which is covered in [Error handling](/spring/error-handling/#validation-errors).',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'Remove class-level @Validated from controllers',
          text: 'Older tutorials put `@Validated` on the controller class to validate `@RequestParam`s. That turns on AOP-based method validation, which throws `ConstraintViolationException` (a 500 unless you handle it) and bypasses the built-in support. The Spring reference says to remove the class-level `@Validated` to benefit from built-in method validation.',
        },
        {
          type: 'p',
          text: '`@Validated` still has two good uses. On a parameter, it replaces `@Valid` when you need **validation groups**. On a `@Service` class, it enables AOP method validation for service methods, so a constraint like `void assign(@NotNull Long userId)` is checked for every caller, not only HTTP ones. Those failures raise `ConstraintViolationException`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'AssignmentService.java',
          code: `package com.taskflow.tasks;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.springframework.stereotype.Service;
import org.springframework.validation.annotation.Validated;

@Service
@Validated
class AssignmentService {

    void assign(@Positive long taskId, @NotNull Long userId) {
        // only runs with valid arguments, whoever the caller is (controller, job, listener)
    }
}`,
          caption: 'Proxy-based, like `@Transactional`: a call from another method of the same class is not validated.',
        },
      ],
    },
    {
      id: 'custom-constraints',
      title: 'Custom constraints',
      blocks: [
        {
          type: 'p',
          text: 'A custom constraint is an annotation marked with `@Constraint(validatedBy = ...)` plus a `ConstraintValidator`. The most common reason to write one is a **cross-field rule**, which no built-in annotation can express: a milestone must end after it starts. Put the annotation on the record itself (a class-level constraint) and attach the error to a field with `addPropertyNode`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ValidDateRange.java',
          code: `package com.taskflow.tasks;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.time.LocalDate;

@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = ValidDateRange.Validator.class)
public @interface ValidDateRange {

    String message() default "must be on or after startsOn";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<ValidDateRange, MilestoneRequest> {
        @Override
        public boolean isValid(MilestoneRequest value, ConstraintValidatorContext context) {
            if (value == null || value.startsOn() == null || value.dueOn() == null) {
                return true; // let @NotNull report missing dates
            }
            if (!value.dueOn().isBefore(value.startsOn())) {
                return true;
            }
            context.disableDefaultConstraintViolation();
            context.buildConstraintViolationWithTemplate(context.getDefaultConstraintMessageTemplate())
                    .addPropertyNode("dueOn")
                    .addConstraintViolation();
            return false;
        }
    }
}

@ValidDateRange
record MilestoneRequest(@NotBlank String name, @NotNull LocalDate startsOn, @NotNull LocalDate dueOn) {}`,
          highlight: [17, 20, 21, 22, 27, 33, 34, 35, 42],
          caption: '`message`, `groups` and `payload` are required members of every constraint annotation. Returning `true` for `null` keeps the "one constraint, one job" rule.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Validation checks shape, the domain checks rules',
          text: 'Spring injects beans into a `ConstraintValidator`, so you *can* write `@UniqueProjectKey` that queries the database. Don\'t rely on it: two requests can pass the check at the same time and both insert. Use a unique constraint in the database and turn the violation into a 409 in the error handler. Keep validators for checks that need only the request itself.',
        },
      ],
    },
    {
      id: 'groups',
      title: 'Validation groups, briefly',
      blocks: [
        {
          type: 'p',
          text: 'A **group** is a marker interface that makes some constraints apply only in some situations: `@Null(groups = OnCreate.class) Long id` and `@NotNull(groups = OnUpdate.class) Long id`. You select the group with `@Validated(OnCreate.class)` on the parameter. Constraints without `groups` belong to the `Default` group, which is *not* checked when you select another group unless your group extends `Default`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectRequest.java',
          code: `package com.taskflow.tasks;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Null;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.groups.Default;

public record ProjectRequest(
        @Null(groups = ProjectRequest.OnCreate.class)
        @NotNull(groups = ProjectRequest.OnUpdate.class) Long id,
        @NotBlank @Pattern(regexp = "[A-Z]{2,6}") String key,
        @NotBlank String name) {

    public interface OnCreate extends Default {}
    public interface OnUpdate extends Default {}
}`,
          caption: 'Used as `create(@Validated(ProjectRequest.OnCreate.class) @RequestBody ProjectRequest r)`. Extending `Default` keeps `@NotBlank` active.',
        },
        {
          type: 'p',
          text: 'Groups work, but they make one record mean different things depending on the endpoint. With records costing three lines, two DTOs (`CreateProjectRequest`, `UpdateProjectRequest`) are usually clearer than one DTO with groups.',
        },
      ],
    },
    {
      id: 'default-errors',
      title: 'What Spring answers by default',
      blocks: [
        {
          type: 'p',
          text: 'Out of the box, a validation failure in Spring Boot 4 produces a 400 from Boot\'s `/error` handling with no field details: `spring.web.error.include-binding-errors` defaults to `never` (Boot 4 renamed the `server.error.*` properties to `spring.web.error.*`). With `spring.mvc.problemdetails.enabled=true`, you get an RFC 9457 body instead, but still no field list.',
        },
        {
          type: 'code',
          lang: 'json',
          code: `// Default Boot error body
{
  "timestamp": "2026-11-28T09:15:00.000+00:00",
  "status": 400,
  "error": "Bad Request",
  "path": "/api/projects/7/tasks"
}

// With spring.mvc.problemdetails.enabled=true (Content-Type: application/problem+json)
{
  "detail": "Invalid request content.",
  "status": 400,
  "title": "Bad Request"
}

// A constraint on a @PathVariable (HandlerMethodValidationException), Problem Details on
{
  "detail": "Validation failure",
  "status": 400,
  "title": "Bad Request"
}`,
          caption: 'A client cannot tell from any of these which field is wrong. The fix is a few lines in a `@RestControllerAdvice`: see [Error handling](/spring/error-handling/).',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Messages and i18n',
          text: 'Default messages come from Hibernate Validator in the request\'s locale ("must not be blank", "ne doit pas être vide"). Override one with `@NotBlank(message = "...")`, or centrally in `ValidationMessages.properties` using keys like `jakarta.validation.constraints.NotBlank.message`.',
        },
      ],
    },
  ],
  takeaways: [
    'Add `spring-boot-starter-validation`, put constraints on record components, and trigger them with `@Valid` on the `@RequestBody`.',
    'Most constraints accept `null`; required means `@NotNull`, `@NotBlank` or `@NotEmpty`.',
    'Constraints on `@PathVariable` and `@RequestParam` work out of the box since Framework 6.1 and raise `HandlerMethodValidationException`; don\'t put `@Validated` on controllers.',
    '`@Valid` cascades into nested objects; write `List<@Valid Item>` and `List<@NotBlank String>` to validate each element.',
    'Write a class-level custom constraint for cross-field rules; enforce uniqueness in the database, not in a validator.',
    'The default 400 carries no field errors: customise it with a `@RestControllerAdvice`.',
  ],
  interview: [
    {
      q: 'What is the difference between `@Valid` and `@Validated`?',
      a: '`@Valid` is the Jakarta standard annotation that marks an object for cascaded validation, on a parameter, field or container element. `@Validated` is Spring\'s variant: on a parameter it does the same but also accepts validation groups, and on a class it enables AOP-based method validation for that bean, which is how you validate service method parameters. On controllers I no longer use class-level `@Validated`, since Spring MVC 6.1+ validates constrained parameters itself.',
    },
    {
      q: 'Which exceptions does Spring MVC raise for validation failures, and why are there two?',
      a: '`MethodArgumentNotValidException` when a single `@Valid` argument such as a request body is validated on its own; it exposes a `BindingResult` with field errors. `HandlerMethodValidationException` when method validation applies, which happens as soon as any parameter carries a constraint annotation like `@Positive` on a path variable; it groups results per parameter and also covers `@Valid` arguments of that method. An error handler should handle both, and they can be mapped to the same response shape.',
    },
    {
      q: 'How would you validate that a due date is after a start date?',
      a: 'With a class-level custom constraint: an annotation with `@Constraint(validatedBy = ...)` and the mandatory `message`, `groups` and `payload` members, plus a `ConstraintValidator` for the record type that compares the two fields. The validator returns `true` when either date is `null`, leaving that to `@NotNull`, and attaches the violation to the `dueOn` property so clients see a field error.',
    },
    {
      q: 'Would you check that a project key is unique with a custom validator?',
      a: 'No, or at least not only. A validator that queries the database has a race window: two concurrent requests both see the key as free and both insert. The reliable check is a unique constraint in the database, with the `DataIntegrityViolationException` or a domain exception mapped to 409 Conflict. A pre-check in the service can still give a friendlier message, but the constraint is the guarantee.',
    },
  ],
  quiz: [
    {
      q: 'A record component is `@Size(max = 120) String title`. The client omits `title`. Is the request valid?',
      options: [
        'No, `@Size` requires a value',
        'Yes: `@Size` treats `null` as valid; add `@NotBlank` to make it required',
        'No, Jackson rejects missing strings',
        'Only if `min` is 0',
      ],
      answer: 1,
      explain: 'Almost all Bean Validation constraints consider `null` valid so that they can be combined. Only the `@Not...` family rejects `null`.',
    },
    {
      q: 'Which annotation rejects the string `"   "`?',
      options: ['`@NotNull`', '`@NotEmpty`', '`@NotBlank`', '`@Size(min = 1)`'],
      answer: 2,
      explain: '`"   "` is not null and has length 3, so `@NotNull`, `@NotEmpty` and `@Size(min = 1)` all pass. `@NotBlank` requires at least one non-whitespace character.',
    },
    {
      q: 'A handler is `get(@PathVariable @Positive long id)` and a client calls it with `id = 0`. What does Spring Framework 7 raise?',
      options: [
        '`MethodArgumentNotValidException`',
        '`ConstraintViolationException`',
        '`HandlerMethodValidationException`',
        'Nothing: constraints on path variables need `@Validated` on the class',
      ],
      answer: 2,
      explain: 'Built-in method validation (since 6.1) handles constraints on handler parameters and raises `HandlerMethodValidationException`. `ConstraintViolationException` is what the old AOP approach with class-level `@Validated` produced.',
    },
    {
      q: 'You put `@Valid` on a `@RequestBody` parameter, but invalid requests still reach your method. What is the most likely cause?',
      options: [
        'Records cannot be validated',
        'No Bean Validation implementation on the classpath: `spring-boot-starter-validation` is missing',
        '`@Valid` only works on `@ModelAttribute`',
        'You need `@EnableValidation` on the application class',
      ],
      answer: 1,
      explain: 'Without Hibernate Validator, Spring has no validator to call and skips validation without an error. There is no `@EnableValidation` annotation in Spring.',
    },
  ],
  sources: [
    {
      title: 'Spring Framework reference: Validation (Spring MVC controllers)',
      url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html',
    },
    {
      title: 'Spring Framework reference: Java Bean Validation',
      url: 'https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html',
    },
    {
      title: 'Spring Boot reference: Validation',
      url: 'https://docs.spring.io/spring-boot/reference/io/validation.html',
    },
    {
      title: 'Jakarta Validation 3.1 specification',
      url: 'https://jakarta.ee/specifications/bean-validation/3.1/jakarta-validation-spec-3.1',
    },
  ],
  related: ['spring/error-handling', 'spring/request-data', 'spring/dtos-and-mapping', 'build/controllers-and-validation'],
  glossary: [
    {
      term: 'Bean Validation',
      definition: 'The Jakarta standard (`jakarta.validation`) for declaring constraints with annotations and checking objects against them; Hibernate Validator implements it.',
    },
    {
      term: 'Method validation',
      definition: 'Validating the parameters and return value of a method call; in Spring MVC 6.1+ it is built into handler invocation and raises `HandlerMethodValidationException`.',
    },
    {
      term: 'Container element constraint',
      definition: 'A constraint placed on a type argument, such as `List<@NotBlank String>`, that applies to each element.',
    },
  ],
};

export default lesson;

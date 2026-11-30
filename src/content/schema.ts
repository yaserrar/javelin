// The content contract (spec §6). Lessons are plain data: every lesson has the same anatomy, the
// type checker validates it, the search index and the interview bank are built from it, and
// `scripts/verify-snippets.mjs` compiles and runs the Java snippets.
//
// Inline markup, allowed in every `Inline` string (paragraphs, list items, table cells, callouts,
// takeaways, objectives, answers, quiz text):
//   `code`   **bold**   *italic*   [label](/spring/transactions/)   [label](https://docs.spring.io/...)
// Internal links point to a lesson (`/<track>/<slug>/`), optionally with a section anchor
// (`/<track>/<slug>/#<section-id>`), or to `/interview/` and `/glossary/`.

/** A string that may contain inline markup (see above). */
export type Inline = string;

export type TrackId = 'java' | 'principles' | 'spring' | 'build';

export type Level = 'core' | 'intermediate' | 'advanced';

export type CodeLang =
  | 'java'
  | 'ts'
  | 'bash'
  | 'properties'
  | 'yaml'
  | 'xml'
  | 'gradle'
  | 'kotlin'
  | 'json'
  | 'http'
  | 'sql'
  | 'dockerfile'
  | 'text';

/**
 * How a Java snippet is checked by `npm run verify:snippets`:
 * - `run`: a complete single-file program with `main`, run with `java File.java`; its stdout must
 *   equal `output` exactly (trailing whitespace ignored). Deterministic output only.
 * - `compile`: complete Java source using only the JDK. All `compile` snippets of a lesson are
 *   compiled together, so they may reference each other.
 * - `spring`: like `compile`, against the Spring Boot 4.2 test classpath (JUnit, Mockito, AssertJ,
 *   MockMvc, Spring Security, JPA, Flyway, Actuator, Validation, ...). Spring snippets of a lesson
 *   are compiled together.
 * - `fragment`: an excerpt that can't compile alone (shown with an "Excerpt" label). Keep rare.
 */
export type Verify = 'run' | 'compile' | 'spring' | 'fragment';

type CodeBase = {
  /** Shown in the tab, e.g. `TaskController.java`, `application.yml`. Also used as the file name
   *  when compiling (defaults to the first public top-level type + `.java`). */
  file?: string;
  code: string;
  /** 1-based line numbers to highlight. */
  highlight?: number[];
  /** Program output. Checked when `verify` is `run`; otherwise shown as "Example output". */
  output?: string;
  /** One short line under the block. */
  caption?: Inline;
};

export type JavaCode = CodeBase & { lang: 'java'; verify: Verify };
export type OtherCode = CodeBase & { lang: Exclude<CodeLang, 'java'>; verify?: never };
export type Code = JavaCode | OtherCode;

export type CodeBlock = { type: 'code' } & Code;

/** Paragraph. */
export type ParagraphBlock = { type: 'p'; text: Inline };

/** Side by side: what you know (TypeScript / NestJS) and the Java / Spring way. */
export type CompareBlock = {
  type: 'compare';
  /** Optional one-line intro shown above the two panes. */
  title?: Inline;
  left: { label: string } & Code; // usually TypeScript or NestJS
  right: { label: string } & Code; // usually Java or Spring Boot
  /** What to notice, shown under the panes. */
  note?: Inline;
};

export type CalloutKind = 'principle' | 'tip' | 'pitfall' | 'note';
export type CalloutBlock = { type: 'callout'; kind: CalloutKind; title?: string; text: Inline };

export type ListBlock = { type: 'list'; ordered?: boolean; items: Inline[] };

export type TableBlock = { type: 'table'; head: Inline[]; rows: Inline[][]; caption?: Inline };

export type Block = ParagraphBlock | CodeBlock | CompareBlock | CalloutBlock | ListBlock | TableBlock;

export type Section = {
  /** Anchor id, kebab-case, unique within the lesson. Reserved by the page (don't use): `takeaways`,
   *  `interview`, `quiz`, `sources`, `related`, `terms`, `main`. */
  id: string;
  title: string;
  blocks: Block[];
};

export type InterviewQuestion = {
  q: Inline;
  /** What a strong candidate says: 2–6 sentences. */
  a: Inline;
  /** Optional code that supports the answer. */
  code?: Code;
};

export type QuizQuestion = {
  q: Inline;
  options: Inline[];
  /** Index of the correct option in `options`. */
  answer: number;
  /** Why the answer is right (and the tempting wrong one is wrong). */
  explain: Inline;
  /** Optional code the question is about. */
  code?: Code;
};

export type Source = { title: string; url: string };

export type Lesson = {
  track: TrackId;
  /** kebab-case, matches the file name and the curriculum entry. */
  slug: string;
  title: string;
  /** One sentence, shown under the title, in lists and in search. */
  summary: Inline;
  level: Level;
  /** Reading time. */
  minutes: number;
  /** "You'll learn": 3–5 items. */
  objectives: Inline[];
  /** Lesson refs like `java/records`. */
  prerequisites?: string[];
  sections: Section[];
  /** 3–6 items. */
  takeaways: Inline[];
  /** 2–5 questions an interviewer would ask about this topic. */
  interview: InterviewQuestion[];
  /** 3–5 questions. */
  quiz: QuizQuestion[];
  /** Official docs first (docs.oracle.com, openjdk.org, docs.spring.io, ...). */
  sources: Source[];
  /** Lesson refs like `spring/transactions`. */
  related?: string[];
  /** Glossary terms this lesson defines (they feed `/glossary/`). */
  glossary?: { term: string; definition: Inline }[];
};

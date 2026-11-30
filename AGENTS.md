# Javelin: project rules

- Spec: `../docs/specs/12-javelin-java-spring-learning.md`. Content contract: `src/content/schema.ts`. Lesson order and titles: `src/content/curriculum.ts`.
- Static site (`output: 'export'`), dev port 3660. e2e runs against `npm run build` + `serve out`, never `next dev`.
- Lessons are data: `src/content/lessons/<track>/<slug>.ts`, one default-exported `Lesson`. Run `npm run registry` after adding one (dev/build/typecheck run it too).
- Every Java snippet declares `verify` (`run` / `compile` / `spring` / `fragment`). `npm run verify:snippets` (or `-- --lesson java/records`) must pass before a lesson counts as done. Baseline Java 21 and Spring Boot 4.2; check version facts against official docs and list them in `sources`.
- Readers are TypeScript/NestJS developers learning Java and Spring for jobs and interviews: compare with TS/Nest where it helps, explain why, name the pitfalls.
- Icons: `iconsax-react` only, Bulk variant (patched by `scripts/patch-iconsax.mjs`). Never lucide; replace lucide imports after every `shadcn add`.
- Dialogs, popovers and the search palette must fit at 1280, 768 and 375 px with no sideways scroll.
- Don't commit or push unless the owner asks.
- Before finishing: `npm run typecheck`, `npm run lint`, `npm test`, `npm run verify:snippets`, `npm run build`, `npm run test:e2e`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Javelin

Learn modern Java, design principles and Spring Boot from a TypeScript/NestJS background. A static
Next.js site: lessons are typed data in `src/content/lessons/`, and every Java snippet is compiled
(and its output checked) by `npm run verify:snippets`.

```bash
npm install
npm run dev          # http://127.0.0.1:3660
npm run build        # static export in out/
npm test             # content and unit tests
npm run test:e2e     # Playwright on the static build
```

## Running the examples

Java programs whose output is verified (`Output · verified`) have an **Edit & run** button: edit the
code in the page and run it with the JDK on your machine. It needs a small local runner:

```bash
npm run runner       # Java runner on http://127.0.0.1:3662 (needs `java` 21+ on PATH)
npm run dev:runner   # or: the runner and the dev server together, Ctrl+C stops both
```

- The button only appears when the site runs on `localhost` / `127.0.0.1` (or with
  `NEXT_PUBLIC_RUNNER=1`). Point the site at another runner with `NEXT_PUBLIC_RUNNER_URL`.
- Edits are kept in your browser until you press **Reset**. `Cmd/Ctrl+Enter` runs.
- The runner listens on 127.0.0.1 only, checks the `Host` header, and only accepts requests from
  the origins in `RUNNER_ORIGINS` (default `http://localhost:3660,http://127.0.0.1:3660`), so other
  websites can't run code on your machine. Each run gets a fresh temp folder, 10 s
  (`RUNNER_TIMEOUT_MS`), 64 KB of code and output, and at most 2 runs at once.

## Keyboard

`/` or `Cmd/Ctrl+K` search · `j` / `k` (or `→` / `←`) next / previous lesson · `l` listen to the
lesson (or select text and press **Listen**) · `Cmd/Ctrl+Enter` run code in the editor.

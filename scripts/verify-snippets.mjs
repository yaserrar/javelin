// Compiles and runs every Java snippet of the lessons (spec §6).
//
//   npm run verify:snippets                       all lessons
//   npm run verify:snippets -- --lesson java/records
//   npm run verify:snippets -- --track spring
//
// - `run`:     each snippet alone, `java File.java`; stdout must equal `output`.
// - `compile`: the lesson's `compile` snippets together, with the JDK only.
// - `spring`:  the lesson's `spring` snippets together, against verify/spring's test classpath.
// If two snippets of a lesson declare the same type (a "before" and an "after" version), they are
// compiled in separate rounds, each with all the other snippets.
// Lesson files are TypeScript; Node strips the types (they may only `import type`).
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = join(import.meta.dirname, '..');
const LESSONS = join(ROOT, 'src', 'content', 'lessons');
// One folder per run, so parallel runs (several writers at once) don't delete each other's files.
const TMP = join(ROOT, '.verify-tmp', String(process.pid));
const SPRING = join(ROOT, 'verify', 'spring');
const CLASSPATH = join(ROOT, 'verify', 'classpath.txt');

const args = process.argv.slice(2);
const only = args.includes('--lesson') ? args[args.indexOf('--lesson') + 1] : null;
const onlyTrack = args.includes('--track') ? args[args.indexOf('--track') + 1] : null;
const quiet = args.includes('--quiet');

// ---------------------------------------------------------------- collect
const refs = [];
for (const track of ['java', 'principles', 'spring', 'build']) {
  const dir = join(LESSONS, track);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).sort()) if (f.endsWith('.ts')) refs.push(`${track}/${f.slice(0, -3)}`);
}
const selected = refs.filter((r) => (!only || r === only) && (!onlyTrack || r.startsWith(onlyTrack + '/')));
if (only && !selected.length) {
  console.error(`No lesson file for ${only}`);
  process.exit(1);
}

function javaSnippets(lesson) {
  const out = [];
  const add = (code, where) => code && code.lang === 'java' && out.push({ ...code, where });
  for (const s of lesson.sections ?? [])
    (s.blocks ?? []).forEach((b, i) => {
      const where = `${s.id} › block ${i + 1}`;
      if (b.type === 'code') add(b, where);
      if (b.type === 'compare') {
        add(b.left, `${where} (left)`);
        add(b.right, `${where} (right)`);
      }
    });
  (lesson.interview ?? []).forEach((q, i) => add(q.code, `interview ${i + 1}`));
  (lesson.quiz ?? []).forEach((q, i) => add(q.code, `quiz ${i + 1}`));
  return out;
}

const TYPE_DECL =
  /^(?:@\w+(?:\([^)]*\))?\s+)*(?:public\s+)?(?:(?:abstract|final|sealed|non-sealed|static|strictfp)\s+)*(class|interface|enum|record|@interface)\s+([A-Z]\w*)/m;
const PUBLIC_DECL =
  /^(?:@\w+(?:\([^)]*\))?\s+)*public\s+(?:(?:abstract|final|sealed|non-sealed|static|strictfp)\s+)*(?:class|interface|enum|record|@interface)\s+([A-Z]\w*)/m;

function fileName(snippet) {
  if (snippet.file?.endsWith('.java')) return snippet.file.split('/').pop();
  const pub = snippet.code.match(PUBLIC_DECL);
  if (pub) return `${pub[1]}.java`;
  const any = snippet.code.match(TYPE_DECL);
  return any ? `${any[2]}.java` : null;
}
const packageOf = (code) => code.match(/^\s*package\s+([\w.]+)\s*;/m)?.[1] ?? '';
const normalize = (s) =>
  (s ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .trim();

// ---------------------------------------------------------------- spring classpath
let springCp = null;
async function springClasspath() {
  if (springCp) return springCp;
  if (!existsSync(CLASSPATH)) {
    console.log('[verify] resolving the Spring classpath with Gradle (first run downloads dependencies)…');
    const { stdout } = await run(join(SPRING, 'gradlew'), ['-q', 'printTestClasspath'], {
      cwd: SPRING,
      maxBuffer: 64 * 1024 * 1024,
    });
    writeFileSync(CLASSPATH, stdout.trim());
  }
  springCp = readFileSync(CLASSPATH, 'utf8').trim();
  return springCp;
}

// ---------------------------------------------------------------- checks
async function checkRun(ref, s, n) {
  const name = fileName(s);
  if (!name) return `${s.where}: no class found`;
  if (s.output === undefined) return `${s.where}: verify "run" needs an \`output\``;
  const dir = join(TMP, ref, `run-${n}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), s.code);
  try {
    const { stdout } = await run('java', ['-Dfile.encoding=UTF-8', '-Duser.language=en', '-Duser.country=US', name], {
      cwd: dir,
      timeout: 30_000,
      env: { ...process.env, TZ: 'UTC' },
    });
    if (normalize(stdout) !== normalize(s.output))
      return `${s.where} (${name}): output differs\n      expected:\n${indent(normalize(s.output))}\n      actual:\n${indent(normalize(stdout))}`;
    return null;
  } catch (e) {
    return `${s.where} (${name}): ${firstLines(e.stderr || e.message)}`;
  }
}

async function checkCompile(ref, snippets, kind, base = []) {
  const files = [];
  for (const s of snippets) {
    const name = fileName(s);
    if (!name) return [`${s.where}: no top-level type found (is it an excerpt? use verify: "fragment")`];
    const pkg = packageOf(s.code);
    files.push({ s, path: join(...pkg.split('.').filter(Boolean), name) });
  }
  // Rounds: unique files always; the k-th version of each duplicated path in round k.
  const byPath = new Map();
  for (const f of files) byPath.set(f.path, [...(byPath.get(f.path) ?? []), f]);
  // Capstone: earlier steps' files, unless this lesson rewrites the same file.
  for (const b of base) if (!byPath.has(b.path)) byPath.set(b.path, [b]);
  const rounds = Math.max(...[...byPath.values()].map((v) => v.length));
  const errors = [];
  const cp = kind === 'spring' ? await springClasspath() : null;
  for (let r = 0; r < rounds; r++) {
    const dir = join(TMP, ref, `${kind}-${r}`);
    rmSync(dir, { recursive: true, force: true });
    const src = join(dir, 'src');
    const written = [];
    for (const [path, versions] of byPath) {
      const f = versions.length === 1 ? versions[0] : versions[r];
      if (!f) continue;
      const target = join(src, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, f.s.code);
      written.push({ target, f });
    }
    const javacArgs = ['-d', join(dir, 'out'), '-proc:none', '-Xlint:none', '-encoding', 'UTF-8', '-parameters'];
    if (cp) javacArgs.push('-cp', cp);
    try {
      await run('javac', [...javacArgs, ...written.map((w) => w.target)], { timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
    } catch (e) {
      let msg = (e.stderr || e.message).replaceAll(src + '/', '');
      for (const w of written) msg = msg.replaceAll(w.target, w.f.path);
      const blame = written.map((w) => `${w.f.path} ← ${w.f.s.where}`).join('\n      ');
      errors.push(`${kind} compile failed${rounds > 1 ? ` (round ${r + 1}/${rounds})` : ''}:\n${indent(firstLines(msg, 30))}\n      files: ${blame}`);
    }
  }
  return errors;
}

const indent = (s) => s.split('\n').map((l) => '        ' + l).join('\n');
const firstLines = (s, n = 12) => s.split('\n').slice(0, n).join('\n');

// ---------------------------------------------------------------- capstone base
// The `build` track is one codebase that grows step by step: step N's `spring` snippets compile
// together with the files of steps 1..N-1 (the latest version of each file wins).
const { curriculum } = await import(pathToFileURL(join(ROOT, 'src', 'content', 'curriculum.ts')).href);
const buildOrder = curriculum.find((t) => t.id === 'build').modules.flatMap((m) => m.lessons.map((l) => `build/${l.slug}`));
async function capstoneBase(ref) {
  const files = new Map();
  for (const prev of buildOrder.slice(0, buildOrder.indexOf(ref))) {
    if (!existsSync(join(LESSONS, `${prev}.ts`))) continue;
    const lesson = (await import(pathToFileURL(join(LESSONS, `${prev}.ts`)).href)).default;
    for (const s of javaSnippets(lesson).filter((x) => x.verify === 'spring')) {
      const name = fileName(s);
      if (!name) continue;
      const path = join(...packageOf(s.code).split('.').filter(Boolean), name);
      files.set(path, { s: { ...s, where: `${prev} › ${s.where}` }, path });
    }
  }
  return [...files.values()];
}

// ---------------------------------------------------------------- main
rmSync(TMP, { recursive: true, force: true });
let failed = 0;
const totals = { run: 0, compile: 0, spring: 0, fragment: 0 };
const fragmentHeavy = [];

for (const ref of selected) {
  const mod = await import(pathToFileURL(join(LESSONS, `${ref}.ts`)).href);
  const lesson = mod.default;
  const problems = [];
  if (!lesson) problems.push('no default export');
  const snippets = lesson ? javaSnippets(lesson) : [];
  for (const s of snippets) {
    if (!['run', 'compile', 'spring', 'fragment'].includes(s.verify)) problems.push(`${s.where}: java code needs verify`);
    else totals[s.verify]++;
  }
  const runs = snippets.filter((s) => s.verify === 'run');
  const runResults = [];
  for (let i = 0; i < runs.length; i += 4)
    runResults.push(...(await Promise.all(runs.slice(i, i + 4).map((s, j) => checkRun(ref, s, i + j)))));
  problems.push(...runResults.filter(Boolean));
  const compiles = snippets.filter((s) => s.verify === 'compile');
  if (compiles.length) problems.push(...(await checkCompile(ref, compiles, 'compile')));
  const springs = snippets.filter((s) => s.verify === 'spring');
  const base = ref.startsWith('build/') ? await capstoneBase(ref) : [];
  if (springs.length) problems.push(...(await checkCompile(ref, springs, 'spring', base)));

  const frag = snippets.filter((s) => s.verify === 'fragment').length;
  if (snippets.length >= 5 && frag / snippets.length > 0.25) fragmentHeavy.push(`${ref} (${frag}/${snippets.length})`);

  if (problems.length) {
    failed++;
    console.log(`✗ ${ref}`);
    for (const p of problems) console.log(`    - ${p}`);
  } else if (!quiet) {
    const c = (k) => snippets.filter((s) => s.verify === k).length;
    console.log(`✓ ${ref}  (${c('run')} run, ${c('compile')} compile, ${c('spring')} spring, ${frag} excerpt)`);
  }
}

console.log(
  `\n${selected.length - failed}/${selected.length} lessons pass · snippets: ${totals.run} run, ${totals.compile} compile, ${totals.spring} spring, ${totals.fragment} excerpt`,
);
if (fragmentHeavy.length) console.log(`Note: more than 25% excerpts in ${fragmentHeavy.join(', ')}`);
if (!failed) rmSync(TMP, { recursive: true, force: true });
process.exit(failed ? 1 : 0);

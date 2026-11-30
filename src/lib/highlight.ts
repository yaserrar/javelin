// Build-time syntax highlighting (spec §4): Shiki runs in server components only, so lessons ship
// as static HTML. Two hand-made themes ("paper" and "graphite") are emitted together as CSS
// variables on each token (`--shiki-light`, `--shiki-dark`); globals.css picks one by theme, so
// switching themes needs no re-render. Every token colour passes WCAG AA on the code background.
import { createHighlighterCore, type HighlighterCore, type ThemeRegistration } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import type { CodeLang } from '~/content/schema';

type Palette = {
  bg: string;
  fg: string;
  comment: string;
  keyword: string;
  string: string;
  number: string;
  annotation: string;
  type: string;
  func: string;
  punct: string;
};

function theme(name: string, type: 'light' | 'dark', p: Palette): ThemeRegistration {
  return {
    name,
    type,
    colors: { 'editor.background': p.bg, 'editor.foreground': p.fg },
    tokenColors: [
      { settings: { foreground: p.fg } },
      {
        scope: ['comment', 'punctuation.definition.comment', 'comment.block.javadoc'],
        settings: { foreground: p.comment, fontStyle: 'italic' },
      },
      {
        scope: [
          'keyword',
          'storage.modifier',
          'storage.type.primitive',
          'storage.type.function',
          'storage.type.class',
          'storage.type.interface',
          'storage.type.enum',
          'storage.type.type',
          'storage.type.ts',
          'storage.type.js',
          'storage.type.record',
          'storage.type.annotation.declaration',
          'keyword.control',
          'keyword.other',
          'variable.language',
          'support.type.primitive',
          'constant.language.import-export-all',
          'entity.name.tag',
          'support.type.property-name',
          'keyword.other.definition.ini',
          'entity.name.section.group-title.ini',
          'keyword.other.special-method.dockerfile',
        ],
        settings: { foreground: p.keyword },
      },
      {
        scope: ['keyword.operator', 'punctuation', 'meta.brace', 'storage.type.generic.wildcard'],
        settings: { foreground: p.punct },
      },
      {
        scope: [
          'keyword.operator.new',
          'keyword.operator.instanceof',
          'keyword.operator.expression',
          'keyword.operator.word',
        ],
        settings: { foreground: p.keyword },
      },
      {
        scope: [
          'string',
          'punctuation.definition.string',
          'string.unquoted.plain.out.yaml',
          'string.unquoted.value',
        ],
        settings: { foreground: p.string },
      },
      {
        scope: [
          'constant.numeric',
          'constant.language',
          'constant.other.enum',
          'variable.other.enummember',
          'variable.other.constant',
        ],
        settings: { foreground: p.number },
      },
      {
        scope: [
          'storage.type.annotation',
          'punctuation.definition.annotation',
          'meta.declaration.annotation',
          'meta.decorator',
          'punctuation.decorator',
          'entity.name.function.decorator',
          'meta.decorator entity.name.function',
          'meta.decorator variable.other.readwrite',
        ],
        settings: { foreground: p.annotation },
      },
      {
        scope: [
          'entity.name.type',
          'entity.name.class',
          'entity.other.inherited-class',
          'support.class',
          'support.type',
          'storage.type',
          'storage.type.java',
          'storage.type.object.array',
          'meta.type.annotation entity.name.type',
        ],
        settings: { foreground: p.type },
      },
      {
        scope: [
          'entity.name.function',
          'support.function',
          'meta.function-call entity.name.function',
          'entity.name.function.member',
        ],
        settings: { foreground: p.func },
      },
      {
        scope: ['variable.parameter', 'variable.other', 'variable.other.object', 'meta.definition.variable'],
        settings: { foreground: p.fg },
      },
      { scope: ['markup.heading', 'markup.bold'], settings: { fontStyle: 'bold' } },
      { scope: ['markup.italic'], settings: { fontStyle: 'italic' } },
    ],
  };
}

// Keep in sync with `--code-*` in globals.css (backgrounds) and the contrast notes there.
const paper = theme('javelin-paper', 'light', {
  bg: '#F3EFE6',
  fg: '#2A2722',
  comment: '#6B6457',
  keyword: '#1F3D8A',
  string: '#3B6A1E',
  number: '#9A4510',
  annotation: '#7F5600',
  type: '#0C5A66',
  func: '#7A3A14',
  punct: '#5A554B',
});

const graphite = theme('javelin-graphite', 'dark', {
  bg: '#1A1A18',
  fg: '#E4E0D6',
  comment: '#959083',
  keyword: '#93B4F2',
  string: '#A8CB86',
  number: '#ECA26E',
  annotation: '#DDBB6A',
  type: '#79C6C8',
  func: '#E9C08F',
  punct: '#B3AEA3',
});

const LANGS = {
  java: () => import('shiki/langs/java.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  shellscript: () => import('shiki/langs/shellscript.mjs'),
  properties: () => import('shiki/langs/properties.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  xml: () => import('shiki/langs/xml.mjs'),
  groovy: () => import('shiki/langs/groovy.mjs'),
  kotlin: () => import('shiki/langs/kotlin.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  http: () => import('shiki/langs/http.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  dockerfile: () => import('shiki/langs/dockerfile.mjs'),
};
type ShikiLang = keyof typeof LANGS;

let instance: Promise<HighlighterCore> | undefined;
function highlighter() {
  instance ??= createHighlighterCore({
    themes: [paper, graphite],
    langs: Object.values(LANGS).map((load) => load()),
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
  return instance;
}

function shikiLang(lang: CodeLang, file?: string): ShikiLang | null {
  switch (lang) {
    case 'ts':
      return 'typescript';
    case 'bash':
      return 'shellscript';
    case 'gradle':
      return file?.endsWith('.kts') ? 'kotlin' : 'groovy';
    case 'text':
      return null;
    default:
      return lang;
  }
}

export type HlToken = { content: string; style?: Record<string, string> };

/** Code → lines of tokens carrying both themes' colours as CSS variables. */
export async function tokenize(code: string, lang: CodeLang, file?: string): Promise<HlToken[][]> {
  const source = code.replace(/\t/g, '    ').replace(/\s+$/, '');
  const sl = shikiLang(lang, file);
  if (!sl) return source.split('\n').map((line) => (line ? [{ content: line }] : []));
  const hl = await highlighter();
  const { tokens } = hl.codeToTokens(source, {
    lang: sl,
    themes: { light: 'javelin-paper', dark: 'javelin-graphite' },
    defaultColor: false,
  });
  return tokens.map((line) => line.map((t) => ({ content: t.content, style: t.htmlStyle })));
}

export const langLabel: Record<CodeLang, string> = {
  java: 'Java',
  ts: 'TypeScript',
  bash: 'Shell',
  properties: 'Properties',
  yaml: 'YAML',
  xml: 'XML',
  gradle: 'Gradle',
  kotlin: 'Kotlin',
  json: 'JSON',
  http: 'HTTP',
  sql: 'SQL',
  dockerfile: 'Dockerfile',
  text: 'Text',
};

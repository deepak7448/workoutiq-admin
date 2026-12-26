/* Every text-like input and textarea has a placeholder hint (user 2026-12-26), next to its label, never instead of it.
   A source scan: each <input>, <textarea>, TextField, TextAreaField and SearchField in src/ must set `placeholder`.
   Not checked: checkbox, radio, file and hidden inputs (dates use DateField, which shows "Choose a date"), and the
   shared fields' own inner element that forwards the caller's props ({...rest}). */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', 'src');
const TAG = /<(input|textarea|TextField|TextAreaField|SearchField)[\s>]/g;
const NO_PLACEHOLDER_TYPES = /\btype=["'{]+(checkbox|radio|file|hidden|range|color)\b/;

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) tsxFiles(p, out);
    else if (f.endsWith('.tsx')) out.push(p);
  }
  return out;
}

/** The opening tag from `start` to its closing '>' (a '>' inside {…} such as an arrow function doesn't end it). */
function openingTag(text: string, start: number): string {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return text.slice(start, i + 1);
  }
  return text.slice(start);
}

describe('placeholders', () => {
  it('every text-like input and textarea in src/ has a placeholder', () => {
    const missing: string[] = [];
    let checked = 0;
    for (const file of tsxFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(TAG)) {
        const tag = openingTag(text, m.index);
        if (NO_PLACEHOLDER_TYPES.test(tag) || tag.includes('{...rest}')) continue;
        checked++;
        if (!/\bplaceholder=/.test(tag)) missing.push(`${relative(SRC, file)}:${text.slice(0, m.index).split('\n').length} <${m[1]}>`);
      }
    }
    expect(checked).toBeGreaterThan(40);
    expect(missing).toEqual([]);
  });
});

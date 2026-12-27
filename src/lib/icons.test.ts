import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { iconPaths } from '../components/icon-paths.ts';

const size: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Android stops the whole app on a broken path, while a browser quietly skips it. So be as strict as Android. */
function check(d: string): string | null {
  if (!/^M/.test(d)) return 'must start with M';
  for (const [, cmd, body] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = size[cmd.toLowerCase()];
    if (n === undefined) return `unknown command ${cmd}`;
    let rest = body.trim();
    let count = 0;
    while (rest) {
      const flag = cmd.toLowerCase() === 'a' && [3, 4].includes(count % 7);
      const m = (flag ? /^[01]/ : /^[+-]?(\d+\.?\d*|\.\d+)/).exec(rest);
      if (!m) return `bad number at "${rest.slice(0, 12)}"`;
      rest = rest.slice(m[0].length).replace(/^\s*,?\s*/, '');
      count++;
    }
    if (n === 0 ? count !== 0 : count === 0 || count % n !== 0) return `${cmd} has ${count} numbers`;
  }
  return null;
}

test('every icon path is valid', () => {
  for (const [name, d] of Object.entries(iconPaths)) assert.equal(check(d), null, name);
});

test('every drawn path in the bag is valid', () => {
  const source = readFileSync('src/components/bag.tsx', 'utf8');
  const paths = [...source.matchAll(/["'](M[-\d][^"']*)["']/g)].map((m) => m[1]);
  assert.ok(paths.length >= 5);
  for (const d of paths) assert.equal(check(d), null, d);
});

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

it('the old data-music attribute no longer appears anywhere in src', () => {
  const hits = files('src').filter((f) => /data-music|dataset\.music/.test(readFileSync(f, 'utf8')));
  expect(hits).toEqual([]);
});

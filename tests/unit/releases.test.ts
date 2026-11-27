/**
 * The releases list (src/lib/releases.ts): newest first, one per version,
 * and the newest is package.json's version.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { APP_VERSION, RELEASES } from '@/lib/releases';

const parts = (v: string) => v.split('.').map(Number);
const newer = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i]! > y[i]!;
  return false;
};

describe('releases', () => {
  it('the app version is the newest release and package.json says the same', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(APP_VERSION).toBe(RELEASES[0]!.version);
    expect(pkg.version).toBe(APP_VERSION);
  });

  it('are newest first, each version once, with dates that never go forward', () => {
    for (let i = 1; i < RELEASES.length; i += 1) {
      expect(newer(RELEASES[i - 1]!.version, RELEASES[i]!.version), `${RELEASES[i - 1]!.version} after ${RELEASES[i]!.version}`).toBe(true);
      expect(RELEASES[i - 1]!.date >= RELEASES[i]!.date).toBe(true);
    }
  });

  it('each has a title, a date and highlights', () => {
    for (const r of RELEASES) {
      expect(r.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.highlights.length).toBeGreaterThan(0);
    }
  });
});

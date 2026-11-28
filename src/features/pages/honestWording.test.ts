import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every product is a Grade A replica: the shop's own text never claims "authentic", "official" or "licensed". */
describe('honest wording', () => {
  it('has no authenticity claims in the shop copy (English or Khmer)', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f) && !/\.test\.|types\.gen|openapi/.test(f)) files.push(p);
      }
    };
    walk('src');
    const hits = files.flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => ({ f, i: i + 1, line }))
        // Strings only (quoted text), ignoring code comments and the replica explanation itself.
        .filter(({ line }) => /['"`][^'"`]*\b(?:[Aa]uthentic|[Oo]fficial(?:ly)?|[Ll]icensed)\b(?! Size| size| products? of)[^'"`]*['"`]/.test(line) && !line.trim().startsWith('//') && !line.trim().startsWith('*'))
        .concat(readFileSync(f, 'utf8').split('\n').map((line, i) => ({ f, i: i + 1, line })).filter(({ line }) => /ផ្លូវការ/.test(line) && !/ផលិតផលផ្លូវការ/.test(line))),
    );
    expect(hits.map((h) => `${h.f}:${h.i}: ${h.line.trim().slice(0, 90)}`)).toEqual([]);
  });
});

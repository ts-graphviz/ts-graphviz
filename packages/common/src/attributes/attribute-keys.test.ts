import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The keys of each kind of object, read from the generated declarations and
// compared with the Graphviz documentation snapshot they are generated
// from: a key the generator drops from a kind, or adds to one, fails here.

const docs: { name: string; usedBy: string[] }[] = JSON.parse(
  readFileSync(
    new URL('../../graphviz-docs/attrs.json', import.meta.url),
    'utf8',
  ),
);
const generated = readFileSync(
  new URL('./attribute.ts', import.meta.url),
  'utf8',
);

/** The members of the union of string literals a type alias is. */
function keysOf(alias: string): string[] {
  const declaration = new RegExp(`^export type ${alias} =([^;]*);`, 'm').exec(
    generated,
  );
  if (declaration === null) throw new Error(`${alias} is not declared`);
  const members = declaration[1]
    .split('|')
    .map((member) => member.trim())
    .filter((member) => member !== '');
  return members.map((member) => {
    const literal = /^'([^'\\]+)'$/.exec(member);
    if (literal === null) throw new Error(`${alias}: ${member} is not a key`);
    return literal[1];
  });
}

describe('the attribute keys of each kind', () => {
  it.each([
    ['EdgeAttributeKey', 'E'],
    ['NodeAttributeKey', 'N'],
    ['GraphAttributeKey', 'G'],
    ['SubgraphAttributeKey', 'S'],
    ['ClusterSubgraphAttributeKey', 'C'],
  ])(
    '%s has the attributes Graphviz documents as used by %s',
    (alias, code) => {
      const documented = docs
        .filter((attribute) => attribute.usedBy.includes(code))
        .map((attribute) => attribute.name);
      expect(documented.length).toBeGreaterThan(0);
      expect(keysOf(alias).sort()).toEqual([...documented].sort());
    },
  );

  it('every documented attribute is used by a kind', () => {
    for (const attribute of docs) {
      expect(attribute.usedBy.join('')).toMatch(/^[ENGSC]+$/);
    }
  });
});

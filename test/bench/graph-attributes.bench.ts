import { Digraph, Node } from '@ts-graphviz/core';
import { describe, test } from 'vitest';

// The cost of a graph's attribute methods against the number of its
// statements: `pnpm bench`. A graph's attributes are its attribute
// assignments, among its statements, so a method that scans the statements
// grows with the graph; each case here leaves the graph as it found it, so
// every iteration measures the same graph.
//
// Read the numbers against each other, before and after a change: Vitest
// runs the sources through its module runner, where a call across modules
// costs more than in the built package (it warns about it), so a loop over
// the statements is slower here than for a user of the package.

/**
 * One statement in ten is an assignment, over ten keys (so all but `key0`,
 * set once at the start, are assigned many times); the rest are nodes.
 */
function graphOf(statements: number): Digraph {
  const g = new Digraph('G');
  for (let i = 0; i < statements; i++) {
    if (i === 0) g.addAttributeAssignment('key0' as never, i);
    else if (i % 10 === 0) {
      g.addAttributeAssignment(`key${1 + ((i / 10) % 9)}` as never, i);
    } else g.addNode(new Node(`n${i}`));
  }
  return g;
}

const SIZES = [100, 2_000, 20_000];

describe.for(SIZES)('graph attributes, %d statements', (statements) => {
  const g = graphOf(statements);

  const cases: [string, () => void][] = [
    ['getAttribute (assigned)', () => g.getAttribute('key3' as never)],
    ['getAttribute (not assigned)', () => g.getAttribute('bgcolor')],
    ['hasAttribute', () => g.hasAttribute('key3' as never)],
    ['getAttributeNames', () => g.getAttributeNames()],
    ['statements', () => g.statements],
    ['setAttribute (assigned once)', () => g.setAttribute('key0' as never, 1)],
    [
      'setAttribute (new) + removeAttribute',
      () => {
        g.setAttribute('bgcolor', 'gray');
        g.removeAttribute('bgcolor');
      },
    ],
    [
      'addAttributeAssignment + removeAttributeAssignment',
      () => {
        g.removeAttributeAssignment(
          g.addAttributeAssignment('bgcolor', 'gray'),
        );
      },
    ],
    [
      'addAttributeAssignment + getAttribute + removeAttribute',
      () => {
        g.addAttributeAssignment('bgcolor', 'gray');
        g.getAttribute('bgcolor');
        g.removeAttribute('bgcolor');
      },
    ],
    // Grows with the graph on `next` too: the node id index is a Map that
    // has the same key set and deleted on every call, which V8 handles
    // more slowly as the Map grows.
    [
      'addNode + getAttribute + removeNode',
      () => {
        const node = new Node('added');
        g.addNode(node);
        g.getAttribute('key3' as never);
        g.removeNode(node);
      },
    ],
  ];

  test.for(cases)('%s', async ([name, run], { bench }) => {
    await bench(name, run).run();
  });
});

describe('building a graph', () => {
  test.for(SIZES)('%d statements', async (statements, { bench }) => {
    await bench(`${statements} statements`, () => {
      graphOf(statements);
    }).run();
  });
});

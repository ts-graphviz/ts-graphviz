import {
  attr,
  createModelKit,
  type DotModel,
  defaultModelKit,
  defineSchema,
  isRootGraphModel,
  Node as NodeModel,
  toDot,
} from 'ts-graphviz';
import { describe, expect, it } from 'vitest';
import { Digraph } from './components/Digraph.js';
import { Edge } from './components/Edge.js';
import { Graph } from './components/Graph.js';
import { Node } from './components/Node.js';
import { Subgraph } from './components/Subgraph.js';
import { createComponents } from './createComponents.js';
import { fromElement } from './fromElement.js';

const schema = defineSchema({
  node: { tier: attr<'core' | 'edge'>(), 'data-id': attr<number>() },
});

describe('createComponents()', () => {
  it('gives the components of the package, frozen', () => {
    const components = createComponents(createModelKit({ schema }));
    expect(components).toEqual({ Digraph, Graph, Subgraph, Node, Edge });
    expect(Object.isFrozen(components)).toBe(true);
    expect(createComponents(defaultModelKit)).toBe(components);
  });

  it('throws for something that is not a kit', () => {
    for (const value of [
      undefined,
      null,
      {},
      { schema },
      { createNode() {} },
    ]) {
      expect(() => createComponents(value as never)).toThrow(
        expect.objectContaining({
          name: 'TypeError',
          code: 'TSG_ERR_NOT_A_MODEL_KIT',
        }),
      );
    }
  });

  it.each([
    'createDigraph',
    'createGraph',
    'createSubgraph',
    'createNode',
    'createEdge',
  ] as const)('throws for a kit without %s', (operation) => {
    expect(() =>
      createComponents({ ...defaultModelKit, [operation]: undefined } as never),
    ).toThrow(expect.objectContaining({ code: 'TSG_ERR_NOT_A_MODEL_KIT' }));
  });

  it('renders the attributes of the schema with the kit of the root', async () => {
    const C = createComponents(createModelKit({ schema }));
    const dot = await fromElement(
      <C.Digraph id="G">
        <C.Node id="a" tier="core" data-id={1} />
      </C.Digraph>,
      { models: { schema } },
    );
    const [G] = dot.graphs;
    expect(isRootGraphModel(G)).toBe(true);
    expect(toDot(G)).toContain('tier = "core"');
    expect(toDot(G)).toContain('"data-id" = 1');
  });

  it('creates the classes of the kit where the root is given the kit', async () => {
    class MyNode extends NodeModel<typeof schema> {}
    const kit = createModelKit({ schema, Node: MyNode });
    const C = createComponents(kit);
    const element = (
      <C.Digraph>
        <C.Node id="a" tier="core" />
      </C.Digraph>
    );
    const nodeOf = (dot: DotModel) => dot.graphs[0]?.getNodes('a')[0];
    expect(nodeOf(await fromElement(element, { models: kit }))).toBeInstanceOf(
      MyNode,
    );
    // The schema alone names no class: the default ones are created.
    const plain = nodeOf(await fromElement(element, { models: { schema } }));
    expect(plain).toBeInstanceOf(NodeModel);
    expect(plain).not.toBeInstanceOf(MyNode);
  });
});

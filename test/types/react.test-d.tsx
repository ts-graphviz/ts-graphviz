import {
  createComponents,
  createLabelContext,
  createRoot,
  Digraph,
  Edge,
  type FromElementOptions,
  fromElement,
  htmlLikeFromElement,
  type LabelContext,
  Node,
  readLabelContext,
  Subgraph,
} from '@ts-graphviz/react';
import type {
  DotModel,
  GraphBaseModel,
  HTMLLikeValue,
  NodeModel,
  RootGraphModel,
} from 'ts-graphviz';
import {
  attr,
  createModelKit,
  Digraph as DigraphModel,
  defaultModelKit,
  defineSchema,
  Edge as EdgeClass,
  isNodeModel,
  Node as NodeClass,
} from 'ts-graphviz';
import { describe, expectTypeOf, it } from 'vitest';

// What users of `@ts-graphviz/react` get from its JSX types and inference.
// The declarations themselves are in api-reports/.

describe('components', () => {
  it('type their props by the attributes of their kind', () => {
    <Digraph id="G" rankdir="LR" strict>
      <Node id="a" shape="box" label="text" />
      <Node id="b" label={<dot:b>bold</dot:b>} />
      <Edge targets={['a', 'b']} color="red" />
      <Subgraph id="cluster_0" label="c">
        <Node id="c" />
      </Subgraph>
    </Digraph>;
    // @ts-expect-error not an attribute of nodes
    <Node id="a" rankdir="LR" />;
    // @ts-expect-error a node needs an id
    <Node shape="box" />;
  });

  it('type HTML-like label elements and their attributes', () => {
    <dot:table border="1" cellpadding={4}>
      {['a', 'b'].map((text) => (
        <dot:tr key={text}>
          <dot:td port={text}>{text}</dot:td>
        </dot:tr>
      ))}
    </dot:table>;
    // @ts-expect-error not a number
    <dot:table border="wide" />;
  });
});

describe('rendering', () => {
  it('fromElement gives a Dot model, or the container', () => {
    expectTypeOf(fromElement(<Digraph />)).toEqualTypeOf<Promise<DotModel>>();
    const container: RootGraphModel = new DigraphModel();
    expectTypeOf(fromElement(<Node id="a" />, { container })).toEqualTypeOf<
      Promise<RootGraphModel>
    >();
    // Options that may or may not have a container
    const options: FromElementOptions = {};
    expectTypeOf(fromElement(<Digraph />, options)).toEqualTypeOf<
      Promise<GraphBaseModel | RootGraphModel | DotModel>
    >();
  });

  it('render() of a root gives nothing', () => {
    expectTypeOf(createRoot().render(<Digraph />)).toEqualTypeOf<void>();
  });

  it('htmlLikeFromElement gives a label value', () => {
    expectTypeOf(
      htmlLikeFromElement(<dot:b>x</dot:b>),
    ).toEqualTypeOf<HTMLLikeValue>();
  });

  it('a label context carries the type of its value', () => {
    const Accent = createLabelContext('black');
    expectTypeOf(Accent).toEqualTypeOf<LabelContext<string>>();
    expectTypeOf(readLabelContext(Accent)).toEqualTypeOf<string>();
    // Given and read: neither a wider nor a narrower context will do.
    expectTypeOf<LabelContext<string | number>>().not.toExtend<
      LabelContext<string>
    >();
    expectTypeOf<LabelContext<string>>().not.toExtend<
      LabelContext<string | number>
    >();
    htmlLikeFromElement(
      <Accent.Provider value="red">
        <dot:b>x</dot:b>
      </Accent.Provider>,
    );
    // @ts-expect-error the value of the context is a string
    <Accent.Provider value={1} />;
  });

  it('getTopLevelModels narrows with a guard', () => {
    const root = createRoot();
    expectTypeOf(root.getTopLevelModels(isNodeModel)).toEqualTypeOf<
      NodeModel[]
    >();
    expectTypeOf(root.getTopLevelModels<NodeModel>()).toEqualTypeOf<
      NodeModel[]
    >();
  });
});

describe('createComponents', () => {
  const schema = defineSchema({
    node: { tier: attr<'core' | 'edge'>(), label: attr.override<number>() },
    edge: { weight2: attr<number>() },
  });
  const C = createComponents(createModelKit({ schema }));

  it('types the props with the schema of the kit', () => {
    <C.Digraph id="G">
      <C.Node id="a" tier="core" />
      <C.Edge targets={['a', 'b']} weight2={1} />
    </C.Digraph>;
    // @ts-expect-error not a value of the schema's attribute
    <C.Node id="a" tier="other" />;
    // @ts-expect-error an attribute of nodes, not edges
    <C.Edge targets={['a', 'b']} tier="core" />;
    // @ts-expect-error without the kit, not an attribute
    <Node id="a" tier="core" />;
  });

  it('types a cluster label with the schema where it changes it', () => {
    const clusterSchema = defineSchema({
      cluster: { label: attr.override<number>() },
    });
    const K = createComponents(createModelKit({ schema: clusterSchema }));
    <K.Subgraph id="cluster_a" label={1} />;
    // @ts-expect-error the schema makes a cluster's label a number
    <K.Subgraph id="cluster_a" label="A" />;
    <Subgraph id="cluster_a" label="A" />;
  });

  it('keeps the other members of a label type with strings', () => {
    const mixedSchema = defineSchema({
      cluster: { label: attr.override<string | number>() },
    });
    const K = createComponents(createModelKit({ schema: mixedSchema }));
    <K.Subgraph id="cluster_a" label={1} />;
    <K.Subgraph id="cluster_a" label="A" />;
    <K.Subgraph id="cluster_a" label={<dot:b>A</dot:b>} />;
    // @ts-expect-error neither a string nor a number
    <K.Subgraph id="cluster_a" label={true} />;
  });

  it('types the labels with the schema where it changes them', () => {
    <C.Node id="a" label={1} />;
    // @ts-expect-error the schema makes a node's label a number
    <C.Node id="a" label="A" />;
    <C.Node id="a" label={<dot:b>A</dot:b>} />;
    <Node id="a" label="A" />;
  });

  it('gives the models of the classes of the kit to refs', () => {
    class MyNode extends NodeClass<typeof schema> {
      extra(): string {
        return this.id;
      }
    }
    class MyDigraph extends DigraphModel<typeof schema> {
      tag(): string {
        return 'g';
      }
    }
    const K = createComponents(
      createModelKit({ schema, Node: MyNode, Digraph: MyDigraph }),
    );
    <K.Node
      id="a"
      ref={(n) => {
        n?.extra();
      }}
    />;
    <K.Digraph
      ref={(g) => {
        if (g instanceof MyDigraph) g.tag();
        // The class is one of what the ref gives, not only narrowed to.
        expectTypeOf<Extract<typeof g, MyDigraph>>().toEqualTypeOf<MyDigraph>();
      }}
    />;
    const ref = { current: null } as { current: GraphBaseModel | null };
    <Digraph ref={ref} />;
  });

  it('gives the edge of the class of the kit to a ref', () => {
    class MyEdge extends EdgeClass<typeof schema> {
      extra(): number {
        return this.targets.length;
      }
    }
    const K = createComponents(createModelKit({ schema, Edge: MyEdge }));
    <K.Edge
      targets={['a', 'b']}
      ref={(e) => {
        expectTypeOf(e).toEqualTypeOf<MyEdge | null>();
      }}
    />;
  });

  it('types the root graphs and the default attributes with the schema', () => {
    const graphSchema = defineSchema({
      graph: { owner: attr<'core' | 'infra'>() },
      node: { tier: attr<'core' | 'edge'>() },
      edge: { lane: attr<number>() },
    });
    const K = createComponents(createModelKit({ schema: graphSchema }));
    <K.Digraph owner="core" node={{ tier: 'core' }} edge={{ lane: 1 }} />;
    <K.Graph owner="infra" />;
    // @ts-expect-error not a value of the schema's graph attribute
    <K.Digraph owner="other" />;
    // @ts-expect-error not a value of the schema's graph attribute
    <K.Graph owner="other" />;
    // @ts-expect-error not a value of the schema's node attribute
    <K.Digraph node={{ tier: 'other' }} />;
    // @ts-expect-error not a value of the schema's edge attribute
    <K.Digraph edge={{ lane: 'left' }} />;
    // @ts-expect-error without the kit, not an attribute of graphs
    <Digraph owner="core" />;
    // @ts-expect-error without the kit, not an attribute of nodes
    <Digraph node={{ tier: 'core' }} />;
  });

  it('types the other labels with the schema where it changes them', () => {
    const labelSchema = defineSchema({
      graph: { label: attr.override<number>() },
      node: { xlabel: attr.override<number>() },
      edge: { label: attr.override<number>() },
    });
    const K = createComponents(createModelKit({ schema: labelSchema }));
    <K.Digraph label={1} />;
    // @ts-expect-error the schema makes a root graph's label a number
    <K.Digraph label="G" />;
    <K.Node id="a" xlabel={1} />;
    // @ts-expect-error the schema makes a node's xlabel a number
    <K.Node id="a" xlabel="x" />;
    <K.Edge targets={['a', 'b']} label={1} />;
    // @ts-expect-error the schema makes an edge's label a number
    <K.Edge targets={['a', 'b']} label="x" />;
    <Digraph label="G" />;
    <Node id="a" xlabel="x" />;
    <Edge targets={['a', 'b']} label="x" />;
  });

  it('keeps the default components as they were', () => {
    expectTypeOf(createComponents(defaultModelKit).Node).toEqualTypeOf<
      typeof Node
    >();
  });

  it('takes a schema in createRoot and fromElement', () => {
    createRoot({ models: { schema } });
    fromElement(<C.Digraph />, { models: { schema } });
    // The kit itself, with its classes
    const kit = createModelKit({ schema });
    createRoot({ models: kit });
    fromElement(<C.Digraph />, { models: kit });
  });
});

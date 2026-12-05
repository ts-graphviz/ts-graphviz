// Type-checked by `pnpm check:consumer-types` against the packed packages, as
// a user installs them (scripts/check-consumer-types.ts). It imports every
// entry point and uses representative API through the declarations.
import * as adapter from '@ts-graphviz/adapter';
import * as astPackage from '@ts-graphviz/ast';
import * as astLegacy from '@ts-graphviz/ast/legacy';
import {
  htmlLike,
  isTsGraphvizError,
  type Schema,
  type SchemaEntry,
} from '@ts-graphviz/common';
import { createModelKit, Digraph, Node } from '@ts-graphviz/core';
import type * as tsg from 'ts-graphviz';
import {
  attribute as _,
  type Attribute,
  attr,
  type DSL,
  defineSchema,
  digraph,
  dsl,
  type EdgeModel,
  fromDot,
  type graph,
  isNodeModel,
  type ModelOf,
  modelOf,
  type NodeModel,
  type ReadonlyNodeModel,
  type RootGraphModel,
  type SubgraphModel,
  strict,
  toDot,
  withModelKit,
} from 'ts-graphviz';
import { toBlob } from 'ts-graphviz/adapter';
import {
  type DotASTNode,
  type NodeASTNode,
  parse,
  sanitize,
  stringify,
} from 'ts-graphviz/ast';
import * as legacy from 'ts-graphviz/legacy';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
declare function assertType<T extends true>(): void;

// factories and callbacks
const g = digraph('G', { rankdir: 'LR' }, (g) => {
  const a = g.node('a', { shape: 'box', label: htmlLike('<b>a</b>') });
  g.edge([a, 'b:p:n', { id: 'c', port: 'p' }, ['d', 'e']], { color: 'red' });
  g.subgraph('cluster_0', { label: 'c' }, (s) => {
    assertType<Equal<typeof s, DSL<SubgraphModel>>>();
    s.node('c');
  });
  // @ts-expect-error an edge needs at least two targets
  g.edge(['a']);
});
assertType<Equal<typeof g, DSL<RootGraphModel>>>();
assertType<Equal<ReturnType<typeof graph>, DSL<RootGraphModel>>>();
assertType<Equal<ModelOf<typeof g>, RootGraphModel>>();
strict.graph((g) => {
  g[_.label] = 'strict';
});

// attributes by name, the model's members with $; on a graph, written only
g.rankdir = 'TB';
// @ts-expect-error not an attribute of graphs
g.shape = 'box';
// @ts-expect-error not a value of rankdir
g.rankdir = 'XX';
g.node('a').shape = 'box';
modelOf(g).setAttribute('rankdir', 'TB');
const rankdir = modelOf(g).getAttribute('rankdir');
assertType<Equal<typeof rankdir, Attribute<'rankdir'> | undefined>>();
modelOf(g.node('a')).id satisfies string;
g.node('a').port('p');
const model: RootGraphModel = modelOf(g);
dsl(model).node('b');

// fromDot / toDot
const text: string = toDot(g);
const node = fromDot('a', { parse: { as: 'Node' } });
assertType<Equal<typeof node, NodeModel>>();
const edge = fromDot('a -> b', { parse: { as: 'Edge' } });
assertType<Equal<typeof edge, EdgeModel>>();

// custom models through the core package
class MyNode extends Node {
  extra(): string {
    return this.id;
  }
}
withModelKit({ Node: MyNode }).digraph((g) => modelOf(g.node('a')).extra());
createModelKit({ Node: MyNode });

// parse / stringify / sanitize
const dot: DotASTNode = parse(sanitize(text));
const nodeAST = parse('a [color=red]', { as: 'Node' });
assertType<Equal<typeof nodeAST, NodeASTNode>>();
// @ts-expect-error not a rule
parse('a', { as: 'Statement' });
const printed: string = stringify(dot) + astPackage.stringify(nodeAST);
// @ts-graphviz/ast/legacy: the 3.x conversion, typed as toModel
const legacyConverted = astLegacy.toModel(
  astPackage.parse('digraph { a; a }'),
  {
    models: createModelKit({}),
  },
);
assertType<
  Equal<
    typeof legacyConverted,
    ReturnType<typeof astPackage.toModel<DotASTNode>>
  >
>();

// adapter options
const blob: Blob = await toBlob(g, {
  format: 'svg',
  layout: 'neato',
  noop: 1,
});
await blob.text();
await adapter.toBlob(printed, {
  layout: 'fdp',
  grid: true,
  sanitize: false,
  signal: AbortSignal.timeout(1000),
  attributes: { node: { shape: 'box' } },
});
// @ts-expect-error neato's option on another layout
await adapter.toBlob(printed, { layout: 'dot', noop: 1 });
// @ts-expect-error not an output format
await adapter.toBlob(printed, { format: 'docx' });

// read-only model types: every model fits, the readers take them, guards
// on unknown narrow to them and keep the caller's type given a model
const describeNode = (n: ReadonlyNodeModel): string =>
  `${n.id}: ${String(n.attributes.get('label'))}`;
describeNode(new MyNode('m'));
const unknownValue: unknown = g;
if (isNodeModel(unknownValue)) {
  assertType<Equal<typeof unknownValue, ReadonlyNodeModel>>();
  toDot(unknownValue);
}
const nodes = modelOf(g).statements.filter(isNodeModel);
assertType<Equal<typeof nodes, NodeModel[]>>();
const nodeViews = modelOf(g)
  .statements.map((s) => dsl(s))
  .filter((s): s is DSL<NodeModel> => s.$$type === 'Node');
assertType<Equal<typeof nodeViews, DSL<NodeModel>[]>>();
const readNodes = [unknownValue].filter(isNodeModel);
assertType<Equal<typeof readNodes, ReadonlyNodeModel[]>>();
// @ts-expect-error not a node
toDot({ $$type: 'Node' });

// schema type parameters: a graph of a schema types its attributes with it,
// and its models fit the read-only types, also in generic code
type ConsumerSchema = {
  node: {
    'data-id': SchemaEntry<number, 'add'>;
    label: SchemaEntry<number, 'override'>;
  };
};
const schemaGraph = new Digraph<ConsumerSchema>();
const schemaNode: NodeModel<ConsumerSchema> = new Node<ConsumerSchema>('a', {
  'data-id': 1,
  label: 2,
});
schemaGraph.addNode(schemaNode);
const schemaLabel = schemaNode.attributes.get('label');
assertType<Equal<typeof schemaLabel, number | undefined>>();
// @ts-expect-error a number in this schema
new Node<ConsumerSchema>('b', { label: 'x' });
// @ts-expect-error a node of no schema
schemaGraph.addNode(modelOf(g.node('c')));
describeNode(schemaNode);
const printAny = <S extends Schema>(graph: RootGraphModel<S>) => toDot(graph);
printAny(schemaGraph);
// an entry without a type argument, also where only TypeScript 5.0 took the
// type the schema expects for it
// @ts-expect-error no type argument
defineSchema({ node: { 'data-id': attr() } });
// @ts-expect-error no type argument
defineSchema({ node: { label: attr.extend() } });
defineSchema({ node: { 'data-id': attr<number>() } });

// ts-graphviz/legacy: the same names and types, with legacyModels
// (export by export: two module namespaces are never Equal as a whole)
type SameExports<A, B> = [keyof A, keyof B] extends [keyof B, keyof A]
  ? { [K in keyof A & keyof B]: Equal<A[K], B[K]> }[keyof A & keyof B]
  : false;
assertType<SameExports<typeof legacy, typeof tsg>>();
const legacyGraph = legacy.digraph((g) => {
  g.node({ color: 'red' });
  g.node('a');
});
assertType<Equal<typeof legacyGraph, DSL<RootGraphModel>>>();
assertType<Equal<typeof legacy.toDot, typeof toDot>>();
const legacyModel = legacy.fromDot('digraph { a }');
assertType<Equal<typeof legacyModel, RootGraphModel>>();
const legacyNode = legacy.fromDot('a', {
  parse: { as: 'Node' },
  convert: { models: { Node: MyNode } },
});
assertType<Equal<typeof legacyNode, MyNode>>();
const legacyGraphs = legacy.fromDotAll('digraph { a }');
assertType<Equal<typeof legacyGraphs, RootGraphModel[]>>();
legacy.withModelKit({ Node }).strict.graph();

try {
  parse('{');
} catch (error) {
  if (isTsGraphvizError(error)) error.code satisfies string;
}

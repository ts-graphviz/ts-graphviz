import {
  AttributeAssignment,
  Digraph,
  Edge,
  LegacyDigraph,
  Node,
  Subgraph,
} from '@ts-graphviz/core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

// Model-based test of a graph's attribute methods: after any sequence of
// operations that add, remove or move statements, every read agrees with a
// reference that keeps the statements in a plain array and answers each read
// by scanning it. The reference shares no code with the graph, so whatever
// the graph keeps to answer without a scan is checked against the scan.
// A failing run prints its seed; reproduce it with FC_SEED=<seed>.

/** A graph or a subgraph: what both have, with any key and value. */
type Graph = Pick<
  Digraph,
  | 'statements'
  | 'addNode'
  | 'removeNode'
  | 'addEdge'
  | 'removeEdge'
  | 'addSubgraph'
  | 'removeSubgraph'
  | 'addAttributeList'
  | 'removeAttributeList'
  | 'removeAttributeAssignment'
  | 'removeAttributes'
> & {
  readonly size: number;
  readonly values: ReadonlyArray<readonly [string, unknown]>;
  addAttributeAssignment(key: string, value: unknown): AttributeAssignment;
  getAttribute(name: string): unknown;
  get(name: string): unknown;
  hasAttribute(name: string): boolean;
  getAttributeNames(): string[];
  setAttribute(name: string, value: unknown): void;
  setAttributes(entries: [string, unknown][]): void;
  removeAttribute(name: string): void;
};

/** A statement of the reference: an assignment (its key and value) or not. */
type Assigned = {
  assign: true;
  ref: AttributeAssignment;
  key: string;
  value: unknown;
};
type Entry = Assigned | { assign: false; ref: object; nodeId?: string };

interface Reference {
  /** Whether the attributes are the assignments, or a table apart (3.x). */
  readonly inStatements: boolean;
  /** Whether a node takes the place of the one with its id (3.x). */
  readonly replacesNodes: boolean;
  /** Whether every default attribute statement is merged into the leading lists (3.x). */
  readonly mergesDefaults: boolean;
  statements: Entry[];
  /** The attributes of a graph that keeps a table. */
  table: Map<string, unknown>;
  /** Every assignment there was, in or out of the graph now. */
  everAssigned: Assigned[];
}

const KEYS = ['label', 'bgcolor', 'rankdir'] as const;
const key = fc.constantFrom<string>(...KEYS);
const value = fc.oneof(fc.string({ maxLength: 3 }), fc.integer(), fc.boolean());
const nodeId = fc.constantFrom('a', 'b', 'c');

// --- the reference's reads and writes: scans of the array, nothing kept

function assignmentsOf(model: Reference): Assigned[] {
  return model.statements.filter((s) => s.assign);
}

function referenceGet(model: Reference, name: string): unknown {
  if (!model.inStatements) return model.table.get(name);
  let found: unknown;
  for (const s of assignmentsOf(model)) if (s.key === name) found = s.value;
  return found;
}

function referenceNames(model: Reference): string[] {
  if (!model.inStatements) return [...model.table.keys()];
  const names: string[] = [];
  for (const s of assignmentsOf(model)) {
    if (!names.includes(s.key)) names.push(s.key);
  }
  return names;
}

function referenceSet(
  model: Reference,
  name: string,
  to: unknown,
  added: () => AttributeAssignment,
): void {
  if (!model.inStatements) {
    model.table.set(name, to);
    return;
  }
  const same = assignmentsOf(model).filter((s) => s.key === name);
  const [first, ...later] = same;
  if (first !== undefined) {
    first.value = to;
    model.statements = model.statements.filter(
      (s) => !later.includes(s as never),
    );
    return;
  }
  let at = 0;
  while (model.statements[at]?.assign === true) at++;
  const entry: Assigned = { assign: true, ref: added(), key: name, value: to };
  model.statements.splice(at, 0, entry);
  model.everAssigned.push(entry);
}

function referenceRemove(model: Reference, name: string): void {
  if (!model.inStatements) {
    model.table.delete(name);
    return;
  }
  model.statements = model.statements.filter(
    (s) => !(s.assign && s.key === name),
  );
}

// --- the comparison

function expectSame(model: Reference, real: Graph): void {
  // The statements are the same objects in the same order.
  const refs = model.statements.map((s) => s.ref);
  const statements: readonly object[] = real.statements;
  expect(statements.map((s) => refs.indexOf(s))).toStrictEqual(
    refs.map((_, i) => i),
  );
  for (const s of model.statements) {
    if (s.assign) expect(s.ref.value).toBe(s.value);
  }
  const names = referenceNames(model);
  expect(real.getAttributeNames()).toStrictEqual(names);
  expect(real.size).toBe(names.length);
  expect(real.values).toStrictEqual(
    names.map((name) => [name, referenceGet(model, name)]),
  );
  for (const name of [...KEYS, 'absent']) {
    expect(real.getAttribute(name)).toBe(referenceGet(model, name));
    expect(real.hasAttribute(name)).toBe(names.includes(name));
    expect(real.get(name)).toBe(referenceGet(model, name));
  }
}

// --- the commands

type Command = fc.Command<Reference, Graph>;

/**
 * A command that changes both sides, then compares them, or not: a change
 * that is not followed by a read must leave the next read right too.
 */
function command(
  name: string,
  apply: (model: Reference, real: Graph) => void,
): fc.Arbitrary<Command> {
  return fc.boolean().map((read) => ({
    check: () => true,
    run(model, real) {
      apply(model, real);
      if (read) expectSame(model, real);
    },
    toString: () => `${name}${read ? '' : ' (no read)'}`,
  }));
}

/** The statement the reference removes with a model, if it is in the graph. */
function drop(model: Reference, ref: object): void {
  model.statements = model.statements.filter((s) => s.ref !== ref);
}

/** The assignment `real` just added through setAttribute: the one not yet known. */
function newAssignment(
  model: Reference,
  real: Graph,
): () => AttributeAssignment {
  return () => {
    const known = new Set(model.statements.map((s) => s.ref));
    const added = real.statements.filter((s) => !known.has(s));
    expect(added).toHaveLength(1);
    const [assignment] = added;
    if (!(assignment instanceof AttributeAssignment)) {
      throw new Error('setAttribute adds an assignment');
    }
    return assignment;
  };
}

function setBoth(model: Reference, real: Graph, name: string, to: unknown) {
  real.setAttribute(name, to);
  // null and undefined are ignored
  if (to !== null && to !== undefined) {
    referenceSet(model, name, to, newAssignment(model, real));
  }
}

const nullable = fc.oneof(
  { arbitrary: value, weight: 6 },
  { arbitrary: fc.constantFrom(null, undefined), weight: 1 },
);

// Each with its weight: the assignments and the attribute methods most, so
// that a key is often assigned several times, here and there among the
// other statements.
const weighted: [weight: number, fc.Arbitrary<Command>][] = [
  [
    4,
    fc.tuple(key, value).chain(([k, v]) =>
      command(`addAttributeAssignment(${k}, ${JSON.stringify(v)})`, (m, r) => {
        const ref = r.addAttributeAssignment(k, v);
        const entry: Assigned = { assign: true, ref, key: k, value: v };
        m.statements.push(entry);
        m.everAssigned.push(entry);
      }),
    ),
  ],
  [
    3,
    fc.nat().chain((i) =>
      // one in the graph, one that was removed, or one that never was in it
      command(`removeAttributeAssignment(#${i})`, (m, r) => {
        const known = m.everAssigned[i % (m.everAssigned.length + 1)];
        const ref = known?.ref ?? new AttributeAssignment('label', 'other');
        r.removeAttributeAssignment(ref);
        drop(m, ref);
      }),
    ),
  ],
  [
    4,
    fc.tuple(key, nullable).chain(([k, v]) =>
      command(`setAttribute(${k}, ${JSON.stringify(v)})`, (m, r) => {
        setBoth(m, r, k, v);
      }),
    ),
  ],
  [
    2,
    key.chain((k) =>
      command(`removeAttribute(${k})`, (m, r) => {
        r.removeAttribute(k);
        referenceRemove(m, k);
      }),
    ),
  ],
  [
    1,
    fc.array(fc.tuple(key, nullable), { maxLength: 3 }).chain((entries) =>
      command(`setAttributes(${JSON.stringify(entries)})`, (m, r) => {
        // one by one on the real graph too: the reference learns each new
        // assignment from the statement it finds added
        for (const [k, v] of entries) {
          r.setAttributes([[k, v]]);
          if (v !== null && v !== undefined) {
            referenceSet(m, k, v, newAssignment(m, r));
          }
        }
      }),
    ),
  ],
  [
    1,
    command('removeAttributes()', (m, r) => {
      r.removeAttributes();
      for (const name of referenceNames(m)) referenceRemove(m, name);
    }),
  ],
  [
    1,
    fc.tuple(fc.nat(), value).chain(([i, v]) =>
      command(`assignment #${i}.value = ${JSON.stringify(v)}`, (m, _r) => {
        const known = m.everAssigned[i % (m.everAssigned.length + 1)];
        if (known === undefined) return;
        known.ref.value = v;
        known.value = v;
      }),
    ),
  ],
  [
    2,
    nodeId.chain((id) =>
      command(`addNode(${id})`, (m, r) => {
        const node = new Node(id);
        r.addNode(node);
        const entry: Entry = { assign: false, ref: node, nodeId: id };
        const at = m.replacesNodes
          ? m.statements.findIndex((s) => !s.assign && s.nodeId === id)
          : -1;
        if (at === -1) m.statements.push(entry);
        else m.statements[at] = entry;
      }),
    ),
  ],
  [
    1,
    nodeId.chain((id) =>
      command(`removeNode(${id})`, (m, r) => {
        r.removeNode(id);
        m.statements = m.statements.filter((s) => s.assign || s.nodeId !== id);
      }),
    ),
  ],
  [
    1,
    command('addEdge', (m, r) => {
      const edge = new Edge([new Node('a'), new Node('b')]);
      r.addEdge(edge);
      m.statements.push({ assign: false, ref: edge });
    }),
  ],
  [
    1,
    command('addSubgraph', (m, r) => {
      const subgraph = new Subgraph();
      r.addSubgraph(subgraph);
      m.statements.push({ assign: false, ref: subgraph });
    }),
  ],
  [
    1,
    fc
      .constantFrom('Graph' as const, 'Node' as const, 'Edge' as const)
      .chain((kind) =>
        command(`addAttributeList(${kind})`, (m, r) => {
          const list = r.addAttributeList(kind, { color: 'red' });
          // The first statement of a graph, or any for the 3.x classes, is
          // merged into the graph's leading lists: no statement.
          if (m.mergesDefaults || m.statements.length === 0) return;
          m.statements.push({ assign: false, ref: list });
        }),
      ),
  ],
  [
    2,
    fc
      .tuple(
        fc.nat(),
        fc.constantFrom(
          'removeNode',
          'removeEdge',
          'removeSubgraph',
          'removeAttributeList',
        ),
      )
      .chain(([i, method]) =>
        // The statement #i through each remove method: the one of its kind
        // removes it, the others leave it (but removeEdge, which removes any
        // statement it is given, an assignment too).
        command(`${method}(statement #${i})`, (m, r) => {
          const entry = m.statements[i % (m.statements.length + 1)];
          if (entry === undefined) return;
          const { ref } = entry;
          // (A node or a subgraph given to removeEdge would stay one of the
          // graph's nodes or subgraphs without being a statement: not tried.)
          if (
            method === 'removeEdge' &&
            (ref instanceof Node || ref instanceof Subgraph)
          ) {
            return;
          }
          (r[method as 'removeEdge'] as (model: unknown) => void)(ref);
          const removes =
            method === 'removeEdge' ||
            (method === 'removeNode' && ref instanceof Node) ||
            (method === 'removeSubgraph' && ref instanceof Subgraph) ||
            (method === 'removeAttributeList' &&
              !entry.assign &&
              !(ref instanceof Node) &&
              !(ref instanceof Subgraph) &&
              !(ref instanceof Edge));
          if (removes) drop(m, ref);
        }),
      ),
  ],
  [
    2,
    fc.nat().chain((i) =>
      // An assignment given to addEdge is a statement like any other: one in
      // the graph stays where it is, one that was removed is its last
      // statement again. Not a use the types allow; the attributes follow the
      // statements all the same.
      command(`addEdge(assignment #${i})`, (m, r) => {
        const known = m.everAssigned[i % (m.everAssigned.length + 1)];
        if (known === undefined) return;
        r.addEdge(known.ref as never);
        if (!m.statements.includes(known)) m.statements.push(known);
      }),
    ),
  ],
];

const commands = weighted.flatMap(([weight, arbitrary]) =>
  Array.from({ length: weight }, () => arbitrary),
);

/** The default classes' attributes with the 3.x classes' one node per id. */
class ReplacingDigraph extends Digraph {
  protected override get keepsEachNodeDeclaration(): boolean {
    return false;
  }
}

const graphs: [
  string,
  () => Graph,
  Pick<Reference, 'inStatements' | 'replacesNodes' | 'mergesDefaults'>,
][] = [
  [
    'Digraph',
    () => new Digraph() as unknown as Graph,
    { inStatements: true, replacesNodes: false, mergesDefaults: false },
  ],
  [
    'Subgraph',
    () => new Subgraph() as unknown as Graph,
    { inStatements: true, replacesNodes: false, mergesDefaults: false },
  ],
  [
    'a subclass that replaces a node of the same id',
    () => new ReplacingDigraph() as unknown as Graph,
    { inStatements: true, replacesNodes: true, mergesDefaults: false },
  ],
  [
    'LegacyDigraph (a table of attributes)',
    () => new LegacyDigraph() as unknown as Graph,
    { inStatements: false, replacesNodes: true, mergesDefaults: true },
  ],
];

describe('graph attributes against a scan of the statements', () => {
  it.each(graphs)(
    '%s: every read is what a scan of the statements gives, after any operations',
    (_, create, kind) => {
      fc.assert(
        fc.property(
          fc.commands(commands, { maxCommands: 40, size: 'max' }),
          (sequence) => {
            const real = create();
            const model: Reference = {
              ...kind,
              statements: [],
              table: new Map(),
              everAssigned: [],
            };
            fc.modelRun(() => ({ model, real }), sequence);
            // whether or not the last command read
            expectSame(model, real);
          },
        ),
      );
    },
  );
});

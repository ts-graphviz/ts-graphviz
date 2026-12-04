<div align="center">

[![Main](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/main.yaml/badge.svg)](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/main.yaml)
[![CodeQL](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/codeql-analysis.yml/badge.svg)](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/codeql-analysis.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/ts-graphviz/ts-graphviz/blob/main/LICENSE)
[![All Contributors](https://img.shields.io/github/all-contributors/ts-graphviz/ts-graphviz?color=orange)](#contributors-)

[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/8396/badge)](https://www.bestpractices.dev/projects/8396)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/ts-graphviz/ts-graphviz/badge)](https://scorecard.dev/viewer/?uri=github.com/ts-graphviz/ts-graphviz)
[![Tidelift](https://tidelift.com/badges/package/npm/ts-graphviz?style=flat)](https://tidelift.com/subscription/pkg/npm-ts-graphviz?utm_source=npm-ts-graphviz&utm_medium=readme)

[![npm version](https://badge.fury.io/js/ts-graphviz.svg)](https://badge.fury.io/js/ts-graphviz)
![node version](https://img.shields.io/node/v/ts-graphviz)
[![deno version](https://img.shields.io/badge/deno-lts-black?logo=deno)](https://github.com/denoland/deno)
[![npm](https://img.shields.io/npm/dm/ts-graphviz)](https://npmtrends.com/ts-graphviz)

# @ts-graphviz/react

React Components and Renderer for ts-graphviz
🔗

[![GitHub](https://img.shields.io/badge/-GitHub-181717?logo=GitHub&style=flat)](https://github.com/ts-graphviz/ts-graphviz)
[![npm](https://img.shields.io/badge/-npm-CB3837?logo=npm&style=flat)](https://www.npmjs.com/package/ts-graphviz)
[![Reference](https://img.shields.io/badge/-API_Reference-3178C6?logo=TypeScript&style=flat&logoColor=fff)](https://ts-graphviz.github.io/api/)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/ts-graphviz/ts-graphviz)

[![Sponsor](https://img.shields.io/badge/-GitHub%20Sponsor-fff?logo=GitHub%20Sponsors&style=flat)](https://github.com/sponsors/ts-graphviz)
[![OpenCollective](https://img.shields.io/badge/-OpenCollective-7FADF2?logo=opencollective&style=flat&logoColor=white)](https://opencollective.com/ts-graphviz)

[![format: Biome](https://img.shields.io/badge/format%20with-Biome-F7B911?logo=biome&style=flat)](https://biomejs.dev/)
[![test: Vitest](https://img.shields.io/badge/tested%20with-Vitest-6E9F18?logo=vitest&style=flat)](https://vitest.dev/)
[![build: Vite](https://img.shields.io/badge/build%20with-Vite-646CFF?logo=vite&style=flat)](https://vite.dev/)

</div>

---

> It is part of the ts-graphviz library, which is split into modular packages to improve maintainability, flexibility, and ease of use.

## Installation

The module can then be installed using [npm](https://www.npmjs.com/):

[![NPM](https://nodei.co/npm/@ts-graphviz/react.png)](https://nodei.co/npm/@ts-graphviz/react/)

```bash
# yarn
$ yarn add @ts-graphviz/react ts-graphviz react@^19.3.0
# or npm
$ npm install -S @ts-graphviz/react ts-graphviz react@^19.3.0
# or pnpm
$ pnpm add @ts-graphviz/react ts-graphviz react@^19.3.0
```

> **Important**: Install React 19.3 or later (19.x) as a peerDependency. The renderer is built on react-reconciler 0.34, which targets React 19.3; earlier React versions are not supported. `react-dom` is not needed: the package renders HTML-like labels itself.

## Overview

`@ts-graphviz/react` writes a graph as a tree of React components and converts it to graph models, which `toDot` of [`ts-graphviz`](https://www.npmjs.com/package/ts-graphviz) writes in the DOT language. It creates the same models as the DOT DSL of `ts-graphviz` (`digraph()`, `g.node()`, `g.edge()`, …), which is the simpler choice when a graph needs no components. A graph written with the DSL can also be the container that components render into (see [Rendering Into an Existing Graph](#rendering-into-an-existing-graph)).

```tsx
import { Digraph, Edge, Node, Subgraph, fromElement } from "@ts-graphviz/react";
import { toDot } from "ts-graphviz";

const dot = toDot(
  await fromElement(
    <Digraph id="G" rankdir="LR">
      <Subgraph id="cluster_y" label="Group">
        <Node id="b" />
      </Subgraph>
      <Node id="a" shape="plain" label={<dot:b>A</dot:b>} />
      <Edge targets={["a", "b"]} label="to" />
    </Digraph>,
  ),
);

console.log(dot);
// digraph "G" {
//   rankdir = "LR";
//   subgraph "cluster_y" {
//     label = "Group";
//     "b";
//   }
//   "a" [
//     shape = "plain";
//     label = <<b>A</b>>;
//   ];
//   "a" -> "b" [
//     label = "to";
//   ];
// }
```

Coming from an earlier version? See the [migration guide](https://ts-graphviz.github.io/docs/ts-graphviz/migration-guides/v3-to-v4/#10-ts-graphvizreact).

## React Component

### Core Components

The package provides React components that map directly to Graphviz DOT language constructs:

#### Graph Containers
- **`<Digraph>`** - Creates a directed graph (arrows point from source to target)
- **`<Graph>`** - Creates an undirected graph (no arrow direction)
- **`<Subgraph>`** - Creates a subgraph for grouping related nodes. Graphviz draws it as a cluster when its `id` starts with `cluster` or it has the `cluster` attribute (`<Subgraph cluster>`)

#### Graph Elements
- **`<Node>`** - Creates a node/vertex with customizable attributes
- **`<Edge>`** - Creates an edge/connection between nodes with optional styling

### Component Props & Attributes

All components accept Graphviz DOT attributes as props with full TypeScript support:

```tsx
import { Digraph, Edge, Node } from "@ts-graphviz/react";

// Node with styling attributes
const server = (
  <Node
    id="server1"
    label="Web Server"
    shape="box"
    color="blue"
    style="filled"
    fillcolor="lightblue"
  />
);

// Edge with custom styling
const calls = (
  <Edge
    targets={["server1", "database1"]}
    label="API calls"
    color="red"
    style="dashed"
    weight={2}
  />
);

// Digraph with global attributes
const graph = (
  <Digraph
    rankdir="LR"
    bgcolor="white"
    node={{ shape: "ellipse", color: "gray" }}
    edge={{ color: "black", arrowhead: "vee" }}
  >
    {server}
    {calls}
  </Digraph>
);
```

### Nested Structure & Composition

Components can be freely nested to create complex graph structures:

```tsx
import type { ReactNode } from "react";
import { Digraph, Edge, Node, Subgraph } from "@ts-graphviz/react";

// Define reusable components
const ServerNode = ({ id, name, type }: { id: string; name: string; type: string }) => (
  <Node
    id={id}
    label={
      <dot:table border="1" cellborder="0" cellspacing="0">
        <dot:tr>
          <dot:td bgcolor="lightgray">
            <dot:b>{name}</dot:b>
          </dot:td>
        </dot:tr>
        <dot:tr>
          <dot:td>{type}</dot:td>
        </dot:tr>
      </dot:table>
    }
    shape="plain"
  />
);

const ServiceCluster = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
  <Subgraph id={id} label={label} style="filled" fillcolor="lightblue">
    {children}
  </Subgraph>
);

// Compose the architecture
const SystemArchitecture = () => (
  <Digraph rankdir="TB">
    <ServiceCluster id="cluster_frontend" label="Frontend Layer">
      <ServerNode id="web1" name="Web Server" type="Nginx" />
      <ServerNode id="app1" name="App Server" type="React" />
    </ServiceCluster>

    <ServiceCluster id="cluster_backend" label="Backend Layer">
      <ServerNode id="api1" name="API Gateway" type="REST" />
      <ServerNode id="auth1" name="Auth Service" type="OAuth" />
    </ServiceCluster>

    <ServiceCluster id="cluster_data" label="Data Layer">
      <ServerNode id="db1" name="Database" type="PostgreSQL" />
      <ServerNode id="cache1" name="Cache" type="Redis" />
    </ServiceCluster>

    <Edge targets={["web1", "app1"]} label="serves" />
    <Edge targets={["app1", "api1"]} label="API calls" />
    <Edge targets={["api1", "auth1"]} label="validates" />
    <Edge targets={["api1", "db1"]} label="queries" />
    <Edge targets={["api1", "cache1"]} label="caches" />
  </Digraph>
);
```

### HTML-Like Labels with JSX

Create rich, formatted labels using Graphviz's HTML-like label syntax with natural JSX:

```tsx
import { Digraph, Edge, Node } from "@ts-graphviz/react";

// Reusable table component for data records
const DataRecord = ({ title, fields }: { title: string; fields: [string, string][] }) => (
  <dot:table border="1" cellborder="0" cellspacing="0">
    <dot:tr>
      <dot:td bgcolor="lightblue" colspan="2">
        <dot:b>{title}</dot:b>
      </dot:td>
    </dot:tr>
    {fields.map(([key, value]) => (
      <dot:tr key={key}>
        <dot:td port={key}>{key}</dot:td>
        <dot:td>{value}</dot:td>
      </dot:tr>
    ))}
  </dot:table>
);

// Status indicator component
const StatusIndicator = ({ status, message }: { status: string; message: string }) => (
  <>
    <dot:b>Status:</dot:b><dot:br/>
    <dot:font color={status === 'active' ? 'green' : 'red'}>
      <dot:b>{status.toUpperCase()}</dot:b>
    </dot:font><dot:br/>
    <dot:i>{message}</dot:i>
  </>
);

// Usage in graph
const DatabaseDiagram = () => (
  <Digraph>
    <Node
      id="user-table"
      label={<DataRecord
        title="Users"
        fields={[['id', '1001'], ['name', 'John Doe'], ['email', 'john@example.com']]}
      />}
      shape="plain"
    />

    <Node
      id="server-status"
      label={<StatusIndicator status="active" message="All systems operational" />}
      shape="box"
      style="rounded,filled"
      fillcolor="lightyellow"
    />

    <Edge targets={["user-table", "server-status"]} label="monitors" />
  </Digraph>
);
```

### Available HTML-Like Elements

- `<dot:table>`, `<dot:tr>`, `<dot:td>` - Table structures
- `<dot:b>`, `<dot:i>`, `<dot:u>` - Text formatting (bold, italic, underline)
- `<dot:font>` - Font styling with color, face, point-size
- `<dot:br>` - Line breaks
- `<dot:hr>`, `<dot:vr>` - Horizontal/vertical rules
- `<dot:img>` - Images
- `<dot:s>`, `<dot:sub>`, `<dot:sup>`, `<dot:o>` - Advanced text formatting

### TypeScript Integration

Full type safety with IntelliSense support for all Graphviz attributes:

```tsx
import { Edge, Node } from '@ts-graphviz/react';
import type { NodeProps, EdgeProps, RootGraphProps } from '@ts-graphviz/react';

// Typed component props
const MyNode: React.FC<NodeProps> = (props) => (
  <Node
    shape="box"      // ✅ TypeScript knows valid shapes
    color="blue"     // ✅ String colors supported
    style="filled"   // ✅ Valid style options
    {...props}
  />
);

// Edge with typed targets
<Edge
  targets={["node1", "node2"]}  // ✅ Tuple type enforced
  arrowhead="diamond"           // ✅ Valid arrowhead styles
/>
```

#### Components Typed With a Schema

For attributes of your own, defined in a schema (`defineSchema` of `ts-graphviz`), `createComponents(kit)` gives the components typed with the kit; give the root or conversion the same schema and classes in `models`:

```tsx
import { createComponents, fromElement } from '@ts-graphviz/react';
import { attr, createModelKit, defineSchema } from 'ts-graphviz';

const schema = defineSchema({ node: { tier: attr<'core' | 'edge'>() } });
const { Digraph, Node } = createComponents(createModelKit({ schema }));

await fromElement(
  <Digraph>
    <Node id="a" tier="core" /> {/* ✅ typed by the schema */}
  </Digraph>,
  { models: { schema } },
);
```

The kit itself can be given as `models` (`{ models: kit }`); a kit with classes of your own is given so, as `{ models: { schema } }` creates the default classes.

#### JSX Type Definitions for HTML-Like Elements

TypeScript type definitions for all `dot:*` HTML-like elements are **automatically available** when you import `@ts-graphviz/react`. No additional configuration or setup is required.

The TypeScript compiler accepts the `dot:` names as they are. Babel's React preset rejects namespaced names by default: set its `throwIfNamespace` option to `false` when Babel compiles your JSX.

```tsx
import { Digraph, Node, Edge } from '@ts-graphviz/react';

// Full IntelliSense and type checking for dot:* elements works out of the box
<Node
  id="user"
  label={
    <dot:table border={1}>
      <dot:tr>
        <dot:td>Name</dot:td>
        <dot:td>John Doe</dot:td>
      </dot:tr>
    </dot:table>
  }
  shape="box"
/>
```

The `DotJSXElements` type is also exported for advanced use cases where you need to reference the type definitions directly.

#### Enhanced Type Safety

The models a root holds are typed, and can be filtered with the type guards:

```tsx
import { Digraph, Edge, Node, createRoot } from '@ts-graphviz/react';
import {
  isEdgeModel,
  isNodeModel,
  isNodeRef,
  isRootGraphModel,
  type EdgeModel,
  type NodeModel,
} from '@ts-graphviz/common';

const root = createRoot({
  // Called after React committed the tree
  onRenderComplete: inspect,
});
root.render(
  <Digraph id="myGraph" rankdir="LR">
    <Node id="A" shape="box" />
    <Node id="B" shape="circle" />
    <Edge targets={["A", "B"]} />
  </Digraph>
);

function inspect() {
  // ✅ Type-safe model access
  const models = root.getTopLevelModels();
  // models is typed as AnyDotObjectModel[]

  // ✅ Runtime type filtering with built-in type guards
  // Filter by model type with automatic type narrowing
  const nodes = root.getTopLevelModels(isNodeModel);
  nodes.forEach(node => console.log(node.id)); // TypeScript knows this is NodeModel

  const edges = root.getTopLevelModels(isEdgeModel);
  edges.forEach(edge => console.log(edge.targets)); // TypeScript knows this is EdgeModel

  const graphs = root.getTopLevelModels(isRootGraphModel);
  graphs.forEach(graph => console.log(graph.directed)); // TypeScript knows this is RootGraphModel

  // ✅ Direct type casting (trusted user assertion)
  // When you know the exact types, you can cast directly without runtime validation
  const trustedNodes = root.getTopLevelModels<NodeModel>();
  trustedNodes.forEach(node => console.log(node.id)); // TypeScript trusts your assertion

  const trustedEdges = root.getTopLevelModels<EdgeModel>();
  trustedEdges.forEach(edge => console.log(edge.targets)); // No runtime type checking

  // ✅ Advanced model type checking
  for (const model of models) {
    if (isNodeModel(model)) {
      console.log(`Node: ${model.id}`);
    } else if (isEdgeModel(model)) {
      // A target is a node (NodeRef) or a group of nodes
      const ids = model.targets.map(t =>
        isNodeRef(t) ? t.id : t.map(n => n.id).join(','),
      );
      console.log(`Edge: ${ids.join(' -> ')}`);
    } else if (isRootGraphModel(model)) {
      console.log(`Graph: ${model.id} (directed: ${model.directed})`);
    }
  }
}
```

#### Container Mode Type Safety

When using container mode, you get access to all rendered models with full type safety:

```tsx
import { digraph, isNodeRef, type EdgeModel, type NodeModel } from 'ts-graphviz';
import {
  createRoot,
  Edge,
  Node,
  Subgraph,
  isNodeModel,
  isEdgeModel,
  isSubgraphModel,
} from '@ts-graphviz/react';

const container = digraph('myContainer');
const root = createRoot({ container, onRenderComplete: inspect });

root.render(
  <>
    <Node id="node1" />
    <Node id="node2" />
    <Edge targets={['node1', 'node2']} />
    <Subgraph id="cluster1">
      <Node id="node3" />
    </Subgraph>
  </>
);

// Container mode: access all non-container models with type safety
function inspect() {
  // Runtime type filtering (safe, validates at runtime)
  const allNodes = root.getTopLevelModels(isNodeModel); // NodeModel[]
  const allEdges = root.getTopLevelModels(isEdgeModel); // EdgeModel[]
  const subgraphs = root.getTopLevelModels(isSubgraphModel); // SubgraphModel[]

  // Direct type casting (user knows the types, no runtime validation)
  const trustedNodes = root.getTopLevelModels<NodeModel>(); // All models cast as NodeModel[]
  const trustedEdges = root.getTopLevelModels<EdgeModel>(); // All models cast as EdgeModel[]

  // Type-safe operations
  allNodes.forEach(node => {
    node.setAttribute('color', 'blue'); // TypeScript knows node attributes
  });

  allEdges.forEach(edge => {
    // A target is a node (NodeRef) or a group of nodes
    const [from, to] = edge.targets.map(t =>
      isNodeRef(t) ? t.id : t.map(n => n.id).join(','),
    );
    console.log(`Edge from ${from} to ${to}`);
  });
}
```

## Core Functions

- `fromElement()` - Converts a React element to models once: it renders the element, waits until React has no work left for it, and resolves with the models. `toDot(await fromElement(element))` gives the DOT text.
- `createRoot()` - Creates a root to render into again and again, like a root of React: `render()` returns at once, and the result comes through the callbacks.
- `htmlLikeFromElement()` - Converts an element of HTML-like label structures to a label value, for node or edge labels
- `createLabelContext()` / `readLabelContext()` - Pass a value down the components of a label

Which one to use:

| | `fromElement(element, options?)` | `createRoot(options?)` |
| --- | --- | --- |
| For | a script, a server, a build step: one element, one result | a tree that stays and updates (state, effects, new props) |
| Result | a promise of one `Dot` model holding the root graphs, or of the `container` | none from `render()`; `onRenderComplete(models)` after each commit, `getTopLevelModels()` at any time |
| Errors | the promise rejects | `onUncaughtError`, `onCaughtError`, `onRecoverableError` |
| Waits for | effects, transitions, deferred values, data read with `use` | nothing: React renders shortly after `render()` returns |
| The tree afterwards | unmounted (its effects clean up); the models stay | stays mounted until `unmount()`, which takes its models out |

## Usage Examples

### Creating a Simple Graph

```tsx
import { Digraph, Node, Edge, fromElement } from "@ts-graphviz/react";
import { toDot } from "ts-graphviz";

// Define a reusable process component
const ProcessNode = ({ id, label, color = "lightblue" }: { id: string; label: string; color?: string }) => (
  <Node
    id={id}
    label={
      <dot:table border="0" cellborder="1" cellspacing="0">
        <dot:tr>
          <dot:td bgcolor={color}>
            <dot:b>{label}</dot:b>
          </dot:td>
        </dot:tr>
      </dot:table>
    }
    shape="plain"
  />
);

// Create a workflow diagram
const WorkflowDiagram = () => (
  <Digraph rankdir="LR">
    <ProcessNode id="start" label="Start" color="lightgreen" />
    <ProcessNode id="process" label="Process Data" />
    <ProcessNode id="validate" label="Validate" />
    <ProcessNode id="end" label="End" color="lightcoral" />

    <Edge targets={["start", "process"]} />
    <Edge targets={["process", "validate"]} />
    <Edge targets={["validate", "end"]} />
  </Digraph>
);

// Convert to models: one Dot model holding the root graph
const dot = await fromElement(<WorkflowDiagram />);
const [graph] = dot.graphs;

// Convert to DOT string
const dotString = toDot(dot);
```

### Using HTML-Like Labels

```tsx
import { Digraph, Node, Edge, fromElement } from "@ts-graphviz/react";
import { toDot } from "ts-graphviz";

// Reusable card component with HTML-like labels
const InfoCard = ({ id, title, items }: { id: string; title: string; items: string[] }) => (
  <Node
    id={id}
    label={
      <dot:table border="1" cellborder="0" cellspacing="0">
        <dot:tr>
          <dot:td bgcolor="navy">
            <dot:font color="white">
              <dot:b>{title}</dot:b>
            </dot:font>
          </dot:td>
        </dot:tr>
        {items.map((item, index) => (
          <dot:tr key={index}>
            <dot:td align="LEFT">• {item}</dot:td>
          </dot:tr>
        ))}
      </dot:table>
    }
    shape="plain"
  />
);

// Usage in graph
const ProjectDiagram = () => (
  <Digraph>
    <InfoCard
      id="requirements"
      title="Requirements"
      items={["User login", "Data processing", "Reporting"]}
    />
    <InfoCard
      id="implementation"
      title="Implementation"
      items={["React frontend", "Node.js API", "PostgreSQL DB"]}
    />

    <Edge targets={["requirements", "implementation"]} label="leads to" />
  </Digraph>
);

const dotString = toDot(await fromElement(<ProjectDiagram />));
```

### Using the htmlLikeFromElement Function

The `htmlLikeFromElement` function converts React elements with HTML-like labels into an HTML-like label value (`HTMLLikeValue` from `@ts-graphviz/common`) that can be assigned to any label attribute; `.value` holds the markup without the outer `<` `>`. It includes built-in security protections against deeply nested structures and circular references.

Strings and numbers are text, as in the DOM: a child or an attribute value is written with `&`, `<`, `>` (and `"` in attributes) as entities, so text from your users cannot add markup or attributes. Markup is written with `dot:` elements. Only the elements of Graphviz's HTML-like labels can be rendered (`dot:table`, `dot:tr`, `dot:td`, `dot:font`, `dot:b`, …, plus fragments and components); a port is the `port` attribute of `<dot:table>` or `<dot:td>`. Other elements and attribute names that are not names throw a `TypeError`.

```tsx
import type { ReactElement } from "react";
import { htmlLikeFromElement } from "@ts-graphviz/react";

// An element built from user input
declare const userProvidedElement: ReactElement;

// Basic usage
const htmlLabel = htmlLikeFromElement(
  <dot:table>
    <dot:tr>
      <dot:td>left</dot:td>
      <dot:td>right</dot:td>
    </dot:tr>
  </dot:table>
);

// With custom security options
const deeplyNestedLabel = htmlLikeFromElement(
  <dot:table>
    {/* ... deeply nested structure ... */}
  </dot:table>,
  { maxDepth: 2000 } // Increase limit for complex structures
);

// Stricter validation for user-generated content
const userContent = htmlLikeFromElement(
  userProvidedElement,
  { maxDepth: 100 } // Lower limit for untrusted input
);
```

#### Security Model: DOT Language vs Browser HTML

**Important**: The HTML-like labels generated by this library are **not browser HTML**. They are:
- Part of the GraphViz DOT language specification
- Processed by the GraphViz engine (not browsers)
- Converted to SVG/PNG/etc. by GraphViz tools

**XSS Risk Context**:
- This library generates DOT strings, not web content
- XSS risks occur when rendering GraphViz output (SVG/HTML) in browsers
- See `@ts-graphviz/adapter` documentation for handling user-provided DOT files safely

#### Security Options

The `htmlLikeFromElement` function provides security protections against stack overflow attacks:

- **`maxDepth`** (default: `1000`): Maximum recursion depth for nested elements
  - Prevents stack overflow from deeply nested or circular structures
  - Adjust based on your use case:
    - **Increase** for complex, trusted structures (e.g., `maxDepth: 5000`)
    - **Decrease** for user-generated content (e.g., `maxDepth: 100`)
  - When the limit is exceeded, the function throws a `RangeError` (a circular element tree throws a `TypeError`)

```tsx
import { htmlLikeFromElement, type HtmlLikeFromElementOptions } from "@ts-graphviz/react";

// Type-safe options
const options: HtmlLikeFromElementOptions = {
  maxDepth: 1500
};

const result = htmlLikeFromElement(<dot:table>...</dot:table>, options);
```

#### Components in a Label

A label may be built from your own components. `htmlLikeFromElement` (and a `label` prop, which uses it) calls them itself, at once; React does not render them. So a component of a label has no state and no effects, and a React context provider cannot be put inside a label.

To pass a value down a label without handing it through every component, use a label context:

```tsx
import {
  createLabelContext,
  htmlLikeFromElement,
  readLabelContext,
} from "@ts-graphviz/react";

const Accent = createLabelContext("black"); // the default value

const Cell = ({ children }: { children: string }) => (
  <dot:td>
    <dot:font color={readLabelContext(Accent)}>{children}</dot:font>
  </dot:td>
);

const label = htmlLikeFromElement(
  <Accent.Provider value="red">
    <dot:table>
      <dot:tr>
        <Cell>left</Cell>
        <Cell>right</Cell>
      </dot:tr>
    </dot:table>
  </Accent.Provider>
);
```

- `readLabelContext` gives the value of the nearest `Provider` above the component, or the default value. It throws when no label is being converted, so it cannot be used in a component React renders.
- A `Provider` works in a label only: React throws when it renders one.

React hooks in a component of a label are hooks of the React component that is rendering while the label is converted: for `<Node label={<MyLabel />} />`, that is `Node`. Reading a React context there (`use(SomeContext)`) gives the value at the place of the `<Node>`. Hooks with state (`useState`, `useId`, …) follow the rules of hooks for that outer component, so a label that calls them must call the same ones on every render; prefer props and label contexts. Called outside a React render, `htmlLikeFromElement` has no component, and hooks throw.

### Rendering Into an Existing Graph

Both functions take a `container`: the models of the element are added to that graph, and the element may have nodes, edges and subgraphs at its top level.

```tsx
import { Node, Edge, createRoot, fromElement } from "@ts-graphviz/react";
import { digraph, toDot } from 'ts-graphviz';

// One-time: resolves with the container
const G = digraph('MyGraph');
await fromElement(
  <>
    <Node id="A" />
    <Node id="B" />
    <Edge targets={["A", "B"]} />
  </>,
  { container: G },
);
console.log(toDot(G));

// A root: the models stay in the container while the tree is mounted
const container = digraph('Live');
const root = createRoot({
  container,
  onRenderComplete: () => console.log(toDot(container)),
});
root.render(<Node id="A" />);
root.render(
  <>
    <Node id="A" />
    <Node id="B" />
  </>
);
// Later: the nodes are taken out of the container again
root.unmount();
```

The models of an element are added in element order, after what the container already has. When a root renders again, what it rendered up to the first change stays in its place; from there on, its models are taken out and added again in element order, after everything else in the container. So where a container holds statements of its own or of other roots, a root that adds an element at the end keeps the place of the earlier ones, while one that adds an element before others moves those after the rest of the container (for a node declared more than once, the last declaration wins in DOT).

Render into graphs of v4's classes. A graph of the deprecated `legacyModels` holds one node per id, so a rendered node takes the place of the container's node with its id, and that node does not come back when the rendered one goes.

Without a container, the top level of the element is root graphs only (`<Digraph>`, `<Graph>`); several of them give one `Dot` model with several graphs.

## Advanced Features

### Error Handling

`fromElement()` rejects: with the error no error boundary caught, with the error a model class threw, with `signal.reason`, or when the renderer failed while it rendered another tree (see `retries`). Whenever it rejects, what it added is taken out of the container again.

A root reports through its callbacks, as a root of React does, and `render()` itself does not throw for them:

```tsx
import { createRoot, fromElement } from "@ts-graphviz/react";

// Graph components of your application
declare function MyGraph(): React.ReactElement;
declare function ComplexGraph(): React.ReactElement;
// Your error tracking service
declare const errorTracker: {
  captureException(error: unknown, context: object): void;
};

// A thrown value need not be an Error, so the callbacks receive `unknown`.
const root = createRoot({
  onUncaughtError: (error, errorInfo) => {
    // No error boundary caught it: React emptied the tree, and the root
    // has no models until the next render
    errorTracker.captureException(error, { extra: errorInfo });
  },
  onCaughtError: (error, errorInfo) => {
    // An error boundary in the tree caught it and rendered its fallback
    errorTracker.captureException(error, { extra: errorInfo, caught: true });
  },
  onRenderComplete: (models) => {
    // Not called for a render that ended in an uncaught error
    console.log(`${models.length} top-level models`);
  },
});

root.render(<MyGraph />);

// fromElement rejects
try {
  const dot = await fromElement(<ComplexGraph />);
} catch (error) {
  errorTracker.captureException(error, {});
}
```

- An error one of the callbacks throws is thrown again outside the render, as an uncaught exception (in `fromElement`, it rejects the promise instead). Catch inside a callback what must not end a Node.js process.
- `onUncaughtError` is also called when a model class throws while the models are updated, and when the renderer itself fails: an error thrown out of React's work, not by a component. All the trees share the renderer, so every root is told (the others with an error whose `cause` is the original one) and keeps the models it has; the tree and its state are lost, its effects are not cleaned up, and the next `render()` starts a new tree. A `fromElement()` that was waiting meanwhile rejects with an error whose `cause` is the original one; pass `retries` to start it again instead, up to that many times.
- `unmount()` reports what a cleanup of an effect throws to `onUncaughtError` too.
- `render()` throws only when the root was unmounted.

### What `fromElement` Waits For

`fromElement()` renders at once, with the updates effects schedule, and waits for the work React does later: transitions, deferred values and data read with `use`. Data under a `Suspense` boundary is waited for however long it takes: the result has the content, never the fallback. What an effect starts by itself (a timer, a fetch that sets state later) is not waited for: the result is what the tree shows once its effects have run. Read such data with `use` instead:

```tsx
import { Suspense, use } from "react";
import { Digraph, Node, fromElement } from "@ts-graphviz/react";

declare function loadName(): Promise<string>;

function Loaded({ name }: { name: Promise<string> }) {
  return <Node id={use(name)} />;
}

const dot = await fromElement(
  <Digraph>
    <Suspense fallback={<Node id="loading" />}>
      <Loaded name={loadName()} />
    </Suspense>
  </Digraph>
); // has the loaded node, not "loading"
```

Pass a `signal` to stop waiting; it rejects with `signal.reason`. Without one there is no limit, so bound trees you do not control:

```tsx
import { fromElement } from "@ts-graphviz/react";

declare function UntrustedGraph(): React.ReactElement;

const dot = await fromElement(<UntrustedGraph />, {
  signal: AbortSignal.timeout(5000), // rejects with a TimeoutError after 5 s
});
```

### Testing With `act`

A root works with `act()` of React, like the roots of React DOM: inside it, the render and its effects are flushed before `act()` returns, and an uncaught error is thrown by `act()`.

```tsx
import { act } from "react";
import { Digraph, Node, createRoot } from "@ts-graphviz/react";

// Tell React the code runs in a test (your test setup may already do it)
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const root = createRoot();
await act(async () => {
  root.render(
    <Digraph>
      <Node id="A" />
    </Digraph>
  );
});
const [graph] = root.getTopLevelModels();
```

### Next to React DOM

The renderer is a secondary renderer of React, so it can be used in a process or a page that also renders with React DOM. Context does not cross from one renderer to the other: a graph rendered from inside a React DOM component does not see the providers above that component. Pass what it needs as props, or wrap the element in the providers again.

### Accessing the Models

A component gets the model of an element through `ref`, and the graph it is rendered in through `useCurrentGraph()`:

```tsx
import { Digraph, Node, Subgraph, fromElement, useCurrentGraph } from "@ts-graphviz/react";
import { toDot } from "ts-graphviz";

// A component that reads the graph (or subgraph) it is rendered in
const Marker = () => {
  const graph = useCurrentGraph();
  return <Node id={`in_${graph.id}`} />;
};

const dot = toDot(
  await fromElement(
    <Digraph id="G">
      <Subgraph id="s">
        <Marker />
      </Subgraph>
      <Marker />
    </Digraph>,
  ),
);

console.log(dot);
// digraph "G" {
//   subgraph "s" {
//     "in_s";
//   }
//   "in_G";
// }
```

`useCurrentGraph()` throws when no graph encloses the component: outside `<Digraph>`, `<Graph>` and `<Subgraph>`, unless the root has a `container`, which is then the current graph. There are no hooks that create models: render `<Digraph>`, `<Subgraph>`, `<Node>` and `<Edge>` instead (see the [migration guide](https://ts-graphviz.github.io/docs/ts-graphviz/migration-guides/v3-to-v4/#10-ts-graphvizreact)).

### Ref as Prop Support

A `ref` gives the model of a component while the tree is mounted, as a ref of React DOM gives the DOM node:

```tsx
import { createRef } from "react";
import { Digraph, Node, Edge, createRoot } from "@ts-graphviz/react";
import { toDot } from "ts-graphviz";
import type { NodeModel, EdgeModel } from "ts-graphviz";

const nodeRef = createRef<NodeModel>();
const edgeRef = createRef<EdgeModel>();

const root = createRoot({
  onRenderComplete: ([graph]) => {
    // The tree is mounted: the refs hold the models
    nodeRef.current?.setAttribute("color", "red");
    edgeRef.current?.setAttribute("style", "dashed");
    console.log(toDot(graph));
  },
});

root.render(
  <Digraph id="mygraph">
    <Node id="A" ref={nodeRef} label="Node A" />
    <Node id="B" label="Node B" />
    <Edge targets={["A", "B"]} ref={edgeRef} label="A to B" />
  </Digraph>
);
```

`fromElement()` unmounts the tree before it resolves, and React then sets the refs back to `null`. Read the models from its result instead:

```tsx
import { Digraph, Node, Edge, fromElement } from "@ts-graphviz/react";

const dot = await fromElement(
  <Digraph id="mygraph">
    <Node id="A" label="Node A" />
    <Node id="B" label="Node B" />
    <Edge targets={["A", "B"]} label="A to B" />
  </Digraph>
);
const [graph] = dot.graphs;
graph.getNodes("A")[0]?.setAttribute("color", "red");
console.log(graph.getNodes().length, graph.getEdges().length);
```

## Changelog 📜

See [CHANGELOG.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/packages/react/CHANGELOG.md) for more details.

## Contributors 👥

Thanks goes to these wonderful people ([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="http://blog.kamiazya.tech/"><img src="https://avatars0.githubusercontent.com/u/35218186?v=4?s=100" width="100px;" alt="Yuki Yamazaki"/><br /><sub><b>Yuki Yamazaki</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=kamiazya" title="Code">💻</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=kamiazya" title="Tests">⚠️</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=kamiazya" title="Documentation">📖</a> <a href="#ideas-kamiazya" title="Ideas, Planning, & Feedback">🤔</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://laysent.com"><img src="https://avatars2.githubusercontent.com/u/1191606?v=4?s=100" width="100px;" alt="LaySent"/><br /><sub><b>LaySent</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Alaysent" title="Bug reports">🐛</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=laysent" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/elasticdotventures"><img src="https://avatars0.githubusercontent.com/u/35611074?v=4?s=100" width="100px;" alt="elasticdotventures"/><br /><sub><b>elasticdotventures</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=elasticdotventures" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/ChristianMurphy"><img src="https://avatars.githubusercontent.com/u/3107513?v=4?s=100" width="100px;" alt="Christian Murphy"/><br /><sub><b>Christian Murphy</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=ChristianMurphy" title="Code">💻</a> <a href="#ideas-ChristianMurphy" title="Ideas, Planning, & Feedback">🤔</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=ChristianMurphy" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/ArtemAdamenko"><img src="https://avatars.githubusercontent.com/u/2178516?v=4?s=100" width="100px;" alt="Artem"/><br /><sub><b>Artem</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3AArtemAdamenko" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/fredericohpandolfo"><img src="https://avatars.githubusercontent.com/u/24229136?v=4?s=100" width="100px;" alt="fredericohpandolfo"/><br /><sub><b>fredericohpandolfo</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Afredericohpandolfo" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/diegoquinteiro"><img src="https://avatars.githubusercontent.com/u/1878108?v=4?s=100" width="100px;" alt="diegoquinteiro"/><br /><sub><b>diegoquinteiro</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Adiegoquinteiro" title="Bug reports">🐛</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/robross0606"><img src="https://avatars.githubusercontent.com/u/2965467?v=4?s=100" width="100px;" alt="robross0606"/><br /><sub><b>robross0606</b></sub></a><br /><a href="#ideas-robross0606" title="Ideas, Planning, & Feedback">🤔</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://blake-regalia.net"><img src="https://avatars.githubusercontent.com/u/1456400?v=4?s=100" width="100px;" alt="Blake Regalia"/><br /><sub><b>Blake Regalia</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Ablake-regalia" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/bigbug"><img src="https://avatars.githubusercontent.com/u/27259?v=4?s=100" width="100px;" alt="bigbug"/><br /><sub><b>bigbug</b></sub></a><br /><a href="#question-bigbug" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/murawakimitsuhiro"><img src="https://avatars.githubusercontent.com/u/13833242?v=4?s=100" width="100px;" alt="mrwk"/><br /><sub><b>mrwk</b></sub></a><br /><a href="#question-murawakimitsuhiro" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/svdvonde"><img src="https://avatars.githubusercontent.com/u/2751783?v=4?s=100" width="100px;" alt="svdvonde"/><br /><sub><b>svdvonde</b></sub></a><br /><a href="#question-svdvonde" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/seethroughdev"><img src="https://avatars.githubusercontent.com/u/203779?v=4?s=100" width="100px;" alt="Adam"/><br /><sub><b>Adam</b></sub></a><br /><a href="#question-seethroughdev" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/trevor-scheer"><img src="https://avatars.githubusercontent.com/u/29644393?v=4?s=100" width="100px;" alt="Trevor Scheer"/><br /><sub><b>Trevor Scheer</b></sub></a><br /><a href="#a11y-trevor-scheer" title="Accessibility">️️️️♿️</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://pre.ms"><img src="https://avatars.githubusercontent.com/u/238277?v=4?s=100" width="100px;" alt="Prem Pillai"/><br /><sub><b>Prem Pillai</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Acloud-on-prem" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/nagasawaryoya"><img src="https://avatars.githubusercontent.com/u/53528726?v=4?s=100" width="100px;" alt="nagasawaryoya"/><br /><sub><b>nagasawaryoya</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=nagasawaryoya" title="Code">💻</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=nagasawaryoya" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/tokidrill"><img src="https://avatars.githubusercontent.com/u/42460318?v=4?s=100" width="100px;" alt="YukiSasaki"/><br /><sub><b>YukiSasaki</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=tokidrill" title="Code">💻</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=tokidrill" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Madd0g"><img src="https://avatars.githubusercontent.com/u/1171003?v=4?s=100" width="100px;" alt="Madd0g"/><br /><sub><b>Madd0g</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3AMadd0g" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/j4k0xb"><img src="https://avatars.githubusercontent.com/u/55899582?v=4?s=100" width="100px;" alt="j4k0xb"/><br /><sub><b>j4k0xb</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Aj4k0xb" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/haved"><img src="https://avatars.githubusercontent.com/u/3748845?v=4?s=100" width="100px;" alt="HKrogstie"/><br /><sub><b>HKrogstie</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Ahaved" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/septatrix"><img src="https://avatars.githubusercontent.com/u/24257556?v=4?s=100" width="100px;" alt="Nils K"/><br /><sub><b>Nils K</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Aseptatrix" title="Bug reports">🐛</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/hao2013"><img src="https://avatars.githubusercontent.com/u/67059492?v=4?s=100" width="100px;" alt="hao2013"/><br /><sub><b>hao2013</b></sub></a><br /><a href="#maintenance-hao2013" title="Maintenance">🚧</a> <a href="https://github.com/ts-graphviz/ts-graphviz/pulls?q=is%3Apr+reviewed-by%3Ahao2013" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://www.walterra.dev"><img src="https://avatars.githubusercontent.com/u/230104?v=4?s=100" width="100px;" alt="Walter Rafelsberger"/><br /><sub><b>Walter Rafelsberger</b></sub></a><br /><a href="#question-walterra" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/grsjst"><img src="https://avatars.githubusercontent.com/u/4739018?v=4?s=100" width="100px;" alt="grsjst"/><br /><sub><b>grsjst</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Agrsjst" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/stephenirven"><img src="https://avatars.githubusercontent.com/u/4293560?v=4?s=100" width="100px;" alt="Steve"/><br /><sub><b>Steve</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Astephenirven" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/btomaj"><img src="https://avatars.githubusercontent.com/u/2638986?v=4?s=100" width="100px;" alt="poetry by"/><br /><sub><b>poetry by</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Abtomaj" title="Bug reports">🐛</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

This project follows the [all-contributors](https://github.com/all-contributors/all-contributors)
specification. Contributions of any kind welcome!

## License ⚖️

This software is released under the MIT License, see [LICENSE](https://github.com/ts-graphviz/ts-graphviz/blob/main/LICENSE).

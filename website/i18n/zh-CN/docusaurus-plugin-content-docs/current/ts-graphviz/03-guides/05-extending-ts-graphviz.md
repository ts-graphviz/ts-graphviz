---
description: 如何扩展 ts-graphviz 以满足高级用例。
---
# 扩展 ts-graphviz

`ts-graphviz` 设计为可扩展的，允许中级用户根据特定需求自定义和增强库的功能。本节介绍如何扩展类型系统和创建自定义实现。关于模型本身，请参阅[DOT Object Model（DOM）](./02-model-api.md)。

## 创建自定义类

您可以通过继承现有类来添加自己的实现。这允许您为图形元素定义自定义行为或默认属性。

```typescript
import { Digraph, Node, Edge, EdgeTargetTuple, attribute as _, toDot } from 'ts-graphviz';

class MyCustomDigraph extends Digraph {
  constructor() {
    super('G', {
      [_.label]: 'This is Custom Digraph',
    });
  }
}

class MyCustomNode extends Node {
  constructor(id: string) {
    super(`node_${id}`, {
      [_.label]: `This is Custom Node ${id}`,
    });
  }
}

class MyCustomEdge extends Edge {
  constructor(targets: EdgeTargetTuple) {
    super(targets, {
      [_.label]: 'This is Custom Edge',
    });
  }
}

const digraph = new MyCustomDigraph();
const node1 = new MyCustomNode('A');
const node2 = new MyCustomNode('B');
const edge = new MyCustomEdge([node1, node2]);
digraph.addNode(node1);
digraph.addNode(node2);
digraph.addEdge(edge);

const dot = toDot(digraph);
console.log(dot);
/* Output:
digraph "G" {
  label = "This is Custom Digraph";
  "node_A" [
    label = "This is Custom Node A";
  ];
  "node_B" [
    label = "This is Custom Node B";
  ];
  "node_A" -> "node_B" [
    label = "This is Custom Edge";
  ];
}
*/
```

### 自定义类的套件 (`createModelKit`)

模型套件用您提供的类创建模型。`createModelKit` 接受自定义类，其余的使用默认类。

```typescript
import {
  createModelKit,
  Node,
  Edge,
  type EdgeAttributesObject,
  type EdgeTargetTuple,
  type NodeAttributesObject,
  attribute as _,
  toDot,
} from 'ts-graphviz';

class MyCustomNode extends Node {
  constructor(id: string, attributes?: NodeAttributesObject) {
    super(`node_${id}`, {
      [_.label]: `This is Custom Node ${id}`,
      ...attributes,
    });
  }
}

class MyCustomEdge extends Edge {
  constructor(targets: EdgeTargetTuple, attributes?: EdgeAttributesObject) {
    super(targets, {
      [_.label]: 'This is Custom Edge',
      ...attributes,
    });
  }
}

const kit = createModelKit({
  Node: MyCustomNode,
  Edge: MyCustomEdge,
});

const g = kit.createDigraph();
const a = kit.createNode('A'); // Instance of MyCustomNode
const b = kit.createNode('B'); // Instance of MyCustomNode
g.addNode(a);
g.addNode(b);
g.addEdge(kit.createEdge([a, b])); // Instance of MyCustomEdge

const dot = toDot(g);
console.log(dot);
/* Output:
digraph {
  "node_A" [
    label = "This is Custom Node A";
  ];
  "node_B" [
    label = "This is Custom Node B";
  ];
  "node_A" -> "node_B" [
    label = "This is Custom Edge";
  ];
}
*/
```

### 带类型的自定义类

模型套件的类还决定套件和 DOT DSL 所创建内容的类型，在嵌套的子图中也是如此：

```typescript
import { modelOf, Node, withModelKit } from 'ts-graphviz';

class MyNode extends Node {
  get shout(): string {
    return this.id.toUpperCase();
  }
}

const { digraph } = withModelKit({ Node: MyNode });

digraph((g) => {
  modelOf(g.node('a')).shout; // 'A' (the model is typed MyNode)
  g.subgraph('s', (s) => {
    modelOf(s.node('b')).shout; // 'B' (MyNode in subgraphs too)
  });
});
```

`createModelKit`、`withModelKit`、`createModelFactories`，以及带 `convert.models` 的 `fromDot` / `fromDotAll`，都会根据给出的类推断类型；未指定的类保持基础类型，子图使用相同的类。图所保存的内容（`getNodes`、`getEdges` 等）具有模型接口（`NodeModel` 等）的类型：要使用您的类的成员，请用 `instanceof` 检查。

### 模式的自定义类

使用模式时（参见[添加自定义属性](#添加自定义属性)），套件的类就是该模式的模型的类：类以模式作为类型参数继承核心类，而属于另一个模式或不属于任何模式的类是类型错误。

```typescript
import { attr, defineSchema, modelOf, Node, withModelKit } from 'ts-graphviz';

const schema = defineSchema({ node: { tier: attr<'core' | 'edge'>() } });

class TieredNode extends Node<typeof schema> {
  isCore(): boolean {
    return this.getAttribute('tier') === 'core';
  }
}

const { digraph } = withModelKit({ schema, Node: TieredNode });
digraph((g) => {
  const a = g.node('a', { tier: 'core' });
  modelOf(a).isCore(); // true
});
```

不继承核心类而是自己实现模型接口的类，要声明它所属的模式：`declare readonly '~schema'?: typeof schema;`（仅用于类型的成员，运行时从不设置），或者在构建不接受 `declare` 字段的情况下，声明一个与类同名、继承 `HasSchema<typeof schema>` 的接口。没有它，其模型的 DSL 会按没有模式的情况确定类型。

### 保持在原位的默认属性语句

在 DOT 中，默认属性语句只对其后的内容生效：

```dot
digraph {
  node [color=red];
  a;                  // red
  node [color=blue];
  b;                  // blue
}
```

模型类把每条默认属性语句保留在它书写的位置，因此用 `fromDot` 读取的图或手工构建的图，都会按 DOT 的含义渲染。`addAttributeList(kind, attributes)` 添加一条默认属性语句并返回其列表，保留它即可在之后修改这些默认值（DSL 的 `g.node({ ... })` 返回它的 DSL）：

```typescript
import { Digraph, fromDot, Node, toDot } from 'ts-graphviz';

const source = `digraph {
  node [color=red];
  a;
  node [color=blue];
  b;
}`;

const g = fromDot(source); // a red, b blue

const h = new Digraph();
h.addNode(new Node('a'));
const defaults = h.addAttributeList('Node', { color: 'blue' }); // applies to what follows
h.addNode(new Node('b'));
defaults.setAttribute('color', 'green');
console.log(toDot(h));
```

3.x 的类为每个图保存一组默认值（`attributes.node`、`attributes.edge`、`attributes.graph`），并写在最前面，因此最后的值对每个节点都生效。它们作为 `legacyModels`（`LegacyGraph`、`LegacyDigraph`、`LegacySubgraph`）保留下来，已弃用，直到 v5；`ts-graphviz/legacy` 是使用它们的相同 API：`fromDot(source, { convert: { models: legacyModels } })`、用于手工构建的 `createModelKit(legacyModels)`，或 `import { digraph } from 'ts-graphviz/legacy'`。`attributes` 也已弃用：请改写默认属性语句。

## 扩展类型系统

使用 `ts-graphviz`，您可以扩展库的类型系统，以定制图形可视化解决方案。当您需要指定自定义图形布局、输出格式，或添加默认不支持的自定义属性时，这非常有用。

### 自定义类型

自定义的属性和值类型，以及 Graphviz 插件添加的布局引擎和输出格式，都列在模式（`defineSchema`）中：属性为一个套件的模型提供类型，格式和布局为传入该模式的适配器调用提供类型。整个程序的类型不会改变：类型不会通过声明合并（`declare module '@ts-graphviz/common'`）被扩展。

### 用例

#### 指定自定义图形布局和输出格式

Graphviz 插件添加的布局引擎和输出格式，连同名称（`values.extend('mp4')`）列在模式的 `types.layout` 和 `types.format` 中，并将该模式传给适配器的 `schema` 选项。模式与 `dotCommand` 一样是受信任的配置：在代码中定义，切勿从最终用户的输入构造。`isFormat` / `isLayout` 只对文档中列出的名称返回 true：用它们检查来自请求的 `format` 或 `layout`，使请求无法选择插件的格式或布局。

```typescript
import { toBlob } from '@ts-graphviz/adapter';
import { defineSchema, values } from '@ts-graphviz/common';

// Name the layout engines and output formats your Graphviz plugins add in a
// schema: given as `schema`, they are accepted at run time and widen the
// types of `layout` and `format` for that call only. Nothing is changed
// globally, and `isFormat` / `isLayout` still answer for the documented
// names only.
const schema = defineSchema({
  types: {
    layout: values.extend('my-custom-algorithm'),
    format: values.extend('mp4'),
  },
});
const video = await toBlob('digraph { a -> b }', {
  schema,
  layout: 'my-custom-algorithm',
  format: 'mp4',
  // sanitize refuses formats it has not checked
  sanitize: false,
});
```

#### 添加自定义属性

模式列出套件的模型在内置之外（或代替内置）接受的属性和值类型：

```typescript
import { attr, defineSchema, toDot, values, withModelKit } from 'ts-graphviz';

// The attributes and value types your graphs take beyond the built-in ones.
const schema = defineSchema({
  graph: { hoge: attr<string>() }, // a new attribute
  node: {
    'data-id': attr<number>(),
    label: attr.override<number>(), // a number instead of the built-in type
  },
  types: { style: values.extend('sketchy') }, // every style attribute
});

const { digraph } = withModelKit({ schema });
console.log(
  toDot(
    digraph((g) => {
      g.hoge = 'fuga';
      g.node('a', { 'data-id': 1, label: 2, style: 'sketchy' });
    }),
  ),
);
```

- `attr<T>()` 添加属性；`attr.extend<T>()`（内置类型或 `T`）和 `attr.override<T>()`（用 `T` 代替）修改内置属性。每个条目都给出其类型，并且总是明确说明适用哪一种：对内置属性使用 `attr<T>()` 是类型错误。
- `types` 通过 `values.extend<T>()` 或 `values.override<T>()` 修改值类型（`color`、`style`、`shape`、`arrowType` 等），从而修改使用该类型的所有属性。以参数给出的名称（`values.extend('sketchy')`）在运行时也存在，会传给 `sanitize` 和适配器；类型参数（`values.extend<'sketchy'>()`）只提供类型。添加的名称必须是渲染目标输出能理解的。Graphviz 会把不认识的样式作为过程调用写入 PostScript 输出，它可以由 `dot -l` 加载的 PostScript 库定义；SVG 输出会发出警告并忽略它。
- 种类为 `graph`、`subgraph`、`cluster`、`node` 和 `edge`。
- 只有该套件的模型使用模式进行类型检查：`withModelKit({ schema })`、`createModelKit({ schema, Node: MyNode })`（配合 `class MyNode extends Node<typeof schema> {}`）以及 `fromDot(dot, { convert: { models: { schema } } })`。其他图（例如某个库的图）不受影响。

### 扩展与安全

模式为您的扩展提供类型；它在运行时给出的名称（`values.extend('sketchy')`）也会到达适配器和 `sanitize`。扩展由应用程序负责，当 DOT 来自不受信任的一方时，有两点需要注意（参见[安全模型](../11-advanced-topics/06-security-model.md)的 SM-5 和 SM-7）：

- 适配器默认运行的 `sanitize` 接受模式（适配器会传入它的 `schema` 选项）。使用 `policy: 'strict'` 时，模式的属性在模式赋予它们的那种对象上被接受，在其他地方被拒绝，而读取文件的属性无论模式怎么说都会被拒绝；模式给出的样式名称是已知样式。`sanitize` 尚未检查过的输出格式（包括插件的格式）在它开启时会被拒绝；只有当 DOT 是您自己的时才传入 `sanitize: false`。
- 自定义属性会像其他属性一样传给 Graphviz。在其中渲染不受信任的值之前，请确认读取该属性的 Graphviz 插件不会读取文件，也不会未经转义地写出它的值。

---

## 内部包概览

对于有兴趣扩展或自定义 `ts-graphviz` 的用户，了解内部包可能会有帮助。以下是内部包的概述，以及它们如何在高级场景中使用。

### `@ts-graphviz/adapter`

**目的**：提供执行 Graphviz 命令和将 DOT 语言字符串转换为各种输出格式的接口。

**用法**：

- 使用 `toBlob` 将 DOT 字符串渲染为 `Blob`。
- 在需要将图表渲染为图像或其他格式的环境中使用。

:::note
您可以使用 `@ts-graphviz/adapter` 或 `ts-graphviz/adapter` 导入。后者为向后兼容而维护。
:::

### `@ts-graphviz/ast`

**目的**：允许在抽象语法树（AST）级别操作 DOT 语言。

**用法**：

- 将 DOT 字符串解析为 AST 节点。
- 程序化地操作和转换 AST。
- 对现有 DOT 代码进行高级分析或转换。

:::note
您可以使用 `@ts-graphviz/ast` 或 `ts-graphviz/ast` 导入。后者为向后兼容而维护。
:::

### `@ts-graphviz/common`

**目的**：集中管理 Graphviz 领域知识，提供类型定义、常量和实用程序。它旨在处理扩展类型等用例。

**用法**：

- 扩展或自定义类型和属性。
- 在使用自定义属性时确保类型安全。
- 聚合 Graphviz 的领域知识，以在各个包中保持一致的使用。

### `@ts-graphviz/core`

**目的**：包含向用户提供的模型和函数的核心实现。

**用法**：

- 使用面向对象的 API 对图形元素进行细粒度控制。
- 扩展类以实现自定义行为或属性。


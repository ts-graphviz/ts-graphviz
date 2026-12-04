---
description: 使用 @ts-graphviz/react 通过 React 和 JSX 进行声明式图表创建。
---
# 使用 `@ts-graphviz/react`

`@ts-graphviz/react` 是一个用于图的 React 渲染器。您用 `<Digraph>`、`<Graph>`、`<Subgraph>`、`<Node>` 和 `<Edge>` 组件以 JSX 书写图。渲染器根据元素构建[模型](./02-model-api.md)，`ts-graphviz` 的 `toDot` 给出 DOT。

它渲染到模型和 DOT，而不是 DOM。要在页面上显示图，请把 DOT 渲染为图像（参见[渲染为图像](#rendering-to-an-image)）。

## 安装

```bash npm2yarn
npm install @ts-graphviz/react ts-graphviz react
```

需要 React 19.3 或更高版本。不需要 `react-dom`。

## 第一个图

Graphviz 的属性就是 props。边通过 `targets` 接受它的节点。`fromElement` 返回模型的 Promise，`toDot` 用 DOT 语言把它们写出来。

```tsx
import { Digraph, Edge, Node, fromElement } from '@ts-graphviz/react';
import { toDot } from 'ts-graphviz';

const Example = () => (
  <Digraph id="G" rankdir="LR">
    <Node id="a" label="Start" shape="box" />
    <Node id="b" />
    <Edge targets={['a', 'b']} label="next" />
  </Digraph>
);

const dot = toDot(await fromElement(<Example />));
console.log(dot);
// digraph "G" {
//   rankdir = "LR";
//   "a" [
//     label = "Start";
//     shape = "box";
//   ];
//   "b";
//   "a" -> "b" [
//     label = "next";
//   ];
// }
```

传给 `fromElement` 的元素的顶层是 `<Digraph>` 或 `<Graph>`，结果是保存它们的 `Dot` 模型。`<Subgraph>`、`<Node>` 和 `<Edge>` 放在图的内部。

图由组件构成，因此您可以编写自己的组件并重用它们：

```tsx
import { Digraph, Edge, Node, Subgraph, fromElement } from '@ts-graphviz/react';
import { toDot } from 'ts-graphviz';

const Service = ({ id, name }: { id: string; name: string }) => (
  <Node id={id} label={name} shape="box" />
);

const dot = toDot(
  await fromElement(
    <Digraph>
      <Subgraph id="cluster_backend" label="Backend">
        <Service id="api" name="API" />
        <Service id="db" name="Database" />
      </Subgraph>
      <Edge targets={['api', 'db']} />
    </Digraph>,
  ),
);
console.log(dot);
// digraph {
//   subgraph "cluster_backend" {
//     label = "Backend";
//     "api" [
//       label = "API";
//       shape = "box";
//     ];
//     "db" [
//       label = "Database";
//       shape = "box";
//     ];
//   }
//   "api" -> "db";
// }
```

## 类似 HTML 的标签

`label` 接受字符串或元素。元素会用 `dot:` 元素写成类似 HTML 的标签：`<dot:table>`、`<dot:tr>`、`<dot:td>`、`<dot:font>`、`<dot:b>`、`<dot:i>`、`<dot:u>`、`<dot:br>` 以及 Graphviz 具有的其他元素。它们的类型随包提供，TypeScript 无需任何设置。如果由 Babel 编译您的 JSX，请把其 React 预设的 `throwIfNamespace` 选项设为 `false`。

```tsx
import { Digraph, Edge, Node, fromElement } from '@ts-graphviz/react';
import { toDot } from 'ts-graphviz';

const dot = toDot(
  await fromElement(
    <Digraph>
      <Node
        id="a"
        shape="plain"
        label={
          <dot:table border={0} cellborder={1} cellspacing={0}>
            <dot:tr>
              <dot:td port="in">in</dot:td>
              <dot:td>
                <dot:b>{'A & B'}</dot:b>
              </dot:td>
            </dot:tr>
          </dot:table>
        }
      />
      <Edge targets={['b', 'a:in']} label={<dot:i>to the port</dot:i>} />
    </Digraph>,
  ),
);
console.log(dot);
// digraph {
//   "a" [
//     shape = "plain";
//     label = <<table border="0" cellborder="1" cellspacing="0"><tr><td port="in">in</td><td><b>A &amp; B</b></td></tr></table>>;
//   ];
//   "b" -> "a":"in" [
//     label = <<i>to the port</i>>;
//   ];
// }
```

字符串是文本：子元素或属性值中的 `&`、`<` 和 `>` 会写成实体，因此字符串无法添加标记。请把标记写成元素。端口是 `<dot:table>` 或 `<dot:td>` 的 `port` 属性。类似 HTML 的标签中没有的元素（例如 `<div>`）会抛出 `TypeError`。

## 获取模型

组件向图中添加模型。有三种方式可以取得它们。

`fromElement` 以它们为结果：一个保存根图的 `Dot` 模型，您可以在写出 DOT 之前修改它。

`createRoot()` 给出一个持续存在的根，就像 React 的根：`root.render(element)` 立即返回，React 稍后进行渲染。每次提交之后，`onRenderComplete` 会带着顶层模型被调用，`root.getTopLevelModels()` 随时给出它们，而 `ref` 在树挂载期间给出其元素的模型：

```tsx
import { createRef } from 'react';
import { Digraph, Edge, Node, createRoot } from '@ts-graphviz/react';
import {
  type GraphBaseModel,
  isRootGraphModel,
  type NodeModel,
  toDot,
} from 'ts-graphviz';

const graphRef = createRef<GraphBaseModel>();
const nodeRef = createRef<NodeModel>();

const root = createRoot({
  onRenderComplete: () => {
    nodeRef.current?.setAttribute('color', 'red');
    console.log(graphRef.current?.getNodes().length); // 1

    const [G] = root.getTopLevelModels(isRootGraphModel);
    console.log(G === graphRef.current); // true
    console.log(toDot(G));
    // digraph "G" {
    //   "a" [
    //     color = "red";
    //   ];
    //   "a" -> "b";
    // }
  },
});
root.render(
  <Digraph id="G" ref={graphRef}>
    <Node id="a" ref={nodeRef} />
    <Edge targets={['a', 'b']} />
  </Digraph>,
);
```

`root.unmount()` 移除根渲染的内容。`fromElement` 在模型就绪后卸载它的树，因此在它完成之后 `ref` 为 `null`；模型会保留。

在组件内部，`useCurrentGraph()` 给出外层 `<Digraph>`、`<Graph>` 或 `<Subgraph>` 的模型：

```tsx
import {
  Digraph,
  Node,
  Subgraph,
  fromElement,
  useCurrentGraph,
} from '@ts-graphviz/react';
import { toDot } from 'ts-graphviz';

const Member = ({ id }: { id: string }) => {
  const graph = useCurrentGraph();
  return <Node id={id} label={`${id} in ${graph.id}`} />;
};

const dot = toDot(
  await fromElement(
    <Digraph id="G">
      <Member id="a" />
      <Subgraph id="cluster_x">
        <Member id="b" />
      </Subgraph>
    </Digraph>,
  ),
);
console.log(dot);
// digraph "G" {
//   "a" [
//     label = "a in G";
//   ];
//   subgraph "cluster_x" {
//     "b" [
//       label = "b in cluster_x";
//     ];
//   }
// }
```

模型是在 React 提交时添加的，因此请在提交之后（在 `onRenderComplete`、effect 中，或 `fromElement` 完成之后）读取图的内容，而不是在组件渲染期间。

`createRoot` 和 `fromElement` 接受 `models` 选项：用来创建模型的类，与[扩展 ts-graphviz](./05-extending-ts-graphviz.md) 中的相同。

## 渲染到已有的图中

使用 `container` 选项时，元素会渲染到您已有的图中：一个模型或其 [DOT DSL](./01-dot-dsl.md)。此时元素没有自己的 `<Digraph>` 或 `<Graph>`。容器原有的语句保持在最前面。请给渲染的节点使用容器未使用的 id：在被卸载之前，渲染的节点会取代具有相同 id 的节点。

`<GraphPortal id="...">` 把它的子元素送到该 id 的图中，位于该图自己的语句之后。没有 `id`，或者没有图具有该 id 时，它们会进入根图。在通往同一棵树所渲染的子图的 portal 内部，`useCurrentGraph()` 给出的是根图，而不是该子图。

```tsx
import { Edge, GraphPortal, Node, fromElement } from '@ts-graphviz/react';
import { digraph, toDot } from 'ts-graphviz';

const G = digraph('G', (g) => {
  g.node('a', { label: 'from the DSL' });
  g.subgraph('cluster_x', { label: 'X' }, (s) => {
    s.node('x1');
  });
});

await fromElement(
  <>
    <Node id="b" />
    <Edge targets={['a', 'b']} />
    <GraphPortal id="cluster_x">
      <Node id="x2" />
    </GraphPortal>
  </>,
  { container: G },
);
console.log(toDot(G));
// digraph "G" {
//   "a" [
//     label = "from the DSL";
//   ];
//   subgraph "cluster_x" {
//     label = "X";
//     "x1";
//     "x2";
//   }
//   "b";
//   "a" -> "b";
// }
```

`fromElement` 以容器为结果，它添加的内容留在那里：图拥有这些内容，之后的转换或根会在其上添加，而不会把它取出。使用 `createRoot({ container })` 时，根渲染的内容在树挂载期间保留：再次调用 `root.render()` 会替换它，`root.unmount()` 会把它取出。

```tsx
import { Node, createRoot, isNodeModel } from '@ts-graphviz/react';
import { digraph, toDot } from 'ts-graphviz';

const G = digraph('G', (g) => {
  g.node('a');
});

const root = createRoot({
  container: G,
  onRenderComplete: () => {
    console.log(root.getTopLevelModels(isNodeModel).map((n) => n.id)); // ['b']
    console.log(toDot(G));
    // digraph "G" {
    //   "a";
    //   "b";
    // }
  },
});
root.render(<Node id="b" />);

// Later, once it has rendered
root.unmount();
console.log(toDot(G));
// digraph "G" {
//   "a";
// }
```

有容器时，`getTopLevelModels()` 给出根渲染的每一个模型；可以用 `isNodeModel` 这样的类型守卫筛选它们。

## 用模式进行类型检查的组件

组件使用默认套件进行类型检查。对于自定义属性（模式，参见[扩展 ts-graphviz](./05-extending-ts-graphviz.md#添加自定义属性)），`createComponents` 返回用套件进行类型检查的相同组件，并向根或转换传入相同的模式：

```tsx
import { createComponents, fromElement } from '@ts-graphviz/react';
import { attr, createModelKit, defineSchema, toDot } from 'ts-graphviz';

const schema = defineSchema({ node: { tier: attr<'core' | 'edge'>() } });
const { Digraph, Node } = createComponents(createModelKit({ schema }));

const dot = await fromElement(
  <Digraph id="G">
    <Node id="a" tier="core" />
  </Digraph>,
  { models: { schema } },
);
console.log(toDot(dot));
```

JSX 无法根据组件渲染所在的根来确定其类型，因此类型来自传给 `createComponents` 的套件，而创建的内容来自根的 `models`：请为两者提供相同的模式和类。可以把套件本身作为 `models` 传入（`{ models: kit }`）；带有自定义类的套件应这样传入，因为 `{ models: { schema } }` 创建的是默认类。

## 渲染为图像 {#rendering-to-an-image}

把 DOT 交给 `ts-graphviz/adapter` 的 `toBlob`，它会运行 Graphviz（Node.js 和 Deno；参见[将图表渲染为图像](./03-rendering-graphs-to-images.md)）：

```tsx
import { writeFile } from 'node:fs/promises';
import { Digraph, Edge, Node, fromElement } from '@ts-graphviz/react';
import { toDot } from 'ts-graphviz';
import { toBlob } from 'ts-graphviz/adapter';

const dot = toDot(
  await fromElement(
    <Digraph>
      <Node id="a" label={<dot:b>A</dot:b>} />
      <Edge targets={['a', 'b']} />
    </Digraph>,
  ),
);

const blob = await toBlob(dot, { format: 'svg' });
console.log(blob.type); // 'image/svg+xml'
await writeFile('./result.svg', blob.stream());
```

`toBlob` 默认用 `sanitize` 检查 DOT。带有 `<dot:img>` 的标签或 `image` 属性会被拒绝，除非您传入 `sanitize: false`；参见[清理 DOT 源码](./03-rendering-graphs-to-images.md#sanitizing-the-dot-source)。

## 更多

- [包的 README](https://github.com/ts-graphviz/ts-graphviz/blob/main/packages/react/README.md) 涵盖了其余内容：`htmlLikeFromElement`、`createRoot` 的错误回调、`fromElement` 的 `signal` 和 `retries` 选项，以及 `dot:` 元素的完整列表。
- 如果您的代码使用 `useDigraph`、`useGraph`、`useSubgraph`、`useNode` 或 `useEdge` 这些 hook，或者调用已被 `fromElement` 取代的 `renderToDot`，请参阅[迁移指南](../99-migration-guides/v3-to-v4/index.md)。

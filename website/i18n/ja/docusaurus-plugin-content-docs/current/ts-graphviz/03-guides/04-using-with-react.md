---
description: ReactとJSXで宣言的なグラフを作る@ts-graphviz/reactの使用法
---
# `@ts-graphviz/react` の使用

`@ts-graphviz/react` は、グラフのための React レンダラーです。グラフは、`<Digraph>`、`<Graph>`、`<Subgraph>`、`<Node>`、`<Edge>` のコンポーネントを使って JSX で書きます。レンダラーは要素から[モデル](./02-model-api.md)を組み立て、`ts-graphviz` の `toDot` が DOT を出力します。

レンダリング先はモデルと DOT で、DOM ではありません。グラフをページに表示するには、DOT を画像にレンダリングします（[画像へのレンダリング](#rendering-to-an-image)を参照）。

## インストール

```bash npm2yarn
npm install @ts-graphviz/react ts-graphviz react
```

React 19.3 以降が必要です。`react-dom` は不要です。

## 最初のグラフ

Graphviz の属性は props です。エッジは、つなぐノードを `targets` で受け取ります。`fromElement` はモデルの Promise を返し、`toDot` はそれを DOT 言語で書き出します。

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

`fromElement` に渡す要素の最上位は `<Digraph>` か `<Graph>` で、結果はそれらを持つ `Dot` モデルです。`<Subgraph>`、`<Node>`、`<Edge>` はグラフの中に置きます。

グラフはコンポーネントでできているので、独自のコンポーネントを書いて再利用できます。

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

## HTML ライクなラベル

`label` は文字列か要素を受け取ります。要素は、`dot:` 要素を使った HTML ライクなラベルとして書き出されます。`<dot:table>`、`<dot:tr>`、`<dot:td>`、`<dot:font>`、`<dot:b>`、`<dot:i>`、`<dot:u>`、`<dot:br>` と、Graphviz が持つその他の要素があります。これらの型はパッケージに含まれており、TypeScript の設定は不要です。JSX を Babel でコンパイルする場合は、React プリセットの `throwIfNamespace` オプションを `false` にしてください。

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

文字列はテキストです。子や属性値の中の `&`、`<`、`>` は実体参照として書き出されるので、文字列でマークアップを足すことはできません。マークアップは要素として書いてください。ポートは `<dot:table>` や `<dot:td>` の `port` 属性です。`<div>` のように HTML ライクなラベルにない要素は `TypeError` を投げます。

## モデルを取得する

コンポーネントはグラフにモデルを追加します。そのモデルにたどり着く方法は 3 つあります。

`fromElement` はモデルで解決されます。ルートグラフを持つ `Dot` モデルで、DOT を書き出す前に変更できます。

`createRoot()` は、React のルートのように、残り続けるルートを与えます。`root.render(element)` はすぐに返り、React はその少し後にレンダリングします。`onRenderComplete` はコミットのたびに最上位のモデルとともに呼ばれ、`root.getTopLevelModels()` はいつでもそれらを返し、`ref` はツリーがマウントされている間、その要素のモデルを与えます。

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

`root.unmount()` は、ルートがレンダリングしたものを取り除きます。`fromElement` はモデルの準備ができるとツリーをアンマウントするので、解決された後の `ref` は `null` です。モデルは残ります。

コンポーネントの中では、`useCurrentGraph()` が、囲んでいる `<Digraph>`、`<Graph>`、`<Subgraph>` のモデルを与えます。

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

モデルは React がコミットするときに追加されます。そのため、グラフの中身は、コンポーネントのレンダリング中ではなく、コミットの後（`onRenderComplete`、エフェクト、または `fromElement` が解決された後）に読んでください。

`createRoot` と `fromElement` は `models` オプションを受け取ります。これはモデルを作るためのクラスで、[ts-graphviz の拡張](./05-extending-ts-graphviz.md)にあるものと同じです。

## 既存のグラフにレンダリングする

`container` オプションを使うと、要素は、すでに持っているグラフ（モデルまたはその [DOT DSL](./01-dot-dsl.md)）の中にレンダリングされます。このとき、要素は自分の `<Digraph>` や `<Graph>` を持ちません。コンテナーにすでにあった文は先頭に残ります。レンダリングするノードには、コンテナーが使っていない id を付けてください。レンダリングされたノードは、アンマウントされるまで、同じ id のノードの代わりになります。

`<GraphPortal id="...">` は、子をその id のグラフへ、そのグラフ自身の文の後に送ります。`id` がない場合や、その id のグラフがない場合は、ルートグラフに送られます。同じツリーがレンダリングするサブグラフへのポータルの中では、`useCurrentGraph()` はそのサブグラフではなくルートグラフを与えます。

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

`fromElement` はコンテナーで解決され、追加したものはそこに残ります。グラフがそれを所有し、後の変換やルートは、それを取り除かずに追加します。`createRoot({ container })` では、ルートがレンダリングしたものはツリーがマウントされている間残ります。もう一度 `root.render()` を呼ぶと置き換えられ、`root.unmount()` で取り除かれます。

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

コンテナーがある場合、`getTopLevelModels()` はルートがレンダリングしたすべてのモデルを返します。`isNodeModel` のような型ガードで絞り込めます。

## スキーマで型付けしたコンポーネント

コンポーネントはデフォルトのキットで型付けされています。独自の属性（スキーマ。[ts-graphviz の拡張](./05-extending-ts-graphviz.md#カスタム属性の追加)を参照）には、`createComponents` がキットで型付けした同じコンポーネントを返します。ルートや変換には同じスキーマを渡します。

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

JSX は、コンポーネントを描画先のルートから型付けできません。そのため型は `createComponents` に渡したキットから、作られるものはルートの `models` から決まります。両方に同じスキーマとクラスを渡してください。`models` にはキットをそのまま渡せます（`{ models: kit }`）。独自クラスを持つキットはこの形で渡してください。`{ models: { schema } }` ではデフォルトのクラスが作られます。

## 画像へのレンダリング {#rendering-to-an-image}

DOT を `ts-graphviz/adapter` の `toBlob` に渡すと、Graphviz が実行されます（Node.js と Deno。[グラフの画像レンダリング](./03-rendering-graphs-to-images.md)を参照）。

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

`toBlob` は既定で DOT を `sanitize` で検査します。`<dot:img>` を持つラベルや `image` 属性は、`sanitize: false` を渡さない限り拒否されます。[DOT ソースのサニタイズ](./03-rendering-graphs-to-images.md#sanitizing-the-dot-source)を参照してください。

## さらに詳しく

- [パッケージの README](https://github.com/ts-graphviz/ts-graphviz/blob/main/packages/react/README.md) が残りを扱っています。`htmlLikeFromElement`、`createRoot` のエラーコールバック、`fromElement` の `signal` と `retries` オプション、`dot:` 要素の全一覧です。
- フックの `useDigraph`、`useGraph`、`useSubgraph`、`useNode`、`useEdge` を使っている、または `fromElement` に置き換えられた `renderToDot` を呼んでいるコードは、[移行ガイド](../99-migration-guides/v3-to-v4/index.md)を参照してください。

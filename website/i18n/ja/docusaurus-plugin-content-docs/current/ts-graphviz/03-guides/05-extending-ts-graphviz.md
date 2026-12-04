---
description: ts-graphvizの高度なユースケース向けの拡張方法
---
# ts-graphvizの拡張

`ts-graphviz` は拡張性を考慮して設計されており、中級ユーザーが特定のニーズに応じてライブラリの機能をカスタマイズおよび強化することができます。
このセクションでは、型システムの拡張方法とカスタム実装の作成方法について説明します。
モデルそのものについては、[DOT Object Model（DOM）](./02-model-api.md)を参照してください。

## カスタムクラスの作成

既存のクラスを継承することで独自の実装を追加できます。
これにより、グラフ要素に対してカスタムの動作やデフォルト属性を定義することが可能になります。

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

### カスタムクラスのキット (`createModelKit`)

モデルキットは、渡したクラスからモデルを作ります。`createModelKit` はカスタムクラスを受け取り、残りには既定のクラスを使います。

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

### 型付きのカスタムクラス

モデルキットのクラスは、キットと DOT DSL が作るものの型も決めます。入れ子のサブグラフでも同じです。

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

`createModelKit`、`withModelKit`、`createModelFactories`、および `convert.models` を指定した `fromDot` / `fromDotAll` は、渡されたクラスから型を推論します。省いたクラスは基底の型のままで、サブグラフにも同じクラスが使われます。グラフが持つもの（`getNodes`、`getEdges` など）の型はモデルのインターフェース（`NodeModel` など）です。自分のクラスのメンバーを使うには `instanceof` で確かめてください。

### スキーマのカスタムクラス

スキーマ（[カスタム属性の追加](#カスタム属性の追加)を参照）があるとき、キットのクラスはそのスキーマのモデルのクラスです。クラスはスキーマを型引数にしてコアのクラスを継承し、別のスキーマのクラスやスキーマのないクラスは型エラーになります。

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

コアのクラスを継承せずにモデルのインターフェースを自分で実装するクラスは、自分がどのスキーマのものかを宣言します：`declare readonly '~schema'?: typeof schema;`（型だけのメンバーで、実行時に設定されることはありません）。ビルドが `declare` フィールドを受け付けない場合は、クラスと同じ名前で `HasSchema<typeof schema>` を継承するインターフェースを宣言します。これがないと、そのモデルの DSL はスキーマなしとして型付けされます。

### その位置に置かれる既定属性の文

DOT では、既定属性の文はその後に書いたものにだけ適用されます。

```dot
digraph {
  node [color=red];
  a;                  // red
  node [color=blue];
  b;                  // blue
}
```

モデルのクラスは、既定属性の文をそれぞれ書かれた位置に保ちます。そのため、`fromDot` で読んだグラフも、手で組み立てたグラフも、DOT が示すとおりにレンダリングされます。`addAttributeList(kind, attributes)` は既定属性の文を追加してそのリストを返すので、取っておけば後からその既定値を変更できます（DSL の `g.node({ ... })` はその DSL を返します）。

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

3.x のクラスは、グラフごとに 1 組の既定値（`attributes.node`、`attributes.edge`、`attributes.graph`）を持ち、それを先頭に書き出していたため、どのノードにも最後の値が適用されていました。これらのクラスは `legacyModels`（`LegacyGraph`、`LegacyDigraph`、`LegacySubgraph`）として、v5 まで非推奨のまま残されています。`ts-graphviz/legacy` は、これらを使った同じ API です。`fromDot(source, { convert: { models: legacyModels } })`、手で組み立てるための `createModelKit(legacyModels)`、または `import { digraph } from 'ts-graphviz/legacy'` で使えます。`attributes` も非推奨です。代わりに既定属性の文を書いてください。

## 型システムの拡張

`ts-graphviz` を使用すると、ライブラリの型システムを拡張してグラフ視覚化ソリューションをカスタマイズできます。これは、カスタムグラフレイアウト、出力フォーマット、またはデフォルトではサポートされていないカスタム属性を指定する必要がある場合に役立ちます。

### 独自の型

独自の属性や値の型、Graphviz のプラグインが追加するレイアウトエンジンや出力フォーマットは、スキーマ（`defineSchema`）に列挙します。属性は 1 つのキットのモデルを、フォーマットとレイアウトはそのスキーマを渡したアダプターの呼び出しを型付けします。プログラム全体の型は変わりません。宣言のマージ（`declare module '@ts-graphviz/common'`）で型が拡張されることはありません。

### ユースケース

#### カスタムグラフレイアウトおよび出力フォーマットの指定

Graphviz のプラグインが追加するレイアウトエンジンと出力フォーマットは、スキーマの `types.layout` と `types.format` に名前とともに（`values.extend('mp4')`）列挙し、そのスキーマをアダプターの `schema` オプションに渡します。スキーマは `dotCommand` と同じく信頼された設定です。コードで定義し、エンドユーザーの入力から作らないでください。`isFormat` / `isLayout` が true を返すのはドキュメントにある名前だけです。リクエストから来た `format` や `layout` はこれらで確認し、リクエストがプラグインのものを選べないようにしてください。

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

#### カスタム属性の追加

スキーマには、キットのモデルが組み込みのものに加えて（または代わりに）受け付ける属性と値の型を列挙します。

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

- `attr<T>()` は属性を追加します。`attr.extend<T>()`（組み込みの型か `T`）と `attr.override<T>()`（`T` に置き換え）は組み込みの属性を変更します。各エントリは型を指定し、どちらを適用するかを必ず明示します。組み込みの属性に `attr<T>()` を使うと型エラーになります。
- `types` は値の型（`color`、`style`、`shape`、`arrowType` など）を `values.extend<T>()` または `values.override<T>()` で変更し、その型を使うすべての属性に反映します。引数で渡した名前（`values.extend('sketchy')`）は実行時にも残り、`sanitize` とアダプターに届きます。型引数（`values.extend<'sketchy'>()`）は型を付けるだけです。足す名前は描画先の出力が理解できるものにしてください。Graphviz は知らないスタイルを PostScript 出力に手続きの呼び出しとして書き出し、`dot -l` で読み込んだ PostScript ライブラリがそれを定義できます。SVG 出力では警告を出して無視します。
- 種類は `graph`、`subgraph`、`cluster`、`node`、`edge` です。
- スキーマで型付けされるのはそのキットのモデルだけです：`withModelKit({ schema })`、`createModelKit({ schema, Node: MyNode })`（`class MyNode extends Node<typeof schema> {}` とともに）、`fromDot(dot, { convert: { models: { schema } } })`。ライブラリのグラフなど、ほかのグラフは変わりません。

### 拡張とセキュリティ

スキーマは拡張に型を付けます。スキーマが実行時に与える名前（`values.extend('sketchy')`）は、アダプターと `sanitize` にも届きます。拡張はアプリケーションの責任であり、DOT が信頼できない相手から来る場合には、次の 2 点に注意が必要です（[セキュリティモデル](../11-advanced-topics/06-security-model.md)の SM-5 と SM-7 を参照）。

- アダプターが既定で実行する `sanitize` は、スキーマを受け取ります（アダプターは自分の `schema` オプションを渡します）。`policy: 'strict'` では、スキーマの属性は、スキーマがそれを与えた種類のオブジェクトでは受け付けられ、それ以外では拒否されます。ファイルを読む属性は、スキーマが何と言っていても拒否されます。スキーマが与えるスタイル名は既知のスタイルとして扱われます。`sanitize` が検査していない出力フォーマットは、プラグインのものも含め、`sanitize` が有効な間は拒否されます。`sanitize: false` を渡すのは、DOT が自分のものである場合だけにしてください。
- カスタム属性は、他の属性と同じように Graphviz に渡されます。信頼できない値をそこに入れてレンダリングする前に、その属性を読む Graphviz のプラグインが、ファイルを読んだり、値をエスケープせずに書き出したりしないことを確かめてください。

---

## 内部パッケージの概要

`ts-graphviz` を拡張またはカスタマイズするユーザーにとって、内部パッケージを理解することは有益です。以下に、内部パッケージの概要と高度なシナリオでの使用方法を示します。

### `@ts-graphviz/adapter`

**目的**: Graphviz コマンドを実行し、DOT 言語の文字列をさまざまな出力フォーマットに変換するためのインターフェースを提供します。

**使用方法**:

- `toBlob` で DOT 文字列をレンダリングし、`Blob` として受け取る。
- グラフを画像や他のフォーマットにレンダリングする必要がある環境で使用する。

:::note
`@ts-graphviz/adapter` または `ts-graphviz/adapter` のいずれかのインポートを使用できます。後者は後方互換性のために維持されています。
:::

### `@ts-graphviz/ast`

**目的**: 抽象構文木（AST）レベルで DOT 言語を操作することを可能にします。

**使用方法**:

- DOT 文字列を AST ノードにパースする。
- AST をプログラム的に操作および変換する。
- 既存の DOT コードの高度な分析や変換に役立ちます。

:::note
`@ts-graphviz/ast` または `ts-graphviz/ast` のいずれかのインポートを使用できます。後者は後方互換性のために維持されています。
:::

### `@ts-graphviz/common`

**目的**: Graphviz のドメイン知識を集約し、型定義、定数、およびユーティリティを提供します。型の拡張などのユースケースを処理するために設計されています。

**使用方法**:

- 型や属性を拡張またはカスタマイズする。
- カスタム属性を扱う際に型安全性を確保する。
- パッケージ全体で一貫した使用を保証するために、Graphviz のドメイン知識を集約する。

### `@ts-graphviz/core`

**目的**: ユーザーに提供されるモデルおよび関数のコア実装を含みます。

**使用方法**:

- グラフ要素を細かく制御するためのオブジェクト指向APIを使用する。
- カスタムの動作や属性を追加するためにクラスを拡張する。


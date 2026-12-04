---
description: DOT Object Model（DOM）を使い、グラフをデータとして組み立て、読み取り、変換します。
---
# DOT Object Model（DOM）

名前は Web ブラウザーの DOM にならっていますが、イベント、セレクター、ライブコレクションはありません。

**DOT Object Model（DOM）** は、グラフを構成するオブジェクトの集まりです。`Digraph` / `Graph`、`Subgraph`、`Node`、`Edge`、既定属性の文、コメントがあります。[DOT DSL](./01-dot-dsl.md) が DOT と同じようにグラフを書くためのものであるのに対し、DOM は、他のデータからグラフを組み立てたり、グラフを読み取ったり変換したり、独自のクラスを定義したりするプログラムのためのものです。

DSL はそれぞれ DOM の一つのモデルの代わりです。`modelOf(dsl)` でモデルを、`dsl(model)` でモデルの DSL を得られます。どちらも同じグラフを扱います。DSL は DOT の語彙（属性、文、`port`、`addComment`）だけを持ち、このページで扱うものはすべてモデルにあります。コメントには DSL がありません。`dsl()` はコメントを受け付けず、`addComment` は `CommentModel` そのものを返します。

## グラフを組み立てる

グラフは、追加されたものを保持します。モデルはそのクラスか[モデルキット](#モデルキット)で作り、`addNode`、`addEdge`、`addSubgraph` で追加します。

```typescript
import { Digraph, Edge, Node, Subgraph, toDot } from 'ts-graphviz';

const g = new Digraph('G', { rankdir: 'LR' });
const a = new Node('a', { label: 'Start' });
const b = new Node('b');
g.addNode(a);
g.addNode(b);
g.addEdge(new Edge([a, b], { color: 'red' }));
const s = new Subgraph('cluster_0', { label: 'Group' });
g.addSubgraph(s);
s.addNode(new Node('c'));

console.log(toDot(g));
// digraph "G" {
//   rankdir = "LR";
//   "a" [
//     label = "Start";
//   ];
//   "b";
//   "a" -> "b" [
//     color = "red";
//   ];
//   subgraph "cluster_0" {
//     label = "Group";
//     "c";
//   }
// }
```

コンストラクターは引数を位置で読みます。ID、属性の順で、どちらも省略できます。ルートグラフは属性の後にオプションも受け取ります。`new Digraph('G', { rankdir: 'LR' }, { strict: true })` は strict なグラフを作ります（属性の前に真偽値を置く `new Digraph('G', true)` は非推奨です）。どのシグネチャにも合わない呼び出しは、コード `TSG_ERR_INVALID_ARGUMENTS` の `TypeError` を投げます。

単独で作ったモデルは `addNode`、`addEdge`、`addSubgraph` で追加します。

```typescript
import { Digraph, Edge, Node } from 'ts-graphviz';

const g = new Digraph();
const a = new Node('a');
const b = new Node('b');
g.addNode(a);
g.addNode(b);
g.addEdge(new Edge([a, b]));
```

## グラフを読み取り、変更する

| メンバー | |
| --- | --- |
| `id` | ルートグラフ、サブグラフ、ノードの名前（DOT での ID） |
| `getNodes()`、`getEdges()`、`getSubgraphs()` | グラフのノード、エッジ、サブグラフを順に並べた新しい配列。`getNodes()` が返すのはノード文で、エッジにだけ出てくるノードは含みません（[よくある質問](./01-dot-dsl.md#エッジにだけ出てくるノードが-getnodes-に入らない)を参照） |
| `statements` | グラフのノード、エッジ、サブグラフ、グラフ属性の代入、先頭以外の既定属性の文を追加した順に並べたもの。`toDot` はこの順に書き出します。先頭の既定値はその前に書き出されます |
| `getNodes(id)`、`getSubgraphs(id)` | その id で宣言されたノードやサブグラフを、宣言の順に得る。DOT と同じく `a; b; a [color=red]` は `a` を 2 度宣言し、宣言ごとに別のノードモデルになる |
| `existNode(id)`、`existEdge(edge)`、`existSubgraph(subgraph)` | グラフにあるかどうか |
| `removeNode(nodeOrId)`、`removeEdge(edge)`、`removeSubgraph(subgraph)`、`removeAttributeList(list)` | 取り除く |
| `addAttributeList(kind, attributes)` | 既定属性の文（`node [...]` など）をその位置に追加して返す |
| `addAttributeAssignment(key, value)`、`removeAttributeAssignment(assignment)` | グラフ属性の代入（`color=blue;`）を最後の文として追加して返す。取り除く |

`removeNode` が取り除くのは、そのグラフのノード文だけです。そのノードへのエッジや、サブグラフの中にあるそのノードの文は残り、Graphviz はそれらを描くときにノードを作り直します。ノードを消したい場合は、すべてのサブグラフで、エッジのグループ（`b -> { a c }`）のメンバーも含めて、それらも取り除いてください。

```typescript
import { fromDot, type GraphBaseModel } from 'ts-graphviz';

function removeNodeEverywhere(g: GraphBaseModel, id: string): void {
  for (const edge of g.getEdges()) {
    // 端点、またはグループのメンバー
    if (edge.targets.flat().some((t) => t.id === id)) g.removeEdge(edge);
  }
  g.removeNode(id);
  // サブグラフは自分の文を持つ
  for (const s of g.getSubgraphs()) removeNodeEverywhere(s, id);
}

const g = fromDot('digraph { a; subgraph cluster_s { a -> b; } }');
removeNodeEverywhere(g, 'a');
```

エッジの文は一つのチェーンです。`a -> b -> c` や `b -> { a c }` を取り除くと、`b -> c` も取り除かれます。残すべきつながりは追加し直してください。

## 属性

グラフ、サブグラフ、ノード、エッジ、既定属性の文は、自分で属性を持ち、DOM の `Element` と同じ名前のメソッドで扱います。

| メソッド | |
| --- | --- |
| `getAttribute(name)` | 値、または `undefined` |
| `setAttribute(name, value)` | 一つ設定する |
| `removeAttribute(name)` | 一つ削除する |
| `hasAttribute(name)` | 設定されているかどうか |
| `getAttributeNames()` | 設定されている名前（順序どおり） |
| `setAttributes(attributes)` | オブジェクトかエントリーから複数設定する |
| `removeAttributes()` | すべて削除する |

```typescript
import { fromDot } from 'ts-graphviz';

const g = fromDot('digraph { a [label = "A"]; a -> b; }');
const [a] = g.getNodes('a');
a?.setAttribute('color', 'red');
console.log(a?.getAttribute('label')); // 'A'
console.log(a?.getAttributeNames()); // ['label', 'color']
console.log(g.statements.map((s) => s.$$type)); // ['Node', 'Edge']
```

3.x の名前（`get`、`set`、`delete`、`apply`、`clear`、`values`、`size`、ノードやエッジの `attributes`）は、v5 まで非推奨のまま使えます。

## 既定属性の文

DOT と同じく、既定属性の文はその後に書いたものにだけ適用されます（非推奨の `legacyModels` のクラスは、どれも先頭の既定値にまとめます。[モデルキット](#モデルキット)を参照）。`addAttributeList` は既定属性の文を追加してそのリストを返すので、取っておけば後からその既定値を変更できます。

```typescript
import { Digraph, Node, toDot } from 'ts-graphviz';

const g = new Digraph();
g.addNode(new Node('a'));
const defaults = g.addAttributeList('Node', { shape: 'box' }); // 後に書いたものに適用される
g.addNode(new Node('b'));
defaults.setAttribute('color', 'red');

console.log(toDot(g));
// digraph {
//   "a";
//   node [
//     shape = "box";
//     color = "red";
//   ];
//   "b";
// }
```

他のどの文よりも前に追加した文は、先頭の既定値に加わります。`attributes`（`attributes.node` など）は非推奨です。これは先頭の既定値だけを指します。

`removeAttributeList(list)` は、`addAttributeList` が返したリストを `statements` から取り除きます。先頭のリストはグラフのものとして残るので、代わりに空にされ（属性とコメント）、何も出力しなくなります。同じ種類の先頭の文は 1 つのリストなので、そのすべてが空になります。

## グラフ属性の代入

グラフの本体にある `bgcolor=gray;` は、Graphviz にとっては書かれた位置の `graph [bgcolor=gray]` と同じです。後の代入がこれを上書きし、これが既定値になるのは後に続くサブグラフだけです。`addAttributeAssignment(key, value)` は代入をグラフの最後の文として追加し、`AttributeAssignmentModel` を返します。これは `key` と `value` を持ち（`value` を設定するとその位置のまま変わります）、コメントも持てます。`removeAttributeAssignment` で取り除けます。グラフの属性のメソッドはこれらの文を扱います。グラフの属性はその代入であり、別の表はありません。`getAttribute(key)` はそのキーの最後の代入の値です（`graph [...]` リストの値は読みません）。`setAttribute(key, value)` はそのキーの最初の代入の値を変えて残りを削除し、代入がなければ本体の先頭（すでにある代入の後）に追加します。`removeAttribute(key)` はそのキーの代入をすべて削除し、`getAttributeNames()` は代入されたキーを並べます。コンストラクタやファクトリの属性は、渡した順で最初の代入になります。

```typescript
import { Digraph, Node, toDot } from 'ts-graphviz';

const g = new Digraph();
g.setAttribute('bgcolor', 'white'); // 最初の文
g.addNode(new Node('a'));
const later = g.addAttributeAssignment('bgcolor', 'gray'); // その位置に書き出される
g.addNode(new Node('b'));
later.value = 'lightgray';

console.log(toDot(g));
// digraph {
//   bgcolor = "white";
//   "a";
//   bgcolor = "lightgray";
//   "b";
// }
```

`fromDot` は本体のどの代入も書かれた位置に残し、`toDot` はそこに書き戻すので、グラフ、その DOT、読み戻したグラフは同じ文を持ちます。`fromDot('digraph { rankdir=LR; a }').getAttribute('rankdir')` は `'LR'` で、代入は `statements` の最初にあります。`ts-graphviz/legacy` は 3.x と同じく、どの代入もグラフ自身の属性にします。DOT DSL では、`g.rankdir = 'LR'` が実行した位置に代入を追加します。値が `null` か `undefined`、またはキーが文字列でない場合は、コード `TSG_ERR_INVALID_ATTRIBUTE_ASSIGNMENT` を持つ `TypeError` を投げます。

## コメント

コメント以外のどのモデルもコメントを持てます。`addComment(text, { position, kind })` はコメントを追加して返し、`comments` で一覧を得て、`removeComment(comment)` で取り除けます。コメントは凍結された `CommentModel` で、`text`、`kind`（`'Slash'`、`'Block'`、`'Macro'`、または `fromModel` の `commentKind` オプションに従う `undefined`）、`position`（`'leading'`、`'trailing'`、グラフやサブグラフでは `'end'`）を持ちます。

```typescript
import { Digraph, Node, toDot } from 'ts-graphviz';

const g = new Digraph('G');
const a = new Node('a');
g.addNode(a);
a.addComment('hello');
console.log(a.comments.map((c) => [c.text, c.position])); // [['hello', 'leading']]

console.log(toDot(g));
// digraph "G" {
//   // hello
//   "a";
// }
```

`fromDot` は文と文の間のコメントを種類と位置ごと保ち、`toDot` は同じ位置に書き戻します。例外が 2 つあります。文の中のコメント（`a -> /* note */ b;`、`a [ /* note */ label = x ]`）は保たれません。また、`ts-graphviz/legacy` ではグラフ属性の代入（`color = blue;`）がグラフ自身の属性になり、文より前に書き出されるので、その隣のコメントは次の文の先頭コメントになります。モデルの `comment` は非推奨で、最初の先頭コメントを読み書きします。

## モデルの型ガード

`isNodeModel`、`isEdgeModel`、`isSubgraphModel`、`isRootGraphModel`、`isAttributeListModel`、`isDotModel`、`isCommentModel` は、値が何であるかを判定します。DSL はモデルではないため、これらは DSL に対して false を返します。`modelOf(x)` か `$$type` で確かめてください。

```typescript
import { digraph, isNodeModel, modelOf } from 'ts-graphviz';

const G = digraph((g) => {
  g.node('a');
});

const nodes = modelOf(G).statements.filter(isNodeModel);
console.log(nodes.length); // 1
```

## モデルキット

モデルキットは、組み合わせて使うモデルクラスの組と、そこからモデルを作る操作をまとめたものです。`createModelKit(classes)` で作り、`defaultModelKit` は既定のクラスのキットです。`withModelKit(classes)` はキットで作るファクトリー（`digraph`、`graph`、`strict.digraph`、`strict.graph`）を返し、`fromDot` と `fromDotAll` は `convert.models` でクラスを受け取ります。指定しなかったクラスは既定のクラスになります。グラフはキットを持ちません。追加されたものをそのまま保持します。

```typescript
import { Node, withModelKit } from 'ts-graphviz';

class MyNode extends Node {}

const { digraph } = withModelKit({ Node: MyNode });
digraph((g) => {
  g.node('a'); // MyNode の DSL
});
```

キットの `createDigraph`、`createGraph`、`createSubgraph`、`createNode`、`createEdge` は作るだけです。返されたモデルは、追加するまでどのグラフにも入っていません。

```typescript
import { createModelKit, Node } from 'ts-graphviz';

class MyNode extends Node {}

const kit = createModelKit({ Node: MyNode });
const G = kit.createDigraph('G');
const a = kit.createNode('a'); // MyNode。まだどのグラフにも入っていない
const b = kit.createNode('b');
G.addNode(a);
G.addNode(b);
G.addEdge(kit.createEdge([a, b])); // エッジだけを追加する
```

DOT DSL もキットで作ります。ファクトリーは自分のキットで作り、`dsl(model, kit)` はそのモデルの DSL を返し、その文は `kit` で作られます（`dsl(model)` は既定のキットを使います）。

`legacyModels`（`LegacyGraph`、`LegacyDigraph`、`LegacySubgraph`）は 3.x のクラスで、既定属性の文をすべてグラフごとに一組の既定値にまとめます。`ts-graphviz/legacy` はすべてのファクトリーでこれを使います（[DOT の文の順序](./01-dot-dsl.md#dot-の文の順序)を参照）。これらを使って手で組み立てるときは、サブグラフもレガシーのクラスになるように `createModelKit(legacyModels)` で作ってください。これらは非推奨で、v5 で削除されます。

独自クラス、型付きのキット、型の拡張については、[ts-graphvizの拡張](./05-extending-ts-graphviz.md)を参照してください。

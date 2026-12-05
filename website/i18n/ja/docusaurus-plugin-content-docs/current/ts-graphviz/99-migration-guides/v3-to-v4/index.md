---
description: |-
  ts-graphviz のプロジェクトを v3 から v4 へアップグレードします。属性値の意味が明示的になったこと（リテラルテキスト、escString、htmlLike）、エラーが安定したコードで報告されること、モデルコンテキストがモデルキットになったこと、Dot モデルの変更、AST・アダプター・React の各パッケージの変更点を説明します。
---
# v3 から v4 への移行

v4 は、3.x 系の API レビューの結果を反映したリリースです。属性値は何を意味するかが明示的になり、エラーは識別できるようになり、モデルクラスはインポートの順序に依存しなくなり、AST は整理されました。ファクトリー API でグラフを組み立てるプログラムは `node`、`edge`、`subgraph` の呼び出しをそのまま使えますが、ファクトリーはグラフの DOT DSL を返すようになりました。DSL は属性の読み方が異なり、モデルのメンバーはモデルに残ります。まずセクション 1 から読んでください。このガイドは、既存のコードに影響しうるすべての変更を、領域ごとに、対応方法とともに挙げます。

要件：**Node.js 22 以降**（Node.js 20 はサポートが終了しました）、および TypeScript を使う場合は **TypeScript 5.0 以降**（バージョニングポリシーの *対応する TypeScript のバージョン* を参照）。

## 1. ファクトリーは DOT DSL を返す

`digraph()`、`graph()`、`strict.*`、`withModelKit().*` は、モデルの代わりにグラフの **DOT DSL** を返します。コールバックと、DSL からたどり着くものもすべて同じです。DSL は DOT の語彙だけを持ちます。文の `node`、`edge`、`subgraph`、`graph` はメソッドで、**属性はその名前のプロパティ**です。それ以外には `addComment`、ノードの `port`、`$$type` があります。**モデルのその他のメンバーはモデルにあり**、`modelOf(x)` でモデルを得られます。モデルはデータを持つだけです（`node()`、`edge()`、`subgraph()`、`graph()` はモデルのメソッドではなくなりました）。

**グラフの属性名は DOT の文を書き込みます。** グラフやサブグラフの DSL では、`g.rankdir = 'LR'` は、DOT のその行と同じく、実行した位置に、実行するたびに `rankdir = "LR";` を書き込みます（グラフ属性の代入で、`statements` の中の `AttributeAssignmentModel` です。Graphviz では後の代入が前の代入を上書きします）。`g.rankdir` を読むか `delete g.rankdir` すると、コード `TSG_ERR_WRITE_ONLY_PROPERTY` を持つ `TypeError` を投げ、`undefined` を代入すると、コード `TSG_ERR_INVALID_ATTRIBUTE_ASSIGNMENT` を持つ `TypeError` を投げます。既定のクラスのグラフやサブグラフの DSL をスプレッドしたり列挙したりしても、その属性は得られなくなりましたが、例外にはなりません。`{ ...g }` と `JSON.stringify(g)` は `{}` になり、`Object.keys(g)` は `[]` になり、`'rankdir' in g` は `false` です。属性はモデル（`modelOf(g)`）の `getAttribute` と `getAttributeNames` で読んでください。グラフの属性を最初に設定するプログラムは、以前と同じようにレンダリングされます（`toDot` は、グラフ自身の属性があった位置に代入を書き出します）。属性を読む、削除する、または変更するために同じ属性を 2 回設定するプログラムは、動作が変わります。

```ts
import { digraph, modelOf, toDot } from 'ts-graphviz';

// 3.x: g.rankdir = 'LR'; ... g.rankdir === 'LR'; delete g.rankdir;
const G = digraph('G', { rankdir: 'LR' }, (g) => {
  g.node('a');
  g.label = 'G'; // label = "G"; here
});
modelOf(G).getAttribute('rankdir'); // 'LR': the last assignment of rankdir
modelOf(G).removeAttribute('rankdir'); // removes every assignment of rankdir
toDot(G); // digraph "G" { "a"; label = "G"; }
```

`ts-graphviz/legacy` は 3.x の意味を保ちます。属性名はグラフ自身の属性で、読み取りも削除もできます。

**グラフの属性は、そのグラフ属性の代入です。** 代入は書かれた位置にある文で、別の表はありません。`getAttribute(key)` はそのキーの最後の代入です（`graph [...]` リストのものではありません）。そのため、`fromDot('digraph { rankdir=LR; a }').getAttribute('rankdir')` は 3.x と同じく `'LR'` です。`setAttribute` はそのキーの最初の代入を設定して残りを削除し（または本体の先頭に代入を追加し）、`removeAttribute` はすべての代入を削除します。各代入は `statements` にあります。

```ts
import { fromDot, isAttributeAssignmentModel } from 'ts-graphviz';

const g = fromDot('digraph { rankdir=LR; a; rankdir=TB }');
const rankdir = g.statements
  .filter(isAttributeAssignmentModel)
  .findLast((s) => s.key === 'rankdir')?.value; // 'TB', as Graphviz resolves it
```

グラフ、その DOT、読み戻したグラフは同じ文を持ちます。`ts-graphviz/legacy` の `fromDot` は 3.x の読み方を保ちます（どの代入もグラフ自身の属性になります）。`ts-graphviz` に渡した `legacyModels` のクラスも同じです（`fromDot(source, { convert: { models: legacyModels } })`、`withModelKit(legacyModels)`）。これらのクラスは属性を表に保つので、代入はグラフ自身の属性を設定します。その属性は `getAttribute` で読め、DSL でも読み取りと削除ができます。

**意味が変わった名前。** DSL では、`id`、`comment`、`size` はその名前の Graphviz の属性です。同じ名前のモデルのメンバーは `modelOf(x)` にあります。

| 3.x（ファクトリーが返すもの） | v4 |
| --- | --- |
| `node.id`（ノードの名前） | `modelOf(node).id`（`node.id` は Graphviz の `id` 属性） |
| `g.id` | `modelOf(g).id` |
| `x.comment = '...'`（DOT のコメント） | `x.addComment('...')`（`x.comment` は Graphviz の `comment` 属性。セクション 15 を参照）。呼び出すたびにコメントが追加されます。置き換えるには、`addComment` が返したものを取っておき、先に `modelOf(x).removeComment(...)` に渡してください |
| `g.size`（属性の数） | `modelOf(g).getAttributeNames().length`（`g.size` は Graphviz の `size` 属性） |

その他の変更のほとんどは TypeScript が報告しますが、この 3 つはコンパイルが通ってしまうので、`\.id\b`、`\.comment\b`、`\.size\b` で検索してください。

**その他の変更：**

| 3.x | v4 |
| --- | --- |
| `g.set('rankdir', 'LR')`、`g.get('rankdir')` | グラフ自身の属性：ファクトリーの引数（`digraph('G', { rankdir: 'LR' })`）、`modelOf(g).setAttribute(...)`、`modelOf(g).getAttribute(...)`（セクション 14 を参照）。`g.rankdir = 'LR'` は、実行した位置にグラフ属性の代入を書き込みます（上記の「グラフの属性名は DOT の文を書き込みます」を参照） |
| `node.attributes.set('label', 'A')` | `node.label = 'A'`（または `modelOf(node).setAttribute(...)`） |
| `node.attributes.delete('label')` | `delete node.label` または `node.label = undefined` |
| `g.attributes.node.set('shape', 'box')` | `g.node({ shape: 'box' })`（他の文より前に） |
| `node.port('p')` | `node.port('p')`（変更なし） |
| `g.nodes`、`g.getNode('a')`、`g.addNode(n)` | `modelOf(g).getNodes()`、`modelOf(g).getNodes('a')[0]` など。DSL ではなくモデルです（`dsl(m)` でモデルの DSL を得られます）。`getNodes` についてはセクション 16 を参照 |
| 自分のクラスのメソッド、`g.myMethod()` | `modelOf(g).myMethod()` |
| `new Digraph().node('a')`、`fromDot(src).node('a')` | `dsl(new Digraph()).node('a')`、`fromDot(src, { dsl: true }).node('a')` |
| `node()` / `edge()` をオーバーライドするカスタムクラス | 作られるものを変えるには、キットに自分のクラスを渡します。または `addNode` / `addEdge` / `addSubgraph` をオーバーライドします。DSL はキットが作ったものを渡してこれらを呼びます。自分の `node()` は `modelOf(g).node()` です |
| DSL とそのモデルの比較（`===`） | `false` です。DSL は DSL と比べる（1 つのモデルと 1 つのキットに対して DSL は 1 つです）か、`modelOf()` を使ってください |

`modelOf(dsl)` はモデルを、`dsl(model)` は DSL を返します。DSL は、モデルと、その文がモデルを作るのに使うモデルキット（セクション 4 を参照）を合わせたものです。`dsl(model)` は既定のキットで作り、`dsl(model, kit)` は `kit` で作り、ファクトリーと `{ dsl: true }` を付けた `fromDot` は自分のキットの DSL を返します。`toDot`、`fromModel`、アダプターの `toBlob`、`@ts-graphviz/react` の `createRoot({ container })` / `fromElement(element, { container })` は、どちらも受け取ります。モデルの型ガード（`isNodeModel` など）は、DSL に対しては false です。DSL はモデルではないためです。DSL は `$$type` で絞り込む（`if (s.$$type === 'Node')`）か、`modelOf(x)` を確かめてください。DSL そのものはモデルの型ではないので、モデルの型が求められる場所（`new Dot([modelOf(g)])` や `RootGraphModel` 型の引数など）には `modelOf(g)` を渡してください。`{ ...node }`、`Object.keys(node)`、`JSON.stringify(node)` は属性を列挙します。`String(g)` は動きません。`toString` も属性名だからです。

## 2. 文字列はリテラルテキスト。DOT の構文は明示して使う

3.x では、モデルに入れた文字列は、バックスラッシュをそのまま通して DOT に書き出されていました。そのため `\N` や `\l` は Graphviz での意味を保ち、括弧の釣り合った `<…>` の形の文字列は HTML ライクなラベルとして書き出されていました。v4 では次のようになります。

- ただの `string` は**リテラルテキスト**です。`toDot` はそれを完全にエスケープし、`fromDot` は同じテキストを返します。JavaScript の改行（`'\n'`）は改行です。
- `escString(text)` は Graphviz の escString であることを示します。`\N`、`\G`、`\l`、`\n` などは意味を保ちます。
- `htmlLike(markup)` は HTML ライクなラベルであることを示します。マークアップは `<` と `>` が釣り合っている必要があります。

| 3.x | v4 |
| --- | --- |
| `label: 'line1\\nline2'`（リテラルのバックスラッシュと n） | `label: 'line1\nline2'` または `escString('line1\\nline2')` |
| `label: '\\N'`（ノード名への置換） | `label: escString('\\N')` |
| `label: '<<b>bold</b>>'` | `label: htmlLike('<b>bold</b>')` |
| `renderHTMLLike(...)` が返す文字列（React） | `htmlLikeFromElement(...)` は `HTMLLikeValue` を返します。それを属性に渡すか、マークアップが必要なら `.value` を使います |

`isEscString` / `isHTMLLike` は、この 2 種類の型ガードです。解析時には、`\\` と `\"` はリテラルの文字になり、それ以外のバックスラッシュのシーケンスは `escString` になり、`<…>` は `htmlLike` の値になります。

数値と真偽値は双方向で型が付きます。`width=1.5` は数値の `1.5` に、`fixedsize=true` は `true` に解析され（数値の表記が正確な場合だけです。`001`、`1.`、`.5`、2^53 を超える整数は文字列のままです）、そのような値は再び引用符なしで書き出されます。

## 3. エラー：安定した `code` を持つ標準の型

エラーに共通の独自の基底クラスはありません。ライブラリが意図して発生させるエラーはすべて、当てはまる標準の型（`SyntaxError`、`RangeError`、`TypeError`、`SecurityError` という名前の `DOMException`、`Error`）に、`@ts-graphviz/common` がエクスポートする `ERROR_CODES` の `code`（接頭辞は `TSG_ERR_`）を付けたものです。コードが安定した契約です。メッセージはどのリリースでも変わる可能性があります。

```ts
import { fromDot, isTsGraphvizError } from 'ts-graphviz';

const source = 'digraph { a -> }';

try {
  fromDot(source);
} catch (e) {
  if (isTsGraphvizError(e) && e.code === 'TSG_ERR_DOT_SYNTAX') {
    // e is a DotSyntaxError (a SyntaxError) with location information
  }
}
```

| 状況 | v4 が投げるもの | `code` |
| --- | --- | --- |
| DOT を解析できない | `DotSyntaxError`（`SyntaxError`） | `TSG_ERR_DOT_SYNTAX` |
| パーサーが別の理由で失敗した（`cause` を参照） | `Error` | `TSG_ERR_PARSE_FAILED` |
| DOT が解析の上限（`maxInputSize`、`maxASTNodes`、`maxNestingDepth`、`maxHtmlNestingDepth`、`maxEdgeChainDepth`）を超えた | `limit` がオプションの名前を示す `DotSyntaxError` | `TSG_ERR_DOT_SYNTAX` |
| `toDot` / `fromModel` が `maxASTNodes` より大きい AST を組み立てた | `ASTNodeCountExceededError`（`RangeError` になりました） | `TSG_ERR_AST_NODE_COUNT_EXCEEDED` |
| テキストの中のヌル文字 | `RangeError` | `TSG_ERR_NUL_CHARACTER` |
| 釣り合っていない HTML ライクなマークアップ | `RangeError` | `TSG_ERR_INVALID_HTML_LIKE` |
| `ArrowType.build()` に、Graphviz にない形、0 個または 5 個以上の形、あるいは他の形の後の最後に `none` を渡した | `RangeError` | `TSG_ERR_INVALID_ARROW` |
| 端点が 2 つ未満のエッジ、または不正な端点 | `TypeError`（以前はただの `Error`） | `TSG_ERR_INVALID_EDGE_TARGETS` |
| `:` で区切った部分が 3 つを超える、または 3 つ目がコンパスポイントではない文字列のエッジ端点（`'a:b:c:d'`、`'a:p:north'`。3.x は余分な部分を捨てていました） | `TypeError` | `TSG_ERR_INVALID_EDGE_TARGETS` |
| コンパスポイントが十個のどれでもなく、空でもないエッジ端点（`{ id: 'a', compass: 'x' }`、`fromDot` で読んだ `a -> b:n:0`）、エッジを作るとき。空のコンパスポイントは Graphviz と同じくコンパスポイントなしを意味します | `TypeError` | `TSG_ERR_INVALID_EDGE_TARGETS` |
| `:` を含むポート | `TypeError` | `TSG_ERR_INVALID_PORT` |
| リンク、id、ターゲットの属性（`URL`、`href`、`target`、それらの `edge`/`head`/`label`/`tail` の形式、`id`）の改行、設定したとき、`fromDot` で読んだとき、`toDot` / `fromModel` で書き出したとき（アダプターの `attributes` オプションでは `RangeError`、`TSG_ERR_INVALID_OPTION`） | `RangeError` | `TSG_ERR_INVALID_ATTRIBUTE_VALUE` |
| `Graph`、`Node`、`Edge` 以外の属性リストの種類 | `TypeError` | `TSG_ERR_INVALID_ATTRIBUTE_LIST_KIND` |
| キーが文字列でない、または値が `null` / `undefined` のグラフ属性の代入 | `TypeError` | `TSG_ERR_INVALID_ATTRIBUTE_ASSIGNMENT` |
| サブグラフへのエッジが `maxEdgeTargets` を超える数のノードに届く | `RangeError` | `TSG_ERR_EDGE_TARGET_COUNT_EXCEEDED` |
| ノードやモデルに対するコンバーター / プリンターのプラグインがない | `Error` | `TSG_ERR_NO_PLUGIN` |
| 自分自身を含む AST やモデル（`stringify`、`toModel`、`fromModel`、`toDot`） | `TypeError` | `TSG_ERR_CYCLIC_STRUCTURE` |
| 共有されたノードオブジェクトに `maxSharedNodes` を超える回数到達した | `RangeError` | `TSG_ERR_SHARED_NODE_COUNT_EXCEEDED` |
| `fromDot` にモデルを持たない AST ノードを渡した | `TypeError` | `TSG_ERR_UNCONVERTIBLE_AST` |
| グラフのないソースの `fromDot` | `Error` | `TSG_ERR_NO_GRAPH` |
| 複数のグラフがあるソースの `fromDot` | `Error` | `TSG_ERR_MULTIPLE_GRAPHS` |
| ブラウザーでのアダプター | `Error` | `TSG_ERR_UNSUPPORTED_ENVIRONMENT` |
| Graphviz のコマンドが失敗した | `CommandExecutionError`（`Error`） | `TSG_ERR_COMMAND_FAILED` |
| Graphviz の出力が `maxOutputSize` を超えた | `RangeError` | `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` |
| アダプターのオプションが型や範囲の外にある | `TypeError` / `RangeError` | `TSG_ERR_INVALID_OPTION` |
| コンストラクター、ファクトリー、DSL の文が、どのシグネチャにも合わない引数で呼び出された（セクション 17） | `TypeError` | `TSG_ERR_INVALID_ARGUMENTS` |
| `sanitize`（したがってアダプター）が DOT を拒否した | `SecurityError` という名前の `DOMException` | `TSG_ERR_UNSAFE_DOT` |

`error.message` で判定していたコードは、`error.code` で判定してください。

## 4. モデルクラス：`ModelKit` が `ModelsContext` を置き換える

3.x は、`ts-graphviz` がインポートされたときに共有の `RootModelsContext` オブジェクトを埋めていました。そのため、`@ts-graphviz/core` と `@ts-graphviz/ast` はインポートの順序に依存していました。v4 では次のようになります。

- モデルクラスの組は**モデルキット**になりました。クラスと、そこからモデルを作る操作をまとめたものです。

  | 3.x | v4 |
  | --- | --- |
  | `ModelsContext` | `ModelKit`（クラスだけなら `ModelClasses`） |
  | `@ts-graphviz/common` の `createModelsContext(...)` | `@ts-graphviz/core`（または `ts-graphviz`）の `createModelKit(...)` |
  | `RootModelsContext`、`registerDefault()` | `defaultModelKit`（凍結済み）。インポート時に共有の状態を変更するものはありません |
  | `withContext(...)` | `withModelKit(...)` |

- キットは `createDigraph`、`createGraph`、`createSubgraph`、`createNode`、`createEdge` で作ります。これらは作るだけです。返されたものは、追加する（`addNode`、`addEdge`、`addSubgraph`）までどのグラフにも入っておらず、`createEdge` は端点が参照するノードを追加しません。
- DSL の文は、その DSL のキットで作り、グラフに追加します。`dsl(model)` は、グラフがどのクラスで作られていても既定のキットで作ります。他のクラスで作るには、キットを渡してください（`dsl(model, kit)`）。第 2 引数がそれ以外のものだと、`code: 'TSG_ERR_NOT_A_MODEL_KIT'` の `TypeError` になります。
- キットには `Dot` クラスがあります（セクション 5 を参照）。`createModelKit` は、省いたクラスを補います。
- `@ts-graphviz/ast` の `toModel(ast, { models })` は、`models` が**必須**になりました（このパッケージは自分のクラスを持ちません）。`defaultModelKit` か `createModelKit({...})` を渡してください。`fromDot(source, { convert: { models } })` は、これまでどおりクラスの一部だけを受け取れます。
- `ModelClasses` のコンストラクターの型は、実際のシグネチャを使います。コンストラクターに互換性のないカスタムクラスは、実行時に驚かされる代わりに、型エラーになります。
- グラフは状態だけを持ちます。`createNode`、`createEdge`、`createSubgraph`、`with` は、`GraphBase` の `models` メンバーとともにグラフから削除されました。グラフはキットを知らず、追加されたものをそのまま保持します。

  | 3.x | v4 |
  | --- | --- |
  | `g.createNode('a')` | `g.addNode(new Node('a'))`、または DSL で `g.node('a')` |
  | `g.createEdge([a, b])` | `g.addEdge(new Edge([a, b]))`、または DSL で `g.edge([a, b])` |
  | `g.createSubgraph('s')` | `g.addSubgraph(new Subgraph('s'))`、または DSL で `g.subgraph('s')` |
  | `g.with({ Node: MyNode })` の後に `g.createNode('a')` | `const kit = createModelKit({ Node: MyNode })` の後に `g.addNode(kit.createNode('a'))`。DSL では `withModelKit({ Node: MyNode })` |

  `add*` メソッドは何も返さないので、`create*` の結果を使っていた場所では、モデルを変数に取っておいてください。`LegacyDigraph` や `LegacyGraph` は、サブグラフにレガシーのクラスを与えなくなりました。`createModelKit(legacyModels)` か `new LegacySubgraph()` で作ってください。
- グラフの型は、モデルの型の代わりに属性のスキーマを受け取ります：`GraphBaseModel<T, K, S>`、`RootGraphModel<S>`、`SubgraphModel<S>`、および各クラス（`Digraph<S>`、`Subgraph<S>` など）。`getNodes`、`getEdges`、`getSubgraphs` などの検索は、キットのクラスが何であっても、モデルのインターフェース（`NodeModel<S>` など）で型付けされます。キットと DSL は、クラスで型付けされたままです。
- コアのモデルの空の基底クラスだった `DotObject` は削除されました。`instanceof DotObject` の代わりに、モデルの種類を確かめてください。型ガード（`isNodeModel`、`isRootGraphModel` など）や `$$type` は、その種類のどのモデルも受け付けます（見るのは `$$type` と、ノードの `id` のようないくつかのフィールドで、すべてのメンバーではありません）。コアのクラスのインスタンスが必要な場所では、`instanceof Node` などのコアのクラスを使ってください。モデルではないのに（`$$type` がない）`DotObject` を継承していた独自のクラスは、どちらでも認識されません。自分のクラスの `instanceof` で確かめてください。そのようなクラスは、何も継承しないか、それが表すコアのクラスを継承するようにします。

## 5. `Dot` モデルと対称な変換

DOT のソース（コメントと、1 つ以上のルートグラフ）は、それ自身のモデルを持ちます：`DotModel` / `Dot` クラス（`graphs`、`addGraph`、`removeGraph`、`comment`）。

- `fromModel(rootGraph)` は `Graph` の AST ノードを返します（3.x：それを包む `Dot`）。`fromModel(dot)` は `Dot` ノードを返します。
- `toModel(dotAst, { models })` は、すべてのグラフを持つ `DotModel` を返します（3.x：ルートグラフのモデル）。
- `toDot(rootGraph)` は変更なしで、`DotModel` も受け付けます。
- パーサーは、0 個を含め、任意の数のルートグラフを受け付けます（3.x はちょうど 1 つを要求していました）。
- `fromDot(source)` は、ソースのただ 1 つのルートグラフを返します。複数のグラフがあるソースは `TSG_ERR_MULTIPLE_GRAPHS` を、グラフのないソースは `TSG_ERR_NO_GRAPH` を投げます。すべてを読むには、新しい `fromDotAll(dot, options?)` を使います。これは配列を返します（グラフのないソースでは空）。文書全体には `toModel(parse(source), { models })` を使ってください。

## 6. 属性グループ：`comment` は 1 つ

`node.attributes.comment` と `edge.attributes.comment` は削除されました。モデルそのものにコメントを付けてください（`node.addComment(...)`。モデルでも DSL でも使えます。セクション 15 を参照）。Graphviz の `comment` *属性* には影響しません（DSL では `node.comment`、モデルでは `setAttribute('comment', ...)`）。

## 7. 生成された属性の型

`@ts-graphviz/common` の属性のキー、そのドキュメント、値の型は、Graphviz のドキュメントから生成されています。

- 追加：`radius`（エッジ）、`beautify`、`linelength`、`oneblock`、`tooltip`（グラフ）、`bb`、`cluster`（クラスター）、`cluster`（サブグラフ）。削除：`mosek`。
- `tailclip` は `boolean` です（以前は `Point`）。`tail_lp` は `Point` です（以前は `string`）。
- `ArrowType`（`arrowhead`、`arrowtail`）は、[Graphviz の表](https://graphviz.org/doc/info/arrows.html)でそれぞれの形が取る修飾子だけを受け取ります。`ldot`、`ocrow`、`none` で終わる 2 つの形の名前（`dotnone`）は型エラーです。3 つや 4 つの形の名前は `ArrowType.build()` で作ります。これは形を 1 つずつ検査します：`ArrowType.build('obox', 'ltee', 'vee')`。変わった名前を見つけるには、`arrowhead` と `arrowtail` で検索してください。

**グローバルな型の拡張は削除されました。** `declare module '@ts-graphviz/common'` で拡張していた `$` インターフェース（`Attribute.$keys`、`Attribute.$types`、`EdgeAttributeKey.$values` とその他の `*AttributeKey.$values`、`Style.$styleItem`、`Color.$colors`、`ArrowType.$shape`、`Compass.$values` など）、`$keywords`、`$keywordsValidation`、`$exclude` インターフェースはなくなり、`.values` のエイリアス（`EdgeAttributeKey.values`、`Compass.values` など）もなくなりました。型そのものがユニオンです。独自の属性と値の型はスキーマに入れます。スキーマは 1 つのキットのモデルだけを型付けします。

```ts no-check
// 3.x
import { $keywords } from '@ts-graphviz/common';
declare module '@ts-graphviz/common' {
  export namespace GraphAttributeKey {
    export interface $values extends $keywords<'hoge'> {}
  }
  export namespace Attribute {
    export interface $keys extends $keywords<'hoge'> {}
    export interface $types { hoge: string }
  }
}
const g = digraph((g) => { g.hoge = 'fuga'; });

// v4
const schema = defineSchema({ graph: { hoge: attr<string>() } });
const { digraph } = withModelKit({ schema });
const g = digraph((g) => { g.hoge = 'fuga'; });
```

`declare module` で拡張していた値の列挙（`Style.$styleItem`、`Color.$colors`、`ArrowType.$shape` など）は、スキーマの `types: { style: values.extend('my-style') }`（または `color`、`arrowType` など）になります。引数で渡した名前は実行時にも残り、`sanitize` とアダプターに届きます。型引数（`values.extend<'my-style'>()`）は型を付けるだけです。`ArrowType.build` は Graphviz が描く形だけを受け取ります。Graphviz には独自の矢印の形がないためです。`ArrowType.$shape` で拡張していた名前は、スキーマが `arrowType` を拡張している属性（`types: { arrowType: values.extend('myarrow') }`）に文字列として書きます。コードの中の `declare module '@ts-graphviz/common'` を検索してください。`$keywords` のインポートはもうコンパイルできませんが、それをインポートしないブロックはコンパイルが通り、何も追加しません。`PackMode` は、綴りの誤っていた `PickMode` 名前空間を参照しなくなり、その名前空間はなくなりました。AST の `AttributeASTNode` と `AttributeASTProperties` は、DOT と同じく、既定で任意の文字列をキーに取ります（`AttributeASTNode<T extends string = string>`）。

## 8. `@ts-graphviz/ast`

- 葉ノード（`Literal`、`Attribute`、`Comment`、`NodeRef`）は `children` を持たず、`ASTBaseNode` を直接継承します。`ASTBaseParentNode` は文のコンテナーだけのものです。`NodeRefList` は参照を `refs` に持ち、`ASTChildNode<T>` はそれに対しては `NodeRefASTNode` に、葉に対しては `never` に解決されます。`location` は、パーサーの外では（`null` ではなく）存在しません。`createElement` は 3 引数の形のままです。
- `*ASTPropaties` 型の綴りは `*ASTProperties` になりました。
- **グラフは中身を順序どおりに保ちます**：`GraphBaseModel.statements` は、ノード、エッジ、サブグラフを追加された順に並べ、`toDot` はその順に書き出します（先頭の既定属性リストの後に。他の文の後に追加された既定属性リストは文の 1 つで、その位置に書かれます）。すべてのノード、次にサブグラフ、次にエッジ、という順ではなくなりました。ノードの順序は Graphviz のレイアウトに影響するので、`fromDot` で読んだ DOT は、ソースと同じようにレンダリングされるようになりました。`node()` と `edge()` を交互に呼ぶプログラムは、その順序の DOT を得ます。`GraphBaseModel` を直接実装するカスタムクラスは、`statements`、`addAttributeList`、`removeAttributeList` を追加する必要があります。`ModelKit`、`GraphBaseModel`、`RootGraphModel`、`SubgraphModel`、コンストラクターの型、モデルのファクトリーは、モデルクラスを表す省略可能な型引数を取ります（`ModelTypes`。`createModelKit` / `withModelKit` / `convert.models` を指定した `fromDot` が推論します）。そのため、カスタムクラスは `node()`、`edge()`、`subgraph()` とそのコールバックの型に現れます。カスタムクラスを使わないコードから見える型は以前と同じです。既定属性の文もその位置を保ちます（セクション 13）。
- `parse` と、`fromDot` の `parse` の `startRule` オプションは、`as` という名前になり、結果はそれで型付けされます（`ParseResultByRule[R]`。ユニオンを渡すと結果のユニオンになります）：`parse(s, { startRule: 'Edge' })` → `parse(s, { as: 'Edge' })`、`fromDot(s, { parse: { startRule: 'Node' } })` → `fromDot(s, { parse: { as: 'Node' } })`。`startRule` は非推奨のまま使えますが、v5 で削除されます。
- `DotSyntaxError` は `location`（`offset`、`line`、`column` を持つ `{ start, end }`）を持ちます。エラーが特定の位置にない場合（`maxInputSize` や `maxASTNodes` を超えた入力）は `undefined` です。また `limit` も持ちます。これはソースが上限を超えた解析オプション（`'maxInputSize'`、`'maxASTNodes'`、`'maxNestingDepth'`、`'maxHtmlNestingDepth'`、`'maxEdgeChainDepth'`）で、その他の構文エラーでは `undefined` です。パーサーが拒否する DOT は、すべて同じコード `TSG_ERR_DOT_SYNTAX` を持ちます。大きすぎる、または深すぎるソース（そのように報告するか、信頼できる入力に対してそのオプションを引き上げます）と構文エラーを区別するには、`limit` を読んでください。`code`、`location`、`limit` が契約です。メッセージの文面と `cause`（パーサーの内部エラー）は契約ではなく、どのリリースでも変わる可能性があるので、位置や上限を `cause` から読まないでください。
- 文の中のコメントは解析され、最も近いノードに `leadingComments` / `trailingComments` / `danglingComments` として保たれます。AST ノードのすべてのプロパティをたどるコードは、これらの `Comment` ノードの配列にも出会うようになります。`;` のない文の位置は、最後のトークンで終わります。
- **エッジの端点は Graphviz にあるものだけです**：`EdgeTargetASTNode` は、`NodeRef`（`a:p`）、`NodeRefList`（`a:p, b`。カンマ区切りのリストで、ポートは保たれます）、または `Subgraph`（`{ a b }`、任意の文を持つ `subgraph s { ... }`。端点はその中のすべてのノードです）です。`NodeRefGroup` はなくなりました。`{a b}` は `Node` 文を持つ無名の `Subgraph` として解析され、そのポートは Graphviz が常に無視していたものです。`toDot` は、ポートやコンパスポイントを持つモデルのグループをカンマ区切りのリストとして書き出すので、ポートは Graphviz に届くようになりました（`{...}` の中では黙って捨てられていました）。ポートのないグループは、これまでどおり `{a b}` と書かれます。パーサーは、カンマ区切りのリスト（`a, b -> c`、`a, b [shape=box];`）とエッジの端点としてのサブグラフも読み、`;` のないエッジの位置は、その後の空白を含まなくなりました。
- `Literal` の `quoted: boolean | 'html'` は、`kind: 'bare' | 'quoted' | 'html'`（`LiteralKind`）に置き換えられました：`quoted: false` → `kind: 'bare'`、`quoted: true` → `kind: 'quoted'`、`quoted: 'html'` → `kind: 'html'`。以前のフィールドは、文字列がどう書かれるか（引用符なしか引用符付きか。Graphviz はどちらも同じように読みます）と、それが何であるか（HTML ライクな値）を混ぜており、`if (literal.quoted)` は HTML の文字列に対しても真でした。
- 引用符付きの `Literal` は、ソースの生のテキスト（エスケープシーケンスはそのまま）を持ち、`stringify` はそれをそのまま書き戻します。エスケープとその解除は、モデル ⇄ AST の変換で行われます。
- `stringify` が引用符なしの `Literal`（3.x の `quoted: false`）を引用符なしで書くのは、それが 1 つの ID である場合だけです。DOT のキーワード（`edge`、`Node` など）、文字が続く数値（`1abc`）、空文字列、空白や `$` を含む値、その他 1 つの識別子や数値ではないテキストは、引用符付きで書かれます。3.x もこれらのほとんどを引用符付きにしていましたが、キーワード、文字が続く数値、`$` を含む識別子はそのまま書いていました。Graphviz はキーワードを文の始まりとして、`1abc` を 2 つの ID として、`$` を構文エラーとして読みます。
- `parse` と `fromDot` は、引用符なしの識別子の中の `$` を読まなくなりました。`a$b`、`$x`、`label=x$y` は、Graphviz にとって構文エラーであるのと同じく、`$` の位置を指す `DotSyntaxError`（`TSG_ERR_DOT_SYNTAX`）になります。3.x はこれらを ID として読み、Graphviz がそれを拒否していました。このような ID は引用符で囲んでください（`"a$b"`）。モデルの ID と値は、`toDot` がすでに引用符で囲みます。
- 出力の `maxNestingDepth` オプションは削除されました。`stringify` はどの深さの AST も書き出します。解析の `maxNestingDepth` オプション（既定は 100）は変更ありません。

気づくかもしれないパーサーの修正：すべてのコンパスポイントが解析されます（`ne`、`sw`、`c`、`_`、およびコンパスポイントとしての `a:n`）。引用符なしの識別子は、任意の非 ASCII 文字を含められます。引用符付き文字列の中の生の改行は、`stringify` を経ても残ります。

## 9. `@ts-graphviz/adapter`

- **`toBlob` は最初にソースを `sanitize` で検査します**（`@ts-graphviz/ast` のもので、このパッケージはアダプターの依存になりました）。Graphviz にファイルを読ませる DOT（`image`、`shapefile`、`imagepath`、`fontpath`、`stylesheet`、xdot の描画プログラム、フォントのパス、`<IMG>`）、相対リンク、`http`、`https`、`mailto` 以外のリンクを書かせる DOT、PostScript、イメージマップ、`plain`、JSON、XML の出力に生のテキストを入れる DOT（ただの名前ではないフォント名、未知の `style` の値、空白を含む色、制御文字、名前の中の改行）、そして `ismap` と、検査されていない出力フォーマット（たとえば `vml`、`fig`）は拒否されます。そのような DOT は `SecurityError` という名前の `DOMException`（コードは `TSG_ERR_UNSAFE_DOT`）で reject され、解析できない DOT は、`dot` からの `CommandExecutionError` の代わりに `DotSyntaxError` で reject されます。`sanitize` が有効なとき、コマンドはパーサーが書き出し直したソースを受け取ります。アプリケーションが自分の画像をレンダリングする場合や、Graphviz のエラーメッセージに頼っている場合は、`sanitize: false` を渡してください。そのときソースは解析されず、そのまま Graphviz に届き、解析できない DOT は `dot` からの `CommandExecutionError` で失敗します。パーサーの上限を引き上げるには、`sanitize: { maxASTNodes: … }` として渡してください。
- **`toStream` と `toFile` は `toBlob` に置き換えられました**。これは同じオプションを受け取り、`dot` が成功してから出力を `Blob` として返します。その `type` はフォーマットのメディアタイプ（`image/svg+xml`、`image/png` など）で、よく知られたメディアタイプがないフォーマットでは空です。

  ```ts
  // v3
  const stream = await toStream(dot, { format: 'svg' });
  stream.pipe(process.stdout);
  await toFile(dot, './result.svg', { format: 'svg' });

  // v4
  import { writeFile } from 'node:fs/promises';
  import { Writable } from 'node:stream';

  const blob = await toBlob(dot, { format: 'svg' });
  await blob.stream().pipeTo(Writable.toWeb(process.stdout));
  await writeFile('./result.svg', blob.stream());
  ```

  アダプターはもうファイルを書きません。パスを選ぶのはアプリケーションの仕事です（Deno では `--allow-write` が不要です）。Node.js のストリーム API には `Readable.fromWeb(blob.stream())` を使ってください。
- `ts-graphviz/adapter` の `toBlob` はモデルも受け付け、代わりに `toDot` を呼びます。
- コマンドの失敗は、DOT ソースをコマンドに書き込めなかった場合も含め、`CommandExecutionError`（`command`、`exit.code`、`exit.signal`、`exit.stderr`、`cause`）で reject されます。
- `-G`/`-N`/`-E` の属性値は、そのまま渡されます（3.x は、空白を含む値をリテラルの引用符で囲んでいました）。fdp の `grid` と `oldAttractive` は Graphviz の既定に従います（grid は有効、古い引力は無効）。
- ブラウザー用のエントリーは、実際の `Options` で型付けされています。

## 10. `@ts-graphviz/react`

- React 19.3 以降が必要です（`react-reconciler` 0.34）。
- `useDigraph`、`useGraph`、`useSubgraph`、`useNode`、`useEdge` は削除されました。コンポーネントはレンダラーのホスト要素で、レンダラーは React がコミットするときにモデルを追加します。`<Digraph>`、`<Subgraph>`、`<Node>`、`<Edge>` をレンダリングし、モデルは `ref` で、囲んでいるグラフのモデルは `useCurrentGraph()` で取得してください。
- グラフの文は、再レンダリング（子の並べ替え、挿入、削除）をまたいでも要素のツリーに従い、StrictMode、Suspense、破棄されたレンダリングが、文を二重に追加したり残したりすることはなくなりました。
- コンテナーモードでは、再レンダリングは、レンダラーが以前に追加した文だけを置き換えます。コンテナーにすでにあった文は先頭に残ります。モデルはルートのモデルキット（`models` オプション。なければ既定のクラス）が作り、グラフの `addNode` / `addEdge` / `addSubgraph` で追加されます。コンテナー自身のクラスは、その中に何がレンダリングされるかを決めません。
- `renderToDot` は `fromElement` に置き換えられました。これはモデルで解決されます。ルートグラフを持つ 1 つの `Dot` モデル、または渡された `container`（グラフのモデル。`digraph()` が返すような DSL が渡された場合もモデルです）です。テキストには `toDot(await fromElement(element))` と書いてください。これは、トランジション、遅延された値、`use` で読むデータを含め、その要素について React の仕事がなくなるまで待ち、捕捉されなかったエラーそのもので reject されます。`timeout` は `signal` に置き換えられました（時間の上限には `AbortSignal.timeout(ms)`。指定しなければ上限はありません）。

  ```tsx
  // Before
  const dot = await renderToDot(<MyGraph />, { timeout: 5000 });
  // After
  const dot = toDot(
    await fromElement(<MyGraph />, { signal: AbortSignal.timeout(5000) }),
  );
  ```

- `root.render()` は、React のルートの `render()` と同じく、何も返しません。React はその少し後にレンダリングします。結果には `onRenderComplete(models)` を、エラーには `onUncaughtError` / `onCaughtError` / `onRecoverableError` を使う（これらは `error: unknown` を受け取ります）か、1 つの結果を待つために `fromElement` を使ってください。`render()` はオプションを受け取りません。

  ```tsx
  // Before
  const root = createRoot();
  await root.render(<MyGraph />);
  const models = root.getTopLevelModels();
  // After
  const root = createRoot({
    onRenderComplete: (models) => { /* ... */ },
    onUncaughtError: (error) => { /* ... */ },
  });
  root.render(<MyGraph />);
  ```

- コンテナーがない場合、最上位に複数のルートグラフを置けます。
- `createRoot` と `fromElement` は `models` オプションを受け取ります。
- このレンダラーは React のセカンダリレンダラーです。React DOM と並べて使え、コンテキストは一方のレンダラーからもう一方へは渡りません。
- `<Digraph strict>` / `<Graph strict>` は strict グラフをレンダリングします。
- `renderHTMLLike` は `htmlLikeFromElement` に、`RenderHTMLLikeOptions` は `HtmlLikeFromElementOptions` に名前が変わりました。これは `HTMLLikeValue` を返します（セクション 2 を参照）。

  ```tsx
  // Before
  const label = renderHTMLLike(<dot:b>bold</dot:b>);

  // After
  const label = htmlLikeFromElement(<dot:b>bold</dot:b>);
  ```

- `createLabelContext` / `readLabelContext` は、React のプロバイダーが使えないラベルのコンポーネントに、値を上から渡します。
- 0.12 と同じく、`htmlLikeFromElement`（したがって JSX の `label`）は文字列をテキストとして書き出します。テキストの子は `&`、`<`、`>` を実体参照にして書かれ、属性値はさらに `"` も実体参照にします。マークアップは、文字列（`<dot:td>{'<b>x</b>'}</dot:td>`）ではなく、要素（`<dot:td><dot:b>x</dot:b></dot:td>`）として書いてください。
- `<dot:port>` は削除されました。HTML ライクなラベルにはポートの要素がなく、Graphviz はその出力を拒否していました。`port` 属性を使ってください：`<dot:td port="p">`。
- `htmlLikeFromElement` は、警告をログに出して空のラベルを返す代わりに、例外を投げます。`maxDepth` を超えると `RangeError`、循環したツリー、HTML ライクなラベルにない要素（`<div>`、`<span>` など）、名前ではない属性名、子の中にある React 要素ではないオブジェクトには `TypeError` です。コンポーネントからのエラーは握りつぶされなくなりました。

## 11. 動作の小さな修正

- DSL の `subgraph('')` は、空の id を持つサブグラフを見つけるか作ります（3.x は新しい無名のサブグラフを作っていました）。`edge(targets, null)` は `null` を無視します。
- `fromModel` は、空文字列であるグラフやサブグラフの id を保ちます。空の `Dot` の `stringify` は `''` を返します。
- `ts-graphviz/ast` と `ts-graphviz/adapter` は、`moduleResolution: node10` でも解決されます（`typesVersions`）。

## 12. 読み取り専用のモデルの型

`@ts-graphviz/common` には、モデルの読み取り専用のビューがあります：`ReadonlyNodeModel`、`ReadonlyEdgeModel`、`ReadonlySubgraphModel`、`ReadonlyRootGraphModel`、`ReadonlyDotModel`、`ReadonlyAttributeListModel`、`ReadonlyAttributes`、それらのユニオン `AnyReadonlyDotObjectModel`、値の型 `DotValue`（`string | number | boolean | EscStringValue | HTMLLikeValue`）。これらは読み取りに必要なもの（id、`size` / `values` / `get(key)` としての属性、グラフの中身）だけを持つので、どのモデルもこれらに当てはまります。組み込みのモデル、`@ts-graphviz/core` のクラス、自分のモデルクラスのいずれもです。

- **読み取る側は、どのモデルも受け取ります。** `toDot`、`fromModel` / `FromModelConverter`（`@ts-graphviz/ast`）、`ts-graphviz/adapter` の `toBlob` のモデル入力（`DotInput`）は、`DotObjectModel` の代わりに `AnyReadonlyDotObjectModel`（またはその DOT DSL。セクション 1 を参照）を受け取ります。どのモデルもこれまでどおり受け付けられます。`$$type` だけを持つオブジェクト（`{ $$type: 'Node' }` など）は、もうコンパイルできません。
- **エッジの端点は読み取り専用の参照です。** `NodeRef` は `ReadonlyNodeModel | ForwardRefNode` です（3.x：`NodeModel | ForwardRefNode`）。エッジは端点のノードの id だけを使うので、どのノードモデルも端点になれます。`edge.targets` を読むと、読み取り専用のノードが得られます。端点のノードを変更するには、グラフから検索してください（`graph.getNodes(target.id)`）。タプル型にキャストしたノードの配列（`nodes as EdgeTargetTuple`）は、もうコンパイルできません。代わりにノードのタプルにキャストしてください（`nodes as [NodeModel, NodeModel]`）。
- **未知の値に対する型ガードは、読み取り専用の型に絞り込みます。** `unknown` に対する `isNodeModel(value)` は `ReadonlyNodeModel` を与えます（3.x：`NodeModel`。`DotObjectModel` のような他のオブジェクト型に対しては、その型と `ReadonlyNodeModel` の交差型）。`isEdgeModel`、`isSubgraphModel`、`isRootGraphModel`、`isDotModel`、`isAttributeListModel` も同様です。この検査は `$$type` といくつかのフィールドを見るもので、書き込み可能なモデルを他のオブジェクトと区別できません。モデルを渡した場合、型ガードは元の型を保ちます。`AnyDotObjectModel`（または自分のクラスのユニオン）に対して `isNodeModel` は `NodeModel`（または自分のノードクラス）に絞り込み、`models.filter(isNodeModel)` はこれまでどおり `NodeModel[]` です（`unknown[]` に対しては `ReadonlyNodeModel[]`）。未知の値から書き込み可能なモデルが必要な場合は、モデルを作った場所で取っておくか、そのグラフから id で検索してください。

任意のノード（またはグラフ）を受け取って読むだけの関数を書くには、引数を読み取り専用の型にします。

```ts
import type { ReadonlyNodeModel, ReadonlyRootGraphModel } from 'ts-graphviz';

function describe(node: ReadonlyNodeModel): string {
  return `${node.id}: ${String(node.getAttribute('label') ?? '')}`;
}

function countNodes(graph: ReadonlyRootGraphModel): number {
  return graph.getNodes().length;
}
```

ノードを変更する関数は、これまでどおり `NodeModel`（または自分のクラス）を受け取ります。

読み取り専用の型が示すのは、それを受け取る関数がモデルを変更しないということだけです。これは TypeScript が検査するもので、実行時には検査されません。モデルは凍結されていません。`toDot(g)` は `g` をそのままにし、その後も `g` は以前と同じように変更できます。読み取り専用のモデルを、変更するために書き込み可能な型へキャストし直さないでください。

## 13. 既定属性の文はその位置を保つ

DOT では、既定属性の文（`node [...]`、`edge [...]`）は、その後に書いたものにだけ適用されます。`graph [...]` は、どこに書かれていてもグラフ自身の属性を設定し、その後に続くサブグラフの既定値も設定します。3.x は、これらをすべてグラフごとに 1 組の既定値（`attributes.node` など）にまとめ、先頭に書き出していました。そのため、他の文の後に与えた既定値は、その前にあるものにも適用されていました。v4 は、それぞれを書かれた位置に保ちます。

```ts
import { digraph } from 'ts-graphviz';

digraph((g) => {
  g.node('a');
  g.node({ shape: 'box' }); // 3.x: a is a box too; v4: only what follows
  g.node('b');
});
```

- 変わるもの：他の文の後に与えた既定値（DSL では `g.node({ ... })`、`g.edge({ ... })`、`g.graph({ ... })`。モデルでは `addAttributeList`）と、同じ種類の文を複数持つ DOT ソースを `fromDot` で読んだ場合（ソースと同じようにレンダリングされるようになりました）。すべての既定値を他の文より前に（または `attributes.node.set(...)` で）与え、その後には与えないプログラムは、以前と同じようにレンダリングされます。先頭の既定値はすべての文に適用されます。既定値が他の文の後にも与えられている場合、それはその後に続くものについて、先頭の既定値を上書きします。
- グラフ（またはサブグラフ）全体のノードやエッジの既定値には、他のどの文よりも前に既定属性の文を追加し、返されたものを取っておいてください。それは先頭に残るので、それへの変更は全体に適用されます。ただし、後の既定属性の文やオブジェクト自身の属性が上書きしている場所は除きます。

  ```ts
  import { digraph } from 'ts-graphviz';

  digraph((g) => {
    const nodes = g.node({}); // the first statement: the graph's defaults
    g.node('a');
    nodes.shape = 'box'; // a is a box too
  });
  ```

  他のどの文よりも前に追加された、同じ種類の既定属性の文は、すべてこの同じ先頭の既定値に加わります。そのため、それらを上書きする「後の文」にはなりません。モデルでは、他の文が追加される前に呼んだ `addAttributeList('Node', {})` が同じことをします。`fromDot` で読んだグラフにはすでに文があるので、そのような既定値は DOT ソースの先頭に書いてください。`graph [...]` は異なります。グラフの属性も文だからです（グラフ属性の代入。下記）。先頭の `graph [...]` はそれらより前に書かれるので、同じキーの代入のほうが後の文になります（`g.graph({ bgcolor: 'red' }); g.bgcolor = 'gray';` は `graph [ bgcolor = "red"; ]; bgcolor = "gray";` を書き出します。3.x は属性を先に書いていました）。代入の後に追加された `graph [...]` は、その代入の後の文になります。
- 3.x の出力を保つには、`ts-graphviz/legacy`（3.x のクラスと 3.x の DOT の読み方を使った同じ API）からインポートしてください。モデルクラスとして `legacyModels` を渡すと（`withModelKit(legacyModels)`、`fromDot(source, { convert: { models: legacyModels } })`）、既定属性の文をマージし、どのグラフ属性の代入も、先頭に書かれるグラフ自身の属性にします（下記）。もう一度宣言されたノードは、この場合も最初のものを置き換えます（セクション 16）。どちらも非推奨で、v5 で削除されます。
- `addAttributeList(kind, attributes)` は、追加したリストを返します（DSL の `g.node({ ... })` はその DSL を返します）。取っておけば後からその既定値を変更でき、`removeAttributeList` に渡せばその文を取り除けます。
- `graph.attributes` は非推奨で、v5 で削除されます。これは先頭の既定値だけを指します。代わりに既定属性の文を書いてください。
- グラフ属性の代入（本体にある `bgcolor=gray;`）もその位置を保ち、`statements` の中の `AttributeAssignmentModel` になります。Graphviz はこれを書かれた位置の `graph [bgcolor=gray]` として読み、`toDot` はその位置に `bgcolor = "gray";` として書き戻します。3.x はどの代入も、先頭に書かれるグラフ自身の属性にしていたので、`a; graph [bgcolor=red]; bgcolor=gray` は赤でレンダリングされました。DSL と `fromDot` については[セクション 1](#1-ファクトリーは-dot-dsl-を返す)を参照してください。

## 14. 属性：すべてのオブジェクトに、DOM の名前で

属性を持つオブジェクトは、すべて自分で属性を持ち、メソッドは DOM の `Element` の名前を取ります。3.x は、ノードとエッジの属性を `attributes` に分けて持ち、メソッドには `Map` にならった名前を付けていました。

| 3.x | v4 |
| --- | --- |
| `node.attributes.set('label', 'A')`、`edge.attributes.set(...)` | `node.setAttribute('label', 'A')`、`edge.setAttribute(...)` |
| `g.set(key, value)`、`g.get(key)`（グラフ、サブグラフ、属性リスト） | `g.setAttribute(name, value)`、`g.getAttribute(name)` |
| `delete(key)` | `removeAttribute(name)` |
| （なし） | `hasAttribute(name)` |
| `values` | `getAttributeNames()`（と `getAttribute`） |
| `apply(オブジェクトまたはエントリー)` | `setAttributes(オブジェクトまたはエントリー)` |
| `clear()` | `removeAttributes()` |
| `size` | `getAttributeNames().length` |

- 3.x の名前と `node.attributes` / `edge.attributes` は、非推奨のまま使えますが、v5 で削除されます。ノードやエッジの `attributes` は、そのノードやエッジ自身を変更します。どちらも同じ属性を指します。
- 属性の書き込み方をオーバーライドするクラスは、`setAttribute` をオーバーライドします。すべての書き込み（`setAttributes`、コンストラクター、DSL、コンバーター、非推奨の `set` と `apply`）はそこを通り、すべての読み取りは `getAttribute` を通ります。3.x で `set`、`apply`、`get` をオーバーライドしていたクラスは、`setAttribute` か `getAttribute` に移してください。グラフとサブグラフにはもう一つ入口があります。DSL で書かれたグラフ属性の代入（`g.rankdir = 'LR'`）と `fromDot` が読んだ代入は、`setAttribute` ではなく `addAttributeAssignment` で追加されます（表を持つレガシーのクラスでは `setAttribute` を通ります）。すべての書き込みを見る必要があるグラフのクラスは、両方をオーバーライドしてください。コンストラクターに渡された属性は、オブジェクト自身のフィールド（ノードの `id`、エッジの検査済みの `targets`）が設定された後に設定されます。
- 自分で実装するモデル（コアのクラスからではないもの）は、新しいメソッドを持ちます。読み取り専用の型（`ReadonlyNodeModel` など）は、`getAttribute`、`hasAttribute`、`getAttributeNames` を通して読みます。
- `AttributesGroup`（と `AttributesGroupModel` 型）は非推奨です。これを作るものはもうありません。
- DOT DSL では、属性はプロパティのままです（`a.label = 'A'`）。メソッドはモデルにあります（`modelOf(a).setAttribute(...)`）。

## 15. コメント：どのオブジェクトにも付けられるモデル

どのオブジェクトも、1 つの `comment` 文字列の代わりに、種類と位置を持つコメントを同じ方法で受け取ります。

| 3.x | v4 |
| --- | --- |
| `node.comment = 'start'` | `node.addComment('start')`（種類を選ぶには `{ kind: 'Block' }` など） |
| （捨てられていた） | `node.addComment('note', { position: 'trailing' })`：文の後、同じ行に |
| （なし） | `g.addComment('end', { position: 'end' })`：グラフ、サブグラフ、DOT ソースの本体の末尾に |
| `node.comment`（読み取り） | `node.comments`：各コメントの `text`、`kind`、`position` |
| `node.comment = undefined` | `node.removeComment(comment)` |

- `comment` は非推奨のまま使えますが、v5 で削除されます。これは最初の先頭コメントを読み書きします（設定してもそのコメントの種類は保たれます）。アクセサーになったので、`delete node.comment` では消えません。`undefined` を設定してください。`Dot` の `comment` は、すべてのコメントを改行でつないだものを読みます。
- `toModel` と `fromDot` は、すべてのコメントをその位置に保ちます。文の前のコメントはその文の先頭コメントに、文が終わる行にあるコメントはその文の末尾コメントになり、最後の文の後にあるコメントは本体のものになります。3.x は、文の直前のコメントを保ち、それ以外を捨てていました。`fromDot` の後に `comment` を読み、2 行下の文のコメントや、文ごとに 1 つのコメントを期待していたコードは、代わりに `comments` を読んでください。
- `fromModel` の `commentKind` オプションは、種類を持たないコメント（`comment` で設定されたものや、種類なしで追加されたもの）の書き方を決めます。

## 16. ノードは複数回宣言できる

DOT では、`a [color=red]; b; a [shape=box]` は `a` を 2 度宣言し、Graphviz は両方の属性を適用します。3.x は id ごとに 1 つのノードを持っていました。`fromDot` は `a` の最後の文を保ち（`color` は失われ）、`addNode` はその id のノードを置き換え、DSL の `node('a')` はすでにあるノードを返していました。v4 は、宣言をそれぞれ書かれた位置に、別々のノードモデルとして保ちます。サブグラフも同様です。

| 3.x | v4 |
| --- | --- |
| `g.getNode('a')` | `g.getNodes('a')[0]`（`getNodes` は、その id のすべての宣言を順に返します） |
| `g.getSubgraph('s')` | `g.getSubgraphs('s')[0]` |
| `g.nodes`、`g.edges`、`g.subgraphs` | `g.getNodes()`、`g.getEdges()`、`g.getSubgraphs()`（毎回新しい配列）。`getNodes()` は、同じ id を持つ複数の宣言も含め、すべての宣言を返します |
| `g.addNode(new Node('a'))` はすでにある `a` を置き換えます | `a` の宣言をもう 1 つ、末尾に追加します |
| `g.removeNode('a')` | `a` のすべての宣言を取り除きます。`g.removeNode(node)` はその 1 つを取り除きます |
| `g.node('a')` はすでにある `a` を返します | DSL では `a` をもう一度宣言します。すでにあるものは `dsl(modelOf(g).getNodes('a')[0])` で取得します |

- `toDot(fromDot(source))` は、宣言をそれぞれ元の位置に書き戻すので、ソースと同じようにレンダリングされます。
- `@ts-graphviz/react` では、`<Node>` はそれぞれ別の宣言です。2 つの要素や、1 つのコンテナー上の 2 つのルートが同じ id を持つ場合もそうです。
- レガシーのモデル（`legacyModels`）は、id ごとに 1 つのノードを保ち、非推奨の `getNode` と `getSubgraph` を持ちます。別のノードと同じ id で追加されたノードは、その代わりになります。`ts-graphviz/legacy` の `fromDot` と DSL は、3.x と同じく、もう一度宣言されたノードやサブグラフを最初のものに加えます。`ts-graphviz` の `fromDot` に `legacyModels` を渡した場合、もう一度宣言されたノードは最初のものを置き換えます。
- `@ts-graphviz/react` では、v4 のクラスのグラフにレンダリングしてください。`legacyModels` のグラフでは、レンダリングされたノードは、グラフにある同じ id のノードの代わりになり、レンダリングされたノードがなくなっても元のノードは戻りません。

## 17. 引数は位置で読まれる

3.x は、ルートグラフとサブグラフのコンストラクター、ファクトリー（`digraph`、`graph`、`strict.*`）、DSL の文の引数を型で見つけていたので、引数をどの順序でも受け取り、余分な引数は捨てていました。`digraph('G', 'H')` はグラフ `G` を作り、`g.subgraph(callback, 'id')` も動きました。v4 は引数を位置で、シグネチャの順に読みます。ID、属性、コールバック（ルートグラフのコンストラクターではオプション）の順で、どれも省略できます（`undefined` か `null` がその位置を埋めます）。DSL の文では、型は位置を埋める `undefined` も `null` も受け付けないので、位置を埋められるのは実行時だけです。それも、`node` に要る ID と `edge` に要るターゲットより後の位置に限ります（`subgraph` は ID に `undefined` か `null` を受け取り、名前のないサブグラフを作ります）。`undefined` が型検査を通るのは、コールバックを省く最後の引数としてだけです。どのシグネチャにも合わない呼び出しは、コード `TSG_ERR_INVALID_ARGUMENTS` の `TypeError` を投げます。受け取る引数なしで呼び出した `node()`、`edge()`、`graph()` も同じで、これらは以前 `undefined` を返していました。TypeScript はこれらの呼び出しをすでに拒否していました。

ルートグラフのコンストラクターと、キットの `createDigraph` / `createGraph` は、属性の後のオプションで `strict` を受け取ります。

| 3.x | v4 |
| --- | --- |
| `new Digraph('G', true, { label: 'x' })` | `new Digraph('G', { label: 'x' }, { strict: true })` |
| `new Digraph(true)` | `new Digraph(undefined, undefined, { strict: true })`、または DSL では `strict.digraph()` |
| `kit.createGraph('G', true)` | `kit.createGraph('G', undefined, { strict: true })` |

属性の前の真偽値は v4 でも動きますが、非推奨で、v5 で削除されます。`strict` 以外のプロパティを持つオプションは `TSG_ERR_INVALID_ARGUMENTS` を投げます。`Digraph` や `Graph` のコンストラクターをオーバーライドする独自のクラスと、`createDigraph` / `createGraph` を自分で書いたキットは、`fromDot`、`toModel`、ファクトリー、`@ts-graphviz/react` からオプションの形式を受け取ります。引数をそのまま渡す（`super(...args)`）か、2 番目の引数の真偽値の代わりに、3 番目の引数のオプションから `strict` を読んでください。

v4 でライブラリがそれぞれの信頼境界で何を保証するかは、[セキュリティモデル](../../11-advanced-topics/06-security-model.md)を参照してください。

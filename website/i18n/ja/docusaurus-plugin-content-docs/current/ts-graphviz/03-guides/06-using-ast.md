---
description: '@ts-graphviz/ast で DOT グラフを AST のレベルで操作します。'
---
# 抽象構文木（AST）の使用

高度なユースケースのために、`ts-graphviz/ast` モジュールは DOT 言語のグラフの抽象構文木（AST）を扱う API を提供しています。

## 利用可能な関数

以下の関数が提供されています。

- `fromModel`: **Model** を **AST** に変換します。
- `toModel`: **AST** を **Model** に変換します。
- `stringify`: **AST** を **DOT** 文字列に変換します。
- `parse`: **DOT** 文字列を **AST** に変換します。

![State Machine](./img/state-machine.svg)

:::note
`ts-graphviz` パッケージで提供されている `toDot` 関数は、`fromModel` と `stringify` の合成です。`fromDot` 関数は、`parse` と `toModel` の合成です。
:::

このモジュールは `sanitize` も提供しています。これは DOT 文字列をレンダリングの前に検査します（[信頼できない DOT の検査](#checking-untrusted-dot)を参照）。

## 例

### DOT 文字列を AST に解析する


```typescript
import { parse } from 'ts-graphviz/ast';

const ast = parse(`
  digraph example {
    node1 [
      label = "My Node",
    ]
  }
`);

console.log(JSON.stringify(ast, null, 2));
```

`ast` 変数には、DOT グラフの AST 表現が含まれており、プログラムから操作できます。

<details>
<summary>AST 構造を表示するにはクリックしてください</summary>

```json
{
  "location": {
    "start": {
      "offset": 3,
      "line": 2,
      "column": 3
    },
    "end": {
      "offset": 68,
      "line": 7,
      "column": 1
    }
  },
  "type": "Dot",
  "children": [
    {
      "location": {
        "start": {
          "offset": 3,
          "line": 2,
          "column": 3
        },
        "end": {
          "offset": 67,
          "line": 6,
          "column": 4
        }
      },
      "id": {
        "location": {
          "start": {
            "offset": 11,
            "line": 2,
            "column": 11
          },
          "end": {
            "offset": 18,
            "line": 2,
            "column": 18
          }
        },
        "value": "example",
        "kind": "bare",
        "type": "Literal"
      },
      "directed": true,
      "strict": false,
      "type": "Graph",
      "children": [
        {
          "location": {
            "start": {
              "offset": 25,
              "line": 3,
              "column": 5
            },
            "end": {
              "offset": 63,
              "line": 5,
              "column": 6
            }
          },
          "id": {
            "location": {
              "start": {
                "offset": 25,
                "line": 3,
                "column": 5
              },
              "end": {
                "offset": 30,
                "line": 3,
                "column": 10
              }
            },
            "value": "node1",
            "kind": "bare",
            "type": "Literal"
          },
          "type": "Node",
          "children": [
            {
              "location": {
                "start": {
                  "offset": 39,
                  "line": 4,
                  "column": 7
                },
                "end": {
                  "offset": 57,
                  "line": 4,
                  "column": 25
                }
              },
              "key": {
                "location": {
                  "start": {
                    "offset": 39,
                    "line": 4,
                    "column": 7
                  },
                  "end": {
                    "offset": 44,
                    "line": 4,
                    "column": 12
                  }
                },
                "value": "label",
                "kind": "bare",
                "type": "Literal"
              },
              "value": {
                "location": {
                  "start": {
                    "offset": 47,
                    "line": 4,
                    "column": 15
                  },
                  "end": {
                    "offset": 56,
                    "line": 4,
                    "column": 24
                  }
                },
                "value": "My Node",
                "kind": "quoted",
                "type": "Literal"
              },
              "type": "Attribute"
            }
          ]
        }
      ]
    }
  ]
}
```

</details>

どのノードにも `type` があります。パーサーが読んだノードにはソース上の `location` があり、`fromModel` や `createElement` が作ったノードにはありません。`Dot`、`Graph`、`Subgraph`、`Node`、`Edge`、`AttributeList` のノードは、文を `children` に持ちます。`Literal`、`Attribute`、`Comment`、`NodeRef` のノードは葉で、`children` を持ちません。

`Literal` には、`value` がどう書かれるかを示す `kind` があります。

| `kind` | DOT での書き方 | `value` |
| --- | --- | --- |
| `'bare'` | `node1` | 識別子または数値 |
| `'quoted'` | `"My Node"` | 引用符の間のテキスト。ソースに書かれたとおりで、エスケープシーケンスを含みます |
| `'html'` | `<<b>My Node</b>>` | 外側の `<` と `>` の間のマークアップ |

`stringify` が `'bare'` の値を引用符なしで書くのは、Graphviz がそれを 1 つの ID として読む場合だけです。つまり、キーワード（`node`、`edge`、`graph`、`digraph`、`subgraph`、`strict`。大文字と小文字は区別しません）ではない識別子か、数値です。手で組み立てた AST にあるそれ以外の値、たとえば `edge`、`1abc`、`a b` は引用符付きで書かれ、Graphviz はそれを同じ文字列として読みます。

### グラフの一部を解析する

既定では、`parse` は DOT ソース全体を読んで `Dot` ノードを返します。`as` オプションは読むルールを指定し、結果はそのルールで型付けされます。指定できるのは `'Graph'`、`'Subgraph'`、`'Node'`、`'Edge'`、`'AttributeList'`、`'Attribute'`、`'ClusterStatements'` です。

```typescript
import { parse } from 'ts-graphviz/ast';

const edge = parse('a -> b [color = red];', { as: 'Edge' });

console.log(edge.type); // 'Edge'
console.log(edge.targets.map((target) => target.type)); // ['NodeRef', 'NodeRef']
console.log(edge.children.map((child) => child.type)); // ['Attribute']
```

解析できないソースは `DotSyntaxError` を投げます。その `code` は `TSG_ERR_DOT_SYNTAX` で、`location` はエラーの位置です（`maxInputSize` や `maxASTNodes` のようにエラーに位置がない場合は `undefined`）。`parse` は、`maxInputSize` や `maxASTNodes` のような、信頼できない入力のための上限も受け取ります。上限を超えたソースは `DotSyntaxError` を投げ、その `limit` がオプションの名前を示します。

### AST を編集して DOT を書き出す

`stringify` は AST を DOT として書き出します。リテラルは `kind` が示すとおりに書かれるので、出力はソースの引用符の付け方を保ちます。

```typescript
import { parse, stringify } from 'ts-graphviz/ast';

const ast = parse('digraph { a [label = "A"]; a -> b; }');

for (const graph of ast.children) {
  if (graph.type !== 'Graph') continue;
  for (const statement of graph.children) {
    if (statement.type === 'Node') {
      statement.id.value = `n_${statement.id.value}`;
    }
  }
}

console.log(stringify(ast));
// digraph {
//   n_a [
//     label = "A";
//   ];
//   a -> b;
// }
```

`stringify` は、出力のオプションとして `indentStyle`（`'space'` または `'tab'`）、`indentSize`、`endOfLine`（`'lf'` または `'crlf'`）を受け取ります。

### AST とモデルを相互に変換する

`toModel` は AST からモデルを作ります。モデルを作るためのクラスが必要で、`models` オプションに渡します。`defaultModelKit` は ts-graphviz のクラスを、`createModelKit({ ... })` は独自のクラスを持つキットを与えます。

`Dot` ノードは `Dot` モデルになり、ソースのすべてのグラフを `graphs` に持ちます。

```typescript
import { defaultModelKit } from 'ts-graphviz';
import { parse, toModel } from 'ts-graphviz/ast';

const ast = parse('digraph G { a -> b; } graph H { c; }');
const dot = toModel(ast, { models: defaultModelKit });

console.log(dot.$$type); // 'Dot'
console.log(dot.graphs.map((g) => g.id)); // ['G', 'H']
console.log(dot.graphs.map((g) => g.directed)); // [true, false]
```

`fromModel` はその逆です。任意のモデル、またはその [DOT DSL](./01-dot-dsl.md) を受け取り、その種類の AST ノードを返します。

```typescript
import { digraph, modelOf } from 'ts-graphviz';
import { fromModel, stringify } from 'ts-graphviz/ast';

const G = digraph('G', (g) => {
  g.node('a', { label: 'A' });
  g.edge(['a', 'b']);
});

const ast = fromModel(G);
console.log(ast.type); // 'Graph'
console.log(ast.children.map((child) => child.type)); // ['Node', 'Edge']

const [a] = modelOf(G).getNodes();
console.log(stringify(fromModel(a)));
// "a" [
//   label = "A";
// ];
```

モデルの文字列はそのままのテキストで、引用符付きの `Literal` は DOT のソーステキストを持ちます。エスケープとその解除は `fromModel` と `toModel` の中で行われるので、一方を他方へ手でコピーしないでください。

## 信頼できない DOT の検査 {#checking-untrusted-dot}

Graphviz は、DOT ソースが名前を挙げたファイル（`image`、`shapefile` など）を読み、ソースが与えたリンクを出力に書き込みます。`sanitize(dot, options?)` はソースを解析し、ファイルを指す属性と、相対リンク、`http`、`https`、`mailto` 以外のリンクを、`SecurityError` という名前の `DOMException`（`code` は `TSG_ERR_UNSAFE_DOT`）で拒否し、検査済みのテキストを AST から書き出し直して返します。アダプターの `toBlob` は既定でこれを実行します（[グラフの画像レンダリング](./03-rendering-graphs-to-images.md#sanitizing-the-dot-source)を参照）。これは検査であって、サンドボックスではありません。何を対象とするかは[セキュリティモデル](../11-advanced-topics/06-security-model.md)に書かれています。

```typescript
import { sanitize } from 'ts-graphviz/ast';

console.log(sanitize('digraph { a [URL = "https://example.com/"]; }'));
// digraph {
//   a [
//     URL = "https://example.com/";
//   ];
// }

try {
  sanitize('digraph { a [image = "/etc/passwd"]; }');
} catch (e) {
  console.log(e instanceof DOMException && e.name); // 'SecurityError'
}
```

## アップグレード

リテラルの `quoted` や葉ノードの `children` を読んでいる、`parse` に `startRule` を渡している、または `models` なしで `toModel` を呼んでいるコードは、[移行ガイド](../99-migration-guides/v3-to-v4/index.md)を参照してください。

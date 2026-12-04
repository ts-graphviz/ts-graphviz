---
description: 使用 @ts-graphviz/ast 在 AST 级别操作 DOT 图。
---
# 使用抽象语法树（AST）

对于高级用例，`ts-graphviz/ast` 模块提供了一个 API 来处理 DOT 语言图的抽象语法树（AST）。

## 可用函数

提供了以下函数：

- `fromModel`：将 **Model** 转换为 **AST**。
- `toModel`：将 **AST** 转换为 **Model**。
- `stringify`：将 **AST** 转换为 **DOT** 字符串。
- `parse`：将 **DOT** 字符串转换为 **AST**。

![状态机](./img/state-machine.svg)

:::note
`ts-graphviz` 包提供的 `toDot` 函数是 `fromModel` 和 `stringify` 的组合。`fromDot` 函数是 `parse` 和 `toModel` 的组合。
:::

该模块还提供 `sanitize`，它在渲染之前检查 DOT 字符串（参见[检查不受信任的 DOT](#checking-untrusted-dot)）。

## 示例

### 将 DOT 字符串解析为 AST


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

`ast` 变量现在包含 DOT 图的 AST 表示，您可以通过编程方式对其进行操作。

<details>
<summary>点击查看 AST 结构</summary>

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

每个节点都有 `type`。解析器读出的节点带有在源码中的 `location`；`fromModel` 或 `createElement` 创建的节点没有。`Dot`、`Graph`、`Subgraph`、`Node`、`Edge` 和 `AttributeList` 节点把它们的语句保存在 `children` 中。`Literal`、`Attribute`、`Comment` 和 `NodeRef` 节点是叶子节点，没有 `children`。

`Literal` 有一个 `kind`，说明它的 `value` 如何书写：

| `kind` | 在 DOT 中 | `value` |
| --- | --- | --- |
| `'bare'` | `node1` | 标识符或数字 |
| `'quoted'` | `"My Node"` | 引号之间的文本，与源码中写的一致，包括转义序列 |
| `'html'` | `<<b>My Node</b>>` | 外层 `<` 和 `>` 之间的标记 |

只有当 Graphviz 把 `'bare'` 的值读作一个 ID 时，`stringify` 才不加引号地写出它：即不是关键字（`node`、`edge`、`graph`、`digraph`、`subgraph`、`strict`，不区分大小写）的标识符，或者数字。手工构建的 AST 中的其他值，例如 `edge`、`1abc` 或 `a b`，会加引号写出，Graphviz 把它读作相同的字符串。

### 解析图的一部分

默认情况下，`parse` 读取整个 DOT 源码并返回一个 `Dot` 节点。`as` 选项指定要读取的另一条规则，结果的类型由它决定：`'Graph'`、`'Subgraph'`、`'Node'`、`'Edge'`、`'AttributeList'`、`'Attribute'` 或 `'ClusterStatements'`。

```typescript
import { parse } from 'ts-graphviz/ast';

const edge = parse('a -> b [color = red];', { as: 'Edge' });

console.log(edge.type); // 'Edge'
console.log(edge.targets.map((target) => target.type)); // ['NodeRef', 'NodeRef']
console.log(edge.children.map((child) => child.type)); // ['Attribute']
```

无法解析的源码会抛出 `DotSyntaxError`，它的 `code` 是 `TSG_ERR_DOT_SYNTAX`，`location` 是错误的位置（当错误没有位置时为 `undefined`，例如 `maxInputSize` 和 `maxASTNodes`）。`parse` 还接受针对不受信任输入的限制，例如 `maxInputSize` 和 `maxASTNodes`；超过限制的源码会抛出 `DotSyntaxError`，它的 `limit` 给出该选项的名称。

### 编辑 AST 并写出 DOT

`stringify` 把 AST 写成 DOT。字面量按它的 `kind` 所示写出，因此输出保留源码的引号写法。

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

`stringify` 接受打印选项 `indentStyle`（`'space'` 或 `'tab'`）、`indentSize` 和 `endOfLine`（`'lf'` 或 `'crlf'`）。

### 在 AST 和模型之间转换

`toModel` 从 AST 创建模型。它需要用来创建模型的类，通过 `models` 选项传入：`defaultModelKit` 提供 ts-graphviz 的类，`createModelKit({ ... })` 提供带有您自己的类的套件。

`Dot` 节点会变成 `Dot` 模型，它在 `graphs` 中保存源码里的每一个图：

```typescript
import { defaultModelKit } from 'ts-graphviz';
import { parse, toModel } from 'ts-graphviz/ast';

const ast = parse('digraph G { a -> b; } graph H { c; }');
const dot = toModel(ast, { models: defaultModelKit });

console.log(dot.$$type); // 'Dot'
console.log(dot.graphs.map((g) => g.id)); // ['G', 'H']
console.log(dot.graphs.map((g) => g.directed)); // [true, false]
```

`fromModel` 的方向相反。它接受任意模型或其 [DOT DSL](./01-dot-dsl.md)，并返回对应种类的 AST 节点：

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

模型中的字符串是字面文本，而带引号的 `Literal` 保存的是 DOT 源码文本。转义和反转义在 `fromModel` 和 `toModel` 中进行，因此不要手工把一方复制到另一方。

## 检查不受信任的 DOT {#checking-untrusted-dot}

Graphviz 会读取 DOT 源码指名的文件（`image`、`shapefile` 等），并把源码给出的链接写入输出。`sanitize(dot, options?)` 解析源码，以名为 `SecurityError` 的 `DOMException`（`code` 为 `TSG_ERR_UNSAFE_DOT`）拒绝指向文件的属性，以及相对链接、`http`、`https` 和 `mailto` 以外的链接，并返回检查过的文本，该文本由 AST 重新打印而成。适配器的 `toBlob` 默认会运行它（参见[将图表渲染为图像](./03-rendering-graphs-to-images.md#sanitizing-the-dot-source)）。它是一项检查，而不是沙箱：它涵盖的范围见[安全模型](../11-advanced-topics/06-security-model.md)。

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

## 升级

如果您的代码读取字面量的 `quoted` 或叶子节点的 `children`、向 `parse` 传入 `startRule`，或在没有 `models` 的情况下调用 `toModel`，请参阅[迁移指南](../99-migration-guides/v3-to-v4/index.md)。

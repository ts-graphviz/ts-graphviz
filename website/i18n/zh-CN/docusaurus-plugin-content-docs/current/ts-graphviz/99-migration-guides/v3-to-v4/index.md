---
description: |-
  将您的 ts-graphviz 项目从 v3 升级到 v4。了解属性值如何变得明确（字面文本、escString、htmlLike）、错误如何以稳定的代码报告、模型上下文如何变成模型套件、Dot 模型有何变化，以及 AST、适配器和 React 包中的变化。
---
# 从 v3 迁移到 v4

v4 是落实 3.x 系列 API 评审结果的版本：属性值明确了自己的含义，错误变得可以识别，模型类不再依赖导入顺序，AST 也得到了整理。用工厂 API 构建图的程序可以保留 `node`、`edge` 和 `subgraph` 调用，但工厂现在返回图的 DOT DSL，它读取属性的方式不同，并且模型的成员留在模型上：请从第 1 节开始。本指南按领域列出可能影响现有代码的每一项变化，以及应对方法。

要求：**Node.js 22 或更高版本**（Node.js 20 已结束生命周期），对于 TypeScript 用户，还需要 **TypeScript 5.0 或更高版本**（参见版本控制策略中的 *支持的 TypeScript 版本*）。

## 1. 工厂返回 DOT DSL

`digraph()`、`graph()`、`strict.*` 和 `withModelKit().*` 返回图的 **DOT DSL** 而不是模型，回调以及您从 DSL 取得的一切也是如此。DSL 只有 DOT 的词汇：语句 `node`、`edge`、`subgraph` 和 `graph` 是方法，**属性是以其自身名称命名的属性（property）**，除此之外它还有 `addComment`、节点的 `port` 和 `$$type`。**模型的其他成员在模型上**，由 `modelOf(x)` 给出。模型只保存数据（`node()`、`edge()`、`subgraph()` 和 `graph()` 不再是模型的方法）。

**图的属性名写出 DOT 语句。** 在图或子图的 DSL 上，`g.rankdir = 'LR'` 每执行一次，就在执行的位置写出一条 `rankdir = "LR";`，正如 DOT 中的这一行（图属性赋值，即 `statements` 中的一个 `AttributeAssignmentModel`；在 Graphviz 中，后面的赋值会覆盖前面的）。读取 `g.rankdir` 或 `delete g.rankdir` 会抛出带有代码 `TSG_ERR_WRITE_ONLY_PROPERTY` 的 `TypeError`，赋值 `undefined` 会抛出带有代码 `TSG_ERR_INVALID_ATTRIBUTE_ASSIGNMENT` 的 `TypeError`。展开或枚举默认类的图或子图的 DSL 不再给出它的属性，也不会抛出异常：`{ ...g }` 和 `JSON.stringify(g)` 给出 `{}`，`Object.keys(g)` 给出 `[]`，`'rankdir' in g` 为 `false`；请用模型（`modelOf(g)`）上的 `getAttribute` 和 `getAttributeNames` 读取它们。先设置图的属性的程序会像以前一样渲染（`toDot` 把赋值写在原来自身属性所在的位置）；读取属性、删除属性或为了修改而把同一属性设置两次的程序则会发生变化：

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

`ts-graphviz/legacy` 保持 3.x 的含义：属性名是图自身的属性，可以读取和删除。

**图的属性就是它的图属性赋值**，即位于书写位置的语句；没有单独的表。`getAttribute(key)` 是该键的最后一条赋值（不是 `graph [...]` 列表中的），因此 `fromDot('digraph { rankdir=LR; a }').getAttribute('rankdir')` 与 3.x 一样为 `'LR'`；`setAttribute` 设置该键的第一条赋值并删除其余的赋值（或者在主体开头添加一条），`removeAttribute` 删除所有赋值。每条赋值都在 `statements` 中：

```ts
import { fromDot, isAttributeAssignmentModel } from 'ts-graphviz';

const g = fromDot('digraph { rankdir=LR; a; rankdir=TB }');
const rankdir = g.statements
  .filter(isAttributeAssignmentModel)
  .findLast((s) => s.key === 'rankdir')?.value; // 'TB', as Graphviz resolves it
```

图、它的 DOT 和读回的图具有相同的语句。`ts-graphviz/legacy` 的 `fromDot` 保持 3.x 的读法（每条赋值都是自身属性），传给 `ts-graphviz` 的 `legacyModels` 类也是如此（`fromDot(source, { convert: { models: legacyModels } })`、`withModelKit(legacyModels)`）：它们把属性保存在表中，因此赋值设置的是图自身的属性，`getAttribute` 读取它，DSL 也可以读取和删除它。

**含义改变的名称。** 在 DSL 上，`id`、`comment` 和 `size` 是同名的 Graphviz 属性；模型的同名成员在 `modelOf(x)` 上：

| 3.x（在工厂返回的对象上） | v4 |
| --- | --- |
| `node.id`（节点的名称） | `modelOf(node).id`（`node.id` 是 Graphviz 的 `id` 属性） |
| `g.id` | `modelOf(g).id` |
| `x.comment = '...'`（DOT 注释） | `x.addComment('...')`（`x.comment` 是 Graphviz 的 `comment` 属性；参见第 15 节）。每次调用都会添加一条注释：要替换一条注释，请保留 `addComment` 的返回值，并先把它传给 `modelOf(x).removeComment(...)` |
| `g.size`（属性的数量） | `modelOf(g).getAttributeNames().length`（`g.size` 是 Graphviz 的 `size` 属性） |

TypeScript 会报告其他大多数变化，但这三个仍然能通过编译，因此请搜索它们：`\.id\b`、`\.comment\b` 和 `\.size\b`。

**其他变化：**

| 3.x | v4 |
| --- | --- |
| `g.set('rankdir', 'LR')`、`g.get('rankdir')` | 图自身的属性：工厂的参数（`digraph('G', { rankdir: 'LR' })`）、`modelOf(g).setAttribute(...)`、`modelOf(g).getAttribute(...)`（参见第 14 节）；`g.rankdir = 'LR'` 会在执行的位置写出一条图属性赋值（参见上文的“图的属性名写出 DOT 语句”） |
| `node.attributes.set('label', 'A')` | `node.label = 'A'`（或 `modelOf(node).setAttribute(...)`） |
| `node.attributes.delete('label')` | `delete node.label` 或 `node.label = undefined` |
| `g.attributes.node.set('shape', 'box')` | `g.node({ shape: 'box' })`（在其他语句之前） |
| `node.port('p')` | `node.port('p')`（不变） |
| `g.nodes`、`g.getNode('a')`、`g.addNode(n)` | `modelOf(g).getNodes()`、`modelOf(g).getNodes('a')[0]` 等：是模型，不是 DSL（`dsl(m)` 给出模型的 DSL）；`getNodes` 参见第 16 节 |
| 您的类自己的方法，`g.myMethod()` | `modelOf(g).myMethod()` |
| `new Digraph().node('a')`、`fromDot(src).node('a')` | `dsl(new Digraph()).node('a')`、`fromDot(src, { dsl: true }).node('a')` |
| 重写 `node()` / `edge()` 的自定义类 | 把您的类交给套件以改变所创建的内容，或者重写 `addNode` / `addEdge` / `addSubgraph`，DSL 会用套件创建的内容调用它们；您的 `node()` 是 `modelOf(g).node()` |
| 把 DSL 与它的模型比较（`===`） | `false`：请把 DSL 与 DSL 比较（一个模型和一个套件对应一个 DSL），或使用 `modelOf()` |

`modelOf(dsl)` 给出模型，`dsl(model)` 给出 DSL。DSL 是一个模型加上其语句用来创建模型的模型套件（参见第 4 节）：`dsl(model)` 用默认套件创建，`dsl(model, kit)` 用 `kit` 创建，工厂和带 `{ dsl: true }` 的 `fromDot` 给出它们自己套件的 DSL。`toDot`、`fromModel`、适配器的 `toBlob` 以及 `@ts-graphviz/react` 的 `createRoot({ container })` / `fromElement(element, { container })` 两者都接受。模型守卫（`isNodeModel` 等）对 DSL 返回 false，因为 DSL 不是模型：请用 `$$type` 收窄 DSL（`if (s.$$type === 'Node')`），或检查 `modelOf(x)`。DSL 本身不是模型类型，因此在类型要求模型的地方（例如 `new Dot([modelOf(g)])` 或类型为 `RootGraphModel` 的参数）请传入 `modelOf(g)`。`{ ...node }`、`Object.keys(node)` 和 `JSON.stringify(node)` 列出属性；`String(g)` 不起作用，因为 `toString` 也是一个属性名。

## 2. 字符串是字面文本；DOT 语法需要显式选择

在 3.x 中，放入模型的字符串写入 DOT 时反斜杠会原样通过，因此 `\N` 或 `\l` 保留它们在 Graphviz 中的含义，而形如 `<…>` 且括号配对的字符串会写成类似 HTML 的标签。在 v4 中：

- 普通的 `string` 是**字面文本**。`toDot` 会对它完全转义，`fromDot` 会返回相同的文本。JavaScript 的换行符（`'\n'`）就是换行。
- `escString(text)` 标记一个 Graphviz 的 escString：`\N`、`\G`、`\l`、`\n` 等保留它们的含义。
- `htmlLike(markup)` 标记一个类似 HTML 的标签。标记中的 `<`/`>` 必须配对。

| 3.x | v4 |
| --- | --- |
| `label: 'line1\\nline2'`（字面的反斜杠加 n） | `label: 'line1\nline2'` 或 `escString('line1\\nline2')` |
| `label: '\\N'`（节点名称替换） | `label: escString('\\N')` |
| `label: '<<b>bold</b>>'` | `label: htmlLike('<b>bold</b>')` |
| `renderHTMLLike(...)` 返回的字符串（React） | `htmlLikeFromElement(...)` 返回 `HTMLLikeValue`；把它传给属性，或用 `.value` 取得标记 |

`isEscString` / `isHTMLLike` 是这两种值的类型守卫。解析时，`\\` 和 `\"` 变成字面字符，其他任何反斜杠序列产生 `escString`，`<…>` 产生 `htmlLike` 值。

数字和布尔值在两个方向上都带类型：`width=1.5` 解析为数字 `1.5`，`fixedsize=true` 解析为 `true`（仅当数字写法精确时；`001`、`1.`、`.5` 和超过 2^53 的整数保持为字符串），这样的值会再次不加引号地写出。

## 3. 错误：带有稳定 `code` 的标准类型

错误没有共同的自定义基类。库有意抛出的每个错误都是合适的标准类型（`SyntaxError`、`RangeError`、`TypeError`、名为 `SecurityError` 的 `DOMException`、`Error`），并带有来自 `ERROR_CODES` 的 `code`（前缀 `TSG_ERR_`），`ERROR_CODES` 由 `@ts-graphviz/common` 导出。代码是稳定的契约；消息在任何版本中都可能改变。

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

| 情况 | v4 抛出 | `code` |
| --- | --- | --- |
| DOT 无法解析 | `DotSyntaxError`（`SyntaxError`） | `TSG_ERR_DOT_SYNTAX` |
| 解析器因其他原因失败（参见 `cause`） | `Error` | `TSG_ERR_PARSE_FAILED` |
| DOT 超过解析限制（`maxInputSize`、`maxASTNodes`、`maxNestingDepth`、`maxHtmlNestingDepth`、`maxEdgeChainDepth`） | `DotSyntaxError`，其 `limit` 给出该选项的名称 | `TSG_ERR_DOT_SYNTAX` |
| `toDot` / `fromModel` 构建的 AST 大于 `maxASTNodes` | `ASTNodeCountExceededError`（现在是 `RangeError`） | `TSG_ERR_AST_NODE_COUNT_EXCEEDED` |
| 文本中有空字符 | `RangeError` | `TSG_ERR_NUL_CHARACTER` |
| 类似 HTML 的标记不配对 | `RangeError` | `TSG_ERR_INVALID_HTML_LIKE` |
| 向 `ArrowType.build()` 传入 Graphviz 没有的形状、没有形状或多于四个形状，或在其他形状之后以 `none` 结尾 | `RangeError` | `TSG_ERR_INVALID_ARROW` |
| 端点少于两个的边，或格式错误的端点 | `TypeError`（以前是普通的 `Error`） | `TSG_ERR_INVALID_EDGE_TARGETS` |
| 以 `:` 分隔的部分多于三个，或第三部分不是方位点的字符串边端点（`'a:b:c:d'`、`'a:p:north'`；3.x 会丢弃多余的部分） | `TypeError` | `TSG_ERR_INVALID_EDGE_TARGETS` |
| 方位点既不是十个之一、也不为空的边端点（`{ id: 'a', compass: 'x' }`，或 `fromDot` 读到的 `a -> b:n:0`），在创建边时；空的方位点与 Graphviz 中一样表示没有方位点 | `TypeError` | `TSG_ERR_INVALID_EDGE_TARGETS` |
| 包含 `:` 的端口 | `TypeError` | `TSG_ERR_INVALID_PORT` |
| 链接、id 或 target 属性（`URL`、`href`、`target`、它们的 `edge`/`head`/`label`/`tail` 形式、`id`）中的换行，在设置时、由 `fromDot` 读取时或由 `toDot` / `fromModel` 写出时（在适配器的 `attributes` 选项中：`RangeError`、`TSG_ERR_INVALID_OPTION`） | `RangeError` | `TSG_ERR_INVALID_ATTRIBUTE_VALUE` |
| `Graph`、`Node`、`Edge` 以外的属性列表种类 | `TypeError` | `TSG_ERR_INVALID_ATTRIBUTE_LIST_KIND` |
| 键不是字符串，或值为 `null` / `undefined` 的图属性赋值 | `TypeError` | `TSG_ERR_INVALID_ATTRIBUTE_ASSIGNMENT` |
| 指向子图的边到达的节点多于 `maxEdgeTargets` | `RangeError` | `TSG_ERR_EDGE_TARGET_COUNT_EXCEEDED` |
| 某个节点或模型没有转换器 / 打印器插件 | `Error` | `TSG_ERR_NO_PLUGIN` |
| 包含自身的 AST 或模型（`stringify`、`toModel`、`fromModel`、`toDot`） | `TypeError` | `TSG_ERR_CYCLIC_STRUCTURE` |
| 共享的节点对象被到达的次数多于 `maxSharedNodes` | `RangeError` | `TSG_ERR_SHARED_NODE_COUNT_EXCEEDED` |
| 向 `fromDot` 传入没有对应模型的 AST 节点 | `TypeError` | `TSG_ERR_UNCONVERTIBLE_AST` |
| 对没有图的源码调用 `fromDot` | `Error` | `TSG_ERR_NO_GRAPH` |
| 对有多个图的源码调用 `fromDot` | `Error` | `TSG_ERR_MULTIPLE_GRAPHS` |
| 在浏览器中使用适配器 | `Error` | `TSG_ERR_UNSUPPORTED_ENVIRONMENT` |
| Graphviz 命令失败 | `CommandExecutionError`（`Error`） | `TSG_ERR_COMMAND_FAILED` |
| Graphviz 输出超过 `maxOutputSize` | `RangeError` | `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` |
| 适配器选项超出其类型或范围 | `TypeError` / `RangeError` | `TSG_ERR_INVALID_OPTION` |
| 调用构造函数、工厂或 DSL 语句时，参数不符合它的任何签名（第 17 节） | `TypeError` | `TSG_ERR_INVALID_ARGUMENTS` |
| `sanitize`（因而适配器）拒绝了 DOT | 名为 `SecurityError` 的 `DOMException` | `TSG_ERR_UNSAFE_DOT` |

按 `error.message` 匹配的代码应改为按 `error.code` 匹配。

## 4. 模型类：`ModelKit` 取代 `ModelsContext`

3.x 在导入 `ts-graphviz` 时填充一个共享的 `RootModelsContext` 对象，这使得 `@ts-graphviz/core` 和 `@ts-graphviz/ast` 依赖导入顺序。在 v4 中：

- 一组模型类现在是一个**模型套件**：这些类，以及用它们创建模型的操作。

  | 3.x | v4 |
  | --- | --- |
  | `ModelsContext` | `ModelKit`（仅指类时用 `ModelClasses`） |
  | `@ts-graphviz/common` 的 `createModelsContext(...)` | `@ts-graphviz/core`（或 `ts-graphviz`）的 `createModelKit(...)` |
  | `RootModelsContext`、`registerDefault()` | `defaultModelKit`（已冻结）；导入时不再有任何东西修改共享状态 |
  | `withContext(...)` | `withModelKit(...)` |

- 套件用 `createDigraph`、`createGraph`、`createSubgraph`、`createNode` 和 `createEdge` 创建。它们只负责创建：返回的内容在您添加（`addNode`、`addEdge`、`addSubgraph`）之前不属于任何图，并且 `createEdge` 不会添加其端点所引用的节点。
- DSL 的语句用该 DSL 的套件创建，并添加到图中。无论图是用什么类创建的，`dsl(model)` 都用默认套件创建：要用其他类创建，请传入套件（`dsl(model, kit)`）。第二个参数是其他任何东西时，会得到 `code: 'TSG_ERR_NOT_A_MODEL_KIT'` 的 `TypeError`。
- 套件有一个 `Dot` 类（参见第 5 节）；`createModelKit` 会补上您未指定的类。
- `@ts-graphviz/ast` 中的 `toModel(ast, { models })` 现在**必须**提供 `models`（该包没有自己的类）：请传入 `defaultModelKit` 或 `createModelKit({...})`。`fromDot(source, { convert: { models } })` 仍然可以只接受部分类。
- `ModelClasses` 中的构造函数类型使用真实的签名；构造函数不兼容的自定义类现在是类型错误，而不是运行时的意外。
- 图只保存状态：`createNode`、`createEdge`、`createSubgraph` 和 `with` 已从图中移除，`GraphBase` 的 `models` 成员也一并移除。图不知道套件，添加什么，它就保存什么。

  | 3.x | v4 |
  | --- | --- |
  | `g.createNode('a')` | `g.addNode(new Node('a'))`，或在 DSL 上用 `g.node('a')` |
  | `g.createEdge([a, b])` | `g.addEdge(new Edge([a, b]))`，或在 DSL 上用 `g.edge([a, b])` |
  | `g.createSubgraph('s')` | `g.addSubgraph(new Subgraph('s'))`，或在 DSL 上用 `g.subgraph('s')` |
  | `g.with({ Node: MyNode })`，然后 `g.createNode('a')` | `const kit = createModelKit({ Node: MyNode })`，然后 `g.addNode(kit.createNode('a'))`；对于 DSL 则用 `withModelKit({ Node: MyNode })` |

  `add*` 方法不返回任何内容，因此在原来使用 `create*` 结果的地方，请把模型保存在变量中。`LegacyDigraph` 或 `LegacyGraph` 不再把旧版的类赋予它的子图：请用 `createModelKit(legacyModels)` 或 `new LegacySubgraph()` 创建它们。
- 图的类型接受属性模式，取代原来的模型类型：`GraphBaseModel<T, K, S>`、`RootGraphModel<S>`、`SubgraphModel<S>` 以及各个类（`Digraph<S>`、`Subgraph<S>` 等）。无论套件的类是什么，`getNodes`、`getEdges`、`getSubgraphs` 和其他查找都以模型接口（`NodeModel<S>` 等）为类型；套件和 DSL 仍以类为类型。
- 核心模型的空基类 `DotObject` 已移除。请检查模型的种类，而不是 `instanceof DotObject`：守卫（`isNodeModel`、`isRootGraphModel` 等）或 `$$type` 接受该种类的任何模型（它们查看 `$$type` 和少数几个字段，例如节点的 `id`，而不是每个成员）；在需要核心类实例的地方，请使用 `instanceof Node` 和其他核心类。继承了 `DotObject` 却不是模型（没有 `$$type`）的自定义类，两者都识别不了：请用您的类的 `instanceof` 检查。这样的类现在不继承任何东西，或者继承它所代表的核心类。

## 5. `Dot` 模型和对称的转换

DOT 源码（注释以及一个或多个根图）有它自己的模型：`DotModel` / `Dot` 类（`graphs`、`addGraph`、`removeGraph`、`comment`）。

- `fromModel(rootGraph)` 返回 `Graph` AST 节点（3.x：包着它的 `Dot`）；`fromModel(dot)` 返回 `Dot` 节点。
- `toModel(dotAst, { models })` 返回保存每个图的 `DotModel`（3.x：根图模型）。
- `toDot(rootGraph)` 不变，并且也接受 `DotModel`。
- 解析器接受任意数量的根图，包括零个（3.x 要求恰好一个）。
- `fromDot(source)` 返回源码中唯一的根图：有多个图的源码会抛出 `TSG_ERR_MULTIPLE_GRAPHS`，没有图的源码会抛出 `TSG_ERR_NO_GRAPH`。要读取全部的图，请使用新的 `fromDotAll(dot, options?)`，它返回一个数组（对没有图的源码为空），或者对整个文档使用 `toModel(parse(source), { models })`。

## 6. 属性组：只有一个 `comment`

`node.attributes.comment` 和 `edge.attributes.comment` 已移除；请给模型本身添加注释（`node.addComment(...)`，在模型或 DSL 上均可；参见第 15 节）。Graphviz 的 `comment` *属性* 不受影响（在 DSL 上是 `node.comment`，在模型上是 `setAttribute('comment', ...)`）。

## 7. 生成的属性类型

`@ts-graphviz/common` 中的属性键、它们的文档和值类型是根据 Graphviz 文档生成的。

- 新增：`radius`（边）；`beautify`、`linelength`、`oneblock`、`tooltip`（图）；`bb`、`cluster`（集群）；`cluster`（子图）。移除：`mosek`。
- `tailclip` 是 `boolean`（以前是 `Point`）；`tail_lp` 是 `Point`（以前是 `string`）。
- `ArrowType`（`arrowhead`、`arrowtail`）只接受 [Graphviz 的表格](https://graphviz.org/doc/info/arrows.html)中每种形状所接受的修饰符：`ldot`、`ocrow` 以及以 `none` 结尾的双形状名称（`dotnone`）是类型错误。三个或四个形状的名称用 `ArrowType.build()` 创建，它会检查每个形状：`ArrowType.build('obox', 'ltee', 'vee')`。要找出发生变化的名称，请搜索 `arrowhead` 和 `arrowtail`。

**全局类型扩充已移除。** 由 `declare module '@ts-graphviz/common'` 扩展的 `$` 接口（`Attribute.$keys`、`Attribute.$types`、`EdgeAttributeKey.$values` 和其他 `*AttributeKey.$values`、`Style.$styleItem`、`Color.$colors`、`ArrowType.$shape`、`Compass.$values` 等）、`$keywords`、`$keywordsValidation` 和 `$exclude` 接口都没有了，`.values` 别名（`EdgeAttributeKey.values`、`Compass.values` 等）也没有了：类型本身就是联合类型。您自己的属性和值类型放在模式中，模式只为一个套件的模型提供类型：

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

用 `declare module` 扩展的值枚举（`Style.$styleItem`、`Color.$colors`、`ArrowType.$shape` 等）在模式中变成 `types: { style: values.extend('my-style') }`（或 `color`、`arrowType` 等）。以参数给出的名称在运行时也存在，会传给 `sanitize` 和适配器；类型参数（`values.extend<'my-style'>()`）只提供类型。`ArrowType.build` 只接受 Graphviz 能画的形状，因为 Graphviz 没有自定义的箭头形状；通过 `ArrowType.$shape` 扩展的名称，要在模式扩展了 `arrowType` 的属性上（`types: { arrowType: values.extend('myarrow') }`）写成字符串。请在您的代码中搜索 `declare module '@ts-graphviz/common'`：导入 `$keywords` 已无法通过编译，但不导入它的代码块能通过编译，却不添加任何内容。`PackMode` 不再引用拼写错误的 `PickMode` 命名空间，后者已经移除。AST 的 `AttributeASTNode` 和 `AttributeASTProperties` 默认接受任意字符串作为键（`AttributeASTNode<T extends string = string>`），与 DOT 一致。

## 8. `@ts-graphviz/ast`

- 叶子节点（`Literal`、`Attribute`、`Comment`、`NodeRef`）没有 `children`，并直接继承 `ASTBaseNode`；`ASTBaseParentNode` 只用于语句的容器。`NodeRefList` 把它的引用保存在 `refs` 中，`ASTChildNode<T>` 对它解析为 `NodeRefASTNode`，对叶子节点解析为 `never`。在解析器之外，`location` 不存在（而不是 `null`）。`createElement` 保持三个参数的形式。
- `*ASTPropaties` 类型的拼写改为 `*ASTProperties`。
- **图按顺序保存其内容**：`GraphBaseModel.statements` 按添加的顺序列出节点、边和子图，`toDot` 按该顺序写出它们（位于开头的默认属性列表之后；在其他语句之后添加的默认属性列表是语句之一，写在它的位置上），而不是先写所有节点，再写子图，再写边。节点顺序会影响 Graphviz 的布局，因此用 `fromDot` 读取的 DOT 现在会像它的源码那样渲染；交替调用 `node()` 和 `edge()` 的程序会得到按自己顺序排列的 DOT。直接实现 `GraphBaseModel` 的自定义类必须添加 `statements`、`addAttributeList` 和 `removeAttributeList`。`ModelKit`、`GraphBaseModel`、`RootGraphModel`、`SubgraphModel`、构造函数类型和模型工厂接受一个描述模型类的可选类型参数（`ModelTypes`，由 `createModelKit` / `withModelKit` / 带 `convert.models` 的 `fromDot` 推断），因此自定义类会出现在 `node()`、`edge()`、`subgraph()` 及其回调的类型中；不使用自定义类的代码看到的类型与以前相同。默认属性语句也保持它们的位置（第 13 节）。
- `parse` 以及 `fromDot` 的 `parse` 的 `startRule` 选项改名为 `as`，结果的类型由它决定（`ParseResultByRule[R]`；联合类型给出结果的联合类型）：`parse(s, { startRule: 'Edge' })` → `parse(s, { as: 'Edge' })`，`fromDot(s, { parse: { startRule: 'Node' } })` → `fromDot(s, { parse: { as: 'Node' } })`。`startRule` 仍然可用，但已弃用，将在 v5 中移除。
- `DotSyntaxError` 有一个 `location`（带 `offset`、`line`、`column` 的 `{ start, end }`），当错误不在某个位置时（输入超过 `maxInputSize` 或 `maxASTNodes`）为 `undefined`；还有一个 `limit`：源码超过了其限制的解析选项（`'maxInputSize'`、`'maxASTNodes'`、`'maxNestingDepth'`、`'maxHtmlNestingDepth'` 或 `'maxEdgeChainDepth'`），对其他任何语法错误为 `undefined`。解析器拒绝的每个 DOT 都带有同一个代码 `TSG_ERR_DOT_SYNTAX`；请读取 `limit` 来区分过大或过深的源码（按此报告，或对受信任的输入提高该选项）与语法错误。它的 `code`、`location` 和 `limit` 是契约；消息文本和 `cause`（解析器的内部错误）不是契约，在任何版本中都可能改变，因此不要从 `cause` 读取位置或限制。
- 语句内部的注释会被解析，并作为 `leadingComments` / `trailingComments` / `danglingComments` 保存在最近的节点上；遍历 AST 节点每个属性的代码现在也会遇到这些 `Comment` 节点的数组。没有 `;` 的语句的位置在它的最后一个记号处结束。
- **边的端点就是 Graphviz 所具有的那些**：`EdgeTargetASTNode` 是 `NodeRef`（`a:p`）、`NodeRefList`（`a:p, b`，逗号列表，保留端口）或 `Subgraph`（`{ a b }`、带任意语句的 `subgraph s { ... }`；端点是其中的每个节点）。`NodeRefGroup` 没有了：`{a b}` 解析为由 `Node` 语句组成的匿名 `Subgraph`，其端口 Graphviz 一向忽略。`toDot` 把带端口或方位点的模型组写成逗号列表，因此端口现在能到达 Graphviz（在 `{...}` 中它们会被悄悄丢弃）；没有端口的组仍然写成 `{a b}`。解析器还读取逗号列表（`a, b -> c`、`a, b [shape=box];`）和作为边端点的子图，并且没有 `;` 的边的位置不再包含其后的空白。
- `Literal` 的 `quoted: boolean | 'html'` 被 `kind: 'bare' | 'quoted' | 'html'`（`LiteralKind`）取代：`quoted: false` → `kind: 'bare'`，`quoted: true` → `kind: 'quoted'`，`quoted: 'html'` → `kind: 'html'`。旧字段把字符串如何书写（不加引号还是加引号，Graphviz 对两者的读法相同）与它是什么（类似 HTML 的值）混在一起，而且 `if (literal.quoted)` 对 HTML 字符串也为真。
- 带引号的 `Literal` 保存原始的源码文本（转义序列保持原样），`stringify` 会原样写回；转义和反转义在模型 ⇄ AST 的转换中进行。
- 只有当不加引号的 `Literal`（3.x 中的 `quoted: false`）是一个 ID 时，`stringify` 才不加引号地写出它。DOT 关键字（`edge`、`Node` 等）、后面跟着字母的数字（`1abc`）、空字符串、带空格或 `$` 的值，或者其他任何不是一个标识符或数字的文本，都会加引号写出。3.x 也给其中大多数加了引号，但把关键字、后面跟着字母的数字以及带 `$` 的标识符原样写出：Graphviz 把关键字读作语句的开头，把 `1abc` 读作两个 ID，把 `$` 读作语法错误。
- `parse` 和 `fromDot` 不再在不加引号的标识符中读取 `$`：`a$b`、`$x` 和 `label=x$y` 会成为位置指向 `$` 的 `DotSyntaxError`（`TSG_ERR_DOT_SYNTAX`），正如它们对 Graphviz 来说是语法错误一样。3.x 把它们读作 ID，随后被 Graphviz 拒绝。请给这样的 ID 加上引号（`"a$b"`）；模型的 ID 和值已经由 `toDot` 加上引号。
- 打印选项 `maxNestingDepth` 已移除：`stringify` 可以打印任意深度的 AST。解析选项 `maxNestingDepth`（默认 100）不变。

您可能会注意到的解析器修复：所有方位点都能解析（`ne`、`sw`、`c`、`_`，以及作为方位点的 `a:n`），不加引号的标识符可以包含任何非 ASCII 字符，带引号字符串中的原始换行符经过 `stringify` 后得以保留。

## 9. `@ts-graphviz/adapter`

- **`toBlob` 首先用 `sanitize` 检查源码**（来自 `@ts-graphviz/ast`，它现在是适配器的依赖）。让 Graphviz 读取文件（`image`、`shapefile`、`imagepath`、`fontpath`、`stylesheet`、xdot 绘图程序、字体路径、`<IMG>`）、写出相对链接、`http`、`https` 或 `mailto` 以外的链接，或者把原始文本放入 PostScript、图像映射、`plain`、JSON 或 XML 输出（不是普通名称的字体名称、未知的 `style` 值、带空白的颜色、控制字符、名称中的换行）的 DOT，以及 `ismap` 和尚未检查过的输出格式（例如 `vml`、`fig`），都会被拒绝。这样的 DOT 以名为 `SecurityError` 的 `DOMException`（代码 `TSG_ERR_UNSAFE_DOT`）拒绝，无法解析的 DOT 以 `DotSyntaxError` 拒绝，而不是来自 `dot` 的 `CommandExecutionError`。`sanitize` 开启时，命令得到的是解析器重新打印的源码。如果您的应用程序渲染自己的图像，或依赖 Graphviz 的错误消息，请传入 `sanitize: false`：此时源码不经解析，原样到达 Graphviz，无法解析的 DOT 会以来自 `dot` 的 `CommandExecutionError` 失败；要提高解析器的限制，请以 `sanitize: { maxASTNodes: … }` 的形式传入。
- **`toStream` 和 `toFile` 被 `toBlob` 取代**，它接受相同的选项，并在 `dot` 成功之后把输出作为 `Blob` 返回。它的 `type` 是该格式的媒体类型（`image/svg+xml`、`image/png` 等），对于没有公认媒体类型的格式则为空。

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

  适配器不再写文件：选择路径是您的应用程序的工作（在 Deno 上它不需要 `--allow-write`）。要使用 Node.js 的流 API，请用 `Readable.fromWeb(blob.stream())`。
- `ts-graphviz/adapter` 的 `toBlob` 也接受模型，并替您调用 `toDot`。
- 命令失败会以 `CommandExecutionError`（`command`、`exit.code`、`exit.signal`、`exit.stderr`、`cause`）拒绝，包括向命令写入 DOT 源码失败的情况。
- `-G`/`-N`/`-E` 的属性值原样传递（3.x 会把包含空白的值包在字面的引号中）。fdp 的 `grid` 和 `oldAttractive` 遵循 Graphviz 的默认值（grid 开启，旧的引力关闭）。
- 浏览器入口以真实的 `Options` 为类型。

## 10. `@ts-graphviz/react`

- 需要 React 19.3 或更高版本（`react-reconciler` 0.34）。
- `useDigraph`、`useGraph`、`useSubgraph`、`useNode` 和 `useEdge` 已移除。组件是渲染器的宿主元素，渲染器在 React 提交时添加模型：请渲染 `<Digraph>`、`<Subgraph>`、`<Node>` 和 `<Edge>`，并通过 `ref` 取得模型，或者用 `useCurrentGraph()` 取得外层图的模型。
- 图的语句跟随元素树，跨越重新渲染（子元素的重新排序、插入和移除）时也是如此，并且 StrictMode、Suspense 或被丢弃的渲染不再重复添加语句或把语句遗留下来。
- 在容器模式下，重新渲染只替换渲染器之前添加的语句；容器原有的语句保持在最前面。模型由根的模型套件（`models` 选项，否则为默认类）创建，并用图的 `addNode` / `addEdge` / `addSubgraph` 添加；容器自己的类不决定渲染到其中的内容。
- `renderToDot` 被 `fromElement` 取代，它以模型为结果：一个保存根图的 `Dot` 模型，或者传给它的 `container`（图的模型，即使传入的是 `digraph()` 返回的那种 DSL 也是如此）。要得到文本，请写 `toDot(await fromElement(element))`。它会一直等到 React 对该元素没有剩余工作为止，包括过渡、延迟值和用 `use` 读取的数据，并以未捕获的错误本身拒绝。`timeout` 被 `signal` 取代（用 `AbortSignal.timeout(ms)` 设置时间限制；不设置则没有限制）。

  ```tsx
  // Before
  const dot = await renderToDot(<MyGraph />, { timeout: 5000 });
  // After
  const dot = toDot(
    await fromElement(<MyGraph />, { signal: AbortSignal.timeout(5000) }),
  );
  ```

- `root.render()` 不返回任何内容，就像 React 根的 `render()`：React 稍后进行渲染。请用 `onRenderComplete(models)` 取得结果，用 `onUncaughtError` / `onCaughtError` / `onRecoverableError` 处理错误（它们接收 `error: unknown`），或者用 `fromElement` 等待一个结果。`render()` 不接受选项。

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

- 没有容器时，顶层允许有多个根图。
- `createRoot` 和 `fromElement` 接受 `models` 选项。
- 该渲染器是 React 的次级渲染器：它可以与 React DOM 并用，context 不会从一个渲染器跨到另一个渲染器。
- `<Digraph strict>` / `<Graph strict>` 渲染 strict 图。
- `renderHTMLLike` 改名为 `htmlLikeFromElement`，`RenderHTMLLikeOptions` 改名为 `HtmlLikeFromElementOptions`。它返回 `HTMLLikeValue`（参见第 2 节）。

  ```tsx
  // Before
  const label = renderHTMLLike(<dot:b>bold</dot:b>);

  // After
  const label = htmlLikeFromElement(<dot:b>bold</dot:b>);
  ```

- `createLabelContext` / `readLabelContext` 把一个值沿着标签的组件向下传递，那里无法使用 React 的 provider。
- 与 0.12 一样，`htmlLikeFromElement`（因而 JSX 的 `label`）把字符串写成文本：文本子元素中的 `&`、`<` 和 `>` 写成实体，属性值中还包括 `"`。请把标记写成元素（`<dot:td><dot:b>x</dot:b></dot:td>`），而不是字符串（`<dot:td>{'<b>x</b>'}</dot:td>`）。
- `<dot:port>` 已移除：类似 HTML 的标签没有端口元素，Graphviz 会拒绝它的输出。请使用 `port` 属性：`<dot:td port="p">`。
- `htmlLikeFromElement` 会抛出错误，而不是记录警告并返回空标签：超过 `maxDepth` 时抛出 `RangeError`；对于循环的树、类似 HTML 的标签中没有的元素（`<div>`、`<span>` 等）、不是名称的属性名，或子元素中不是 React 元素的对象，抛出 `TypeError`。来自组件的错误不再被吞掉。

## 11. 小的行为修复

- DSL 的 `subgraph('')` 查找或创建 id 为空的子图（3.x 会创建一个新的匿名子图）；`edge(targets, null)` 忽略 `null`。
- `fromModel` 保留为空字符串的图或子图 id；对空的 `Dot` 调用 `stringify` 返回 `''`。
- `ts-graphviz/ast` 和 `ts-graphviz/adapter` 在 `moduleResolution: node10` 下可以解析（`typesVersions`）。

## 12. 只读的模型类型

`@ts-graphviz/common` 有模型的只读视图：`ReadonlyNodeModel`、`ReadonlyEdgeModel`、`ReadonlySubgraphModel`、`ReadonlyRootGraphModel`、`ReadonlyDotModel`、`ReadonlyAttributeListModel` 和 `ReadonlyAttributes`，以及联合类型 `AnyReadonlyDotObjectModel` 和值类型 `DotValue`（`string | number | boolean | EscStringValue | HTMLLikeValue`）。它们只包含读取所需的内容（id、以 `size` / `values` / `get(key)` 表示的属性、图的内容），因此每个模型都符合它们：内置的模型、`@ts-graphviz/core` 的类，以及您自己的模型类。

- **读取方接受任何模型。** `toDot`、`fromModel` / `FromModelConverter`（`@ts-graphviz/ast`）以及 `ts-graphviz/adapter` 的 `toBlob` 的模型输入（`DotInput`）接受 `AnyReadonlyDotObjectModel`（或其 DOT DSL，参见第 1 节），而不是 `DotObjectModel`。每个模型仍然被接受；只有 `$$type` 的对象（例如 `{ $$type: 'Node' }`）不再能通过编译。
- **边的端点是只读引用。** `NodeRef` 是 `ReadonlyNodeModel | ForwardRefNode`（3.x：`NodeModel | ForwardRefNode`）：边只使用端点节点的 id，因此任何节点模型都可以作为端点。读取 `edge.targets` 得到只读的节点；要修改端点节点，请在图中查找它（`graph.getNodes(target.id)`）。强制转换为元组类型的节点数组（`nodes as EdgeTargetTuple`）不再能通过编译；请改为转换为节点的元组（`nodes as [NodeModel, NodeModel]`）。
- **对未知值使用类型守卫会收窄为只读类型。** 对 `unknown` 使用 `isNodeModel(value)` 得到 `ReadonlyNodeModel`（3.x：`NodeModel`；对 `DotObjectModel` 这样的其他对象类型，则得到它与 `ReadonlyNodeModel` 的交叉类型），`isEdgeModel`、`isSubgraphModel`、`isRootGraphModel`、`isDotModel` 和 `isAttributeListModel` 同理：该检查查看 `$$type` 和少数几个字段，无法区分可写的模型与其他对象。给定一个模型时，守卫会保留您的类型：对 `AnyDotObjectModel`（或您自己的类的联合类型），`isNodeModel` 收窄为 `NodeModel`（或您的节点类），`models.filter(isNodeModel)` 仍然是 `NodeModel[]`（对 `unknown[]` 则是 `ReadonlyNodeModel[]`）。如果您需要从未知值得到可写的模型，请在创建模型的地方保留它，或在它的图中按 id 查找。

要编写一个接受任意节点（或图）并且只读取它的函数，请用只读类型作为其参数的类型：

```ts
import type { ReadonlyNodeModel, ReadonlyRootGraphModel } from 'ts-graphviz';

function describe(node: ReadonlyNodeModel): string {
  return `${node.id}: ${String(node.getAttribute('label') ?? '')}`;
}

function countNodes(graph: ReadonlyRootGraphModel): number {
  return graph.getNodes().length;
}
```

修改节点的函数继续接受 `NodeModel`（或您的类）。

只读类型只说明接受它的函数不会修改模型；它由 TypeScript 检查，而不是在运行时检查。模型没有被冻结：`toDot(g)` 让 `g` 保持原样，之后 `g` 仍可像以前一样修改。不要为了修改而把只读模型强制转换回可写类型。

## 13. 默认属性语句保持它们的位置

在 DOT 中，默认属性语句（`node [...]`、`edge [...]`）只对其后的内容生效；`graph [...]` 无论写在哪里都设置图自身的属性，以及其后子图的默认值。3.x 把它们全部合并为每个图一组默认值（`attributes.node` 等），并写在最前面，因此在其他语句之后给出的默认值也会作用于它之前的内容。v4 把每一条保留在它书写的位置：

```ts
import { digraph } from 'ts-graphviz';

digraph((g) => {
  g.node('a');
  g.node({ shape: 'box' }); // 3.x: a is a box too; v4: only what follows
  g.node('b');
});
```

- 发生变化的情况：在其他语句之后给出的默认值（在 DSL 中是 `g.node({ ... })`、`g.edge({ ... })`、`g.graph({ ... })`；在模型上是 `addAttributeList`），以及用 `fromDot` 读取的、含有多条同种语句的 DOT 源码（它现在会像源码那样渲染）。把所有默认值都放在其他语句之前（或用 `attributes.node.set(...)`）、之后不再给出默认值的程序，渲染结果与以前相同：开头的默认值对每条语句都生效。如果在其他语句之后也给出了默认值，它会对其后的内容覆盖开头的默认值。
- 对于整个图（或子图）的节点和边的默认值，请在任何其他语句之前添加默认属性语句，并保留它的返回值。它保持在最前面，因此对它的修改会作用于全体，除非后面的默认属性语句或对象自身的属性覆盖了它：

  ```ts
  import { digraph } from 'ts-graphviz';

  digraph((g) => {
    const nodes = g.node({}); // the first statement: the graph's defaults
    g.node('a');
    nodes.shape = 'box'; // a is a box too
  });
  ```

  在任何其他语句之前添加的同种默认属性语句，都会并入这同一组开头的默认值，因此它不是会覆盖它们的“后面的语句”。在模型上，在添加任何其他语句之前调用的 `addAttributeList('Node', {})` 做的是同样的事。用 `fromDot` 读取的图已经有了语句，因此请把这样的默认值写在 DOT 源码的最前面。`graph [...]` 则不同，因为图的属性也是语句（图属性赋值，见下文）：开头的 `graph [...]` 写在它们之前，因此同一个键的赋值是后面的那一条（`g.graph({ bgcolor: 'red' }); g.bgcolor = 'gray';` 写出 `graph [ bgcolor = "red"; ]; bgcolor = "gray";`，而 3.x 先写属性），在赋值之后添加的 `graph [...]` 则是位于它之后的语句。
- 要保持 3.x 的输出，请从 `ts-graphviz/legacy`（使用 3.x 的类和 3.x 对 DOT 的读法的相同 API）导入。把 `legacyModels` 作为模型类传入（`withModelKit(legacyModels)`、`fromDot(source, { convert: { models: legacyModels } })`）会合并默认属性语句，并把每条图属性赋值都变成写在最前面的图自身的属性（见下文）；再次声明的节点仍然会替换第一个（第 16 节）。两者都已弃用，将在 v5 中移除。
- `addAttributeList(kind, attributes)` 返回它添加的列表（DSL 的 `g.node({ ... })` 返回它的 DSL）；保留它即可在之后修改这些默认值，或者把它传给 `removeAttributeList` 以移除该语句。
- `graph.attributes` 已弃用，将在 v5 中移除：它只是开头的默认值。请改写默认属性语句。
- 图属性赋值（主体中的 `bgcolor=gray;`）也保持它的位置，成为 `statements` 中的一个 `AttributeAssignmentModel`：Graphviz 把它读作写在该位置的 `graph [bgcolor=gray]`，`toDot` 把它在原处写回为 `bgcolor = "gray";`。3.x 把每条赋值都变成写在最前面的自身属性，因此 `a; graph [bgcolor=red]; bgcolor=gray` 渲染为红色。DSL 和 `fromDot` 请参见[第 1 节](#1-工厂返回-dot-dsl)。

## 14. 属性：在每个对象上，使用 DOM 的名称

每个带属性的对象都自己保存属性，方法采用 DOM 的 `Element` 的名称。3.x 把节点和边的属性单独放在 `attributes` 中，并按 `Map` 给方法命名：

| 3.x | v4 |
| --- | --- |
| `node.attributes.set('label', 'A')`、`edge.attributes.set(...)` | `node.setAttribute('label', 'A')`、`edge.setAttribute(...)` |
| `g.set(key, value)`、`g.get(key)`（图、子图、属性列表） | `g.setAttribute(name, value)`、`g.getAttribute(name)` |
| `delete(key)` | `removeAttribute(name)` |
| （无） | `hasAttribute(name)` |
| `values` | `getAttributeNames()`（以及 `getAttribute`） |
| `apply(对象或条目)` | `setAttributes(对象或条目)` |
| `clear()` | `removeAttributes()` |
| `size` | `getAttributeNames().length` |

- 3.x 的名称以及 `node.attributes` / `edge.attributes` 仍然可用，但已弃用，将在 v5 中移除。节点或边的 `attributes` 修改的是节点或边本身：两者指的是相同的属性。
- 重写属性写入方式的类应重写 `setAttribute`：每次写入都经过它（`setAttributes`、构造函数、DSL、转换器，以及已弃用的 `set` 和 `apply`），每次读取都经过 `getAttribute`。在 3.x 中重写了 `set`、`apply` 或 `get` 的类，请改为重写 `setAttribute` 或 `getAttribute`。图和子图还有一个入口：在 DSL 中写下的图属性赋值（`g.rankdir = 'LR'`）以及 `fromDot` 读到的赋值，是通过 `addAttributeAssignment` 而不是 `setAttribute` 添加的（保留属性表的旧版类仍经过 `setAttribute`）。需要看到每次写入的图类应同时重写这两个方法。传给构造函数的属性会在对象自身的字段（节点的 `id`、边的已检查的 `targets`）设置好之后再设置。
- 您自己实现的模型（不是来自核心类）具有这些新方法；只读类型（`ReadonlyNodeModel` 等）通过 `getAttribute`、`hasAttribute` 和 `getAttributeNames` 读取。
- `AttributesGroup`（以及 `AttributesGroupModel` 类型）已弃用：不再有任何东西创建它。
- 在 DOT DSL 中，属性仍然是属性（property）（`a.label = 'A'`）；方法在模型上（`modelOf(a).setAttribute(...)`）。

## 15. 注释：可以附加到任何对象的模型

每个对象都以相同的方式接受注释，带有种类和位置，而不是一个 `comment` 字符串：

| 3.x | v4 |
| --- | --- |
| `node.comment = 'start'` | `node.addComment('start')`（用 `{ kind: 'Block' }` 之类选择种类） |
| （被丢弃） | `node.addComment('note', { position: 'trailing' })`：在语句之后，位于同一行 |
| （无） | `g.addComment('end', { position: 'end' })`：在图、子图或 DOT 源码的主体末尾 |
| `node.comment`（读取） | `node.comments`：每条注释的 `text`、`kind` 和 `position` |
| `node.comment = undefined` | `node.removeComment(comment)` |

- `comment` 仍然可用，但已弃用，将在 v5 中移除：它读取并设置第一条前置注释（设置时保留该注释的种类）。它现在是访问器，因此 `delete node.comment` 不会移除它；请把它设为 `undefined`。`Dot` 的 `comment` 读取的是它所有注释用换行连接后的结果。
- `toModel` 和 `fromDot` 把每条注释保留在它的位置：语句之前的注释是该语句的前置注释，位于语句结束那一行的注释是该语句的尾随注释，最后一条语句之后的注释属于主体。3.x 保留紧挨在语句之前的注释，并丢弃其他注释。在 `fromDot` 之后读取 `comment`，并期望得到往下两行的语句的注释、或每条语句一条注释的代码，应改为读取 `comments`。
- `fromModel` 的 `commentKind` 选项决定没有种类的注释（通过 `comment` 设置的，或添加时未指定种类的）如何写出。

## 16. 节点可以声明多次

在 DOT 中，`a [color=red]; b; a [shape=box]` 把 `a` 声明了两次，Graphviz 会应用两者的属性。3.x 每个 id 只保存一个节点：`fromDot` 保留 `a` 的最后一条语句（并丢失 `color`），`addNode` 替换具有该 id 的节点，DSL 的 `node('a')` 返回已有的节点。v4 把每个声明保留在它书写的位置，各自是一个节点模型；子图也是如此。

| 3.x | v4 |
| --- | --- |
| `g.getNode('a')` | `g.getNodes('a')[0]`（`getNodes` 按顺序给出具有该 id 的每个声明） |
| `g.getSubgraph('s')` | `g.getSubgraphs('s')[0]` |
| `g.nodes`、`g.edges`、`g.subgraphs` | `g.getNodes()`、`g.getEdges()`、`g.getSubgraphs()`（每次一个新数组）；`getNodes()` 给出每个声明，包括具有同一 id 的多个声明 |
| `g.addNode(new Node('a'))` 替换已有的 `a` | 在末尾再添加一个 `a` 的声明 |
| `g.removeNode('a')` | 移除 `a` 的每个声明；`g.removeNode(node)` 移除那一个 |
| `g.node('a')` 返回已有的 `a` | 在 DSL 上，再次声明 `a`；用 `dsl(modelOf(g).getNodes('a')[0])` 取得已有的那个 |

- `toDot(fromDot(source))` 把每个声明写回原来的位置，因此它会像源码那样渲染。
- 使用 `@ts-graphviz/react` 时，每个 `<Node>` 都是一个单独的声明，即使两个元素、或同一容器上的两个根具有同一个 id 也是如此。
- 旧版模型（`legacyModels`）每个 id 保存一个节点，带有已弃用的 `getNode` 和 `getSubgraph`：以另一个节点的 id 添加的节点会取代它。`ts-graphviz/legacy` 的 `fromDot` 和 DSL 会像 3.x 那样，把再次声明的节点或子图并入第一个；把 `legacyModels` 传给 `ts-graphviz` 的 `fromDot` 时，再次声明的节点会替换第一个。
- 请用 `@ts-graphviz/react` 渲染到 v4 的类的图中：在 `legacyModels` 的图中，渲染的节点会取代图中具有相同 id 的节点，而渲染的节点消失后，原来的节点不会回来。

## 17. 参数按位置读取

3.x 按类型查找根图和子图的构造函数、工厂（`digraph`、`graph`、`strict.*`）以及 DSL 语句的参数，因此它接受任意顺序的参数，并丢弃多余的参数：`digraph('G', 'H')` 创建图 `G`，`g.subgraph(callback, 'id')` 也能工作。v4 按位置、依照签名的顺序读取它们：先是 ID，再是属性，然后是回调（对于根图的构造函数，则是选项），每一个都可以省略（`undefined` 或 `null` 占一个位置）。在 DSL 语句中，类型不接受用 `undefined` 或 `null` 占位，因此占位只在运行时有效，而且只能用在 `node` 必需的 ID 和 `edge` 必需的目标之后的位置（`subgraph` 也接受 `undefined` 或 `null` 作为 ID，创建匿名子图）；`undefined` 只有作为最后一个参数（省略回调）时才能通过类型检查。不符合任何签名的调用会抛出代码为 `TSG_ERR_INVALID_ARGUMENTS` 的 `TypeError`；不带它们所接受的参数调用的 `node()`、`edge()` 和 `graph()` 也是如此，它们以前返回 `undefined`。TypeScript 本来就拒绝这些调用。

根图的构造函数以及套件的 `createDigraph` / `createGraph` 在属性之后的选项中接受 `strict`：

| 3.x | v4 |
| --- | --- |
| `new Digraph('G', true, { label: 'x' })` | `new Digraph('G', { label: 'x' }, { strict: true })` |
| `new Digraph(true)` | `new Digraph(undefined, undefined, { strict: true })`，或者在 DSL 中用 `strict.digraph()` |
| `kit.createGraph('G', true)` | `kit.createGraph('G', undefined, { strict: true })` |

属性之前的布尔值在 v4 中仍然可用，但已弃用，将在 v5 中移除。带有 `strict` 以外的属性（property）的选项会抛出 `TSG_ERR_INVALID_ARGUMENTS`。您自己的重写了 `Digraph` 或 `Graph` 构造函数的类，以及您自己编写了 `createDigraph` / `createGraph` 的套件，会从 `fromDot`、`toModel`、工厂和 `@ts-graphviz/react` 收到选项形式：请把参数原样传下去（`super(...args)`），或者从第三个参数的选项中读取 `strict`，而不是读取第二个参数中的布尔值。

关于库在 v4 中在每个信任边界上保证什么，请参阅[安全模型](../../11-advanced-topics/06-security-model.md)。

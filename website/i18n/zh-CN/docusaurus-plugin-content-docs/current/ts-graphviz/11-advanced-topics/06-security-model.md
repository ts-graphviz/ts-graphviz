---
description: |-
  ts-graphviz 的安全模型：信任边界、每个边界上的保证、不作承诺的内容，以及确保每项保证的测试。
---
# 安全模型

本文档说明 ts-graphviz 信任什么、在每个边界上保证什么、不承诺什么，以及哪些测试确保每项保证。它是判断一份报告是否属于漏洞的依据（如何报告漏洞参见 [SECURITY.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/SECURITY.md)）。格式遵循 OpenSSF Best Practices 的“security assurance case”：信任边界、保证、安全设计决策及其证据。

## 概要

下面的每个边界都有一个标识符（`SM-1` … `SM-8`）。每个标识符同时也是一个 Vitest 测试标签，由本页的标题定义。如果某项保证由测试确保，这些测试就带有该标签（例如 `describe(name, { tags: ['SM-2'] }, …)`）。Vitest 会拒绝在这里没有对应章节的标签，而如果这里声明的某个标识符没有带标签的测试，`test/security-model.test.ts` 就会失败。因此本文档不列出测试文件：运行 `pnpm vitest run --tags-filter SM-2` 可以运行某项保证背后的测试，运行 `pnpm vitest --list-tags` 可以列出标签。

ts-graphviz 在 Graphviz 图的三种表示之间转换：DOT 文本、AST 和对象模型。库本身不执行 I/O：它不接触网络或文件系统，也不运行来自输入的任何代码。唯一会离开进程的包是 `@ts-graphviz/adapter`，它会启动 Graphviz 的 `dot` 可执行文件。

| 边界 | 是否受信任 | 保证 |
| --- | --- | --- |
| 传给 `parse` / `fromDot` 的 DOT 文本 | **不受信任** | 会终止，内存和栈有上限，失败时只抛出带类型和代码的错误 |
| 放入模型并由 `toDot` / `fromModel` 写出的字符串 | **不受信任**（作为数据） | 作为字面文本写出：无法结束字符串、添加语句或改变图的结构 |
| `escString()` / `htmlLike()` 的值 | **受信任**（调用方显式选择） | 保留转义序列 / 标记；只做使其无法提前结束字符串或标签的清理（拒绝 NUL） |
| 模型类、插件、`ModelKit`、`dotCommand` 和其他选项 | **受信任的代码和配置** | 无；应用程序的误用不是库的漏洞 |
| `@ts-graphviz/adapter` | 用 argv 启动 `dot`，不使用 shell | 没有 shell 注入；除非应用程序将其关闭，否则源码由 `sanitize` 检查 |
| 传给 `sanitize`（默认也传给适配器）的 DOT 文本 | **不受信任** | 拒绝文档中列出的、会让 Graphviz 读取 DOT 中指名的文件或写出相对链接、`http`、`https`、`mailto` 以外的链接的构造（针对已检查的格式）；通过检查的内容就是 Graphviz 得到的文本。不是沙箱 |
| npm 包本身 | 供应链 | 以 SHA 固定的 action、provenance、scorecard、依赖冷却期 |
| `Object.prototype` 以及进程共享的其他状态 | **不受信任**（可能被其他代码污染） | 选项只从其自有属性读取；导出的数据已冻结 |

## SM-1. DOT 文本 → `parse` / `fromDot`（不受信任的输入）

解析器是最容易接触到攻击者所控制数据的组件：渲染用户上传的 DOT 文件的 Web 服务会把这些文件直接传给它。

**保证**

- **会终止，且资源有上限。** 语法是一个 PEG 解析器，带有以下限制，全部可以通过 `ParseOptions` 配置：

  | 限制 | 选项 | 默认值 |
  | --- | --- | --- |
  | 输入大小 | `maxInputSize` | 10 MiB |
  | 类似 HTML 的标签的嵌套 | `maxHtmlNestingDepth` | 100 |
  | 边链的长度（`a -> b -> c …`） | `maxEdgeChainDepth` | 1000 |
  | 图和子图的嵌套（`{ … }`） | `maxNestingDepth` | 100 |
  | AST 节点数量 | `maxASTNodes` | 100 000 |

  输入大小和嵌套（对源码做一次遍历，不计字符串和注释内部）在解析开始之前检查；其他限制一旦被越过就停止解析，因此不会构建出大于限制的结构。每条注释都计入 `maxASTNodes`，包括语句内部的注释（`a -> /* c */ b`），它会被附加到相邻的节点上，所需时间与注释数量成线性关系。`maxInputSize` 和 `maxASTNodes` 可以用 `0` 禁用；对不受信任的输入不要这样做。三个深度限制无法禁用。
- **模型转换有上限。** `fromDot` / `toModel` 让指向子图的边到达该子图到目前为止拥有的每个节点，与 Graphviz 的做法一致。由于再次打开的子图会保留它的节点，一段很短的源码就可能使其按长度的平方增长（重复 `subgraph s { … } -> x`）。所有这类边到达的节点引用数量受 `maxEdgeTargets` 限制（默认 100 000，是 `convert` 的选项）；超过它时，转换会抛出代码为 `TSG_ERR_EDGE_TARGET_COUNT_EXCEEDED` 的 `RangeError`。
- **没有 NUL 字符。** Graphviz 在遇到 NUL 时停止读取，因此包含 NUL 的源码会以 `DotSyntaxError` 拒绝，而不是被读成与 Graphviz 不同的内容。
- **只有带类型和代码的错误。** 对任何字符串，`parse` 要么返回，要么抛出 `DotSyntaxError`（一种 `SyntaxError`，代码 `TSG_ERR_DOT_SYNTAX`）或另一个带有来自 `ERROR_CODES` 的 `code` 的错误（`isTsGraphvizError(e)` 为 true），因此调用方可以捕获每一个失败并加以分类。由上述某个限制引起的 `DotSyntaxError` 会在它的 `limit` 中给出该选项的名称，因此调用方可以把过大或过深的输入与无法解析的输入区分开。（传入非字符串是调用方一侧的类型错误。）
- **不执行代码，不做 I/O。** 解析产生普通对象。属性值以文本保存；输入中的任何内容都不会被求值、解析引用或获取。
- **忠实于文本。** 带引号的字符串保留其原始字符（包括原始换行符和 Graphviz 转义序列），类似 HTML 的标签作为标记保留。解析器不解释也不清理它们（这对使用方意味着什么，参见边界 3）。

**不作承诺**

- 对 Graphviz 而言的语义有效性：解析器接受 DOT 语法；Graphviz 是否会渲染该结果，或需要多长时间，不在库的范围之内。
- 之后渲染输出时，防范文件中 Graphviz 一侧的问题（例如指向本地路径的 `image` 属性）；参见第 4 节。

**证据**：带 `SM-1` 标签的测试——`parse` 和 `model` 模糊测试目标（覆盖率引导，每晚运行；`fuzz/README.md`），关于任意输入要么能解析要么抛出带类型的错误、以及凡是能解析的内容都能打印并再次解析的属性测试；针对输入大小、嵌套深度、边链深度和节点数量的限制测试（包括节点数量是按每次解析计算的）。

## SM-2. 应用程序数据 → 模型 → `toDot`（没有 DOT 注入）

应用程序用自己的数据构建图：节点 id 来自数据库的键，标签来自用户名。这些数据流入 DOT 文本，再由 Graphviz、其他工具或另一个 ts-graphviz 实例解析。

**保证**

- **普通字符串是字面文本。** 任何用作 id、端口、属性键或属性值的 `string` 在写出时都会被完全转义，因此它无法结束带引号的字符串、添加语句，或被读作类似 HTML 的标签。`fromDot(toDot(g))` 返回相同的字符串。其他类型的属性值或 id，例如来自已解析 JSON 的数组或对象，会用 `String()` 转换并以同样的方式转义（数字和布尔值除外，见下文）。`String()` 无法转换的值，例如 `Object.create(null)`，会抛出 `String()` 引发的 `TypeError`。
- **不得写出的值会被拒绝。** 空字符（`RangeError`，代码 `TSG_ERR_NUL_CHARACTER`）无法在 DOT 中表示，会被拒绝而不是被丢弃。
- **布尔值不加引号地写成 `true`/`false`；数字只有在符合 DOT 自己的数字形式时才不加引号地写出。** JavaScript 可能以不同形式打印的内容（`1e21`、`NaN`、`Infinity`）会写成带引号的字符串。
- **边端点的简写是唯一会解析字符串的地方。** `g.edge(['a:p:n', 'b'])` 按 `:` 把字符串拆分为 id、端口和方位（与 DOT 相同）。多于三个部分的字符串，或第三部分不是方位点的字符串，会以 `TypeError`（代码 `TSG_ERR_INVALID_EDGE_TARGETS`）拒绝，而不是丢失其中一部分。本身包含 `:` 的 id 必须以 `{ id: 'a:b' }` 的形式给出；这样它就和其他 id 一样是字面文本。
- **共享结构和循环结构有上限。** 用代码构建的 AST 可以在多个位置保存同一个节点对象，这样的节点在每个位置都会被转换或打印。`toModel` 和 `stringify` 限制它们再次到达这类节点的次数（`maxSharedNodes`，默认 100 000；超过时抛出代码为 `TSG_ERR_SHARED_NODE_COUNT_EXCEEDED` 的 `RangeError`），`fromModel` 限制它创建的 AST 节点数量（`maxASTNodes`，100 000；代码为 `TSG_ERR_AST_NODE_COUNT_EXCEEDED` 的 `RangeError`）。包含自身的 AST 或模型会以 `TypeError`（代码 `TSG_ERR_CYCLIC_STRUCTURE`）拒绝，或者在 `toModel` 先到达共享节点限制时由该限制拒绝，而不是无休止地递归。解析得到的 AST 不共享任何节点。这些限制可以用 `0` 禁用；对用不受信任的数据构建的结构不要这样做。
- **打印不递归。** `stringify` 用循环和自己的栈打印任意深度的 AST，所需时间与输出的大小成线性关系。很深的 AST 无法使它耗尽调用栈。缩进使输出按深度乘以大小增长。
- **方位点是关键字，并会被检查。** 方位点按原样写出，因此只接受 DOT 的方位点（`n`、`ne`、`e`、`se`、`s`、`sw`、`w`、`nw`、`c`、`_`），空的方位点与 Graphviz 中一样表示没有方位点；其他任何值在创建边时以 `TypeError`（代码 `TSG_ERR_INVALID_EDGE_TARGETS`）拒绝，以对象形式给出的边端点和 `fromDot` 读到的也是如此，`toDot` / `fromModel` 还会再检查一次。
- **键无法夹带语法。** 是 DOT 关键字或不是普通标识符的属性键会加引号；来自已解析输入的 `__proto__` 键会落在原型为 null 的记录上，不会改变对象的原型。

**不作承诺**

- Graphviz 赋予某个值的含义。普通字符串 `\N` 的写法会让 Graphviz 显示 `\N` 这两个字符；需要节点名称替换的应用程序要有意地使用 `escString('\\N')`（第 3 节）。显示什么文本是合适的，由应用程序决定。

**证据**：带 `SM-2` 标签的测试——关于任意字符串经过 `toDot → fromDot` 后保持不变、打印是幂等的、数字和键可以往返的属性测试，转义规则和 NUL 拒绝的单元测试，以及差分测试：把生成的图交给 Graphviz 的二进制程序，检查 `dot` 接受它们，并且 Graphviz 构建的图（用 `gvpr` 转储）就是模型所表示的图。

## SM-3. `escString()` 和 `htmlLike()`（调用方选择不转义）

有两种值有意绕过字面文本规则，因为它们的内容*本身就是* DOT 语法：

- `escString(text)` 让 Graphviz 转义序列（`\N`、`\G`、`\l` 等）保持其含义。写出时，文本只被清理到无法提前结束字符串的程度：`"` 被转义，原始换行变成 `\n`/`\r`，会转义结束引号的一串反斜杠会被补全，NUL 被拒绝。其他内容都按原样写出。读取 DOT 时，`label`、`xlabel` 或提示（`tooltip`、`edgetooltip`、`headtooltip`、`labeltooltip`、`tailtooltip`）的 escString 中的原始换行符（LF）读作 `\n`，Graphviz 赋予二者相同的含义，因此该值写出后再读回仍然相同。原始回车符（CR）按原样读取，并写成 `\r`；Graphviz 遇到原始 CR 不换行，遇到 `\r` 则换行，因此读回时它是 `\r`。
- `htmlLike(markup)` 原样写出类似 HTML 的标签 `<…>`。
- 链接、id 或 target 属性（`URL`、`href`、`target`、它们的 `edge`、`head`、`label`、`tail` 形式，以及 `id`）的任何类型的值都不能包含换行。Graphviz 把其中的 `\n` 读作两个字符而不是换行，因此把换行改写为 `\n` 会改变值；在 `URL` 和 `href` 中，按原样写出的换行还会开始图像映射（`-Timap`）的一条新指令。设置这样的值、由 DOT 读到它，或用 `toDot` / `fromModel` 写出它（手工构建的模型或覆盖 `setAttribute` 的类）时，会抛出 `RangeError`（代码 `TSG_ERR_INVALID_ATTRIBUTE_VALUE`）；适配器的 `attributes` 选项也会拒绝它（见下文）。

**保证**

- `escString` 值无法结束带引号的字符串，也无法添加语句。
- `htmlLike` 值的 `<`/`>` 必须配对，并且不含 NUL；否则 Graphviz 会提前结束标签，并把其余部分读作 DOT。`htmlLike()` 在创建值时拒绝这样的标记（`RangeError`，代码 `TSG_ERR_INVALID_HTML_LIKE`），写出时还会再次检查标记（`TSG_ERR_INVALID_HTML_LIKE`，对于 NUL 则是 `TSG_ERR_NUL_CHARACTER`）。
- **只有这些工厂函数能创建这两种值。** `escString()` 和 `htmlLike()` 用一个不可枚举的属性标记它们的值，该属性的键是一个已注册的 symbol。数据无法携带这个标记：已解析的 JSON、经过 `JSON.stringify` 的副本，或用相同字段构建的对象都不行。因此来自请求的 `{ "$$kind": "html", "value": "…" }` 不是类似 HTML 的标签。与其他任何非字符串值一样，它会写成转义后的文本。

**不作承诺**

- **类似 HTML 的标签的内容不会被清理。** Graphviz 会解释它（表格、字体、`IMG SRC`、`HREF`）。让不受信任的文本通过 `htmlLike()` 是应用程序的责任；除非标记是您自己的，否则请使用普通字符串（作为文本转义）。
- **属性值的含义。** 下面的 React 渲染器把值保持在它的属性之内，但 `href` 中的 URL 或 `src` 中的路径会原样传递；把用户数据放在那里的应用程序要决定它是否可以接受（并且 `sanitize` 会在渲染之前检查 DOT，SM-7）。

**React 渲染器**（`@ts-graphviz/react` 中的 `htmlLikeFromElement` 和 JSX 标签）根据元素构建标记，它的字符串是数据：

- 作为子元素或属性值的字符串或数字是文本：`&`、`<`、`>`（在属性中还有 `"`）会写成实体，因此它无法添加元素、添加属性或结束标签（#1745）。
- 只有类似 HTML 的标签的元素会被写出；其他任何元素、不是名称的属性名、循环的树或深度超过 `maxDepth` 的树都会抛出错误（`TypeError` / `RangeError`），而不是被写出。

**证据**：带 `SM-3` 标签的测试——关于 escString 值的打印是幂等的且绝不会跳出字符串、htmlLike 值要么精确往返要么被拒绝、以及作为子元素或属性值传给 React 渲染器的任何字符串都会作为该元素内的文本原样返回的属性测试；清理和验证规则的单元测试，以及 React 类似 HTML 渲染器的单元测试。

## SM-4. `@ts-graphviz/adapter`（运行 Graphviz）

`toBlob` 会启动 Graphviz 可执行文件。这是 ts-graphviz 唯一具有副作用、并且*被渲染的* DOT 至关重要的地方。它不写文件：输出在内存中返回，放到哪里由应用程序选择。

**保证**

- **不使用 shell。** 命令通过 `child_process.spawn`（Node.js）或 `Deno.Command` 以参数数组启动；没有任何内容被插入到 shell 字符串中，因此选项值和 DOT 文本无法注入命令。
- **带类型的失败。** 无法启动、无法写入或以非零值退出的命令会以 `CommandExecutionError` 拒绝（代码 `TSG_ERR_COMMAND_FAILED`，带有 `command`、底层的 `cause`，以及进程确实启动过时的 `exit.code` / `exit.signal` / `exit.stderr`）；在浏览器中，这些函数抛出 `TSG_ERR_UNSUPPORTED_ENVIRONMENT`。
- **在每个运行时上都是 `Blob`**，在命令成功之后返回，因此在 Node.js 和 Deno 上以相同的方式使用输出，并且每个失败都会在读取任何内容之前拒绝该调用。它的 `type` 是该格式的媒体类型，对于没有公认媒体类型的格式则为空。
- **输出有上限。** 保存在内存中的输出受 `maxOutputSize` 限制（默认 128 MiB；命令会被杀死，调用以代码为 `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` 的 `RangeError` 拒绝）；命令的 stderr 只保留最后 64 KiB。
- **可以停止。** 使用 `signal` 时，信号中止时命令被杀死，调用以 `signal.reason` 拒绝；`AbortSignal.timeout(ms)` 给出时间限制。
- **默认检查源码。** 除非设置了 `sanitize: false`，否则在命令启动之前源码会由 `sanitize`（SM-7）检查，命令得到的是检查过的文本；通过 `ts-graphviz/adapter` 渲染的模型在 `toDot` 之后以同样的方式检查。

**不作承诺，以及应用程序必须做的事**

- `dotCommand`、`library` 和 `schema` 是配置：切勿从最终用户的输入得出它们。`dotCommand` 和 `library` 只检查其类型，`schema` 按 `defineSchema` 的检查方式检查。
- 其他选项无论由谁编写，都会在运行时检查（`TypeError` / `RangeError`，代码 `TSG_ERR_INVALID_OPTION`），因此请求可以在它们的有效值中选择。该检查使值有效，而不是使选择安全：`sanitize`（以及将其关闭）是应用程序的策略，绝不是请求的策略。`format` 和 `layout` 必须是文档中列出的名称之一，或该调用的 `schema` 在 `types.format` / `types.layout` 中给出的名称，数值选项必须是其范围内的数字，标志必须是布尔值。`attributes`（`-G` / `-N` / `-E` 参数）必须把属性名映射到字符串、有限数字或布尔值，且链接、id 或 target 属性的值不能包含换行（SM-3）；在 `sanitize` 开启时，它的键和值也会按与 DOT 源码相同的规则检查，并像 Graphviz 那样在第一个 `=` 处拆分。
- **Graphviz 会读取 DOT 中指名的本地文件，并可能把它们复制到输出中**，还会把 URL 写入 SVG（详见 SM-7）。使用 `sanitize: false` 时，ts-graphviz 会原样传递 DOT：只对应用程序自己写出的 DOT 这样做。对于不受信任的 DOT，还要以非特权用户在隔离的文件系统中运行 Graphviz，并设置 `signal` 和 `maxOutputSize`。
- 没有 `signal` 时，布局时间没有上限：DOT 选择布局引擎（`layout` 属性）及其开销。

**证据**：带 `SM-4` 标签的测试和 `adapter-args` 模糊测试目标——argv 的构造、`toBlob` 及其失败路径和媒体类型、针对真实 `dot` 的输出限制和中止，以及浏览器桩。

## SM-5. 受信任的代码：模型、插件和上下文

模型类、`ModelKit`（`createModelKit`）、转换器和打印器插件以及 `react` 组件以应用程序的权限运行。提供行为不当的类或插件，或以类型所禁止的方式调用 API，是应用程序中的 bug，而不是 ts-graphviz 的漏洞。库仍然会在可能的地方安全地失败：无效的边端点是 `TypeError`（`TSG_ERR_INVALID_EDGE_TARGETS`），缺少插件是 `Error`（`TSG_ERR_NO_PLUGIN`），React 中的 `htmlLikeFromElement` 限制递归深度（默认 1000）并检测循环。

**类型扩展**（由 `defineSchema` 定义、带有您自己的属性、值类型、布局或格式的模式，参见 *扩展 ts-graphviz*）改变 TypeScript 类型并添加名称；它们不添加会运行的代码，本身不是攻击面。`sanitize` 在运行时检查 DOT 中的内容：在默认策略下，模式的属性会受到每个值都要受到的检查；strict 策略会拒绝它，除非 `sanitize` 得到了该模式（它的 `schema` 选项，由适配器传入）并且该属性位于模式赋予它的那种对象上（`node` 属性在节点上和 `node [...]` 中，`edge` 属性在边上和 `edge [...]` 中，`graph`、`subgraph` 和 `cluster` 属性在该种类的图及其 `graph [...]` 中；在任何位置设置了 `cluster` 的源码中，名称不是 `cluster…` 的子图只接受模式同时赋予两者的属性），并且无论模式怎么说，都绝不允许读取文件的属性；此时模式得到的样式名称（`values.extend('sketchy')`，仅限字母）是已知样式。在 `sanitize` 开启时，输出格式会被拒绝，除非它在任何 `:renderer` 后缀之前的名称是 `sanitize` 已检查过的格式。进行扩展，以及决定根据不受信任的输入渲染自定义属性或格式，是应用程序的责任。

## SM-6. 供应链

这些包如何到达您手中也是模型的一部分：如果 tarball 不是从这个仓库构建出来的，再强的解析器也毫无用处。

- 发布版本通过 OIDC trusted publishing 以 npm provenance 发布；请用 `npm audit signatures` 验证。
- 构建是可复现的：CI 从干净的检出对每个包构建并打包两次，如果某个 tarball 不同就会失败，因此可以从 git 标签重新构建一个发布版本，并与 npm 的 tarball 比较（参见[验证发布版本](/docs/ts-graphviz/advanced-topics/security-policies#verifying-a-release)）。
- GitHub Actions 以提交的 SHA 固定，并用 zizmor 进行 lint；CodeQL 扫描每一次 push 和 pull request。
- 依赖由 Dependabot 带冷却期地更新，pnpm 强制执行 `minimumReleaseAge` 和 trust policy，因此刚发布的恶意版本不会被自动安装。
- OpenSSF Scorecard 和 Best Practices 徽章公开跟踪其余的实践。

## 支持的运行时

SM-4 和 SM-7 的保证取决于 Graphviz 的构建和 JavaScript 运行时。本节说明 `sanitize` 以什么为依据，以及测试了什么。

**Graphviz**

- **推荐：最新的 Graphviz 发布版本。** 上游会定期修复崩溃和内存安全方面的 bug，其中许多没有 CVE，而较旧的构建仍然带有这些问题。Graphviz 中的崩溃或内存安全 bug 不是检查 DOT 所能发现的，因此 `sanitize` 不会让过时的 Graphviz 变得安全。
- **`sanitize` 的依据：** Graphviz 文档所描述的、并且 ts-graphviz 的测试在 CI 所运行的发行版的 Graphviz 包上观察到的属性、格式和输出行为，以 ts-graphviz 发布时为准。包含 SM-7 声称会被拒绝的构造却通过了 `sanitize` 的 DOT，无论 Graphviz 是什么版本，都是 ts-graphviz 的 bug。
- **已测试：** CI 用该发行版的包运行测试套件，包括针对真实 `dot` 的测试和差分测试。端到端示例还会在 macOS（Homebrew）和 Windows（Chocolatey）上用最新的发布版本渲染；这些运行不会重复 `sanitize` 的检查。
- **`sanitize` 不知道的内容：** Graphviz 在某个 ts-graphviz 版本发布之后添加的属性、格式或行为。在默认策略下，这样的属性会通过；参见 SM-7。

**格式和插件**

- 给出 `format` 时（适配器总是会传入），`sanitize` 只接受 SM-7 中列出的已检查格式，并拒绝其他格式，包括 `ismap`。
- 格式之后的渲染器和格式化器（`png:cairo`、`png:cairo:gd`）选择一个插件。存在哪些插件以及它们做什么，是 Graphviz 安装的配置；`sanitize` 只检查格式名称。`library` 选项（`-l`）指定 Graphviz 会复制到 PostScript 输出中的 PostScript 库文件。两者都是受信任的配置。除非应用程序在模式的 `types.format` 中给出完整的名称，否则适配器不会传递后缀：否则它的 `format` 必须是文档中列出的名称之一。
- Graphviz 自己限制所加载文件的方式（环境变量、命令行选项、包装脚本）因版本而异，不是可移植的隔离手段。适配器不设置其中任何一项；请使用平台的隔离机制（SM-7）。

**JavaScript 运行时**

- **Node.js 22 及更高版本**（适配器的 `engines`；CI 测试 22、24 和 26）。适配器需要启动 `dot` 可执行文件的权限。
- **Deno**（CI 测试 LTS 版本）。`toBlob` 需要 `--allow-run`（可以限制为该命令，`--allow-run=dot`），不需要 `--allow-write`。Deno 的权限不会约束子进程：无论 `--allow-read` 或 `--allow-net` 怎么设置，Graphviz 都在这些权限之外以用户的权限运行。
- **浏览器**：适配器的入口点抛出 `TSG_ERR_UNSUPPORTED_ENVIRONMENT`；不会渲染任何内容，因此也没有需要放入沙箱的东西。
- **Windows 批处理文件。** Windows 通过 `cmd.exe` 运行 `.bat` 或 `.cmd` 文件，而 `cmd.exe` 像 shell 那样读取参数，因此 SM-4 的“不使用 shell”只对可执行文件成立。在 Windows 上，`toBlob`（Node.js 和 Deno）会在启动之前以 `CommandExecutionError`（`TSG_ERR_COMMAND_FAILED`）拒绝名称以 `.bat` 或 `.cmd` 结尾的 `dotCommand`（不区分大小写，后面跟着会被 Windows 去掉的点和空格时也一样），无论运行它的是哪个运行时版本。运行时也会拒绝这样的文件：Node.js 22 及更高版本在不使用 shell 时（`EINVAL`），Deno 从 2.5.6 开始。像 `dot` 这样不带扩展名的名称不受影响：Node.js 和 Deno 只查找可执行文件（`.exe`、`.com`），从不查找批处理文件。请把 `dotCommand` 指向 `dot.exe`，而不是批处理包装器。在其他平台上，名为 `*.bat` 的文件会像其他任何可执行文件一样启动。

## SM-7. `sanitize`（渲染不受信任的 DOT）

默认情况下，Graphviz 会读取 DOT 指名的文件并写出 DOT 给出的链接，而适配器不会把它放入沙箱。在 CI 使用的 Graphviz 上观察到：由 `shapefile`（配合 `shape=epsf`）或 `image` 指名的 EPS 文件会被复制到 `-Tps` 输出中；`image` 和类似 HTML 的 `<IMG SRC>` 会把图像嵌入栅格输出，并在 SVG 中暴露路径和尺寸；`stylesheet` 和 URL 属性（`URL`、`href` 等，以及类似 HTML 的标签中的 `HREF`）会写入 SVG，因此在内联提供的 SVG 中点击链接时，`javascript:` URL 会作为脚本运行。Graphviz 在它写出的链接中保留 `&#58;` 这样的字符引用，并展开 URL 中 `\N` 形式的转义；PostScript 输出和图像映射会未经转义地包含某些值。适配器默认运行的、来自 `@ts-graphviz/ast` 的 `sanitize`，会针对已检查的格式拒绝下面列出的构造（其依据参见[支持的运行时](#支持的运行时)）。

`sanitize` 检查 DOT；它不是沙箱，也不会使输出变得无害。它针对的是由 DOT 指示的文件访问：在 `image`、`shapefile`、`imagepath`、`fontpath`、`stylesheet`、字体路径或 `<IMG SRC>` 中指名的文件。Graphviz 每次运行时还会读取它自己的文件（字体文件、它的插件库及其配置），而 Graphviz 中的崩溃或内存安全 bug 不是检查 DOT 所能发现的。请在隔离的环境（容器，或以其自己的非特权用户运行的独立 worker）中渲染来自您不信任的一方的 DOT，限制文件系统和网络访问，并用操作系统对 CPU、内存、运行时间和进程数量加以限制。适配器把 `dot` 作为子进程启动，但不应用其中任何一项。

**保证**

- **解析，而不是模式匹配。** 源码按 SM-1 的限制解析，在 AST 上检查，然后重新打印；返回的文本（适配器渲染的那份）由检查过的 AST 打印而成，绝不是从输入复制的，因此 Graphviz 读到的就是被检查过的内容。这份文本对 Graphviz 和对解析器含义相同，这一点由 SM-1 和 SM-2 的差分测试和模糊测试目标检查。
- **拒绝的内容**，以名为 `SecurityError`、代码为 `TSG_ERR_UNSAFE_DOT` 的 `DOMException` 拒绝，并给出属性及其位置：
  - `image`、`shapefile`、`imagepath`、`fontpath`、`stylesheet` 和 xdot 绘图程序（`_draw_`、`_ldraw_`、…、`_background`），在任何语句上，不区分大小写；
  - URL 属性（`URL`、`href`、`edgeURL`、`headURL`、`tailURL`、`labelURL` 及其 `href` 形式，类似 HTML 的标签中的 `HREF`），除非是相对链接或 `http`、`https`、`mailto`；或者当它们包含空白或控制字符（换行会向 `-Timap` 图像映射添加一条指令）、引号或尖括号（SVG 输出把链接未经转义地写在引号之间，因此引号——包括从类似 HTML 的标签中的 `&quot;` 解码出来的引号——会结束该属性），或反斜杠转义（`\N` 会展开为节点名称）时；
  - 类似 HTML 的字符串中的 `<IMG>` 和任何 `SRC`，以及无法作为 XML 读取的标记；
  - 含有字母、数字和 `_ . , : = + -` 以外字符的字体名称（`fontname`、`labelfontname`、`FACE`），空格在 PostScript 格式以外是允许的：路径会指向字体文件，而 Graphviz 把名称原样写入 PostScript，在那里其他任何字符以及单词之间的空格都是代码；
  - 已知样式和 `setlinewidth(n)` 以外的 `style` 值（原样写入 PostScript）、带换行的值，或在 `plain` 格式下带空格的值；名称以外的 `shape` 值；含有颜色语法（字母、数字、`# / : ; . , _ + -`）之外字符的颜色——`plain` 输出把样式、形状和颜色作为原始字段写出；
  - 在 Graphviz 展开之后可能拼出字符引用的替换转义（`\N`、`\G`、`\E`、`\T`、`\H`、`\L`）：带转义的值中的 `&`，当某个值把转义与其他文本混在一起时含有 `&` 的名称，以及标签和工具提示文本之外的 `\L`（标签的副本，Graphviz 会对它解码）；
  - 任何位置的控制字符（会被复制到 JSON 和 XML 输出中，而它们无法容纳控制字符），名称、端口和 `comment` 中的换行（原样进入 PostScript 注释），以及标签和工具提示文本之外的、XML 自身以外的命名字符引用（按书写的样子复制到 SVG 中，而在那里它们是未定义的）。

  每项检查都针对值的每一种读法进行，从书写的原样到完全解码之后，因为类似 HTML 的标签会由 Graphviz 的 XML 解析器解码，而 SVG 又会由浏览器再解码一次。
- **strict 策略。** 使用 `policy: 'strict'` 时，`sanitize` 还会拒绝 ts-graphviz 不认识的每个属性（精确的名称，来自生成的属性类型；编译器使两者保持同步）、没有自己语法的属性的、数字、名称和列表以外的值（不含引号、反斜杠、`< > & ( ) %` 或换行），以及 Graphviz 未定义的类似 HTML 的标签的标记和属性。它不认识的属性会被拒绝而不是放行，因此默认列表的缺口（见下文）被堵上了。它仍然是对已知内容的检查：它无法排除被允许的属性、格式、插件或 Graphviz 版本的未知行为。
- **输出格式。** 没有给出格式时，`sanitize` 会同时应用每种已检查格式的规则（字体名称或样式中不能有空格）。给出输出格式时（适配器总是会传入），它只应用该格式的规则，拒绝 `ismap`（它把每个区域的工具提示原样写在其 URL 所在的行上，而工具提示默认是标签，因此一个普通的 `\n` 就会添加一行），并拒绝每一种未检查的格式。已检查的格式：`svg`、`svgz`、`png`、`jpg` / `jpeg` / `jpe`、`gif`、`webp`、`pdf`、`json`、`json0`、`dot_json`、`xdot_json`、`xdot`、`dot`、`gv`、`canon`、`plain`、`plain-ext`、`ps`、`ps2`、`eps`、`imap`、`imap_np`、`cmapx`、`cmapx_np`。渲染器和格式化器后缀（`png:cairo`）会被接受，但不被检查：只检查第一个 `:` 之前的部分，而它所选择的插件写出什么，取决于 Graphviz 的安装（参见[支持的运行时](#支持的运行时)）。

**不作承诺**

- 布局开销：`layout`、`size`、`dpi`、`maxiter` 之类会通过。请传入 `signal: AbortSignal.timeout(ms)` 以便在期限之后停止渲染（SM-4），并为 CPU 和内存设置操作系统限制；`maxOutputSize` 只限制所保存的输出。
- 输出中的文本：标签、工具提示、id 和注释由 Graphviz 作为文本写出（在 SVG 中经过转义）；以其他方式把输出放入 HTML 的应用程序必须自己进行转义。
- 在默认策略下，较新的 Graphviz 版本添加的属性：默认策略是一份已知会读取文件、写出链接或未经转义地到达输出的内容的列表。strict 策略没有这个缺口。
- 隔离。Graphviz 以启动它的进程的权限运行，并读取它一向读取的文件；约束它，以及限制它的 CPU、内存和进程，是操作系统或容器的工作（见上文）。
- 安全的链接目标。被允许的方案（相对链接、`http`、`https`、`mailto`）并不说明链接指向哪里：它仍然可以导航到任意地址，或让查看器请求任意地址。哪些 URL 可以接受，以及如何嵌入 SVG（例如用 `<img>` 作为图像，或在严格的 Content-Security-Policy 下内联），由应用程序决定。

**证据**：带 `SM-7` 标签的测试——每条规则的单元测试，包括编码形式和转义形式，并与真实的 Graphviz 输出核对；关于 `sanitize` 要么拒绝生成的 DOT、要么返回能解析为相同 AST 且是不动点的文本的属性测试；strict 策略的允许列表的单元测试；一项针对真实 `dot`、在两种策略下进行的测试，检查为被接受的 DOT 写出的 SVG 中的每个链接，在按浏览器的方式解码之后，都是相对链接或 `http`、`https`、`mailto`（链接值由编码的方案、多层引用、`\N` 和空白构造；绕过 `sanitize` 时它会失败）；一项在两种策略下进行的测试，检查充满棘手但被接受的值的源码能渲染为每一种已检查的格式，并且每份输出都保持完整（JSON 能解析，DOT 能读回，`plain` 和图像映射只包含它们自己的记录，PostScript 的字体设置是一个记号）；以及适配器测试：不安全的源码在命令启动之前被拒绝，而 `sanitize: false` 会让真实的 `dot` 把文件复制到它的输出中。

## 安全报告的范围

在范围之内，请私下报告（参见 [SECURITY.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/SECURITY.md)）：

- 任何使进程崩溃、挂起，或在不抛出错误的情况下超过文档所述限制的 `parse` / `fromDot` 输入；
- 任何作为模型中的普通 `string`、却在 `toDot` 之后改变了 DOT 结构的字符串（注入）；
- 文档所述 API 抛出的任何不是带类型和代码的错误的异常；
- 适配器启动了 shell，或把用户数据传到了命令或选项所在的位置；
- 通过了 `sanitize`，却仍然让 Graphviz 读取文件或写出 `javascript:`（或其他不被允许的）链接的 DOT；
- 发布流水线或已发布制品中的缺陷。

在范围之外：

- Graphviz 本身对 ts-graphviz 忠实生成的 DOT 的行为（请向 Graphviz 报告；如果库能提供帮助，我们会补充指引）；
- 应用程序放入 `htmlLike()` / `escString()` 或 JSX 属性中的内容；
- 应用程序提供的自定义模型类、插件或 `dotCommand` 值；
- ts-graphviz 没有暴露的依赖中的漏洞（请向该依赖报告；我们仍然会升级它）。

## SM-8. 进程共享的状态（原型污染）

ES 模块和内置原型由一个进程的每个模块共享。应用程序中其他地方的 bug（深度合并、查询字符串或 JSON 解析器）可能向 `Object.prototype` 添加属性；这样被污染的属性不得改变 ts-graphviz 的行为。

**保证**

- **选项是自有属性。** 每个公开的入口点都只从其自有的可枚举属性读取它的选项对象，以及嵌套在其中的选项对象（`attributes` 及其 `graph` / `node` / `edge`、`sanitize` 的选项对象、`parse`、`convert`、`print`）（`@ts-graphviz/common` 中的 `ownOptions`）。继承来的属性绝不会选择命令（`dotCommand`）、关闭 `sanitize`、添加参数（`library`、`-G`）、提高解析限制，或改变解析或打印的内容（#1757）。
- **进程选项和命令行是自有属性。** Node.js 入口用没有原型的选项、`shell: false`，以及由 `process.env` 自有变量构成的无原型副本作为环境来启动 `dot`（否则 `child_process.spawn` 会把继承来的可枚举键复制到子进程的环境中，而且某些 Node.js 版本会读取继承来的 `shell`）。Deno 入口向 `Deno.Command` 和 `Deno.open` 传递无原型的选项。`library` 中只有数组自身拥有的元素会被传递；空位会被跳过。
- **输出到达它应该到达的地方，一个字节都不差。** 这对继承来的数据值成立：字符串、数字、布尔值，以及只包含这类值的普通对象和数组。对于包含函数或类型化数组的值则不成立，例如带有缓冲区和回调的 `onread`（参见 *不作承诺*）。Node.js 会把流的选项对象复制到一个普通对象中，因此适配器不向 Node.js 的流提供选项对象。命令的输入以字节写入。即使有继承来的 `encoding`，它的输出也以字节读取，并以用无原型选项构建的 Blob 返回，因此继承来的 `type` 或 `endings` 不会生效。每个管道在结束后就被释放，因此继承来的 `allowHalfOpen` 无法让调用一直等待。
- **可选字段只在被拥有时读取。** 节点引用的 `port` 和 `compass` 只有在 AST 节点或模型端点拥有它们时才读取（解析出的 `a -> b` 两者都没有），因此继承来的属性绝不会代替它们被打印、转换或检查。
- **按名称查找时读取自有条目。** 传给 `with()` 的模型类、`htmlLikeFromElement` 的元素表，以及 `isTsGraphvizError` 检查的 `code`，都只作为自有属性读取。
- **没有共享的配置。** 导入包不会改变任何共享状态（v4 移除了共享的模型上下文，参见 v3 到 v4 的指南）；默认值来自冻结的对象（`defaultModelKit`、`legacyModels`、模型工厂）。
- **导出的数据已冻结。** `ERROR_CODES` 无法被修改，因此没有任何模块能改变 `isTsGraphvizError` 接受的内容。

**不作承诺**

- **在进程中运行的代码是受信任的**（SM-5）。导出的类和函数没有被冻结，以便测试可以对它们进行 spy，应用程序可以扩展它们；替换导出类的方法或 `String.prototype.replaceAll` 这样的内置函数的代码，可以改变库的行为。冻结也无法阻止这一点：这样的代码可以改变库自身所依赖的内置函数。
- Node.js 用它自己的流选项创建命令的管道。继承来的 `highWaterMark`、`objectMode`、`signal`、`captureRejections` 或 `defaultEncoding`（或其变体）可能使 `toBlob` 失败。继承来的、已中止的 `signal` 会让 Node.js 引发一个它不向调用方报告的 `AbortError`。它们都不会改变输出。这发生在 Node.js 内部，因此适配器无法避免。继承来的函数或类型化数组，例如带有缓冲区和回调的 `onread`，可以改变 Node.js 对管道所做的事。只有代码才能把它放在那里，而代码是受信任的（SM-5）。

**证据**：带 `SM-8` 标签的测试——属性测试：把任意入口点的任意选项名在 `Object.prototype` 上设为任意值时，适配器的命令、参数和检查过的源码，以及 `parse`、`sanitize`、`fromDot`、`toDot` 和 `htmlLikeFromElement` 给出的结果，与原型干净时相同；并且导出的数据已冻结。`tools/biome-plugins` 中的 Biome 插件会报告未经 `ownOptions()` 就被解构的选项对象，以及带着原型被交给运行时的选项或流的源。

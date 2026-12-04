---
description: 使用 ts-graphviz 将图表渲染为 SVG 或 PNG 等图像。
---
# 将图表渲染为图像

虽然 `ts-graphviz` 模块专注于使用 DOT 语言建模图表并生成 DOT 字符串，但您可能希望将图表渲染为 SVG 或 PNG 等图像格式。这时，`ts-graphviz/adapter` 模块就派上用场了。

`ts-graphviz/adapter` 模块允许您在各种运行时环境（Node.js、Deno）中执行 Graphviz 的 `dot` 命令，将 DOT 字符串转换为图像文件。这使您能够在应用程序中将图表可视化为图像，或将其导出以供其他地方使用。

:::danger
目前，`ts-graphviz/adapter` 不支持在浏览器中运行。如果您想在浏览器中可视化 DOT 语言或将其输出为图像，需要使用其他 npm 库，例如 [d3-graphviz](https://www.npmjs.com/package/d3-graphviz) 或 [@hpcc-js/wasm-graphviz](https://www.npmjs.com/package/@hpcc-js/wasm-graphviz)。
:::

## 功能：

- **执行 Graphviz 命令**：从代码中运行 `dot` 命令以生成图像。
- **支持多种运行时**：适用于 Node.js 和 Deno 环境。
- **输出格式**：将 DOT 字符串转换为 SVG、PNG、PDF 等格式。
- **经过检查的源码**：在命令启动之前，用 `sanitize` 检查 DOT 源码（参见[清理 DOT 源码](#sanitizing-the-dot-source)）。

:::warning
确保在您的系统上安装了 [Graphviz](https://graphviz.org/download/)，以便 `dot` 命令可用。
:::

## 示例：

### 将 DOT 渲染为 Blob

```typescript
import { toBlob } from 'ts-graphviz/adapter';

const dot = `
  digraph example {
    node1 [ label = "My Node" ];
  }
`;

const blob = await toBlob(dot, { format: 'svg' });

console.log(blob.type); // 'image/svg+xml'
const svg = await blob.text();
```

`toBlob` 在 `dot` 成功之后返回，整个输出都在内存中；所有失败都会在读取之前以 Promise 的 reject 报告。可以用 `text()`、`arrayBuffer()` 或 `stream()` 读取 Blob，也可以在请求处理程序中用 `new Response(blob)` 返回它。

默认的 `format` 是 `'svg'`，默认的 `layout` 是 `'dot'`。

### 渲染模型

`ts-graphviz/adapter` 的 `toBlob` 也接受模型或其 [DOT DSL](./01-dot-dsl.md)，并替您调用 `toDot`：

```typescript
import { digraph } from 'ts-graphviz';
import { toBlob } from 'ts-graphviz/adapter';

const G = digraph((g) => {
  g.edge(['a', 'b']);
});

const blob = await toBlob(G, { format: 'png' });

console.log(blob.type); // 'image/png'
```

### 将图像写入文件

输出写到哪里、允许哪些路径，由您的应用程序决定：

```typescript
import { writeFile } from 'node:fs/promises';
import { toBlob } from 'ts-graphviz/adapter';

declare const dot: string;

const blob = await toBlob(dot, { format: 'png' });
await writeFile('./result.png', blob.stream());
// In Deno: await Deno.writeFile('./result.png', blob.stream());
```

:::tip
在浏览器中请用 `<img src>` 显示 SVG Blob，而不要作为文档打开：在标签页或框架中打开 `image/svg+xml` 的 `blob:` URL，会以您的应用程序的源运行。
:::

## 清理 DOT 源码 {#sanitizing-the-dot-source}

Graphviz 会读取 DOT 源码指名的文件，并把源码给出的链接写入输出。因此 `toBlob` 在启动命令之前用 [`sanitize`](./06-using-ast.md#checking-untrusted-dot) 检查源码，并把检查过的文本交给命令。这是默认行为（`sanitize: true`）。

该检查会以名为 `SecurityError`、`code` 为 `TSG_ERR_UNSAFE_DOT` 的 `DOMException` 拒绝：

- 让 Graphviz 读取文件的属性：`image`、`shapefile`、`imagepath`、`fontpath`、`stylesheet`、是路径的字体名称，以及 类似 HTML 的标签中的 `<IMG>`；
- 相对链接、`http`、`https` 或 `mailto` 以外的链接（`URL`、`href` 等），例如 `URL="javascript:…"`；
- 会未经转义地到达某些输出格式的值，例如未知的 `style` 或控制字符；
- 尚未检查过的输出格式，例如 `vml` 或 `fig`。

无法解析的源码会在命令启动之前以 `DotSyntaxError`（`code` 为 `TSG_ERR_DOT_SYNTAX`）拒绝。

```typescript
import { toBlob } from 'ts-graphviz/adapter';

const dot = 'digraph { a [image = "./logo.png"]; }';

try {
  await toBlob(dot);
} catch (e) {
  console.log(e instanceof DOMException && e.name); // 'SecurityError'
}

// The DOT is your own: render it as it is.
const blob = await toBlob(dot, { sanitize: false });
```

`sanitize` 选项接受：

| 值 | 含义 |
| --- | --- |
| `true`（默认） | 用默认策略检查源码。 |
| `{ policy: 'strict' }` | 还会拒绝 Graphviz 未定义的所有属性和 类似 HTML 的标记。 |
| `{ maxASTNodes: … }` 及其他解析器限制 | 用这些限制检查源码。它们可以与 `policy` 一起给出。 |
| `false` | 不检查。源码不经解析，原样到达 Graphviz。 |

```typescript
import { toBlob } from 'ts-graphviz/adapter';

declare const untrustedDot: string;

const blob = await toBlob(untrustedDot, {
  sanitize: { policy: 'strict' },
});
```

:::danger
只有对您的应用程序自己写出的、其中每个属性值和标签都受信任或已验证的 DOT，才设置 `sanitize: false`：`image` 来自请求的模型不是受信任的 DOT。是否检查由您的应用程序决定：切勿从请求中取得 `sanitize` 的值。

`sanitize` 检查 DOT；它不是沙箱。对于来自您不信任的一方的 DOT，还要设置 `signal` 和 `maxOutputSize`，并在隔离的环境中运行 Graphviz。[安全模型](../11-advanced-topics/06-security-model.md)列出了检查什么、不检查什么。
:::

## 限制时间和输出大小

布局的开销取决于 DOT 源码，`toBlob` 默认不限制它。

- `signal` 停止命令：信号中止时，进程被杀死，调用以 `signal.reason` 拒绝。`AbortSignal.timeout(ms)` 给出时间限制，并以名为 `TimeoutError` 的 `DOMException` 拒绝。
- `maxOutputSize` 是输出的最大字节数。默认值为 128 MiB。命令写出更多时，它会被杀死，调用以 `code` 为 `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` 的 `RangeError` 拒绝。`0` 禁用该限制。

```typescript
import { toBlob } from 'ts-graphviz/adapter';

declare const dot: string;

const blob = await toBlob(dot, {
  format: 'svg',
  signal: AbortSignal.timeout(10_000), // 10 seconds
  maxOutputSize: 10 * 1024 * 1024, // 10 MiB
});
```

## 处理错误

适配器有意抛出的每个错误都有一个以 `TSG_ERR_` 开头的 `code`。请按 `code` 匹配，而不是按消息匹配：消息在任何版本中都可能改变。`isTsGraphvizError(e)` 判断一个错误是否带有 `code`。

| 情况 | 错误 | `code` |
| --- | --- | --- |
| DOT 无法解析 | `DotSyntaxError` | `TSG_ERR_DOT_SYNTAX` |
| `sanitize` 拒绝了 DOT 或输出格式 | 名为 `SecurityError` 的 `DOMException` | `TSG_ERR_UNSAFE_DOT` |
| 数据选项（`format`、`layout`、`attributes`、数字或标志）超出其类型或范围 | `TypeError` 或 `RangeError` | `TSG_ERR_INVALID_OPTION` |
| 命令无法启动，或以错误退出 | `CommandExecutionError` | `TSG_ERR_COMMAND_FAILED` |
| 输出大于 `maxOutputSize`，或 `maxOutputSize` 为负数或不是有限值 | `RangeError` | `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` |
| `signal` 中止 | `signal.reason`（`AbortError` 或 `TimeoutError`） | 无 |

`CommandExecutionError` 带有所运行的 `command`，并且在进程确实启动过时带有 `exit.code`、`exit.signal` 和 `exit.stderr`。如果没有安装 Graphviz，`exit` 为 `undefined`，`cause` 是运行时的错误。

```typescript
import { isTsGraphvizError } from 'ts-graphviz';
import { CommandExecutionError, toBlob } from 'ts-graphviz/adapter';

declare const dot: string;

try {
  const blob = await toBlob(dot, { signal: AbortSignal.timeout(10_000) });
  console.log(blob.size);
} catch (e) {
  if (e instanceof CommandExecutionError) {
    // code: 'TSG_ERR_COMMAND_FAILED'
    console.error(e.command, e.exit?.code, e.exit?.signal);
    console.error(e.exit?.stderr);
  } else if (isTsGraphvizError(e)) {
    switch (e.code) {
      case 'TSG_ERR_DOT_SYNTAX':
        console.error('The DOT does not parse.');
        break;
      case 'TSG_ERR_UNSAFE_DOT':
        console.error('The DOT was rejected by sanitize.');
        break;
      case 'TSG_ERR_OUTPUT_LIMIT_EXCEEDED':
        console.error('The output is too large.');
        break;
      default:
        throw e;
    }
  } else if (e instanceof DOMException && e.name === 'TimeoutError') {
    console.error('Graphviz took too long.');
  } else {
    throw e;
  }
}
```

:::warning
`CommandExecutionError` 的消息及其 `exit.stderr` 来自 Graphviz。它们可能包含文件路径和 DOT 源码的片段。请为运维人员记录到日志中；不要原样展示给最终用户。
:::

## 说明

- **执行 `dot` 命令**：`toBlob` 用提供的 DOT 字符串（或模型）和选项执行 `dot` 命令。命令以参数数组启动，不经过 shell。
- **输出格式**：通过选项指定所需的输出格式（例如 `svg`、`png`）；Blob 的 `type` 是它的媒体类型，对于没有公认媒体类型的格式则为空。
- **运行时兼容性**：在 Node.js 和 Deno 环境中都能运行。
- **受信任的选项**：`dotCommand`、`library` 和 `schema` 是您的应用程序的配置。不要从最终用户的输入中取得它们。其他选项会在运行时检查。

## 何时使用 `ts-graphviz/adapter` 模块

- 当您需要将图表渲染为图像文件以进行可视化时。
- 如果您希望在应用程序中动态生成图像。
- 当将图表渲染集成到服务器端脚本或应用程序中时。

## 附加说明

- **浏览器支持**：`ts-graphviz/adapter` 不支持在浏览器环境中运行；在那里，`toBlob` 会抛出 `code` 为 `TSG_ERR_UNSUPPORTED_ENVIRONMENT` 的错误。如果需要在浏览器中渲染图表，请考虑使用 `d3-graphviz` 或 `@hpcc-js/wasm-graphviz` 等库。这些库使用 WebAssembly 在浏览器中渲染 DOT 图表。
- **Graphviz 安装**：确保已安装 Graphviz 并在系统的 PATH 中可访问。
- **升级**：如果您的代码调用 `toStream` 或 `toFile`，请参阅[迁移指南](../99-migration-guides/v3-to-v4/index.md)。

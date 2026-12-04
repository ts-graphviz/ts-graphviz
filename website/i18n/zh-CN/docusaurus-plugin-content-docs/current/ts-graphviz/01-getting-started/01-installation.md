---
description: 如何安装 ts-graphviz 并快速开始创建图表。
---
# 安装

## Node.js

可以使用包管理器安装此包。

```bash npm2yarn
npm install ts-graphviz
```

TypeScript 用户需要 **TypeScript 5.0 或更高版本**（参见[版本控制策略](../11-advanced-topics/03-versioning-policy.md#supported-typescript-versions)）。

## Deno

您可以通过指定以下内容来安装和使用此包：

```ts no-check
import { toDot } from 'npm:ts-graphviz';
```

:::info
[Deno v1.28 及以上版本支持 npm](https://deno.land/manual/node/npm_specifiers)。
:::


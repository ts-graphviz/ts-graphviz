---
description: ts-graphviz 的版本控制策略。
---
# 版本控制策略

## 概述

**ts-graphviz** 遵循 [**语义化版本控制 2.0**](https://semver.org/) 以确保一致性和可预测性。此策略阐明了我们如何管理重大变更，特别是与运行时支持相关的变更，以及用户在使用 **ts-graphviz** 时可以期待什么。

## 语义化版本控制

版本号格式为 **主版本号.次版本号.补丁号**，变更分类如下：

- **主版本号（MAJOR）**：引入向后不兼容的变更。
- **次版本号（MINOR）**：以向后兼容的方式添加功能。
- **补丁号（PATCH）**：以向后兼容的方式修复错误。

---

## 支持的主版本 {#supported-major-versions}

只支持最新的主版本。错误修复、安全修复和新功能都只提供给最新的主版本。新的主版本发布后，之前的主版本不再受支持。如果你在使用之前的主版本，请升级；变更内容见[迁移指南](../99-migration-guides/v3-to-v4/index.md)。

---

## 异常情况：TypeScript 版本更新

在某些情况下，**ts-graphviz** 可能会偏离严格的语义化版本控制：

- **TypeScript 定义**：由于以下原因，TypeScript 类型定义的重大变更可能会出现在次版本之间：
  - TypeScript 在其自身的次要更新中引入重大变更。
  - 采用仅在较新 TypeScript 版本中可用的功能，这可能会提高最低所需的 TypeScript 版本。

:::tip
对于 TypeScript 项目，我们建议固定 **ts-graphviz** 的次版本，以控制升级时间和兼容性测试。
:::

### 支持的 TypeScript 版本 {#supported-typescript-versions}

- **v4 需要 TypeScript 5.0 或更高版本。** 提高这一最低版本时，会在做出该变更的次版本的发布说明中公布。
- CI 对已发布的包（按从 tarball 安装的状态）用最低版本（5.0）、TypeScript 6 和 TypeScript 7 进行类型检查。每个版本都用 `moduleResolution` 的 `node16`、`nodenext` 和 `bundler`（包括适配器的 `browser` 和 `deno` 条件），以及 `strict`、`exactOptionalPropertyTypes` 和 `skipLibCheck: false` 进行检查。
- 这些包只提供 ES 模块。从 CommonJS 使用 `require()` 时，需要 TypeScript 5.8 或更高版本（`module: nodenext`）或 5.9 或更高版本（`module: node20`）才能通过类型检查。
- 使用 TypeScript 5.0 时，请使用仍然支持它的 `@types/node`（`ts5.0` dist-tag，`npm install -D @types/node@ts5.0`）；最新的 `@types/node` 需要 TypeScript 5.1 或更高版本。

---

## 信息共享

我们致力于就我们的版本控制和支持策略进行透明的沟通：

- **文档和发布说明**：所有关于版本控制策略和支持级别的变更将记录在我们的官方文档中，并在发布说明中详细说明。
- **社区参与**：鼓励用户订阅更新或关注我们的仓库，以了解最新的发展动态。

---

## 迁移支持

为了帮助用户在版本之间过渡，尤其是在发生重大变更时：

- **迁移指南**：我们提供全面的迁移指南，概述升级到新主版本的步骤。
- **代码示例**：包含示例以演示如何调整代码以适应变更。
- **支持渠道**：如果用户在迁移过程中遇到困难，可以通过社区论坛、问题跟踪器或其他支持渠道寻求帮助。

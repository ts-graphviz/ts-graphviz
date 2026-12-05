---
description: ts-graphviz 的安全策略。
---
# 安全策略

## 目的与重要性

在当今的软件开发环境中，**开源软件（OSS）** 在构建应用程序方面发挥着不可或缺的作用。根据 **Open Source Security Foundation（OpenSSF）** 的说法，现代应用程序的 **70% 到 90%** 由 OSS 组件构成[^1]，并且其依赖关系的复杂性与日俱增。

[^1]: Behlendorf, B. (2022, May 11). *Brian Behlendorf Testifies to Congress on Open Source Software Security*（原文为英文）. The Linux Foundation. Retrieved from [https://www.linuxfoundation.org/blog/blog/lf/brian-behlendorf-testifies-open-source-software-security](https://www.linuxfoundation.org/blog/blog/lf/brian-behlendorf-testifies-open-source-software-security)

### ts-graphviz 的影响与责任

**ts-graphviz** 是一个被广泛使用的库，每月下载量超过 200 万次，影响着范围广泛的应用程序。即使是不直接与 ts-graphviz 打交道的用户，也会通过依赖它的软件受到影响。

> ![Dependency](https://imgs.xkcd.com/comics/dependency.png)
>
> *软件依赖关系的示意图（来源：[xkcd.com/2347](https://xkcd.com/2347/)）*

这幅图突出了现代软件是如何依赖众多底层组件的。

**确保 ts-graphviz 的安全至关重要，因为漏洞可能沿着依赖关系层层传递，进而影响无数应用程序。**

## 对安全的承诺

ts-graphviz 致力于的不仅仅是提供安全的源代码。我们实施考虑到**整个软件供应链**的**全面安全措施**。这份投入确保用户可以放心地采用 ts-graphviz，知道它有助于构建安全可靠的应用程序。

## 软件供应链安全

我们认识到现代应用程序严重依赖开源软件，因此实施了在整个依赖链中防范漏洞的实践。

已经采取的措施：

- **CodeQL 分析**：[![CodeQL](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/codeql-analysis.yml/badge.svg)](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/codeql-analysis.yml)
  - 扫描 JavaScript/TypeScript 代码中的安全漏洞。它在向 main 推送时、在 pull request 上以及每周运行，结果会上传到 GitHub 的代码扫描面板。
- **CI 中的持续测试和静态分析**：[![Main](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/main.yaml/badge.svg)](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/main.yaml)
  - 在 CI 中包含测试和静态分析。这确保代码在合并到主分支之前经过测试，问题得到处理。
- **Provenance**：[![Provenance](https://img.shields.io/badge/npm_package-provenanced-green)](https://www.npmjs.com/package/ts-graphviz)
  - [npm provenance](https://docs.npmjs.com/generating-provenance-statements) 是一项让用户能够验证 npm 包的完整性和真实性的功能。它有助于确保包是可信的，并且没有被篡改。
- **可复现的构建**：每个 pull request，以及每次向 `main` 或 `next` 的推送，都会在不同的 runner 上把这些包构建并打包两次，如果某个 tarball 不同就会失败；如何自己重新构建已发布的版本，参见[验证发布版本](#verifying-a-release)。
- **OpenSSF Scorecard**：[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/ts-graphviz/ts-graphviz/badge)](https://scorecard.dev/viewer/?uri=github.com/ts-graphviz/ts-graphviz)
  - 评估供应链安全。它检查分支保护、维护状态和其他安全实践。Scorecard 是一个 CLI 工具，可以自动检查和评估安全风险，并且可以与 GitHub Actions 等 CI 工具集成以进行持续评估。它把结果发布到 OpenSSF API，并创建安全徽章。评分以报告的形式发布。
- **OpenSSF Best Practices 徽章**：[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/8396/badge)](https://www.bestpractices.dev/projects/8396)
  - 该项目的目标是通过回答与安全相关的问题并遵循最佳实践来满足这一徽章的标准。这有助于使包更加安全。
- **企业支持**：[![Tidelift](https://tidelift.com/badges/package/npm/ts-graphviz?style=flat)](https://tidelift.com/subscription/pkg/npm-ts-graphviz?utm_source=npm-ts-graphviz&utm_medium=readme)
  - 作为 Tidelift 订阅的一部分提供。ts-graphviz 和其他数千个包的维护者与 Tidelift 合作，为您用来构建应用程序的开源依赖提供商业支持和维护。节省时间、降低风险、改善代码健康状况，同时向您所使用的那些依赖的维护者付费。[了解更多](https://tidelift.com/subscription/pkg/npm-ts-graphviz?utm_source=npm-ts-graphviz&utm_medium=referral&utm_campaign=enterprise&utm_term=repo)。

### 验证发布版本 {#verifying-a-release}

这些包的构建是可复现的：对同一个提交构建两次，会得到字节相同的 tarball。`pnpm pack` 向 tarball 写入固定的时间戳（1985-10-26）、不写所有者，并使用固定的条目顺序；构建不会向输出写入日期、source map 或绝对路径；CI 在每次变更时检查两次干净的构建是否一致（`pnpm pack:check` 在本地运行相同的检查）。

因此，可以从 git 标签重新构建已发布的版本，并与 npm 提供的内容比较。每个包都以 `<name>@<version>` 打标签（例如 `ts-graphviz@3.0.13`、`@ts-graphviz/ast@3.0.7`）。构建需要该标签处 `.node-version` 中的 Node.js 版本，以及 `package.json` 的 `packageManager` 中的 pnpm 版本（Corepack 或 `pnpm env` 可以安装它们），因为输出来自这些版本所固定的打包工具和声明生成工具。

```bash
mkdir npm local

# the release, as npm serves it
npm view ts-graphviz@3.0.13 dist.integrity dist.tarball
npm pack ts-graphviz@3.0.13 --pack-destination npm

# the same version, built from its tag
git clone https://github.com/ts-graphviz/ts-graphviz.git
cd ts-graphviz
git checkout ts-graphviz@3.0.13
pnpm install --frozen-lockfile
pnpm codegen
pnpm build
pnpm --filter ts-graphviz pack --pack-destination ../local

# compare
cd ..
sha256sum npm/*.tgz local/*.tgz
mkdir npm-x local-x
tar -xzf npm/*.tgz -C npm-x
tar -xzf local/*.tgz -C local-x
diff -r npm-x local-x
```

预期的结果：

- `package/lib` 下的文件、README、CHANGELOG 和 LICENSE 完全相同。
- `package/package.json` 可能不同，但只是形式上不同：pnpm 在打包和发布时把内部依赖的 `workspace:` 范围替换为版本，而这两者写出键的顺序并不总是相同；注册表或发布步骤还可能添加本地打包时从不会有的字段（`_id`、`gitHead`、`_integrity`、`_resolved`、`_npm*` 等）。请在对键排序之后比较它（`jq -S . npm-x/package/package.json > a; jq -S . local-x/package/package.json > b; diff a b`）。由于这一个文件，tarball 的校验和（`dist.integrity`、`dist.shasum`）不一定与本地打包的结果逐字节一致；其中的文件则是一致的。（已用 `ts-graphviz@3.0.13` 检查：除了两个 `dependencies` 键的顺序之外，一切相同。）
- `npm audit signatures` 检查每个已安装包的注册表签名和 provenance 证明，后者把 tarball 与发布它的 GitHub Actions 运行和提交联系起来。重新构建则独立于 npm 确认，已发布的文件就是该提交所产生的内容。

如果 `lib/` 下的某个文件不同，请私下报告（参见 [SECURITY.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/SECURITY.md)），并附上两个 tarball 的校验和、标签，以及所使用的 Node.js 和 pnpm 版本。

## 报告漏洞

我们鼓励用户和安全研究人员报告任何漏洞或安全方面的顾虑。及时的报告使我们能够迅速处理问题，维护库的完整性和安全性。

请按照 [SECURITY.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/SECURITY.md) 中的说明私下报告漏洞。[安全模型](/docs/ts-graphviz/advanced-topics/security-model)说明了哪些内容在报告的范围之内。

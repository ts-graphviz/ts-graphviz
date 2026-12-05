<div align="center">

[![Main](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/main.yaml/badge.svg)](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/main.yaml)
[![CodeQL](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/codeql-analysis.yml/badge.svg)](https://github.com/ts-graphviz/ts-graphviz/actions/workflows/codeql-analysis.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/ts-graphviz/ts-graphviz/blob/main/LICENSE)
[![All Contributors](https://img.shields.io/github/all-contributors/ts-graphviz/ts-graphviz?color=orange)](#contributors-)

[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/8396/badge)](https://www.bestpractices.dev/projects/8396)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/ts-graphviz/ts-graphviz/badge)](https://scorecard.dev/viewer/?uri=github.com/ts-graphviz/ts-graphviz)
[![Tidelift](https://tidelift.com/badges/package/npm/ts-graphviz?style=flat)](https://tidelift.com/subscription/pkg/npm-ts-graphviz?utm_source=npm-ts-graphviz&utm_medium=readme)

[![npm version](https://badge.fury.io/js/ts-graphviz.svg)](https://badge.fury.io/js/ts-graphviz)
![node version](https://img.shields.io/node/v/ts-graphviz)
[![deno version](https://img.shields.io/badge/deno-lts-black?logo=deno)](https://github.com/denoland/deno)
[![npm](https://img.shields.io/npm/dm/ts-graphviz)](https://npmtrends.com/ts-graphviz)

# @ts-graphviz/adapter

Cross-platform interfaces for executing Graphviz DOT commands in various JavaScript runtimes.

🔗

[![GitHub](https://img.shields.io/badge/-GitHub-181717?logo=GitHub&style=flat)](https://github.com/ts-graphviz/ts-graphviz)
[![npm](https://img.shields.io/badge/-npm-CB3837?logo=npm&style=flat)](https://www.npmjs.com/package/ts-graphviz)
[![Reference](https://img.shields.io/badge/-API_Reference-3178C6?logo=TypeScript&style=flat&logoColor=fff)](https://ts-graphviz.github.io/api/)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/ts-graphviz/ts-graphviz)

[![Sponsor](https://img.shields.io/badge/-GitHub%20Sponsor-fff?logo=GitHub%20Sponsors&style=flat)](https://github.com/sponsors/ts-graphviz)
[![OpenCollective](https://img.shields.io/badge/-OpenCollective-7FADF2?logo=opencollective&style=flat&logoColor=white)](https://opencollective.com/ts-graphviz)

[![format: Biome](https://img.shields.io/badge/format%20with-Biome-F7B911?logo=biome&style=flat)](https://biomejs.dev/)
[![test: Vitest](https://img.shields.io/badge/tested%20with-Vitest-6E9F18?logo=vitest&style=flat)](https://vitest.dev/)
[![build: Vite](https://img.shields.io/badge/build%20with-Vite-646CFF?logo=vite&style=flat)](https://vite.dev/)

</div>

---

> It is part of the ts-graphviz library, which is split into modular packages to improve maintainability, flexibility, and ease of use.

This library renders DOT language strings into the output formats of Graphviz by running the `dot` command, with implementations for Node.js and Deno.

- [Graphviz](https://graphviz.gitlab.io/) must be installed so that the dot command can be executed.
- Node.js 22 or later, or the current Deno LTS. On Deno, `toBlob` needs the permission to run the command (`--allow-run`, which can be limited to `--allow-run=dot`).
- The package has an entry for browsers so that a bundle builds, but nothing is rendered there: its `toBlob` throws an error with the code `TSG_ERR_UNSUPPORTED_ENVIRONMENT`.

Execute the dot command and get its output as a `Blob`.

## Installation

```bash
# npm
$ npm install -S @ts-graphviz/adapter
# or yarn
$ yarn add @ts-graphviz/adapter
# or pnpm
$ pnpm add @ts-graphviz/adapter
```

The same `toBlob` is in the `ts-graphviz/adapter` entry of the `ts-graphviz` package, where it also takes a graph in place of the DOT string.

![Adapter State Machine](./media/adapter-state-machine.svg)

## `toBlob`

`toBlob` renders a DOT language string with the dot command and returns its output as a [`Blob`](https://developer.mozilla.org/docs/Web/API/Blob), on Node.js and Deno alike. The output is held in memory: the Blob is returned once the command has succeeded, and every failure rejects the promise, before you read anything. Its `type` is the media type of the format (`image/svg+xml`, `image/png`, `application/pdf`, `application/json`, `text/vnd.graphviz`, …), or empty for a format without a well-known one.

```ts
import { writeFile } from 'node:fs/promises';
import { toBlob } from '@ts-graphviz/adapter';

const dot = `
  digraph example {
    node1 [
      label = "My Node",
    ]
  }
`;

const blob = await toBlob(dot, { format: 'svg' });

const svg = await blob.text(); // a string
const bytes = new Uint8Array(await blob.arrayBuffer());
const stream = blob.stream(); // a Web ReadableStream<Uint8Array>
const response = new Response(blob); // e.g. from a request handler

// Writing it to a file is up to you, and so is choosing the path:
await writeFile('./result.svg', blob.stream());
// Deno: await Deno.writeFile('./result.svg', blob.stream());
```

Show an SVG Blob as an image (`<img src>`), not as a document: a `blob:` URL of `image/svg+xml` opened in a tab or a frame runs any script in the SVG with your application's origin.

`toBlob` accepts configuration options to customize the rendering process.

## Configuration Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `format` | `Format` | `'svg'` | Output format (`-T`): one of the documented names, without a `:renderer` suffix, or a name in the `types.format` of `schema`. |
| `layout` | `Layout` | `'dot'` | Layout engine (`-K`): `dot`, `neato`, `fdp`, `sfdp`, `circo`, `twopi`, `nop`, `nop2`, `osage`, `patchwork`, or a name in the `types.layout` of `schema`. |
| `attributes` | `{ graph?, node?, edge? }` | none | Default graph, node and edge attributes (`-G`, `-N`, `-E`). |
| `scale` | `number` | none | Scale of the input (`-s`): a finite number greater than 0. |
| `y` | `boolean` | none | Invert the y coordinate in the output (`-y`). |
| `suppressWarnings` | `boolean` | `true` | Suppress Graphviz warning messages (`-q`). |
| `signal` | `AbortSignal` | none | Kills the command when aborted; the call rejects with the signal's reason. |
| `maxOutputSize` | `number` | `134217728` (128 MiB) | Largest output, in bytes, the command may write before it is killed. `0` disables the limit. |
| `sanitize` | `boolean \| Omit<SanitizeOptions, 'schema'>` | `true` | Checks the DOT with `sanitize` from `@ts-graphviz/ast` before it is rendered. Its options object does not take `schema`: pass the schema as the `schema` option. See [Processing User-Provided DOT Files](#processing-user-provided-dot-files). |
| `dotCommand` | `string` | `'dot'` | The Graphviz command to run. Trusted configuration. |
| `library` | `string[]` | none | PostScript library files to use (`-l`). Trusted configuration. |
| `schema` | `Schema` | none | A schema from `defineSchema` (`@ts-graphviz/common`). Its `types.format` and `types.layout` (`values.extend('mp4')`) name formats and layout engines a Graphviz plugin adds, accepted as `format` and `layout` for this call; its attributes type `attributes`, and `sanitize` takes it. Trusted configuration. `sanitize` refuses a format it does not know, so such a format also needs `sanitize: false`. |

Two layouts take options of their own:

| Layout | Option | Type | Description |
| --- | --- | --- | --- |
| `neato` | `noop` | `number` | Sets the no-op flag (`-n`): a non-negative integer. |
| `neato` | `reduce` | `boolean` | Reduce the graph. |
| `fdp` | `grid` | `boolean` | Use the grid. Default `true`. |
| `fdp` | `oldAttractive` | `boolean` | Use the old attractive force (`-LO`). Default `false`. |
| `fdp` | `iterations` | `number` | Number of iterations (`-Ln`): a non-negative integer. |
| `fdp` | `unscaledFactor` | `number` | Unscaled factor (`-LU`): a finite, non-negative number. |
| `fdp` | `overlapExpansionFactor` | `number` | Overlap expansion factor (`-LC`): a finite, non-negative number. |
| `fdp` | `temperature` | `number` | Temperature (`-LT`): a finite, non-negative number. |

```ts
import { toBlob } from '@ts-graphviz/adapter';

const blob = await toBlob('graph { a -- b -- c -- a }', {
  format: 'png',
  layout: 'neato',
  attributes: {
    graph: { bgcolor: 'white' },
    node: { shape: 'circle' },
  },
});
```

The options that are data (`format`, `layout`, `attributes`, the numbers and flags, `maxOutputSize`, `sanitize`) are checked at run time: a value outside its type or range rejects the call with a `TypeError` or `RangeError` (code `TSG_ERR_INVALID_OPTION`; for `maxOutputSize`, `TSG_ERR_OUTPUT_LIMIT_EXCEEDED`) before the command starts. `isFormat` and `isLayout` check a name chosen by a request:

```ts
import { isFormat, toBlob } from '@ts-graphviz/adapter';

declare const requested: unknown;

const format = isFormat(requested) ? requested : 'svg';
const blob = await toBlob('digraph { a -> b }', { format });
```

When the command fails, the call rejects with a `CommandExecutionError` (code `TSG_ERR_COMMAND_FAILED`).

### Security Considerations

The `dotCommand` and `library` options are intended to be configured by application developers, not derived from end-user input:

- **`dotCommand`**: Specifies the path to the Graphviz executable. This should be a trusted, hardcoded path in your application configuration.
- **`library`**: Specifies external libraries to load. These should be trusted library names defined in your application code.

**Important**: This library executes external commands using `spawn` (Node.js) or `Deno.Command` (Deno), which do not invoke a shell interpreter. This prevents shell injection attacks through metacharacters (`;`, `` ` ``, `|`, `$`, etc.). However, these options should not be exposed to end-user input.

#### Limiting the Graphviz process

Layout time and output size depend on the DOT source. Bound both when the DOT is not your own:

```ts
import { toBlob } from '@ts-graphviz/adapter';

declare const dot: string;

const blob = await toBlob(dot, {
  format: 'svg',
  // Kill dot after 10 seconds; the call rejects with a TimeoutError.
  signal: AbortSignal.timeout(10_000),
  // Kill dot when it writes more than 10 MiB; the call rejects with a
  // RangeError whose code is TSG_ERR_OUTPUT_LIMIT_EXCEEDED. Default 128 MiB, 0 disables.
  maxOutputSize: 10 * 1024 * 1024,
});
```

#### Processing User-Provided DOT Files

Graphviz has no sandbox. It reads files named in the DOT and can copy them into its output: an EPS file named by `shapefile` or `image` ends up inside `-Tps` output, images named by `image` or `<IMG SRC>` are embedded in raster output, and their paths appear in SVG. URL attributes are written into SVG links, so a `javascript:` URL becomes script when the SVG is served inline.

`toBlob` therefore checks every source with `sanitize` from `@ts-graphviz/ast` before starting the command, and renders the checked text. A source that names a file to read (`image`, `shapefile`, `imagepath`, `fontpath`, `stylesheet`, xdot drawing programs, font paths, `<IMG>`), an unsafe link (`URL`, `href`, `HREF`, … other than relative, `http`, `https` and `mailto`), or text that Graphviz would write raw into PostScript, image maps or `plain` output (font names other than plain names, unknown `style` values, line breaks in names, control characters) is rejected with a `DOMException` named `SecurityError`. The check knows the output `format`: it refuses `ismap` and formats whose output has not been checked (e.g. `vml`, `fig`), and requires single-word font names for PostScript:

```ts
import { toBlob } from '@ts-graphviz/adapter';
import { isTsGraphvizError } from '@ts-graphviz/common';

declare const userDot: string;

try {
  const blob = await toBlob(userDot, {
    format: 'svg',
    signal: AbortSignal.timeout(10_000),
    // Options for the check; `true` (the default) uses the defaults.
    // `policy: 'strict'` allows only attributes and HTML-like tags Graphviz
    // defines, with plain values: use it for DOT from anyone.
    sanitize: { policy: 'strict', maxASTNodes: 10_000 },
  });
} catch (e) {
  if (isTsGraphvizError(e) && e.code === 'TSG_ERR_UNSAFE_DOT') {
    // e.message names the attribute and its line and column
  }
}
```

The check can be run on its own, e.g. when DOT is accepted from users and rendered later:

```ts
import { sanitize } from '@ts-graphviz/ast';

declare const userDot: string;

const checked = sanitize(userDot, { format: 'svg' }); // throws on unsafe or invalid DOT
```

Pass `sanitize: false` only for DOT your application wrote, for example to render your own images. Layout attributes are not checked: bound their cost with `signal` and `maxOutputSize`. For untrusted DOT, also run Graphviz as an unprivileged user with restricted file system access. The [security model](https://ts-graphviz.github.io/docs/ts-graphviz/advanced-topics/security-model/) (SM-7) lists exactly what is checked.

**Best Practices**:
- Use the default `dot` command when possible
- If you need to customize `dotCommand`, use a hardcoded path or environment variable controlled by the deployment environment
- Do not allow end-user input to control the configuration options
- Keep `sanitize` on for DOT from untrusted sources (it is on by default)
- Run Graphviz in a restricted environment when handling untrusted input

## Contributors 👥

Thanks goes to these wonderful people ([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="http://blog.kamiazya.tech/"><img src="https://avatars0.githubusercontent.com/u/35218186?v=4?s=100" width="100px;" alt="Yuki Yamazaki"/><br /><sub><b>Yuki Yamazaki</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=kamiazya" title="Code">💻</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=kamiazya" title="Tests">⚠️</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=kamiazya" title="Documentation">📖</a> <a href="#ideas-kamiazya" title="Ideas, Planning, & Feedback">🤔</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://laysent.com"><img src="https://avatars2.githubusercontent.com/u/1191606?v=4?s=100" width="100px;" alt="LaySent"/><br /><sub><b>LaySent</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Alaysent" title="Bug reports">🐛</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=laysent" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/elasticdotventures"><img src="https://avatars0.githubusercontent.com/u/35611074?v=4?s=100" width="100px;" alt="elasticdotventures"/><br /><sub><b>elasticdotventures</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=elasticdotventures" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/ChristianMurphy"><img src="https://avatars.githubusercontent.com/u/3107513?v=4?s=100" width="100px;" alt="Christian Murphy"/><br /><sub><b>Christian Murphy</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=ChristianMurphy" title="Code">💻</a> <a href="#ideas-ChristianMurphy" title="Ideas, Planning, & Feedback">🤔</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=ChristianMurphy" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/ArtemAdamenko"><img src="https://avatars.githubusercontent.com/u/2178516?v=4?s=100" width="100px;" alt="Artem"/><br /><sub><b>Artem</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3AArtemAdamenko" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/fredericohpandolfo"><img src="https://avatars.githubusercontent.com/u/24229136?v=4?s=100" width="100px;" alt="fredericohpandolfo"/><br /><sub><b>fredericohpandolfo</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Afredericohpandolfo" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/diegoquinteiro"><img src="https://avatars.githubusercontent.com/u/1878108?v=4?s=100" width="100px;" alt="diegoquinteiro"/><br /><sub><b>diegoquinteiro</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Adiegoquinteiro" title="Bug reports">🐛</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/robross0606"><img src="https://avatars.githubusercontent.com/u/2965467?v=4?s=100" width="100px;" alt="robross0606"/><br /><sub><b>robross0606</b></sub></a><br /><a href="#ideas-robross0606" title="Ideas, Planning, & Feedback">🤔</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://blake-regalia.net"><img src="https://avatars.githubusercontent.com/u/1456400?v=4?s=100" width="100px;" alt="Blake Regalia"/><br /><sub><b>Blake Regalia</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Ablake-regalia" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/bigbug"><img src="https://avatars.githubusercontent.com/u/27259?v=4?s=100" width="100px;" alt="bigbug"/><br /><sub><b>bigbug</b></sub></a><br /><a href="#question-bigbug" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/murawakimitsuhiro"><img src="https://avatars.githubusercontent.com/u/13833242?v=4?s=100" width="100px;" alt="mrwk"/><br /><sub><b>mrwk</b></sub></a><br /><a href="#question-murawakimitsuhiro" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/svdvonde"><img src="https://avatars.githubusercontent.com/u/2751783?v=4?s=100" width="100px;" alt="svdvonde"/><br /><sub><b>svdvonde</b></sub></a><br /><a href="#question-svdvonde" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/seethroughdev"><img src="https://avatars.githubusercontent.com/u/203779?v=4?s=100" width="100px;" alt="Adam"/><br /><sub><b>Adam</b></sub></a><br /><a href="#question-seethroughdev" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/trevor-scheer"><img src="https://avatars.githubusercontent.com/u/29644393?v=4?s=100" width="100px;" alt="Trevor Scheer"/><br /><sub><b>Trevor Scheer</b></sub></a><br /><a href="#a11y-trevor-scheer" title="Accessibility">️️️️♿️</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://pre.ms"><img src="https://avatars.githubusercontent.com/u/238277?v=4?s=100" width="100px;" alt="Prem Pillai"/><br /><sub><b>Prem Pillai</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Acloud-on-prem" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/nagasawaryoya"><img src="https://avatars.githubusercontent.com/u/53528726?v=4?s=100" width="100px;" alt="nagasawaryoya"/><br /><sub><b>nagasawaryoya</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=nagasawaryoya" title="Code">💻</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=nagasawaryoya" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/tokidrill"><img src="https://avatars.githubusercontent.com/u/42460318?v=4?s=100" width="100px;" alt="YukiSasaki"/><br /><sub><b>YukiSasaki</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=tokidrill" title="Code">💻</a> <a href="https://github.com/ts-graphviz/ts-graphviz/commits?author=tokidrill" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Madd0g"><img src="https://avatars.githubusercontent.com/u/1171003?v=4?s=100" width="100px;" alt="Madd0g"/><br /><sub><b>Madd0g</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3AMadd0g" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/j4k0xb"><img src="https://avatars.githubusercontent.com/u/55899582?v=4?s=100" width="100px;" alt="j4k0xb"/><br /><sub><b>j4k0xb</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Aj4k0xb" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/haved"><img src="https://avatars.githubusercontent.com/u/3748845?v=4?s=100" width="100px;" alt="HKrogstie"/><br /><sub><b>HKrogstie</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Ahaved" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/septatrix"><img src="https://avatars.githubusercontent.com/u/24257556?v=4?s=100" width="100px;" alt="Nils K"/><br /><sub><b>Nils K</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Aseptatrix" title="Bug reports">🐛</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/hao2013"><img src="https://avatars.githubusercontent.com/u/67059492?v=4?s=100" width="100px;" alt="hao2013"/><br /><sub><b>hao2013</b></sub></a><br /><a href="#maintenance-hao2013" title="Maintenance">🚧</a> <a href="https://github.com/ts-graphviz/ts-graphviz/pulls?q=is%3Apr+reviewed-by%3Ahao2013" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://www.walterra.dev"><img src="https://avatars.githubusercontent.com/u/230104?v=4?s=100" width="100px;" alt="Walter Rafelsberger"/><br /><sub><b>Walter Rafelsberger</b></sub></a><br /><a href="#question-walterra" title="Answering Questions">💬</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/grsjst"><img src="https://avatars.githubusercontent.com/u/4739018?v=4?s=100" width="100px;" alt="grsjst"/><br /><sub><b>grsjst</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Agrsjst" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/stephenirven"><img src="https://avatars.githubusercontent.com/u/4293560?v=4?s=100" width="100px;" alt="Steve"/><br /><sub><b>Steve</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Astephenirven" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/btomaj"><img src="https://avatars.githubusercontent.com/u/2638986?v=4?s=100" width="100px;" alt="poetry by"/><br /><sub><b>poetry by</b></sub></a><br /><a href="https://github.com/ts-graphviz/ts-graphviz/issues?q=author%3Abtomaj" title="Bug reports">🐛</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

This project follows the [all-contributors](https://github.com/all-contributors/all-contributors)
specification. Contributions of any kind welcome!

## Changelog 📜

See [CHANGELOG.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/packages/adapter/CHANGELOG.md) for more details.

## License ⚖️

This software is released under the MIT License, see [LICENSE](https://github.com/ts-graphviz/ts-graphviz/blob/main/LICENSE).

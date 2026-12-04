---
description: ts-graphvizでグラフをSVGやPNGの画像にレンダリング
---
# グラフの画像レンダリング

`ts-graphviz` モジュールは DOT 言語を使用してグラフをモデリングし、DOT 文字列を生成することに焦点を当てていますが、グラフを SVG や PNG などの画像形式にレンダリングしたい場合もあるでしょう。そのような場合に役立つのが `ts-graphviz/adapter` モジュールです。

`ts-graphviz/adapter` モジュールを使用すると、さまざまなランタイム環境（Node.js、Deno）で Graphviz の `dot` コマンドを実行し、DOT 文字列を画像ファイルに変換できます。これにより、アプリケーション内でグラフを画像として可視化したり、他の用途のためにエクスポートしたりできます。

:::danger
現時点では、`ts-graphviz/adapter` はブラウザーでの実行をサポートしていません。ブラウザーで DOT 言語を可視化したり画像として出力したりするには、[d3-graphviz](https://www.npmjs.com/package/d3-graphviz) や [@hpcc-js/wasm-graphviz](https://www.npmjs.com/package/@hpcc-js/wasm-graphviz) などの他の npm ライブラリを使う必要があります。
:::

## 特徴

- **Graphviz コマンドの実行**：コードから `dot` コマンドを実行して画像を生成します。
- **複数のランタイムサポート**：Node.js や Deno 環境で動作します。
- **出力形式**：DOT 文字列を SVG、PNG、PDF などの形式に変換します。
- **検査済みのソース**：DOT ソースは、コマンドを開始する前に `sanitize` で検査されます（[DOT ソースのサニタイズ](#sanitizing-the-dot-source)を参照）。

:::warning
システムに [Graphviz](https://graphviz.org/download/) がインストールされており、`dot` コマンドが利用可能であることを確認してください。
:::

## 例

### DOT を Blob にレンダリングする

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

`toBlob` は `dot` が成功してから、出力全体をメモリに持った状態で返ります。失敗はすべて、読み始める前に Promise の reject として届きます。Blob は `text()`、`arrayBuffer()`、`stream()` で読めるほか、リクエストハンドラーから `new Response(blob)` として返せます。

既定の `format` は `'svg'`、既定の `layout` は `'dot'` です。

### モデルをレンダリングする

`ts-graphviz/adapter` の `toBlob` は、モデルやその [DOT DSL](./01-dot-dsl.md) も受け取り、代わりに `toDot` を呼びます。

```typescript
import { digraph } from 'ts-graphviz';
import { toBlob } from 'ts-graphviz/adapter';

const G = digraph((g) => {
  g.edge(['a', 'b']);
});

const blob = await toBlob(G, { format: 'png' });

console.log(blob.type); // 'image/png'
```

### 画像をファイルに書き込む

出力をどこに書くか、どのパスを許すかはアプリケーションが決めます。

```typescript
import { writeFile } from 'node:fs/promises';
import { toBlob } from 'ts-graphviz/adapter';

declare const dot: string;

const blob = await toBlob(dot, { format: 'png' });
await writeFile('./result.png', blob.stream());
// In Deno: await Deno.writeFile('./result.png', blob.stream());
```

:::tip
ブラウザーで SVG の Blob を表示するときは `<img src>` を使い、文書として開かないでください。`image/svg+xml` の `blob:` URL をタブやフレームで開くと、アプリケーションのオリジンで実行されます。
:::

## DOT ソースのサニタイズ {#sanitizing-the-dot-source}

Graphviz は、DOT ソースが名前を挙げたファイルを読み、ソースが与えたリンクを出力に書き込みます。そのため `toBlob` は、コマンドを開始する前にソースを [`sanitize`](./06-using-ast.md#checking-untrusted-dot) で検査し、検査済みのテキストをコマンドに渡します。これが既定の動作です（`sanitize: true`）。

この検査は、次のものを、`SecurityError` という名前で `code` が `TSG_ERR_UNSAFE_DOT` の `DOMException` で拒否します。

- Graphviz にファイルを読ませる属性：`image`、`shapefile`、`imagepath`、`fontpath`、`stylesheet`、パスになっているフォント名、HTML ライクなラベルの `<IMG>`
- 相対リンク、`http`、`https`、`mailto` 以外のリンク（`URL`、`href` など）。たとえば `URL="javascript:…"`
- 一部の出力フォーマットにエスケープされずに届く値。たとえば未知の `style` や制御文字
- 検査されていない出力フォーマット。たとえば `vml` や `fig`

解析できないソースは、コマンドを開始する前に `DotSyntaxError`（`code` は `TSG_ERR_DOT_SYNTAX`）で reject されます。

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

`sanitize` オプションは次の値を受け取ります。

| 値 | 意味 |
| --- | --- |
| `true`（既定） | 既定のポリシーでソースを検査します。 |
| `{ policy: 'strict' }` | Graphviz が定義していない属性と HTML ライクなタグもすべて拒否します。 |
| `{ maxASTNodes: … }` とその他のパーサーの上限 | これらの上限でソースを検査します。`policy` と一緒に指定できます。 |
| `false` | 検査しません。ソースは解析されず、そのまま Graphviz に届きます。 |

```typescript
import { toBlob } from 'ts-graphviz/adapter';

declare const untrustedDot: string;

const blob = await toBlob(untrustedDot, {
  sanitize: { policy: 'strict' },
});
```

:::danger
`sanitize: false` を設定するのは、アプリケーション自身が書いた DOT で、その中のすべての属性値とラベルが信頼できるか検証済みである場合だけにしてください。`image` がリクエストから来ているモデルは、信頼できる DOT ではありません。検査するかどうかはアプリケーションが決めることです。`sanitize` の値をリクエストから受け取ってはいけません。

`sanitize` は DOT を検査するもので、サンドボックスではありません。信頼できない相手からの DOT には、`signal` と `maxOutputSize` も設定し、Graphviz を隔離された環境で実行してください。何が検査され、何が検査されないかは[セキュリティモデル](../11-advanced-topics/06-security-model.md)にまとめています。
:::

## 時間と出力サイズを制限する

レイアウトのコストは DOT ソースによって変わり、`toBlob` は既定ではそれを制限しません。

- `signal` はコマンドを止めます。シグナルが中断されると、プロセスは強制終了され、呼び出しは `signal.reason` で reject されます。`AbortSignal.timeout(ms)` は時間の上限を与え、`TimeoutError` という名前の `DOMException` で reject されます。
- `maxOutputSize` は出力の最大サイズ（バイト）です。既定は 128 MiB です。コマンドがそれより多く書き出すと、コマンドは強制終了され、呼び出しは `code` が `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` の `RangeError` で reject されます。`0` は上限を無効にします。

```typescript
import { toBlob } from 'ts-graphviz/adapter';

declare const dot: string;

const blob = await toBlob(dot, {
  format: 'svg',
  signal: AbortSignal.timeout(10_000), // 10 seconds
  maxOutputSize: 10 * 1024 * 1024, // 10 MiB
});
```

## エラーを処理する

アダプターが意図して発生させるエラーには、すべて `TSG_ERR_` で始まる `code` があります。メッセージではなく `code` で判定してください。メッセージはどのリリースでも変わる可能性があります。`isTsGraphvizError(e)` は、エラーが `code` を持つかどうかを判定します。

| 状況 | エラー | `code` |
| --- | --- | --- |
| DOT を解析できない | `DotSyntaxError` | `TSG_ERR_DOT_SYNTAX` |
| `sanitize` が DOT または出力フォーマットを拒否した | `SecurityError` という名前の `DOMException` | `TSG_ERR_UNSAFE_DOT` |
| データのオプション（`format`、`layout`、`attributes`、数値、フラグ）が型や範囲の外にある | `TypeError` または `RangeError` | `TSG_ERR_INVALID_OPTION` |
| コマンドを開始できない、またはエラーで終了した | `CommandExecutionError` | `TSG_ERR_COMMAND_FAILED` |
| 出力が `maxOutputSize` より大きい、または `maxOutputSize` が負か有限でない | `RangeError` | `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` |
| `signal` が中断された | `signal.reason`（`AbortError` または `TimeoutError`） | なし |

`CommandExecutionError` は、実行された `command` を持ち、プロセスが開始していた場合は `exit.code`、`exit.signal`、`exit.stderr` も持ちます。Graphviz がインストールされていない場合、`exit` は `undefined` で、`cause` はランタイムのエラーです。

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
`CommandExecutionError` のメッセージとその `exit.stderr` は Graphviz から来たものです。ファイルパスや DOT ソースの一部を含むことがあります。運用担当者のためにログに記録し、エンドユーザーにはそのまま見せないでください。
:::

## 解説

- **`dot` コマンドの実行**：`toBlob` は、提供された DOT 文字列（またはモデル）とオプションで `dot` コマンドを実行します。コマンドはシェルを介さず、引数の配列で開始されます。
- **出力フォーマット**：オプションで希望する出力フォーマット（例：`svg`、`png`）を指定します。Blob の `type` はそのメディアタイプで、よく知られたメディアタイプがないフォーマットでは空です。
- **ランタイム互換性**：Node.js と Deno 環境の両方で動作します。
- **信頼されたオプション**：`dotCommand`、`library`、`schema` はアプリケーションの設定です。エンドユーザーの入力から受け取らないでください。その他のオプションは実行時に検査されます。

## `ts-graphviz/adapter` モジュールを使用するタイミング

- グラフを画像ファイルにレンダリングして可視化したい場合。
- アプリケーション内で画像を動的に生成したい場合。
- サーバーサイドのスクリプトやアプリケーションにグラフのレンダリングを統合する場合。

## 追加の注意点

- **ブラウザーサポート**：`ts-graphviz/adapter` はブラウザー環境での実行をサポートしていません。ブラウザーでは、`toBlob` は `code` が `TSG_ERR_UNSUPPORTED_ENVIRONMENT` のエラーを投げます。ブラウザー上でグラフをレンダリングする必要がある場合は、`d3-graphviz` や `@hpcc-js/wasm-graphviz` などのライブラリを検討してください。これらは WebAssembly を使用してブラウザー内で DOT グラフをレンダリングします。
- **Graphviz のインストール**：Graphviz がシステムにインストールされ、PATH からアクセスできることを確認してください。
- **アップグレード**：`toStream` や `toFile` を呼んでいるコードは、[移行ガイド](../99-migration-guides/v3-to-v4/index.md)を参照してください。

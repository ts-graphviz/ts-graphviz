---
description: |-
  The security model of ts-graphviz: trust boundaries, the guarantees at each one, what is not promised, and the tests that enforce each guarantee.
---
# Security model

This document states what ts-graphviz trusts, what it guarantees at each boundary, what it does not promise, and which tests enforce each guarantee. It is the reference for deciding whether a report is a vulnerability (see [SECURITY.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/SECURITY.md) for how to report one). The format follows the OpenSSF Best Practices "security assurance case": trust boundaries, guarantees, secure-design decisions and their evidence.

## Summary

Each boundary below has an identifier (`SM-1` … `SM-8`). Each identifier is also a Vitest test tag, defined from the headings of this page. Where a guarantee is enforced by tests, those tests carry the tag (for example `describe(name, { tags: ['SM-2'] }, …)`). Vitest rejects a tag that is not a section here, and `test/security-model.test.ts` fails if an identifier claimed here has no tagged test. The document therefore does not list test files: run `pnpm vitest run --tags-filter SM-2` to run the tests behind a guarantee, or `pnpm vitest --list-tags` to list the tags.

ts-graphviz converts between three representations of a Graphviz graph: DOT text, an AST, and object models. The library itself performs no I/O: it does not touch the network or the file system and runs no code from its input. The only package that leaves the process is `@ts-graphviz/adapter`, which spawns the Graphviz `dot` executable.

| Boundary | Trusted? | Guarantee |
| --- | --- | --- |
| DOT text given to `parse` / `fromDot` | **untrusted** | terminates, bounded memory and stack, fails only with a typed, coded error |
| strings placed in models and written by `toDot` / `fromModel` | **untrusted** (as data) | written as literal text: cannot terminate the string, add statements or change the graph structure |
| `escString()` / `htmlLike()` values | **trusted** (caller opts in) | escape sequences / markup kept; only sanitised so they cannot end the string or label early (NUL rejected) |
| model classes, plugins, `ModelKit`, `dotCommand` and other options | **trusted code and configuration** | none; misuse by the application is not a library vulnerability |
| `@ts-graphviz/adapter` | spawns `dot` with argv, no shell | no shell injection; the source is checked by `sanitize` unless the application turns it off |
| DOT text given to `sanitize` (and to the adapter by default) | **untrusted** | rejects the documented constructs that make Graphviz read a file named in the DOT or write a link other than relative, `http`, `https` or `mailto` (checked formats); what passes is the text Graphviz gets. Not a sandbox |
| the npm packages themselves | supply chain | SHA-pinned actions, provenance, scorecard, dependency cooldown |
| `Object.prototype` and other state shared by the process | **untrusted** (may be polluted by other code) | options are read from their own properties only; exported data is frozen |

## SM-1. DOT text → `parse` / `fromDot` (untrusted input)

The parser is the component most exposed to attacker-controlled data: a web service that renders user-uploaded DOT files passes them straight to it.

**Guarantees**

- **Termination and bounded resources.** The grammar is a PEG parser with these limits, all configurable through `ParseOptions`:

  | Limit | Option | Default |
  | --- | --- | --- |
  | input size | `maxInputSize` | 10 MiB |
  | HTML-like label nesting | `maxHtmlNestingDepth` | 100 |
  | edge chain length (`a -> b -> c …`) | `maxEdgeChainDepth` | 1000 |
  | graph and subgraph nesting (`{ … }`) | `maxNestingDepth` | 100 |
  | AST node count | `maxASTNodes` | 100 000 |

  The input size and the nesting (one pass over the source, outside strings and comments) are checked before parsing starts; the other limits stop the parse as soon as they are crossed, so no structure larger than the limit is built. Every comment counts toward `maxASTNodes`, including one inside a statement (`a -> /* c */ b`), which is attached to the node next to it in time linear in the number of comments. `maxInputSize` and `maxASTNodes` can be disabled with `0`; do not do that for untrusted input. The three depth limits cannot be disabled.
- **Bounded model conversion.** `fromDot` / `toModel` make an edge to a subgraph reach every node the subgraph has had so far, as Graphviz does. Since a subgraph opened again keeps its nodes, a short source could make that grow with the square of its length (`subgraph s { … } -> x` repeated). The node references all such edges reach are limited by `maxEdgeTargets` (100 000 by default, a `convert` option); past it, the conversion throws a `RangeError` with code `TSG_ERR_EDGE_TARGET_COUNT_EXCEEDED`.
- **No NUL characters.** Graphviz stops reading at a NUL, so a source containing one is rejected with `DotSyntaxError` instead of being read differently from Graphviz.
- **Typed, coded errors only.** For any string, `parse` either returns or throws `DotSyntaxError` (a `SyntaxError`, code `TSG_ERR_DOT_SYNTAX`) or another error carrying a `code` from `ERROR_CODES` (`isTsGraphvizError(e)` is true), so a caller can catch and classify every failure. A `DotSyntaxError` caused by one of the limits above names that option in its `limit`, so a caller can tell input that is too large or too deep from input that does not parse. (Passing a non-string is a type error on the caller's side.)
- **No code execution, no I/O.** Parsing produces plain objects. Attribute values are stored as text; nothing in the input is evaluated, resolved or fetched.
- **Faithful text.** A quoted string keeps its raw characters (including raw newlines and Graphviz escape sequences), and an HTML-like label is kept as markup. The parser does not interpret or sanitise them (see boundary 3 for what that means for consumers).

**Not promised**

- Semantic validity for Graphviz: the parser accepts the DOT grammar; whether Graphviz will render the result, or how long it takes, is outside the library.
- Protection against Graphviz-side issues in the file (e.g. an `image` attribute pointing at a local path) when the output is later rendered; see section 4.

**Evidence**: tests tagged `SM-1` — the `parse` and `model` fuzz targets (coverage-guided, nightly; `fuzz/README.md`), properties that arbitrary input either parses or throws a typed error and that whatever parses prints and parses again; the limit tests for input size, nesting depth, edge-chain depth and node count (including that the node count is per parse).

## SM-2. Application data → models → `toDot` (no DOT injection)

Applications build graphs from their own data: node ids from database keys, labels from user names. That data flows into DOT text, which Graphviz, other tools, or another ts-graphviz instance will parse.

**Guarantees**

- **A plain string is literal text.** Any `string` used as an id, port, attribute key or attribute value is escaped completely when written, so it cannot terminate the quoted string, add statements, or be read as an HTML-like label. `fromDot(toDot(g))` gives the same string back. An attribute value or id of another type, such as an array or object from parsed JSON, is converted with `String()` and escaped the same way (numbers and booleans excepted, below). A value that `String()` cannot convert, such as `Object.create(null)`, throws the `TypeError` it raises.
- **Values that must not be written are rejected.** A null character (`RangeError`, code `TSG_ERR_NUL_CHARACTER`) cannot be represented in DOT and is refused instead of dropped.
- **Booleans are written bare as `true`/`false`; numbers are written bare only in DOT's own numeral form.** Anything JavaScript could print differently (`1e21`, `NaN`, `Infinity`) is written as a quoted string.
- **Edge-target shorthand is the one place a string is parsed.** `g.edge(['a:p:n', 'b'])` splits the string on `:` into id, port and compass (as in DOT). A string with more than three parts, or whose third part is not a compass point, is rejected with a `TypeError` (code `TSG_ERR_INVALID_EDGE_TARGETS`) instead of losing a part. An id that itself contains `:` must be given as `{ id: 'a:b' }`; then it is literal text like any other id.
- **Shared and cyclic structures are bounded.** An AST built in code can hold the same node object in more than one place, and such a node is converted or printed in each. `toModel` and `stringify` limit how often they reach such a node again (`maxSharedNodes`, 100 000 by default; past it, a `RangeError` with code `TSG_ERR_SHARED_NODE_COUNT_EXCEEDED`), and `fromModel` limits the AST nodes it creates (`maxASTNodes`, 100 000; a `RangeError` with code `TSG_ERR_AST_NODE_COUNT_EXCEEDED`). An AST or a model that contains itself is rejected with a `TypeError` (code `TSG_ERR_CYCLIC_STRUCTURE`), or by the shared-node limit if `toModel` reaches that first, instead of recursing without end. A parsed AST shares no nodes. The limits can be disabled with `0`; do not do that for structures built from untrusted data.
- **Printing does not recurse.** `stringify` prints an AST of any depth with a loop and a stack of its own, in time linear in the size of the output. A deep AST cannot run it out of call stack. Indentation makes the output grow with depth times size.
- **Compass points are keywords, checked.** A compass point is written as it is, so only DOT's (`n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw`, `c`, `_`) are accepted, and an empty compass point means none, as it does to Graphviz; anything else is rejected with a `TypeError` (code `TSG_ERR_INVALID_EDGE_TARGETS`) when the edge is created, also in an edge target given as an object or read by `fromDot`, and again by `toDot` / `fromModel`.
- **Keys cannot smuggle syntax.** Attribute keys that are DOT keywords or not plain identifiers are quoted; a `__proto__` key from parsed input lands on a null-prototype record and does not change the object's prototype.

**Not promised**

- The meaning Graphviz gives to a value. A plain string `\N` is written so that Graphviz shows the two characters `\N`; an application that wants the node-name substitution uses `escString('\\N')` on purpose (section 3). What text is appropriate to show is the application's decision.

**Evidence**: tests tagged `SM-2` — properties that any string survives `toDot → fromDot` unchanged, that printing is idempotent, that numbers and keys round-trip, the unit tests of the escaping rules and the NUL rejection, and the differential test that feeds generated graphs to the Graphviz binaries and checks that `dot` accepts them and that the graph Graphviz builds (dumped with `gvpr`) is the one the model means.

## SM-3. `escString()` and `htmlLike()` (caller opts out of escaping)

Two value kinds deliberately bypass the literal-text rule because their content *is* DOT syntax:

- `escString(text)` keeps Graphviz escape sequences (`\N`, `\G`, `\l`, …) meaningful. When written, the text is sanitised just enough that it cannot end the string early: `"` is escaped, a raw line break becomes `\n`/`\r`, a backslash run that would escape the closing quote is completed, and NUL is rejected. Everything else is written as is. Reading DOT, a raw line feed in a `label`, `xlabel` or tooltip (`tooltip`, `edgetooltip`, `headtooltip`, `labeltooltip`, `tailtooltip`) escString is read as `\n`, which Graphviz gives the same meaning, so the value reads back the same after it is written. A raw carriage return is read as it is and written as `\r`, so it reads back as `\r`: Graphviz breaks a line at `\r` but not at a raw carriage return.
- `htmlLike(markup)` writes an HTML-like label `<…>` verbatim.
- A link, id or target attribute (`URL`, `href`, `target`, their `edge`, `head`, `label` and `tail` forms, and `id`) cannot hold a line break in any kind of value: Graphviz reads `\n` in these as two characters, not a line break, so rewriting a line break as `\n` would change the value, and in `URL` and `href` a line break written as it is would start a new directive of an image map (`-Timap`). Setting one, reading one from DOT, or writing one with `toDot` / `fromModel` (for a model built by hand or a class that overrides `setAttribute`) throws a `RangeError` (code `TSG_ERR_INVALID_ATTRIBUTE_VALUE`); the adapter's `attributes` option rejects one too (below).

**Guarantees**

- An `escString` value cannot terminate the quoted string or add statements.
- An `htmlLike` value must have balanced `<`/`>` and no NUL; otherwise Graphviz would end the label early and read the rest as DOT. `htmlLike()` rejects such markup when the value is created (`RangeError`, code `TSG_ERR_INVALID_HTML_LIKE`), and the markup is checked again when written (`TSG_ERR_INVALID_HTML_LIKE`, or `TSG_ERR_NUL_CHARACTER` for a NUL).
- **Only the factories make these kinds.** `escString()` and `htmlLike()` mark their values with a non-enumerable property whose key is a registered symbol. Data cannot carry that mark: parsed JSON, a copy through `JSON.stringify`, or an object built with the same fields. So `{ "$$kind": "html", "value": "…" }` from a request is not an HTML-like label. Like any other non-string value, it is written as escaped text.

**Not promised**

- **The content of an HTML-like label is not sanitised.** Graphviz interprets it (tables, fonts, `IMG SRC`, `HREF`). Passing untrusted text through `htmlLike()` is the application's responsibility; use a plain string (escaped as text) unless the markup is yours.
- **What an attribute value means.** The React renderer below keeps a value inside its attribute, but a URL in `href` or a path in `src` is passed as given; an application that puts user data there decides whether it is acceptable (and `sanitize` checks the DOT before rendering, SM-7).

**The React renderer** (`htmlLikeFromElement` and JSX labels in `@ts-graphviz/react`) builds the markup from elements, and its strings are data:

- A string or number, as a child or as an attribute value, is text: `&`, `<`, `>` (and `"` in an attribute) are written as entities, so it cannot add elements, add attributes or end the label (#1745).
- Only the elements of HTML-like labels are written; any other element, an attribute name that is not a name, a circular tree or a tree deeper than `maxDepth` throws (`TypeError` / `RangeError`) instead of being written.

**Evidence**: tests tagged `SM-3` — properties that escString values print idempotently and never break out of the string and that htmlLike values round-trip exactly or are rejected, and that any string given to the React renderer as a child or attribute value comes back unchanged as text inside the one element; the unit tests of the sanitising and validation rules and of the React HTML-like renderer.

## SM-4. `@ts-graphviz/adapter` (running Graphviz)

`toBlob` spawns the Graphviz executable. This is the one place where ts-graphviz has side effects and where the *rendered* DOT matters. It writes no files: the output comes back in memory, and where it goes is the application's choice.

**Guarantees**

- **No shell.** The command is started with `child_process.spawn` (Node.js) or `Deno.Command` with an argument array; nothing is interpolated into a shell string, so option values and DOT text cannot inject commands.
- **Typed failures.** A command that cannot start, cannot be written to, or exits non-zero rejects with `CommandExecutionError` (code `TSG_ERR_COMMAND_FAILED`, with `command`, the underlying `cause`, and `exit.code` / `exit.signal` / `exit.stderr` when the process did start); in a browser the functions throw `TSG_ERR_UNSUPPORTED_ENVIRONMENT`.
- **A `Blob` on every runtime**, returned once the command has succeeded, so the output is consumed the same way on Node.js and Deno and every failure rejects the call before anything is read. Its `type` is the media type of the format, or empty for a format without a well-known one.
- **Bounded output.** The output kept in memory is limited by `maxOutputSize` (default 128 MiB; the command is killed and the call rejects with a `RangeError`, code `TSG_ERR_OUTPUT_LIMIT_EXCEEDED`); the command's stderr is kept to its last 64 KiB.
- **Stoppable.** With `signal`, the command is killed when the signal aborts and the call rejects with `signal.reason`; `AbortSignal.timeout(ms)` gives a time limit.
- **Checked source by default.** Unless `sanitize: false` is set, the source is checked by `sanitize` (SM-7) before the command starts, and the command gets the checked text; a model rendered through `ts-graphviz/adapter` is checked the same way after `toDot`.

**Not promised, and what the application must do**

- `dotCommand`, `library` and `schema` are configuration: never derive them from end-user input. `dotCommand` and `library` are checked for their type only, `schema` as `defineSchema` checks it.
- The other options are checked at run time, whoever wrote them (`TypeError` / `RangeError`, code `TSG_ERR_INVALID_OPTION`), so a request may choose among their valid values. The check makes a value valid, not the choice safe: `sanitize` (and turning it off) is the application's policy, never the request's. `format` and `layout` must be one of the documented names or one the call's `schema` names in `types.format` / `types.layout`, the numeric options numbers in their range and the flags booleans. `attributes` (the `-G` / `-N` / `-E` arguments) must map attribute names to strings, finite numbers or booleans, with no line break in the value of a link, id or target attribute (SM-3); while `sanitize` is on, its keys and values are also checked by the same rules as the DOT source, split at the first `=` as Graphviz splits them.
- **Graphviz reads local files named in the DOT and can copy them into its output**, and writes URLs into SVG (details in SM-7). With `sanitize: false`, ts-graphviz passes the DOT through unchanged: do that only for DOT the application wrote itself. For untrusted DOT, also run Graphviz as an unprivileged user in an isolated file system, and set `signal` and `maxOutputSize`.
- Without `signal`, layout time is not bounded: the DOT chooses the layout engine (`layout` attribute) and its cost.

**Evidence**: tests tagged `SM-4` and the `adapter-args` fuzz target — the argv construction, `toBlob` with its failure paths and media types, the output limit and abort against the real `dot`, and the browser stub.

## SM-5. Trusted code: models, plugins and contexts

Model classes, `ModelKit` (`createModelKit`), converter and printer plugins, and `react` components run with the application's privileges. Supplying a class or plugin that misbehaves, or calling an API in a way the types forbid, is a bug in the application, not a vulnerability in ts-graphviz. The library still fails safely where it can: an invalid edge target is a `TypeError` (`TSG_ERR_INVALID_EDGE_TARGETS`), a missing plugin is an `Error` (`TSG_ERR_NO_PLUGIN`), and `htmlLikeFromElement` in React limits recursion depth (default 1000) and detects cycles.

**Type extensions** (a schema from `defineSchema` with attributes, value types, layouts or formats of your own, see *Extending ts-graphviz*) change TypeScript types and add names; they add no code that runs and are not an attack surface of their own. `sanitize` checks what is in the DOT at run time: under the default policy an attribute of a schema gets the checks every value gets; the strict policy rejects it unless `sanitize` is given the schema (its `schema` option, which the adapter passes) and it is on the kind of object the schema gives it to (`node` attributes on nodes and in `node [...]`, `edge` ones on edges and in `edge [...]`, `graph`, `subgraph` and `cluster` ones in that kind of graph and its `graph [...]`; a subgraph not named `cluster…` in a source that sets `cluster` anywhere takes only what the schema gives to both), and never allows one that reads files, whatever a schema says; the style names a schema was given (`values.extend('sketchy')`, letters only) are known styles then. An output format is refused while `sanitize` is on unless its name before any `:renderer` suffix is a format `sanitize` has checked. Extending, and deciding to render a custom attribute or format from untrusted input, is the application's responsibility.

## SM-6. Supply chain

How the packages reach you is part of the model: the strongest parser is useless if the tarball is not the one built from this repository.

- Releases are published with npm provenance through OIDC trusted publishing; verify with `npm audit signatures`.
- The build is reproducible: CI builds and packs every package twice from clean checkouts and fails if a tarball differs, so a release can be rebuilt from its git tag and compared with the npm tarball (see [Verifying a Release](/docs/ts-graphviz/advanced-topics/security-policies#verifying-a-release)).
- GitHub Actions are pinned by commit SHA and linted with zizmor; CodeQL scans every push and pull request.
- Dependencies are updated by Dependabot with a cooldown, and pnpm enforces `minimumReleaseAge` and a trust policy so a freshly published malicious version is not installed automatically.
- OpenSSF Scorecard and the Best Practices badge track the remaining practices publicly.

## Supported runtimes

The guarantees of SM-4 and SM-7 depend on the Graphviz build and the JavaScript runtime. This section says what `sanitize` is based on and what is tested.

**Graphviz**

- **Recommended: the latest Graphviz release.** Upstream fixes crashes and memory-safety bugs regularly, many of them without a CVE, and older builds keep them. A crash or memory-safety bug in Graphviz is not something a check of the DOT can catch, so `sanitize` does not make an outdated Graphviz safe.
- **What `sanitize` is based on:** the attributes, formats and output behaviour that the Graphviz documentation describes and that its tests observe with the Graphviz package of the distribution CI runs on, as of the ts-graphviz release. DOT that passes `sanitize` although it contains a construct SM-7 says is rejected is a ts-graphviz bug, whatever the Graphviz version.
- **Tested:** CI runs the test suite, including the tests against the real `dot` and the differential tests, with that distribution package. The end-to-end examples also render with the latest release on macOS (Homebrew) and Windows (Chocolatey); those runs do not repeat the `sanitize` checks.
- **Not known to `sanitize`:** an attribute, format or behaviour that Graphviz adds after a ts-graphviz release. Under the default policy such an attribute passes; see SM-7.

**Formats and plugins**

- With a `format` (the adapter always passes one), `sanitize` accepts only the checked formats listed in SM-7 and refuses the others, including `ismap`.
- The renderer and formatter after the format (`png:cairo`, `png:cairo:gd`) choose a plugin. Which plugins exist and what they do is the Graphviz installation's configuration; `sanitize` checks the format name only. The `library` option (`-l`) names PostScript library files that Graphviz copies into PostScript output. Both are trusted configuration. The adapter passes no suffix unless the application names the whole name in a schema's `types.format`: its `format` must otherwise be one of the documented names.
- Graphviz's own ways of limiting the files it loads (environment variables, command-line options, wrapper scripts) differ between versions and are not portable confinement. The adapter sets none of them; use the platform's isolation (SM-7).

**JavaScript runtimes**

- **Node.js 22 and later** (the adapter's `engines`; CI tests 22, 24 and 26). The adapter needs permission to spawn the `dot` executable.
- **Deno** (CI tests the LTS release). `toBlob` needs `--allow-run` (it can be limited to the command, `--allow-run=dot`), and no `--allow-write`. Deno's permissions do not confine the child process: Graphviz runs outside them with the privileges of the user, whatever `--allow-read` or `--allow-net` say.
- **Browsers**: the adapter's entry points throw `TSG_ERR_UNSUPPORTED_ENVIRONMENT`; nothing is rendered, so there is nothing to sandbox.
- **Windows batch files.** Windows runs a `.bat` or `.cmd` file through `cmd.exe`, which reads the arguments as a shell does, so the "no shell" of SM-4 holds only for an executable. On Windows, `toBlob` (Node.js and Deno) rejects a `dotCommand` whose name ends in `.bat` or `.cmd` (in any case, also followed by the dots and spaces Windows strips) with `CommandExecutionError` (`TSG_ERR_COMMAND_FAILED`) before starting it, whichever runtime release runs it. The runtimes refuse such a file too: Node.js 22 and later without a shell (`EINVAL`), Deno from 2.5.6. A bare name such as `dot` is not affected: Node.js and Deno look for an executable (`.exe`, `.com`) only, never for a batch file. Point `dotCommand` at `dot.exe`, not at a batch wrapper. On other platforms a file named `*.bat` is started like any other executable.

## SM-7. `sanitize` (rendering untrusted DOT)

By default Graphviz reads the files the DOT names and writes the links it gives, and the adapter does not sandbox it. Observed with the Graphviz CI uses: an EPS file named by `shapefile` (with `shape=epsf`) or by `image` is copied into `-Tps` output; `image` and HTML-like `<IMG SRC>` embed images in raster output and reveal paths and sizes in SVG; `stylesheet` and URL attributes (`URL`, `href`, …, and `HREF` in HTML-like labels) are written into SVG, so a `javascript:` URL runs as script when the link is followed in SVG served inline. Graphviz keeps character references such as `&#58;` in the links it writes and expands `\N`-style escapes in URLs; PostScript output and image maps contain some values unescaped. `sanitize` from `@ts-graphviz/ast`, which the adapter runs by default, rejects the constructs listed below for the checked formats (see [Supported runtimes](#supported-runtimes) for what this is based on).

`sanitize` checks the DOT; it is not a sandbox and does not make the output inert. It targets file access directed by the DOT: a file named in `image`, `shapefile`, `imagepath`, `fontpath`, `stylesheet`, a font path or `<IMG SRC>`. Graphviz also reads files of its own on every run (font files, its plugin libraries and their configuration), and a crash or memory-safety bug in Graphviz is not something a check of the DOT can detect. Render DOT from a party you do not trust in an isolated environment (a container, or a separate worker under its own unprivileged user), with restricted file system and network access and operating-system limits on CPU, memory, run time and number of processes. The adapter starts `dot` as a child process but applies none of these.

**Guarantees**

- **Parsed, not pattern-matched.** The source is parsed with the SM-1 limits, checked on the AST, and printed again; the returned text (the one the adapter renders) is printed from the checked AST, never copied from the input, so Graphviz reads what was checked. That this text means the same to Graphviz as to the parser is what the differential test and the fuzz targets of SM-1 and SM-2 check.
- **Rejected**, with a `DOMException` named `SecurityError` and code `TSG_ERR_UNSAFE_DOT` naming the attribute and its position:
  - `image`, `shapefile`, `imagepath`, `fontpath`, `stylesheet` and the xdot drawing programs (`_draw_`, `_ldraw_`, …, `_background`), on any statement and in any case;
  - URL attributes (`URL`, `href`, `edgeURL`, `headURL`, `tailURL`, `labelURL` and their `href` forms, `HREF` in HTML-like labels) unless relative or `http`, `https` or `mailto`, or when they contain whitespace or a control character (a line break adds a directive to `-Timap` image maps), a quote or angle bracket (SVG output writes the link between quotes unescaped, so a quote, also one decoded from `&quot;` in an HTML-like label, ends the attribute), or a backslash escape (`\N` expands to the node name);
  - `<IMG>` and any `SRC` in HTML-like strings, and markup that cannot be read as XML;
  - font names (`fontname`, `labelfontname`, `FACE`) other than letters, digits and `_ . , : = + -`, with spaces allowed except for PostScript formats: a path names a font file, and Graphviz writes the name raw into PostScript, where any other character, and a space between words, is code;
  - `style` values other than known styles and `setlinewidth(n)` (written raw into PostScript), with line breaks, or with spaces for `plain` formats; `shape` values other than names; colors with characters outside the color syntax (letters, digits, `# / : ; . , _ + -`) — `plain` output writes style, shape and colors as raw fields;
  - substitution escapes (`\N`, `\G`, `\E`, `\T`, `\H`, `\L`) that could assemble a character reference after Graphviz expands them: `&` in a value with an escape, a name containing `&` when some value mixes an escape with other text, and `\L` (a copy of a label, which Graphviz decodes) outside label and tooltip text;
  - control characters anywhere (copied into JSON and XML output, which cannot hold them), line breaks in names, ports and `comment` (raw in PostScript comments), and named character references other than XML's outside label and tooltip text (copied as written into SVG, where they are undefined).

  Each check runs on every reading of a value, from as written to fully decoded, because HTML-like labels are decoded by Graphviz's XML parser and the SVG again by the browser.
- **Strict policy.** With `policy: 'strict'`, `sanitize` also rejects every attribute ts-graphviz does not know (exact names, from the generated attribute types; the compiler keeps the two in sync), values outside numbers, names and lists (no quotes, backslashes, `< > & ( ) %` or line breaks) for attributes without a grammar of their own, and HTML-like label tags and attributes Graphviz does not define. An attribute it does not know is rejected instead of passed, so the gap of the default list (below) is closed. It is still a check of what is known: it cannot rule out an unknown behaviour of an allowed attribute, format, plugin or Graphviz version.
- **Output formats.** Without a format, `sanitize` applies the rules of every checked format at once (no spaces in font names or styles). Given the output format (the adapter always passes it), it applies only that format's rules, rejects `ismap` (it writes each area's tooltip, which defaults to the label, raw on the line of its URL, so an ordinary `\n` adds a line), and rejects every format not checked. Checked formats: `svg`, `svgz`, `png`, `jpg` / `jpeg` / `jpe`, `gif`, `webp`, `pdf`, `json`, `json0`, `dot_json`, `xdot_json`, `xdot`, `dot`, `gv`, `canon`, `plain`, `plain-ext`, `ps`, `ps2`, `eps`, `imap`, `imap_np`, `cmapx`, `cmapx_np`. A renderer and formatter suffix (`png:cairo`) is accepted but not checked: only the part before the first `:` is, and what the plugin it selects writes depends on the Graphviz installation (see [Supported runtimes](#supported-runtimes)).

**Not promised**

- Layout cost: `layout`, `size`, `dpi`, `maxiter` and the like pass. Pass `signal: AbortSignal.timeout(ms)` to stop rendering after a deadline (SM-4), and set operating-system limits for CPU and memory; `maxOutputSize` limits only the output kept.
- Text in the output: labels, tooltips, ids and comments are written by Graphviz as text (escaped in SVG); applications that put the output into HTML in other ways must escape it themselves.
- Under the default policy, attributes that newer Graphviz versions add: it is a list of what is known to read files, write links or reach an output unescaped. The strict policy does not have this gap.
- Isolation. Graphviz runs with the privileges of the process that starts it and reads the files it always reads; containing it, and bounding its CPU, memory and processes, is the job of the operating system or container (above).
- A safe link destination. An allowed scheme (relative, `http`, `https`, `mailto`) says nothing about where the link goes: it can still navigate to, or make a viewer request, any address. Which URLs are acceptable, and how the SVG is embedded (for example as an image with `<img>`, or inline under a restrictive Content-Security-Policy), is the application's decision.

**Evidence**: tests tagged `SM-7` — unit tests for each rule, including the encoded and escaped forms, checked against real Graphviz output; properties that `sanitize` either rejects generated DOT or returns text that parses to the same AST and is a fixed point; unit tests of the strict policy's allowlists; a test against the real `dot`, under both policies, that every link in the SVG written for accepted DOT, decoded as a browser decodes it, is relative or `http`, `https` or `mailto` (link values built from encoded schemes, references at several levels, `\N` and whitespace; it fails when `sanitize` is bypassed); a test, under both policies, that a source full of awkward but accepted values renders to every checked format and each output holds together (JSON parses, DOT reads back, `plain` and image maps hold only their own records, PostScript font settings are one token); and the adapter tests that an unsafe source is rejected before the command starts while `sanitize: false` lets the real `dot` copy a file into its output.

## What is in scope for a security report

In scope, please report privately (see [SECURITY.md](https://github.com/ts-graphviz/ts-graphviz/blob/main/SECURITY.md)):

- any input to `parse` / `fromDot` that crashes the process, hangs, or exceeds the documented limits without throwing;
- any string that, as a plain `string` in a model, changes the DOT structure after `toDot` (injection);
- any exception from the documented APIs that is not a typed, coded error;
- the adapter starting a shell, or passing user data where a command or option belongs;
- DOT that passes `sanitize` and still makes Graphviz read a file or write a `javascript:` (or other non-allowed) link;
- a defect in the release pipeline or published artifacts.

Out of scope:

- behaviour of Graphviz itself on DOT that ts-graphviz produced faithfully (report to Graphviz; we will add guidance if the library can help);
- content placed in `htmlLike()` / `escString()` or JSX attributes by the application;
- custom model classes, plugins or `dotCommand` values supplied by the application;
- vulnerabilities in dependencies that ts-graphviz does not expose (report to the dependency; we still bump it).

## SM-8. State shared by the process (prototype pollution)

ES modules, and the built-in prototypes, are shared by every module of a process. A bug elsewhere in the application (a deep merge, a query-string or JSON parser) can add properties to `Object.prototype`; such a polluted property must not change what ts-graphviz does.

**Guarantees**

- **Options are own properties.** Every public entry point reads its options object, and the option objects nested in it (`attributes` and its `graph` / `node` / `edge`, a `sanitize` options object, `parse`, `convert`, `print`), from their own enumerable properties only (`ownOptions` in `@ts-graphviz/common`). An inherited property never chooses the command (`dotCommand`), turns `sanitize` off, adds arguments (`library`, `-G`), raises a parse limit or changes what is parsed or printed (#1757).
- **Process options and the command line are own properties.** The Node.js entry spawns `dot` with options that have no prototype, `shell: false`, and an environment that is a prototype-less copy of `process.env`'s own variables (`child_process.spawn` would otherwise copy inherited enumerable keys into the child's environment, and some Node.js releases read an inherited `shell`). The Deno entry passes `Deno.Command` and `Deno.open` prototype-less options. Only the array elements of `library` that the array owns are passed; a hole is skipped.
- **The output goes where it should, byte for byte.** This holds against inherited data values: strings, numbers, booleans, and plain objects and arrays that hold only such values. It does not hold for one that holds a function or a typed array, such as an `onread` with a buffer and a callback (see *Not promised*). Node.js copies a stream's options object into a plain object, so the adapter gives Node.js streams no options objects. The command's input is written as bytes. Its output is read as bytes even with an inherited `encoding`, and comes back in a Blob built with options that have no prototype, so an inherited `type` or `endings` does not apply. Each pipe is released once it has ended, so an inherited `allowHalfOpen` cannot keep the call waiting.
- **Optional fields are read when owned.** A node reference's `port` and `compass` are read only when the AST node or model target owns them (a parsed `a -> b` has neither), so an inherited property is never printed, converted or checked in their place.
- **Lookups by name read own entries.** The model classes given to `with()`, the element table of `htmlLikeFromElement` and the `code` that `isTsGraphvizError` checks are read only as own properties.
- **No shared configuration.** Importing a package changes no shared state (v4 removed the shared models context, see the v3-to-v4 guide); defaults come from frozen objects (`defaultModelKit`, `legacyModels`, the model factories).
- **Exported data is frozen.** `ERROR_CODES` cannot be changed, so no module can change what `isTsGraphvizError` accepts.

**Not promised**

- **Code running in the process is trusted** (SM-5). The exported classes and functions are not frozen, so that tests can spy on them and applications can extend them; code that replaces a method of an exported class, or a built-in such as `String.prototype.replaceAll`, can change what the library does. Freezing would not stop it: such code can change the built-ins the library itself relies on.
- Node.js creates the command's pipes with stream options of its own. An inherited `highWaterMark`, `objectMode`, `signal`, `captureRejections` or `defaultEncoding` (or a variant) can make `toBlob` fail. An inherited `signal` that is aborted makes Node.js raise an `AbortError` it does not report to the caller. None of them changes the output. This happens inside Node.js, so the adapter cannot avoid it. An inherited function or typed array, such as an `onread` with a buffer and a callback, can change what Node.js does with the pipes. Only code can put one there, and code is trusted (SM-5).

**Evidence**: tests tagged `SM-8` — properties that, with any option name of any entry point set on `Object.prototype` to an arbitrary value, the adapter's command, arguments and checked source, `parse`, `sanitize`, `fromDot`, `toDot` and `htmlLikeFromElement` give what they give on a clean prototype; and that the exported data is frozen. The Biome plugins in `tools/biome-plugins` report option objects that are destructured without `ownOptions()`, and options or stream sources that are handed to the runtime with a prototype.

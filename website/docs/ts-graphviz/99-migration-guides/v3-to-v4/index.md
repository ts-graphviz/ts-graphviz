---
description: |-
  Upgrade your ts-graphviz project from v3 to v4. Learn how attribute values became explicit (literal text, escString, htmlLike), how errors are reported with stable codes, how the models context became the model kit, how the Dot model changed, and what changed in the AST, adapter and React packages.
---
# Migration from v3 to v4

v4 is the release where the API review of the 3.x line landed: attribute values became explicit about what they mean, errors became identifiable, the model classes stopped depending on import order, and the AST was tidied. Programs that build a graph with the factory API keep their `node`, `edge` and `subgraph` calls, but the factories now give the graph's DOT DSL, which reads attributes differently and keeps the model's members on the model: start with section 1. This guide lists every change that can affect existing code, by area, with what to do about it.

Requirements: **Node.js 22 or later** (Node.js 20 reached end of life) and, for TypeScript users, **TypeScript 5.0 or later** (see *Supported TypeScript versions* in the Versioning Policy).

## 1. The factories give the DOT DSL

`digraph()`, `graph()`, `strict.*` and `withModelKit().*` give the graph's **DOT DSL** instead of the model, and so do the callbacks and everything you reach from a DSL. The DSL has DOT's words only: the statements `node`, `edge`, `subgraph` and `graph` are methods, **attributes are properties under their own names**, and besides those it has `addComment`, a node's `port` and `$$type`. **The model's other members are on the model**, which `modelOf(x)` gives. The models only hold the data (`node()`, `edge()`, `subgraph()` and `graph()` are no longer model methods).

**A graph's attribute names write DOT statements.** On the DSL of a graph or subgraph, `g.rankdir = 'LR'` writes `rankdir = "LR";` where it runs, each time it runs, as the line does in DOT (a graph attribute assignment, an `AttributeAssignmentModel` in `statements`; in Graphviz a later one overrides an earlier one). Reading `g.rankdir` or `delete g.rankdir` throws a `TypeError` with code `TSG_ERR_WRITE_ONLY_PROPERTY`, and assigning `undefined` one with code `TSG_ERR_INVALID_ATTRIBUTE_ASSIGNMENT`. Spreading or enumerating the DSL of a graph or subgraph of the default classes no longer gives its attributes, and does not throw: `{ ...g }` and `JSON.stringify(g)` give `{}`, `Object.keys(g)` gives `[]` and `'rankdir' in g` is `false`; read them with `getAttribute` and `getAttributeNames` on the model (`modelOf(g)`). A program that sets the graph's attributes first renders as before (`toDot` writes the assignments where the own attributes were); one that reads them, deletes them or sets one twice to change it changes:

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

`ts-graphviz/legacy` keeps the 3.x meaning: the names are the graph's own attributes, readable and deletable.

**A graph's attributes are its graph attribute assignments**, statements where they are written; there is no table apart. `getAttribute(key)` is the last assignment of `key` (not of a `graph [...]` list), so `fromDot('digraph { rankdir=LR; a }').getAttribute('rankdir')` is `'LR'`, as in 3.x; `setAttribute` sets the first assignment of the key and removes the others (or adds one at the start of the body), and `removeAttribute` removes every one. Each assignment is in `statements`:

```ts
import { fromDot, isAttributeAssignmentModel } from 'ts-graphviz';

const g = fromDot('digraph { rankdir=LR; a; rankdir=TB }');
const rankdir = g.statements
  .filter(isAttributeAssignmentModel)
  .findLast((s) => s.key === 'rankdir')?.value; // 'TB', as Graphviz resolves it
```

A graph, its DOT and the graph read back have the same statements. `fromDot` of `ts-graphviz/legacy` keeps the 3.x reading (every assignment an own attribute), and so do the `legacyModels` classes given to `ts-graphviz` (`fromDot(source, { convert: { models: legacyModels } })`, `withModelKit(legacyModels)`): they keep their attributes in a table, so an assignment sets the graph's own attribute, which `getAttribute` reads and the DSL can read and delete.

**Names whose meaning changed.** On a DSL, `id`, `comment` and `size` are the Graphviz attributes of those names; the model's members of those names are on `modelOf(x)`:

| 3.x (on what the factories give) | v4 |
| --- | --- |
| `node.id` (the node's name) | `modelOf(node).id` (`node.id` is the Graphviz `id` attribute) |
| `g.id` | `modelOf(g).id` |
| `x.comment = '...'` (a DOT comment) | `x.addComment('...')` (`x.comment` is the Graphviz `comment` attribute; see section 15). Each call adds a comment: to replace one, keep what `addComment` returns and pass it to `modelOf(x).removeComment(...)` first |
| `g.size` (the number of attributes) | `modelOf(g).getAttributeNames().length` (`g.size` is the Graphviz `size` attribute) |

TypeScript reports most other changes, but these three still compile, so search for them: `\.id\b`, `\.comment\b` and `\.size\b`.

**Other changes:**

| 3.x | v4 |
| --- | --- |
| `g.set('rankdir', 'LR')`, `g.get('rankdir')` | the graph's own attributes: the factory's argument (`digraph('G', { rankdir: 'LR' })`), `modelOf(g).setAttribute(...)`, `modelOf(g).getAttribute(...)` (see section 14); `g.rankdir = 'LR'` writes a graph attribute assignment where it runs (see **A graph's attribute names write DOT statements** above) |
| `node.attributes.set('label', 'A')` | `node.label = 'A'` (or `modelOf(node).setAttribute(...)`) |
| `node.attributes.delete('label')` | `delete node.label` or `node.label = undefined` |
| `g.attributes.node.set('shape', 'box')` | `g.node({ shape: 'box' })` (before the other statements) |
| `node.port('p')` | `node.port('p')` (unchanged) |
| `g.nodes`, `g.getNode('a')`, `g.addNode(n)` | `modelOf(g).getNodes()`, `modelOf(g).getNodes('a')[0]`, …: models, not DSLs (`dsl(m)` gives a model's DSL); see section 16 for `getNodes` |
| your class's own methods, `g.myMethod()` | `modelOf(g).myMethod()` |
| `new Digraph().node('a')`, `fromDot(src).node('a')` | `dsl(new Digraph()).node('a')`, `fromDot(src, { dsl: true }).node('a')` |
| a custom class overriding `node()` / `edge()` | give the kit your classes to change what is created, or override `addNode` / `addEdge` / `addSubgraph`, which the DSL calls with what the kit created; your `node()` is `modelOf(g).node()` |
| comparing a DSL with its model (`===`) | `false`: compare DSLs with DSLs (a model and a kit have one DSL), or use `modelOf()` |

`modelOf(dsl)` gives the model and `dsl(model)` the DSL. A DSL is a model together with the model kit its statements create with (see section 4): `dsl(model)` creates with the default kit, `dsl(model, kit)` with `kit`, and the factories and `fromDot` with `{ dsl: true }` give DSLs of their own kit. `toDot`, `fromModel`, the adapter's `toBlob` and `createRoot({ container })` / `fromElement(element, { container })` of `@ts-graphviz/react` take either. The model guards (`isNodeModel` and the others) are false for a DSL, which is not a model: narrow DSLs by `$$type` (`if (s.$$type === 'Node')`), or check `modelOf(x)`. A DSL is not itself a model type, so pass `modelOf(g)` where a model is typed (such as `new Dot([modelOf(g)])` or a parameter of type `RootGraphModel`). `{ ...node }`, `Object.keys(node)` and `JSON.stringify(node)` list the attributes; `String(g)` does not work, since `toString` is an attribute name too.

## 2. Strings are literal text; DOT syntax is opt-in

In 3.x a string placed in a model was written into DOT with its backslashes passed through, so `\N` or `\l` kept their Graphviz meaning, and a string shaped like `<…>` with balanced brackets was written as an HTML-like label. In v4:

- A plain `string` is **literal text**. `toDot` escapes it completely and `fromDot` gives the same text back. A JavaScript newline (`'\n'`) is a line break.
- `escString(text)` marks a Graphviz escString: `\N`, `\G`, `\l`, `\n` and friends keep their meaning.
- `htmlLike(markup)` marks an HTML-like label. The markup must have balanced `<`/`>`.

| 3.x | v4 |
| --- | --- |
| `label: 'line1\\nline2'` (literal backslash-n) | `label: 'line1\nline2'` or `escString('line1\\nline2')` |
| `label: '\\N'` (node name substitution) | `label: escString('\\N')` |
| `label: '<<b>bold</b>>'` | `label: htmlLike('<b>bold</b>')` |
| string returned by `renderHTMLLike(...)` (React) | `htmlLikeFromElement(...)` returns an `HTMLLikeValue`; pass it to the attribute, or use `.value` for the markup |

`isEscString` / `isHTMLLike` are type guards for the two kinds. When parsing, `\\` and `\"` become literal characters, any other backslash sequence yields an `escString`, and `<…>` yields an `htmlLike` value.

Numbers and booleans are typed in both directions: `width=1.5` parses to the number `1.5` and `fixedsize=true` to `true` (only when the numeral is exact; `001`, `1.`, `.5` and integers beyond 2^53 stay strings), and such values are written bare again.

## 3. Errors: standard types with a stable `code`

Errors have no shared custom base class. Every error the library raises on purpose is the standard type that fits (`SyntaxError`, `RangeError`, `TypeError`, a `DOMException` named `SecurityError`, `Error`) tagged with a `code` from `ERROR_CODES` (prefix `TSG_ERR_`), exported by `@ts-graphviz/common`. The code is the stable contract; messages may change in any release.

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

| Situation | v4 throws | `code` |
| --- | --- | --- |
| DOT does not parse | `DotSyntaxError` (`SyntaxError`) | `TSG_ERR_DOT_SYNTAX` |
| the parser failed for another reason (see `cause`) | `Error` | `TSG_ERR_PARSE_FAILED` |
| DOT exceeds a parse limit (`maxInputSize`, `maxASTNodes`, `maxNestingDepth`, `maxHtmlNestingDepth`, `maxEdgeChainDepth`) | `DotSyntaxError` whose `limit` names the option | `TSG_ERR_DOT_SYNTAX` |
| `toDot` / `fromModel` build an AST larger than `maxASTNodes` | `ASTNodeCountExceededError` (now a `RangeError`) | `TSG_ERR_AST_NODE_COUNT_EXCEEDED` |
| null character in text | `RangeError` | `TSG_ERR_NUL_CHARACTER` |
| unbalanced HTML-like markup | `RangeError` | `TSG_ERR_INVALID_HTML_LIKE` |
| `ArrowType.build()` given a shape Graphviz does not have, no shapes or more than four, or `none` last after another | `RangeError` | `TSG_ERR_INVALID_ARROW` |
| edge with fewer than two targets or a malformed target | `TypeError` (was a bare `Error`) | `TSG_ERR_INVALID_EDGE_TARGETS` |
| string edge target with more than three `:`-separated parts, or a third part that is not a compass point (`'a:b:c:d'`, `'a:p:north'`; 3.x dropped the extra part) | `TypeError` | `TSG_ERR_INVALID_EDGE_TARGETS` |
| edge target whose compass point is neither one of the ten nor empty (`{ id: 'a', compass: 'x' }`, or `a -> b:n:0` read by `fromDot`), when the edge is created; an empty compass point means none, as it does to Graphviz | `TypeError` | `TSG_ERR_INVALID_EDGE_TARGETS` |
| port containing `:` | `TypeError` | `TSG_ERR_INVALID_PORT` |
| a line break in a link, id or target attribute (`URL`, `href`, `target`, their `edge`/`head`/`label`/`tail` forms, `id`), when set, read by `fromDot` or written by `toDot` / `fromModel` (in the adapter's `attributes` option: `RangeError`, `TSG_ERR_INVALID_OPTION`) | `RangeError` | `TSG_ERR_INVALID_ATTRIBUTE_VALUE` |
| attribute list kind other than `Graph`, `Node`, `Edge` | `TypeError` | `TSG_ERR_INVALID_ATTRIBUTE_LIST_KIND` |
| graph attribute assignment with a key that is not a string, or a `null` / `undefined` value | `TypeError` | `TSG_ERR_INVALID_ATTRIBUTE_ASSIGNMENT` |
| edges to subgraphs reach more than `maxEdgeTargets` nodes | `RangeError` | `TSG_ERR_EDGE_TARGET_COUNT_EXCEEDED` |
| no converter / printer plugin for a node or model | `Error` | `TSG_ERR_NO_PLUGIN` |
| an AST or model that contains itself (`stringify`, `toModel`, `fromModel`, `toDot`) | `TypeError` | `TSG_ERR_CYCLIC_STRUCTURE` |
| shared node objects reached more than `maxSharedNodes` times | `RangeError` | `TSG_ERR_SHARED_NODE_COUNT_EXCEEDED` |
| `fromDot` given an AST node that has no model | `TypeError` | `TSG_ERR_UNCONVERTIBLE_AST` |
| `fromDot` of a source without a graph | `Error` | `TSG_ERR_NO_GRAPH` |
| `fromDot` of a source with several graphs | `Error` | `TSG_ERR_MULTIPLE_GRAPHS` |
| adapter in a browser | `Error` | `TSG_ERR_UNSUPPORTED_ENVIRONMENT` |
| Graphviz command failed | `CommandExecutionError` (`Error`) | `TSG_ERR_COMMAND_FAILED` |
| Graphviz output over `maxOutputSize` | `RangeError` | `TSG_ERR_OUTPUT_LIMIT_EXCEEDED` |
| an adapter option outside its type or range | `TypeError` / `RangeError` | `TSG_ERR_INVALID_OPTION` |
| a constructor, factory or DSL statement called with arguments that fit none of its signatures (section 17) | `TypeError` | `TSG_ERR_INVALID_ARGUMENTS` |
| `sanitize` (and so the adapter) rejects the DOT | `DOMException` named `SecurityError` | `TSG_ERR_UNSAFE_DOT` |

Code that matched on `error.message` should match on `error.code`.

## 4. Model classes: `ModelKit` replaces `ModelsContext`

3.x filled a shared `RootModelsContext` object when `ts-graphviz` was imported, which made `@ts-graphviz/core` and `@ts-graphviz/ast` depend on import order. In v4:

- A set of model classes is now a **model kit**: the classes, and the operations that create models from them.

  | 3.x | v4 |
  | --- | --- |
  | `ModelsContext` | `ModelKit` (`ModelClasses` for the classes alone) |
  | `createModelsContext(...)` of `@ts-graphviz/common` | `createModelKit(...)` of `@ts-graphviz/core` (or `ts-graphviz`) |
  | `RootModelsContext`, `registerDefault()` | `defaultModelKit` (frozen); nothing mutates shared state on import |
  | `withContext(...)` | `withModelKit(...)` |

- A kit creates with `createDigraph`, `createGraph`, `createSubgraph`, `createNode` and `createEdge`. They only create: what they return is in no graph until you add it (`addNode`, `addEdge`, `addSubgraph`), and `createEdge` does not add the nodes its targets refer to.
- The DSL's statements create with the kit of the DSL and add to the graph. `dsl(model)` creates with the default kit whatever classes the graph was made with: pass the kit (`dsl(model, kit)`) to create with other classes. Anything else as the second argument is a `TypeError` with `code: 'TSG_ERR_NOT_A_MODEL_KIT'`.
- A kit has a `Dot` class (see section 5); `createModelKit` fills in the classes you leave out.
- `toModel(ast, { models })` in `@ts-graphviz/ast` now **requires** `models` (the package has no classes of its own): pass `defaultModelKit` or `createModelKit({...})`. `fromDot(source, { convert: { models } })` still takes some of the classes.
- The constructor types in `ModelClasses` use the real signatures; a custom class whose constructor is incompatible is now a type error instead of a runtime surprise.
- Graphs hold state only: `createNode`, `createEdge`, `createSubgraph` and `with` are removed from them, along with the `models` member of `GraphBase`. A graph does not know a kit, and holds whatever is added to it.

  | 3.x | v4 |
  | --- | --- |
  | `g.createNode('a')` | `g.addNode(new Node('a'))`, or `g.node('a')` on the DSL |
  | `g.createEdge([a, b])` | `g.addEdge(new Edge([a, b]))`, or `g.edge([a, b])` on the DSL |
  | `g.createSubgraph('s')` | `g.addSubgraph(new Subgraph('s'))`, or `g.subgraph('s')` on the DSL |
  | `g.with({ Node: MyNode })`, then `g.createNode('a')` | `const kit = createModelKit({ Node: MyNode })`, then `g.addNode(kit.createNode('a'))`; or `withModelKit({ Node: MyNode })` for the DSL |

  The `add*` methods return nothing, so keep the model in a variable where the result of `create*` was used. A `LegacyDigraph` or `LegacyGraph` no longer gives its subgraphs the legacy class: create them with `createModelKit(legacyModels)` or `new LegacySubgraph()`.
- The graph types take the attribute schema in place of the model types: `GraphBaseModel<T, K, S>`, `RootGraphModel<S>`, `SubgraphModel<S>` and the classes (`Digraph<S>`, `Subgraph<S>`, …). `getNodes`, `getEdges`, `getSubgraphs` and the other lookups are typed by the model interfaces (`NodeModel<S>` and so on) whatever the classes of the kit; the kit and the DSL stay typed by the classes.
- `DotObject`, the empty base class of the core models, is removed. Instead of `instanceof DotObject`, check the kind of model: the guards (`isNodeModel`, `isRootGraphModel`, …) or `$$type` accept any model of that kind (they look at `$$type` and a few fields, such as a node's `id`, not at every member); use `instanceof Node` and the other core classes where you need an instance of a core class. A class of your own that extended `DotObject` without being a model (no `$$type`) is recognised by neither: check it with `instanceof` your class. Such a class extends nothing now, or the core class it stands for.

## 5. The `Dot` model and symmetric conversions

A DOT source (comments and one or more root graphs) has a model of its own: `DotModel` / the `Dot` class (`graphs`, `addGraph`, `removeGraph`, `comment`).

- `fromModel(rootGraph)` returns a `Graph` AST node (3.x: a `Dot` wrapping it); `fromModel(dot)` returns a `Dot` node.
- `toModel(dotAst, { models })` returns a `DotModel` holding every graph (3.x: the root graph model).
- `toDot(rootGraph)` is unchanged and also accepts a `DotModel`.
- The parser accepts any number of root graphs, including none (3.x required exactly one).
- `fromDot(source)` returns the source's one root graph: a source with several graphs throws `TSG_ERR_MULTIPLE_GRAPHS`, and one without a graph `TSG_ERR_NO_GRAPH`. Read them all with the new `fromDotAll(dot, options?)`, which returns an array (empty for a source without graphs), or use `toModel(parse(source), { models })` for the whole document.

## 6. Attribute groups: one `comment`

`node.attributes.comment` and `edge.attributes.comment` are removed; comment the model itself (`node.addComment(...)`, on a model or a DSL; see section 15). The Graphviz `comment` *attribute* is unaffected (`node.comment` on a DSL, `setAttribute('comment', ...)` on a model).

## 7. Generated attribute types

The attribute keys, their documentation and value types in `@ts-graphviz/common` are generated from the Graphviz documentation.

- Added: `radius` (edge); `beautify`, `linelength`, `oneblock`, `tooltip` (graph); `bb`, `cluster` (cluster); `cluster` (subgraph). Removed: `mosek`.
- `tailclip` is `boolean` (was `Point`); `tail_lp` is `Point` (was `string`).
- `ArrowType` (`arrowhead`, `arrowtail`) takes only the modifiers each shape takes in [Graphviz's table](https://graphviz.org/doc/info/arrows.html): `ldot`, `ocrow` and a two-shape name ending in `none` (`dotnone`) are type errors. Names of three or four shapes are made with `ArrowType.build()`, which checks each shape: `ArrowType.build('obox', 'ltee', 'vee')`. To find the names that changed, search for `arrowhead` and `arrowtail`.

**Global type augmentation is removed.** The `$` interfaces that `declare module '@ts-graphviz/common'` extended (`Attribute.$keys`, `Attribute.$types`, `EdgeAttributeKey.$values` and the other `*AttributeKey.$values`, `Style.$styleItem`, `Color.$colors`, `ArrowType.$shape`, `Compass.$values`, …), `$keywords`, `$keywordsValidation` and the `$exclude` interfaces are gone, and so are the `.values` aliases (`EdgeAttributeKey.values`, `Compass.values`, …): the types themselves are the unions. Attributes and value types of your own go in a schema, which types the models of one kit only:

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

A value enumeration extended with `declare module` (`Style.$styleItem`, `Color.$colors`, `ArrowType.$shape`, …) becomes `types: { style: values.extend('my-style') }` (or `color`, `arrowType`, …) in the schema. Names given as arguments are there at run time too, for `sanitize` and the adapter; a type argument (`values.extend<'my-style'>()`) types them only. `ArrowType.build` takes the shapes Graphviz draws only, as Graphviz has no arrow shapes of your own; a name extended through `ArrowType.$shape` is written as a string on an attribute whose `arrowType` the schema extends (`types: { arrowType: values.extend('myarrow') }`). Search your code for `declare module '@ts-graphviz/common'`: importing `$keywords` no longer compiles, but a block that does not import it compiles and adds nothing. `PackMode` no longer refers to the misspelt `PickMode` namespace, which is gone. The AST's `AttributeASTNode` and `AttributeASTProperties` take any string as their key by default (`AttributeASTNode<T extends string = string>`), as DOT does.

## 8. `@ts-graphviz/ast`

- Leaf nodes (`Literal`, `Attribute`, `Comment`, `NodeRef`) have no `children` and extend `ASTBaseNode` directly; `ASTBaseParentNode` is only for statement containers. `NodeRefList` keeps its references in `refs`, and `ASTChildNode<T>` resolves to `NodeRefASTNode` for it and to `never` for leaves. `location` is absent (not `null`) outside the parser. `createElement` keeps its three-argument form.
- The `*ASTPropaties` types are spelled `*ASTProperties`.
- **Graphs keep their contents in order**: `GraphBaseModel.statements` lists nodes, edges and subgraphs in the order they were added, and `toDot` writes them in that order (after the leading default attribute lists; a default attribute list added after other statements is one of the statements, in its place) instead of all nodes, then subgraphs, then edges. Node order affects Graphviz's layout, so DOT read with `fromDot` now renders as its source did; a program that interleaves `node()` and `edge()` gets DOT in its own order. Custom classes implementing `GraphBaseModel` directly must add `statements`, `addAttributeList` and `removeAttributeList`. `ModelKit`, `GraphBaseModel`, `RootGraphModel`, `SubgraphModel`, the constructor types and the model factories take an optional type parameter describing the model classes (`ModelTypes`, inferred by `createModelKit` / `withModelKit` / `fromDot` with `convert.models`), so custom classes show in the types of `node()`, `edge()`, `subgraph()` and their callbacks; code that does not use custom classes sees the same types as before. Default attribute statements keep their place too (section 13).
- The `startRule` option of `parse` and of `fromDot`'s `parse` is named `as`, typed by it (`ParseResultByRule[R]`; a union gives the union of the results): `parse(s, { startRule: 'Edge' })` → `parse(s, { as: 'Edge' })`, `fromDot(s, { parse: { startRule: 'Node' } })` → `fromDot(s, { parse: { as: 'Node' } })`. `startRule` keeps working, deprecated, and is removed in v5.
- `DotSyntaxError` has a `location` (`{ start, end }` with `offset`, `line`, `column`), or `undefined` when the error is not at a place (an input over `maxInputSize` or `maxASTNodes`), and a `limit`: the parse option whose limit the source exceeded (`'maxInputSize'`, `'maxASTNodes'`, `'maxNestingDepth'`, `'maxHtmlNestingDepth'` or `'maxEdgeChainDepth'`), or `undefined` for any other syntax error. Every DOT the parser refuses has the one code `TSG_ERR_DOT_SYNTAX`; read `limit` to tell a source that is too large or too deep (report it as such, or raise that option for trusted input) from a syntax error. Its `code`, `location` and `limit` are the contract; the message text and `cause` (the parser's internal error) are not and may change in any release, so do not read positions or limits from `cause`.
- Comments inside statements parse and are kept on the nearest node as `leadingComments` / `trailingComments` / `danglingComments`; code that walks every property of AST nodes will now also meet these arrays of `Comment` nodes. Locations of statements without `;` end at their last token.
- **Edge targets are what Graphviz has**: `EdgeTargetASTNode` is `NodeRef` (`a:p`), `NodeRefList` (`a:p, b` — a comma list, ports kept) or `Subgraph` (`{ a b }`, `subgraph s { ... }` with any statements; the target is every node in it). `NodeRefGroup` is gone: `{a b}` parses as an anonymous `Subgraph` of `Node` statements, whose ports Graphviz always ignored. `toDot` writes a model group with a port or compass point as a comma list, so the ports now reach Graphviz (they were silently dropped inside `{...}`); groups without ports are still written `{a b}`. The parser also reads comma lists (`a, b -> c`, `a, b [shape=box];`) and subgraphs as edge targets, and the location of an edge without `;` no longer includes the whitespace after it.
- `Literal`'s `quoted: boolean | 'html'` is replaced by `kind: 'bare' | 'quoted' | 'html'` (`LiteralKind`): `quoted: false` → `kind: 'bare'`, `quoted: true` → `kind: 'quoted'`, `quoted: 'html'` → `kind: 'html'`. The old field mixed how a string is written (bare or quoted, which Graphviz reads the same) with what it is (an HTML-like value), and `if (literal.quoted)` was also true for HTML strings.
- A quoted `Literal` holds the raw source text (escape sequences intact) and `stringify` writes it back verbatim; escaping and unescaping happen in the model ⇄ AST conversion.
- `stringify` writes a bare `Literal` (`quoted: false` in 3.x) without quotes only when it is one ID. A DOT keyword (`edge`, `Node`, …), a numeral followed by letters (`1abc`), an empty string, a value with spaces or `$`, or any other text that is not one identifier or numeral is written quoted. 3.x quoted most of these too, but wrote a keyword, a numeral followed by letters and an identifier with `$` as they were: Graphviz reads a keyword as the start of a statement, `1abc` as two IDs and `$` as a syntax error.
- `parse` and `fromDot` no longer read `$` in a bare identifier: `a$b`, `$x` and `label=x$y` are a `DotSyntaxError` (`TSG_ERR_DOT_SYNTAX`) located at the `$`, as they are a syntax error to Graphviz. 3.x read them as IDs, which Graphviz then refused. Quote such an ID (`"a$b"`); a model's ids and values are quoted by `toDot` already.
- The `maxNestingDepth` print option is removed: `stringify` prints an AST of any depth. The `maxNestingDepth` parse option (default 100) is unchanged.

Parser fixes you may notice: all compass points parse (`ne`, `sw`, `c`, `_`, and `a:n` as a compass point), bare identifiers may contain any non-ASCII character, and raw newlines inside quoted strings survive `stringify`.

## 9. `@ts-graphviz/adapter`

- **`toBlob` checks the source with `sanitize` first** (from `@ts-graphviz/ast`, now a dependency of the adapter). DOT that makes Graphviz read a file (`image`, `shapefile`, `imagepath`, `fontpath`, `stylesheet`, xdot drawing programs, font paths, `<IMG>`), write a link other than relative, `http`, `https` or `mailto`, or put raw text into PostScript, image map, `plain`, JSON or XML output (font names other than plain names, unknown `style` values, colors with whitespace, control characters, line breaks in names); `ismap` and output formats that have not been checked (e.g. `vml`, `fig`) are refused. Such DOT rejects with a `DOMException` named `SecurityError` (code `TSG_ERR_UNSAFE_DOT`), and DOT that does not parse rejects with `DotSyntaxError` instead of a `CommandExecutionError` from `dot`. With `sanitize` on, the command gets the source as reprinted by the parser. If your application renders its own images or relies on Graphviz's error messages, pass `sanitize: false`: the source then reaches Graphviz unchanged, without parsing, and DOT that does not parse fails with a `CommandExecutionError` from `dot`; to raise the parser limits, pass them as `sanitize: { maxASTNodes: … }`.
- **`toStream` and `toFile` are replaced by `toBlob`**, which takes the same options and returns the output as a `Blob` once `dot` has succeeded. Its `type` is the media type of the format (`image/svg+xml`, `image/png`, …), or empty for formats without a well-known one.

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

  The adapter no longer writes files: choosing the path is your application's job (on Deno it needs no `--allow-write`). For the Node.js stream API, use `Readable.fromWeb(blob.stream())`.
- `ts-graphviz/adapter`'s `toBlob` also accepts a model and calls `toDot` for you.
- Command failures reject with `CommandExecutionError` (`command`, `exit.code`, `exit.signal`, `exit.stderr`, `cause`), including a failure to write the DOT source to the command.
- `-G`/`-N`/`-E` attribute values are passed verbatim (3.x wrapped values containing whitespace in literal quotes). fdp `grid` and `oldAttractive` follow the Graphviz defaults (grid on, old attractive force off).
- The browser entry is typed with the real `Options`.

## 10. `@ts-graphviz/react`

- React 19.3 or later is required (`react-reconciler` 0.34).
- `useDigraph`, `useGraph`, `useSubgraph`, `useNode` and `useEdge` are removed. The components are host elements of the renderer, which adds the models when React commits: render `<Digraph>`, `<Subgraph>`, `<Node>` and `<Edge>`, and get a model through `ref` or, for the enclosing graph, `useCurrentGraph()`.
- The statements of a graph follow the element tree, also across re-renders (reordered, inserted and removed children), and StrictMode, Suspense or a discarded render no longer adds statements twice or leaves them behind.
- In container mode, a re-render replaces only the statements the renderer added before; statements the container already had stay first. Models are made by the root's model kit (the `models` option, otherwise the default classes) and added with the graph's `addNode` / `addEdge` / `addSubgraph`; a container's own classes do not decide what is rendered into it.
- `renderToDot` is replaced by `fromElement`, which resolves with models: one `Dot` model holding the root graphs, or the `container` it was given (the graph model, also when a DSL such as `digraph()` returns was passed for it). Write `toDot(await fromElement(element))` for the text. It waits until React has no work left for the element, including transitions, deferred values and data read with `use`, and rejects with the uncaught error itself. `timeout` is replaced by `signal` (`AbortSignal.timeout(ms)` for a time limit; without one there is no limit).

  ```tsx
  // Before
  const dot = await renderToDot(<MyGraph />, { timeout: 5000 });
  // After
  const dot = toDot(
    await fromElement(<MyGraph />, { signal: AbortSignal.timeout(5000) }),
  );
  ```

- `root.render()` returns nothing, like `render()` of a React root: React renders shortly after. Use `onRenderComplete(models)` for the result and `onUncaughtError` / `onCaughtError` / `onRecoverableError` for errors (they receive `error: unknown`), or `fromElement` to wait for one result. `render()` takes no options.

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

- Without a container, several root graphs at the top level are allowed.
- `createRoot` and `fromElement` take a `models` option.
- The renderer is a secondary renderer of React: it can be used next to React DOM, and context does not cross from one renderer to the other.
- `<Digraph strict>` / `<Graph strict>` render strict graphs.
- `renderHTMLLike` is renamed to `htmlLikeFromElement`, and `RenderHTMLLikeOptions` to `HtmlLikeFromElementOptions`. It returns an `HTMLLikeValue` (see section 2).

  ```tsx
  // Before
  const label = renderHTMLLike(<dot:b>bold</dot:b>);

  // After
  const label = htmlLikeFromElement(<dot:b>bold</dot:b>);
  ```

- `createLabelContext` / `readLabelContext` pass a value down the components of a label, where a React provider cannot be used.
- As in 0.12, `htmlLikeFromElement` (and so a JSX `label`) writes strings as text: text children are written with `&`, `<` and `>` as entities, and attribute values also with `"`. Write markup as elements (`<dot:td><dot:b>x</dot:b></dot:td>`), not as a string (`<dot:td>{'<b>x</b>'}</dot:td>`).
- `<dot:port>` is removed: HTML-like labels have no port element, and Graphviz rejected its output. Use the `port` attribute: `<dot:td port="p">`.
- `htmlLikeFromElement` throws instead of logging a warning and returning an empty label: `RangeError` past `maxDepth`; `TypeError` for a circular tree, an element HTML-like labels do not have (`<div>`, `<span>`, …), an attribute name that is not a name, or an object among the children that is not a React element. Errors from components are no longer swallowed.

## 11. Small behaviour fixes

- The DSL's `subgraph('')` finds or creates the subgraph with the empty id (3.x created a new anonymous one); `edge(targets, null)` ignores the `null`.
- `fromModel` keeps a graph or subgraph id that is the empty string; `stringify` of an empty `Dot` returns `''`.
- `ts-graphviz/ast` and `ts-graphviz/adapter` resolve under `moduleResolution: node10` (`typesVersions`).

## 12. Read-only model types

`@ts-graphviz/common` has read-only views of the models: `ReadonlyNodeModel`, `ReadonlyEdgeModel`, `ReadonlySubgraphModel`, `ReadonlyRootGraphModel`, `ReadonlyDotModel`, `ReadonlyAttributeListModel` and `ReadonlyAttributes`, with the union `AnyReadonlyDotObjectModel` and the value type `DotValue` (`string | number | boolean | EscStringValue | HTMLLikeValue`). They hold only what reading needs (ids, attributes as `size` / `values` / `get(key)`, the contents of a graph), so every model fits them: the built-in ones, the classes of `@ts-graphviz/core`, and your own model classes.

- **Readers take any model.** `toDot`, `fromModel` / `FromModelConverter` (`@ts-graphviz/ast`) and the model input of `ts-graphviz/adapter`'s `toBlob` (`DotInput`) take an `AnyReadonlyDotObjectModel` (or its DOT DSL, see section 1) instead of a `DotObjectModel`. Every model is still accepted; an object that only has a `$$type` (such as `{ $$type: 'Node' }`) no longer compiles.
- **Edge targets are read-only references.** `NodeRef` is `ReadonlyNodeModel | ForwardRefNode` (3.x: `NodeModel | ForwardRefNode`): an edge uses only the id of a target node, so any node model can be one. Reading `edge.targets` gives read-only nodes; to change a target node, look it up in the graph (`graph.getNodes(target.id)`). An array of nodes cast to the tuple type (`nodes as EdgeTargetTuple`) no longer compiles; cast it to a tuple of nodes instead (`nodes as [NodeModel, NodeModel]`).
- **Type guards on an unknown value narrow to the read-only types.** `isNodeModel(value)` on `unknown` gives `ReadonlyNodeModel` (3.x: `NodeModel`; on another object type such as `DotObjectModel`, its intersection with `ReadonlyNodeModel`), and likewise `isEdgeModel`, `isSubgraphModel`, `isRootGraphModel`, `isDotModel` and `isAttributeListModel`: the check looks at `$$type` and a few fields, which cannot tell a writable model from another object. Given a model, a guard keeps your type: on `AnyDotObjectModel` (or a union of your own classes) `isNodeModel` narrows to `NodeModel` (or your node class), and `models.filter(isNodeModel)` is still a `NodeModel[]` (on `unknown[]`, a `ReadonlyNodeModel[]`). If you need the writable model from an unknown value, keep the model where you created it, or look it up by id in its graph.

To write a function that takes any node (or graph) and only reads it, type its parameter with the read-only type:

```ts
import type { ReadonlyNodeModel, ReadonlyRootGraphModel } from 'ts-graphviz';

function describe(node: ReadonlyNodeModel): string {
  return `${node.id}: ${String(node.getAttribute('label') ?? '')}`;
}

function countNodes(graph: ReadonlyRootGraphModel): number {
  return graph.getNodes().length;
}
```

A function that changes the node keeps taking `NodeModel` (or your class).

A read-only type says only that the function taking it does not change the model; it is checked by TypeScript, not at run time. Models are not frozen: `toDot(g)` leaves `g` as it was, and `g` can be changed afterwards as before. Do not cast a read-only model back to a writable type to change it.

## 13. Default attribute statements keep their place

In DOT, a default attribute statement (`node [...]`, `edge [...]`) applies only to what follows it; `graph [...]` sets the graph's own attributes wherever it is written, and the defaults of the subgraphs that follow it. 3.x merged every one into one set of defaults per graph (`attributes.node` and so on), written first, so a default given after other statements applied to what came before it too. v4 keeps each where it was written:

```ts
import { digraph } from 'ts-graphviz';

digraph((g) => {
  g.node('a');
  g.node({ shape: 'box' }); // 3.x: a is a box too; v4: only what follows
  g.node('b');
});
```

- What changes: a default given after other statements (in the DSL, `g.node({ ... })`, `g.edge({ ... })`, `g.graph({ ... })`; on a model, `addAttributeList`), and a DOT source with several statements of one kind read with `fromDot` (it now renders as its source does). A program that gives every default before its other statements (or with `attributes.node.set(...)`) and none after them renders as before: the leading defaults apply to every statement. Where a default is also given after other statements, it overrides the leading one for what follows it.
- For node and edge defaults of a whole graph (or subgraph), add the default attribute statement before any other and keep what it returns. It stays first, so a change to it applies throughout, except where a later default attribute statement or an object's own attribute overrides it:

  ```ts
  import { digraph } from 'ts-graphviz';

  digraph((g) => {
    const nodes = g.node({}); // the first statement: the graph's defaults
    g.node('a');
    nodes.shape = 'box'; // a is a box too
  });
  ```

  Every default attribute statement of a kind added before any other statement joins these same leading defaults, so it is not a later one that overrides them. On a model, `addAttributeList('Node', {})` does the same, called before any other statement is added. A graph read with `fromDot` already has its statements, so write such defaults first in the DOT source. `graph [...]` is different, since the graph's attributes are statements too (the graph attribute assignments, below): a leading `graph [...]` is written before them, so an assignment of the same key is the later one (`g.graph({ bgcolor: 'red' }); g.bgcolor = 'gray';` writes `graph [ bgcolor = "red"; ]; bgcolor = "gray";`, where 3.x wrote the attribute first), and a `graph [...]` added after an assignment is a statement after it.
- To keep the 3.x output, import from `ts-graphviz/legacy` (the same API with the 3.x classes and the 3.x reading of DOT). Passing `legacyModels` as the model classes (`withModelKit(legacyModels)`, `fromDot(source, { convert: { models: legacyModels } })`) merges the default attribute statements and makes every graph attribute assignment the graph's own attribute, written first (below); a node declared again still replaces the first (section 16). Both are deprecated and removed in v5.
- `addAttributeList(kind, attributes)` returns the list it adds (the DSL's `g.node({ ... })` returns its DSL); keep it to change those defaults later, or pass it to `removeAttributeList` to take the statement out.
- `graph.attributes` is deprecated, removed in v5: it is the leading defaults only. Write a default attribute statement instead.
- A graph attribute assignment (`bgcolor=gray;` in a body) keeps its place too, as an `AttributeAssignmentModel` in `statements`: Graphviz reads it as `graph [bgcolor=gray]` where it is written, and `toDot` writes it back as `bgcolor = "gray";` there. 3.x made every one an own attribute, written first, so `a; graph [bgcolor=red]; bgcolor=gray` rendered red. See [section 1](#1-the-factories-give-the-dot-dsl) for the DSL and for `fromDot`.

## 14. Attributes: on every object, under the DOM's names

Every object with attributes holds them itself, and the methods take the names of the DOM's `Element`. 3.x kept a node's and an edge's attributes apart, in `attributes`, and named the methods after `Map`:

| 3.x | v4 |
| --- | --- |
| `node.attributes.set('label', 'A')`, `edge.attributes.set(...)` | `node.setAttribute('label', 'A')`, `edge.setAttribute(...)` |
| `g.set(key, value)`, `g.get(key)` (graphs, subgraphs, attribute lists) | `g.setAttribute(name, value)`, `g.getAttribute(name)` |
| `delete(key)` | `removeAttribute(name)` |
| (none) | `hasAttribute(name)` |
| `values` | `getAttributeNames()` (and `getAttribute`) |
| `apply(object or entries)` | `setAttributes(object or entries)` |
| `clear()` | `removeAttributes()` |
| `size` | `getAttributeNames().length` |

- The 3.x names and `node.attributes` / `edge.attributes` keep working, deprecated, and are removed in v5. A node's or edge's `attributes` changes the node or edge itself: both name the same attributes.
- A class that overrides how attributes are written overrides `setAttribute`: every write goes through it (`setAttributes`, the constructor, the DSL, the converters, and the deprecated `set` and `apply`), and every read through `getAttribute`. One that overrode `set`, `apply` or `get` in 3.x moves to `setAttribute` or `getAttribute`. A graph or subgraph has one more way in: a graph attribute assignment written in the DSL (`g.rankdir = 'LR'`) or read by `fromDot` is added with `addAttributeAssignment`, not `setAttribute` (the legacy classes, which keep a table, take these through `setAttribute`), so a graph class that has to see every write overrides both. The attributes given to a constructor are set once the object's own fields are (a node's `id`, an edge's checked `targets`).
- A model you implement yourself (not from the core classes) has the new methods; the read-only types (`ReadonlyNodeModel`, …) read through `getAttribute`, `hasAttribute` and `getAttributeNames`.
- `AttributesGroup` (and the `AttributesGroupModel` type) is deprecated: nothing creates it any more.
- In the DOT DSL, the attributes stay properties (`a.label = 'A'`); the methods are on the model (`modelOf(a).setAttribute(...)`).

## 15. Comments: models attached to any object

Every object takes comments the same way, with their kind and place, instead of one `comment` string:

| 3.x | v4 |
| --- | --- |
| `node.comment = 'start'` | `node.addComment('start')` (`{ kind: 'Block' }` and the like to choose the kind) |
| (dropped) | `node.addComment('note', { position: 'trailing' })`: after the statement, on its line |
| (none) | `g.addComment('end', { position: 'end' })`: at the end of a graph's, subgraph's or DOT source's body |
| `node.comment` (to read) | `node.comments`: each comment's `text`, `kind` and `position` |
| `node.comment = undefined` | `node.removeComment(comment)` |

- `comment` keeps working, deprecated, and is removed in v5: it reads and sets the first leading comment (setting keeps that comment's kind). It is an accessor now, so `delete node.comment` leaves it; set it to `undefined`. A `Dot`'s `comment` reads all its comments joined by line breaks.
- `toModel` and `fromDot` keep every comment in its place: a comment before a statement leads it, one on the line where a statement ends trails it, and those after the last statement are the body's. 3.x kept the comment right before a statement and dropped the others. Code that read `comment` after `fromDot` and expected the comment of a statement two lines down, or one comment per statement, reads `comments` instead.
- `fromModel`'s `commentKind` option writes the comments that have no kind (those set through `comment` or added without one).

## 16. A node can be declared more than once

In DOT, `a [color=red]; b; a [shape=box]` declares `a` twice, and Graphviz applies the attributes of both. 3.x held one node per id: `fromDot` kept the last statement of `a` (and lost `color`), `addNode` replaced the node with the id, and the DSL's `node('a')` returned the node there was. v4 keeps each declaration where it is written, as a node model of its own; subgraphs likewise.

| 3.x | v4 |
| --- | --- |
| `g.getNode('a')` | `g.getNodes('a')[0]` (`getNodes` gives every declaration with the id, in order) |
| `g.getSubgraph('s')` | `g.getSubgraphs('s')[0]` |
| `g.nodes`, `g.edges`, `g.subgraphs` | `g.getNodes()`, `g.getEdges()`, `g.getSubgraphs()` (a new array each time); `getNodes()` gives every declaration, several with one id included |
| `g.addNode(new Node('a'))` replaces the `a` there is | adds another declaration of `a`, at the end |
| `g.removeNode('a')` | removes every declaration of `a`; `g.removeNode(node)` removes that one |
| `g.node('a')` returns the `a` there is | on the DSL, declares `a` again; take the one there is with `dsl(modelOf(g).getNodes('a')[0])` |

- `toDot(fromDot(source))` writes each declaration back where it was, so it renders as the source does.
- With `@ts-graphviz/react`, each `<Node>` is a declaration of its own, also when two elements, or two roots on one container, have one id.
- The legacy models (`legacyModels`) keep one node per id, with `getNode` and `getSubgraph`, deprecated: a node added with the id of another takes its place. `fromDot` and the DSL of `ts-graphviz/legacy` add a node or a subgraph declared again to the first one, as 3.x did; with `legacyModels` given to `fromDot` of `ts-graphviz`, a node declared again replaces the first.
- Render with `@ts-graphviz/react` into graphs of v4's classes: in a graph of `legacyModels`, a rendered node takes the place of the graph's node with its id, which does not come back when the rendered one goes.

## 17. Arguments are read by position

3.x found the arguments of the root graph and subgraph constructors, the factories (`digraph`, `graph`, `strict.*`) and the DSL's statements by their type, so it took them in any order and dropped extra ones: `digraph('G', 'H')` made the graph `G`, and `g.subgraph(callback, 'id')` worked. v4 reads them by position, in the order of the signatures: an id, then the attributes, then the callback (or, for a root graph's constructor, the options), each of which may be left out (`undefined` or `null` holds a place). In the DSL's statements the types accept no placeholder, `undefined` or `null`, so one works only at run time, and there only after the id that `node` requires or the targets that `edge` requires (`subgraph` also takes `undefined` or `null` as its id, for an anonymous subgraph); `undefined` type-checks only as the last argument, where it omits the callback. A call that fits none of the signatures throws a `TypeError` with code `TSG_ERR_INVALID_ARGUMENTS`, as do `node()`, `edge()` and `graph()` without arguments they take, which returned `undefined`. TypeScript already rejected these calls.

A root graph's constructor and the kit's `createDigraph` / `createGraph` take `strict` in options after the attributes:

| 3.x | v4 |
| --- | --- |
| `new Digraph('G', true, { label: 'x' })` | `new Digraph('G', { label: 'x' }, { strict: true })` |
| `new Digraph(true)` | `new Digraph(undefined, undefined, { strict: true })`, or `strict.digraph()` for the DSL |
| `kit.createGraph('G', true)` | `kit.createGraph('G', undefined, { strict: true })` |

The boolean before the attributes still works in v4 and is deprecated; it is removed in v5. Options with another property than `strict` throw `TSG_ERR_INVALID_ARGUMENTS`. A class of your own that overrides the constructor of `Digraph` or `Graph`, and a kit whose `createDigraph` / `createGraph` you wrote, receive the options form from `fromDot`, `toModel`, the factories and `@ts-graphviz/react`: pass the arguments on (`super(...args)`), or read `strict` from the options in the third argument instead of a boolean in the second.

See the [Security model](../../11-advanced-topics/06-security-model.md) for what the library guarantees at each trust boundary in v4.

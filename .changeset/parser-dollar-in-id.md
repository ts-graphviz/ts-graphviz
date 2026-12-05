---
"@ts-graphviz/ast": major
"ts-graphviz": major
---

The parser no longer reads `$` in an unquoted ID

An unquoted ID is letters, digits (not first), `_` and characters beyond ASCII, as the DOT language defines it. 3.x also read `$` in one, so `a$b`, `$x` or `label=x$y` parsed although Graphviz reports a syntax error there. They now throw a `DotSyntaxError` (code `TSG_ERR_DOT_SYNTAX`) whose `location` is the `$`, as other syntax errors do. Quote such an ID: `"a$b"` parses, and Graphviz reads it. `toDot` and `stringify` already write ids and values with `$` from a model or a hand-built AST quoted, so their output is unchanged.

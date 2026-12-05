---
"@ts-graphviz/common": major
"@ts-graphviz/core": major
"@ts-graphviz/ast": major
"@ts-graphviz/adapter": major
"ts-graphviz": major
---

Line breaks in labels, tooltips, links, ids and targets

- Reading DOT, a raw line feed inside an escString value of `label`, `xlabel` or a tooltip (`tooltip`, `edgetooltip`, `headtooltip`, `labeltooltip`, `tailtooltip`) is read as `\n`. Graphviz gives the two the same meaning, and `toDot` writes a raw line break as `\n`, so such a graph now reads back the same after `toDot`. In other attributes a raw line break is still written as `\n`, which keeps it from breaking the DOT.
- A link, id or target attribute (`URL`, `href`, `target`, their `edge`, `head`, `label` and `tail` forms, and `id`) can no longer hold a line break (`\n` or `\r`), in a string, an `escString` or an `htmlLike` value, nor in the text that any other value (an array or object from untyped JavaScript or parsed JSON) is written as. Graphviz reads `\n` in these as two characters, not a line break, so a line break written as `\n` would change the value. Setting one (`setAttribute`, the attributes of `createNode`/`createEdge`, a graph attribute assignment), reading one with `fromDot`, or writing one with `toDot`/`fromModel` (a model built by hand, or a class that overrides `setAttribute`) now throws a `RangeError` with the new code `TSG_ERR_INVALID_ATTRIBUTE_VALUE`. The adapter's `attributes` option (`-G`/`-N`/`-E`) rejects one with a `RangeError` with code `TSG_ERR_INVALID_OPTION`. The two characters `\n` (an escape in an `escString`) are still accepted and kept as they are.

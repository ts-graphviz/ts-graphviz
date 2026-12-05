---
"@ts-graphviz/common": major
"@ts-graphviz/core": major
"@ts-graphviz/ast": major
"ts-graphviz": major
---

Ports and compass points are read and written as Graphviz reads them

Parsing:

- All ten compass points are accepted (`n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw`, `c`, `_`), in `node:compass` and `node:port:compass`. In 3.x, two-letter compass points (`ne`, `nw`, `se`, `sw`) were split into a one-letter compass point and a new statement, `c` and `_` were rejected, and `a:n` was read as a port named `n` instead of a compass point.
- After a port, any ID parses as the compass point, as Graphviz does; `dot -Tcanon` output such as `b:"":""` parses. Converting to a model (`fromDot`), an empty compass point and `_` are read as no compass point, which is what Graphviz takes them to be, so `a:p:_` and `a:p` give the same model. Any other compass point that is not one of the ten throws a `TypeError` with code `TSG_ERR_INVALID_EDGE_TARGETS` (Graphviz warns and ignores it).

String edge targets (`'a:p:n'`):

- `isCompass()` accepts `_` ("any side"), so `'a:p:_'` is accepted; 3.x dropped the `_`.
- A lone compass point after the id is the compass point: `'a:n'` is `{ id: 'a', compass: 'n' }`, as `fromDot` reads `a:n`. In 3.x it was a port named `n`, which `toDot` wrote as `a:"n"` and the parser read back as the compass point. Use an object target (`{ id: 'a', port: 'n' }`) for a port that really is named like a compass point.

Writing (`toDot` / `fromModel`):

- A port containing `:` throws a `TypeError` with code `TSG_ERR_INVALID_PORT`. Graphviz always splits a port on `:` into port and compass point, even inside quotes (`b:"p:q"` is port `p`, compass `q`), so such a port cannot be written as given.
- An edge target's compass point must be one of the ten: any other value throws a `TypeError` with code `TSG_ERR_INVALID_EDGE_TARGETS` when the edge is created (`new Edge`, `createEdge`, `g.edge`), and again when it is written. In 3.x, the compass point of a target given as an object (`{ id: 'a', compass: … }`) was written as a quoted string without a check. An empty compass point is left out, and so is `_` unless it is needed (below).
- A port named like a compass point, with no compass point (`{ id: 'a', port: 'n' }`), is written `a:"n":"_"`, so that `fromDot` reads it back as the port, not as the compass point `n`. Graphviz lays out the two the same when the node has a port `n`.

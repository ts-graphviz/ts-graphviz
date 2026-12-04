---
"ts-graphviz": patch
---

Fix `ts-graphviz/legacy` changing `ts-graphviz` when it is given the default classes

A call such as `fromDot(dot, { convert: { models: { Digraph, Graph, Subgraph } } })` or `withModelKit({ Digraph, Graph, Subgraph })` of `ts-graphviz/legacy` with the default classes made `fromDot` and the DSL of `ts-graphviz` add a node or a subgraph declared again to the first one with its id, as 3.x did, for the rest of the process. That call itself still does so; `ts-graphviz` now stays as it was.

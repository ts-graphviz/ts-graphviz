---
"@ts-graphviz/common": patch
---

Type-checking code that is generic over a schema is cheaper

`BuiltInAttributeKey` no longer makes TypeScript intersect every built-in attribute key with every key a schema may change, which it did for each context generic over the schema. The types give the same results; only the printed form of an unresolved `BuiltInAttributeKey` differs.

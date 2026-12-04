---
"@ts-graphviz/common": patch
---

Type-checking code that is generic over a schema is cheaper

`BuiltInAttributeKey` no longer makes TypeScript intersect every built-in attribute key with every key a schema may change, which it did for each context generic over the schema. For concrete keys the types give the same results; only the printed form of an unresolved `BuiltInAttributeKey` differs.

One result changes: `BuiltInAttributeKey<any, E>` is now `never` (it was `any`) when the attribute types `E` of a schema have keys, so `AttributesObject<any, E>` and `AttributeTuple<any, E>` take only the keys of `E`. Without a schema (`Attributes<any>`) nothing changes.

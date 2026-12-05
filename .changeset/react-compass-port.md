---
"@ts-graphviz/react": minor
---

An edge to a port named like a compass point (`<Edge targets={[{ id: 'A', port: 'e' }, …]} />`) is rendered as `"A":"e":"_"`, so that `fromDot` reads it back as the port, not as the compass point `e`.

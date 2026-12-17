---
"@docs-sdk-dev/core": patch
---

Type the unused input side of Standard Schema and portable schema parameters as `unknown` instead of `any`. Every schema accepted before is still accepted, and `InputOf` and `OutputOf` infer the same types.

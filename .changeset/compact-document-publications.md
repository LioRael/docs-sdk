---
"@docs-sdk-dev/reader": patch
"@docs-sdk-dev/core": patch
"@docs-sdk-dev/site": patch
"@docs-sdk-dev/solid": patch
"@docs-sdk-dev/react": patch
---

Use the exported `ManifestDocument` type to avoid repeating document declarations. Reduce memory use during semantic indexing and syntax highlighting, and check cached Site inputs in bounded batches.

Reuse link destinations when updating navigation, load search controls while the dialog opens, and preserve collection vocabulary when searching a subset of the index.

---
"@docs-sdk-dev/core": patch
"@docs-sdk-dev/cli": patch
---

Allow authorized publication exports to read their selected documents as a batch from one pinned release. The file store verifies the release manifest once per batch and bounds concurrent content reads.

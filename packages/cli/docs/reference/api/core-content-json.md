# @docs-sdk-dev/core/content-json

## Exports

Import from `@docs-sdk-dev/core/content-json`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ContentJsonEdit

### PositionalContentJsonEdit

### decodePageEnvelope

Decode a page envelope with the same duplicate-key and strict JSON rules as native blocks.

### inspectContentJsonBlocks

Enumerate authored blocks in source order, including locally owned nested blocks. Ranges use UTF-16 offsets.

### locateContentJsonValue

Resolve the exact source range of a native block or nested JSON value.

### parseContentJson

Decode native content with exact UTF-16 source ranges for the top-level blocks.

### parseJsonObject

Decode a JSON object and report duplicate properties at their original source lines.

### replaceContentJsonBlock

Apply a replacement only when the addressed source slice still matches the reviewed text.

### reviewContentJsonEdit

Preview the exact current slice and validate the candidate while preserving the block's identity.

### upgradeContentJson

Preview every registered block or annotation upgrade in an authored tree. Only migrated attributes and version fields change.

### upgradeContentJsonDocument

Preview migration to native JSON v2, where every top-level block has a durable edit address.

---
name: docs-sdk
description: Use Docs SDK libraries to read a pinned publication, compile content, build extensions or editors, compose sources and verify semantic evidence.
---

# Use the consumer’s installed package

For one section, open just the first example in `@docs-sdk-dev/reader/docs/sdk/reader.md`. Give `openDocs` the trusted inventory revision and host `readBytes` and `sha256`. Adapt the ID and dimensions to the publication.

```ts
const result = await docs
  .withContext({ locale: "en" })
  .read("get-started/installation", { section: "body" })
if (result.status === "exact") return result.value.markdown
throw new Error(result.status)
```

Test a real section and a missing one. Keep the revision for citations. Stop after a verified read. For a missing manual or unfamiliar API, check the installed public export and declaration.

- [Reader, overlays and Linker](references/sdk.md) for multiple publications or package exports.
- [Core, Node and extensions](references/extension.md) for generation and publication. Keep trusted authoring code and credentials out of Reader clients.
- [Editing, storage and evidence](references/assurance.md) for writes, conflicts or claims.

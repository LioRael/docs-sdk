---
name: docs-sdk
description: Build a content compiler, Reader integration, document editor, or knowledge system with Docs SDK. Use for semantic content, source providers, composition, publication, dependencies, evidence and storage.
---

# Build with the Docs SDK libraries

Choose the package that owns the work. Reader opens compiled documents and facts. Core compiles authored content and evaluates semantic contracts. Node adds trusted filesystem and project services. Linker resolves documentation published by software dependencies. Start from the smallest public entry in the consuming package. Most read-only consumers need Reader and a byte transport, with no CLI or browser renderer.

## Read the installed contract

Resolve the relevant package and version from the consuming workspace, then read its `docs/index.md` if present. For a release without local guides, use its own README and public export map and declarations. Use the current website to discover topics and confirm examples against the installed declarations. Keep the version and inventory revision separate when reporting a read.

## Pick your workflow

- Read a publication, resolve a dependency, compose publications or apply an overlay. Follow [publication consumption](references/sdk.md).
- Compile or enrich content, connect sources, materialize collections, add an extension or publish knowledge. Follow [production and extensions](references/extension.md).
- Edit content, verify a storage adapter or assert a claim from evidence. Follow [editing and assurance](references/assurance.md).

Keep document identity, route, title and revision distinct. Record provenance for generated facts and reuse stable identities when pages move. Carry Context through resolution and surface unsupported, missing or ambiguous outcomes. Store semantic data only when a reader or contract needs to query or verify it. Use a host-owned transport, digest, clock or credential source where the API requires one.

Keep stable identities in generated data. Put translated template or reference data in `@dimension=value/` folders and let the producer select it at build time.

## Verify the result

For a producer, compile the affected records and verify documents, contracts, projection losses and actual published artifacts. For a consumer, exercise a pinned read or package export and an expected failure in the actual target environment. For edits or persistence, exercise stale inputs, retries and the resulting canonical records. Keep untrusted authoring code outside reader and browser paths.

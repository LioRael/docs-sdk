---
"@docs-sdk-dev/core": major
"@docs-sdk-dev/reader": minor
"@docs-sdk-dev/node": minor
"@docs-sdk-dev/cli": major
"@docs-sdk-dev/web": major
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/solid": major
"@docs-sdk-dev/react": major
"@docs-sdk-dev/next": minor
---

Track content derivations through any edition dimension or explicit document and entity references. Use `docs derivations` to find missing and out-of-date editions and acknowledge reviewed inputs. Migrate previously recorded translation revisions from a retained publication to `docs.derivations.json`.

Themes use `showMetadata` or explicit field selections to display custom metadata. Custom values stay available in manifest and Reader queries, and structured page actions and layout options move to the presentation model.

Source adapters that supply a native document body declare generated fact evidence under `PageInput.contentDependencies`. The document-level `derivedFrom` field declares tracked revision dependencies.

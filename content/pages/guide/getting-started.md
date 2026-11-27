---
description: "Build the sample site, read sections without a browser, and maintain a shared template."
---

# Getting started

Docs SDK compiles shared document structure into a Solid website, Markdown and a manifest. A guide can use Markdown directly. Use a collection when several pages share a structure.

## Start locally

```sh
bun install --frozen-lockfile
bun run dev
```

`bun run dev` builds the site and serves it at http://localhost:4173/. Save a page and open pages reload with the change; if the build fails, the error and the line it points at appear on the page until you save a fix.

Read the [release notes](/releases/0.0.1/) or open a component reference in the sidebar.

## Read without a browser

Use `@docs-sdk-dev/core/reader` with the generated manifest and a function that reads artifacts. A document key includes its complete edition. The reader returns `null` for a missing edition or section.

```sh
bun run docs read '{"scope":"components","id":"disclosure","dimensions":{"locale":"en","version":"v1"}}' props
```

## Maintain a shared template

Inspect a binding before planning an edit. A plan validates all editions and reports which pages change. Apply uses the plan ID and checks source revisions again before writing.

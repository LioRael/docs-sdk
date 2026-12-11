---
dimensions: { locale: en }
description: "Docs SDK is an open-source documentation toolkit for publishing sites, embedding guides and retrieving source-backed Markdown."
---

# Introduction

Docs SDK is an open-source toolkit for publishing documentation. A Markdown page gets a web address, a Markdown edition, and a manifest entry. Readers can follow its links, and tools can read individual sections from the same publication.

Choose how much of the system to use:

- **Docs Site** owns the website, including routing and layout. Publish static files or run its SSR server on a supported release. Start here for a handbook, product manual or developer site.
- **Docs Framework** lets an existing application own the route and layout. Use it to put reference material beside the feature it explains.
- **Docs SDK** lets a tool read or produce documentation without a website. Use it for offline help, package documentation and questions that need a source.

## Try an adaptive guide

Open the same framework guide [for Solid](/framework/hosts/?ctx.framework=solid) and [for React](/framework/hosts/?ctx.framework=react). The guide keeps its route and document identity. The selected framework changes the relevant instructions and examples.

1. Keep shared steps outside the conditional blocks. Put framework-specific examples inside [Context Content](/sdk/context/#select-content-with-a-reading-preference).
2. When several guides need the same block, [include one shared document](/site/composition/#include-a-reusable-document). Use a [Template](/framework/generation/#give-repeated-pages-a-structure) when a set of pages needs to share its structure.
3. From the Docs SDK repository root, build the official documentation and read the guide with explicit Context. This works without inheriting any browser preference.

```sh
docs build --root apps/web
docs read --root apps/web '{"scope":"framework","id":"hosts","dimensions":{"locale":"en"}}' --context '{"framework":"react","integration":"react"}'
```

Replace the Context with `{"framework":"solid"}` and repeat the second command. Verify that each result contains its own framework instructions and still resolves to the same guide.

See [runtime and package compatibility](/reference/compatibility/) for Node requirements and differences between releases.

[Set up your project with an agent](/get-started/quick-start/) or follow the [manual installation](/get-started/installation/).

[Documentation API](/developers/) · [Agent instructions](https://docs-sdk.dev/agent-instructions.md) · [About Docs SDK](/about/)

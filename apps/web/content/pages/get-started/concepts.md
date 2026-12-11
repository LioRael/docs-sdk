---
dimensions: { locale: en }
description: "Follow one page from its source to a published section."
---

# Core concepts

A Markdown file in `content/guide/install.md` becomes a document with scope `guide` and ID `install`. Its default address is `/guide/install/`. Change its heading to edit the displayed title while keeping its identity.

A heading divides a page into material a reader can link to. The build publishes HTML for the browser, Markdown for tools and a manifest that tells a host where to find the artifacts. Read a particular edition when the answer depends on a language or software version.

Start with a second Markdown file when you need a second page. A collection becomes useful when a source supplies many related records. Add a template when those records should produce sections in a shared structure. [Generate documentation from records](/framework/generation/) explains the transition.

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

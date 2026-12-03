---
dimensions: { locale: en }
description: Shared contracts for authoring and serving SEO metadata, social images, and crawler resources.
---

# Metadata API

[Metadata and social previews](/site/metadata/) shows file conventions and deployment support.

| Export                             | Contract                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `defineMetadata(value, selector?)` | Declares defaults for a scope, document, or dimension selection.                                               |
| `MetadataInput`                    | Author input for title, description, canonical, Open Graph, Twitter, robots, indexing, and JSON-LD.            |
| `MetadataLayer`                    | Authoring values paired with a selector and source.                                                            |
| `resolveMetadata(options)`         | Resolves metadata across a public document set. Returns values, sources, diagnostics, and indexable documents. |
| `ResolvedMetadata`                 | Serializable host contract for initial HTML metadata.                                                          |
| `defineOgTemplate(definition)`     | Declares a named, versioned layout from document, properties, and captured resources.                          |
| `defineOgRenderer(definition)`     | Declares a named, versioned PNG renderer for validated dimensions.                                             |

Authoring exports are available from `@docs-sdk-dev/core`. The pure resolver and its types are also available from `@docs-sdk-dev/core/metadata`. Custom HTML hosts can use `metadataHead` or `metadataHtml` from `@docs-sdk-dev/web/metadata`.

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata(
  {
    title: { template: "%s · Acme SDK" },
    twitter: { site: "@acme" },
  },
  { scope: "api", context: { product: "sdk", locale: "en" } },
)
```

A title string is complete. A title object can apply a `template`, supply a `default`, or set an `absolute` title. A canonical override points to an existing public route in the same publication. A document remains reachable when its indexing policy excludes it. Generated image options include template, renderer, dimensions, properties, fallback, mode, and failure behavior.

A template receives the selected public card text and context plus a bounded set of declared asset bytes. Its output is a framework-neutral layout tree. A renderer receives that tree and an abort signal and returns PNG bytes. A document targeting a private request view never registers a public image job.

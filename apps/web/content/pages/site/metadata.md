---
dimensions: { locale: en }
description: Configure crawlable metadata and social images once across Docs Site, React, and Next.js.
---

# Metadata and social previews

Every public document has a title and description in its initial HTML. Set `site.url` to the deployed URL, including any mount path, to enable absolute canonical URLs, language alternates, and the sitemap.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ site: { title: "Acme Docs", url: "https://acme.example/manual" } })
```

## Set and display custom fields

| Field type   | Examples                                                 | Where it is used                                            |
| ------------ | -------------------------------------------------------- | ----------------------------------------------------------- |
| Presentation | `title`, `description`, `metadata.openGraph`             | Page heading, search summary, HTML head and social previews |
| Custom       | `author`, `difficulty`, `category`                       | Templates, Views, Extensions and structured Reader queries  |
| Semantic     | Document identity, dimensions, references and derivation | Edition selection and semantic queries                      |
| System       | Revision, fingerprint, provenance and review state       | Publication verification, diagnostics and review            |

Choose what to show in the article with `showMetadata`. The default document renderers use the same selection in Site, Solid, React and Next.js.

```yaml
---
title: Restore a backup
author: Operations team
difficulty: Intermediate
category: Disaster recovery
showMetadata: [author, difficulty]
---
```

The example shows the author and difficulty. The category remains available through structured APIs. Custom fields are hidden in the article by default. Use the project’s `frontmatter` Standard Schema or a named `metadataSchema` to validate fields and supply defaults. The schema’s validated custom fields are available as `meta` to Templates, Views and Extensions. A custom theme can choose fields explicitly through its document metadata primitive. To show these fields beside the outline, or to add related links and other details, see [Related links and page details](/site/presentation/).

Published Markdown, LLM text and search bodies are derived from document content. SEO uses presentation fields. To explain a revision or source to a reader, write it in the page or explicitly render it in the appropriate host. A published manifest can expose structured fields to its consumers, so keep credentials and private editorial data in protected sources.

## Publish a social image

Put a PNG at `content/og.png` to use it across the site. Put `installation.og.png` beside `installation.md` to use it for that page. PNG, JPEG, WebP, AVIF, and GIF are recognized. Use Markdown frontmatter to set a title, description, or image for an edition.

```yaml
---
description: Install the Acme SDK on your workstation.
openGraph:
  image:
    url: ./installation.og.png
    alt: Acme SDK installation guide
---
```

An image can also use an absolute HTTP(S) URL or a site-relative URL for a file in `public/`. Relative content images are copied to the publication under a content-addressed path. The older `site.image` setting still supplies a global default. Twitter Cards inherit the Open Graph title, description, and image, and can override them through `twitter`.

## Generate one image per document

Install the optional, pinned Node renderer in the documentation project.

```sh
bun add --exact @takumi-rs/core@2.22.1
```

Create `content/metadata.ts` with the following declaration.

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata({
  title: { template: "%s · Acme Docs" },
  openGraph: { image: "auto" },
})
```

The built-in template produces a 1200 × 630 PNG from the public document, category, and edition. For a shared card without per-page generation, keep `content/og.png` and omit `openGraph.image`. Automatic generation defers a built-in card on an SSR host; a static host uses the resolved fallback when available. Use `mode: "static"` to require prebuilt cards. Set `openGraph.image: null` to omit the image from a page and its inherited Twitter Card. Supply `twitter.image: null` to disable just the Twitter image.

For logo, colors, fonts, or explicit rendering behavior, use a generation descriptor.

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata({
  openGraph: {
    image: {
      generate: "documentation",
      width: 1200,
      height: 630,
      props: { logo: "./logo.png", accent: "#315743", fonts: ["./brand.woff2"] },
      mode: "dynamic",
      failure: "error",
    },
  },
})
```

Logo and font paths are relative to the declaration. Install the matching font package when the built-in fallback should cover Chinese, Japanese, or Korean. For example, `bun add --exact @fontsource-variable/noto-sans-tc@5.3.1` enables the Traditional Chinese fallback. Pass a local font when you want to control typography or pack specific glyph coverage.

## Scope and indexing

Place `metadata.ts` in a folder under `content/pages/` to supply defaults to that directory. Place it inside `@locale=zh-TW` or `@version=v2` to restrict it to those dimensions. A named declaration such as `installation.metadata.ts` scopes the settings to a document. You can also specify a scope, document, or context in the second argument to `defineMetadata`.

To translate a metadata field, put a field overlay in a matching directory, such as `@locale=fr/installation.metadata.data.json`. The companion applies to the same scope or document as `installation.metadata.ts`. Pin the original field with `from` when the translation needs review after an upstream change.

The resolver applies defaults from the broadest scope through edition and document overrides. Nested Open Graph, Twitter, and robots fields merge individually. Arrays replace earlier arrays. A field with `null` clears inherited values for that field. Markdown, MDX, and JSON can declare the fields in a `metadata` object. A TypeScript or TSX page can export `const metadata`. A local declaration wins over a normal external extension default at the same scope. If equally specific declarations supply different values for a field, the inspector identifies both files. Set their priority explicitly or narrow a selector to settle the conflict.

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata({
  indexing: {
    latestVersion: true,
    exclude: [{ scope: "drafts" }, { context: { product: "sandbox" } }],
  },
})
```

Historical pages remain readable with their own canonical URL and a `noindex` directive. Only public, indexable canonical routes enter the sitemap and hreflang groups. Keep `robots.txt` crawl rules distinct from indexing decisions and access policies. The build generates it automatically unless you supply `public/robots.txt`. For a subpath deployment, configure the origin’s root `/robots.txt` to reference the documentation sitemap. JSON-LD uses document titles, descriptions, routes, and published parent pages. Use `jsonLd: false` to disable it.

## Write an extension

An extension package can expose a social-card layout and a default metadata layer together. For example, publish this file as the package's default export.

```ts title="extensions/acme-brand/index.ts"
import { defineMetadata, defineOgTemplate, type OgNode } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

const card = defineOgTemplate({
  id: "acme-card",
  revision: "1",
  render({ document, width, height }): OgNode {
    return {
      type: "container",
      style: {
        width,
        height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 22,
        padding: 72,
        backgroundColor: "#F2EDE2",
        color: "#263C31",
      },
      children: [
        { type: "text", text: document.siteName, style: { fontSize: 24 } },
        { type: "text", text: document.title, style: { fontSize: 58, lineClamp: 3 } },
      ],
    }
  },
})

export default defineExtension({
  id: "acme/brand",
  version: "1.0.0",
  ogTemplates: [card],
  metadata: [defineMetadata({ openGraph: { image: { generate: card.id } } })],
})
```

Enable the local extension from the project’s content directory.

```ts title="content/extensions/brand.extension.ts"
export { default } from "../../extensions/acme-brand/index.js"
```

If you publish and install the same extension as `@acme/docs-brand`, import that package name in the activation file.

For a project-owned template, place its definition in `*.og-template.ts` and select its ID in `openGraph.image.generate`. A renderer registered with `defineOgRenderer` can be discovered from `*.og-renderer.ts` or contributed through the extension's `ogRenderers`. Select it with `openGraph.image.renderer`. Renderers return PNG bytes, receive the captured assets and cancellation signal, and should supply a new revision whenever published renderer behavior changes. Add relative local image paths in `props.assets` to capture additional assets for a custom card. The built-in renderer uses assets captured from the project.

The [Extensions guide](/framework/extensions/) covers npm activation and the registry. [Metadata API](/reference/metadata-api/) lists the shared authoring and integration contracts.

## Publish and verify

| Host                     | Metadata                                                   | Images                                                                                           |
| ------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Docs Site SSG            | Initial HTML, sitemap, robots                              | Prebuilt static files suitable for a CDN                                                         |
| Docs Site SSR and hybrid | Initial HTML from the same resolution                      | Prebuilt or shared on static hosts; on-demand for built-in `"auto"` and `"dynamic"` jobs on Node |
| React SSR starter        | Initial HTML from the shared head renderer                 | Prebuilt or on-demand Node                                                                       |
| Next.js Node             | Native metadata, static routes, request rendering, and ISR | Prebuilt or on-demand Node                                                                       |
| Edge and static hosting  | Use the prebuilt publication                               | Serve the static images. The native Takumi runtime requires Node.                                |

An on-demand HTML request emits an image URL without waiting for PNG rendering. Rendering happens at that public URL, using the publication allowlist and content-addressed cache. Custom templates and renderers are materialized at publish time. Authenticated material remains outside the public images, sitemap, and alternate-language graph.

During `docs dev`, follow **Inspect this page** to see the resolved fields, their authoring sources, diagnostics, and the generated Open Graph image. The preview lists its template, renderer, fallback URL, and last build's cache result. On-demand image responses carry an `X-Docs-OG-Cache` header. Run `docs audit --site` on the completed build to check delivered HTML, indexing, and sitemap membership.

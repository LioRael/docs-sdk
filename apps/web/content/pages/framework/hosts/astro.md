---
dimensions: { locale: en }
description: Compile a Docs SDK publication in Astro and render it with Astro routes and selective hydration.
---

# Astro integration

Use `docsAstro()` in an existing Astro app to compile a Docs SDK project as a public Web publication. Astro still owns routes, layout and deployment. Read the publication through the same Reader and Framework APIs used by other hosts. Keep your Docs SDK content, resources and dimensions in their existing project.

## Configure the integration

Use Node.js 22.23.4 or later and Astro 7.4.14 or later within Astro 7. Install `@docs-sdk-dev/astro` from the same distribution as your other Docs SDK packages. Check the installed manifest for the Vite peer version. If the package is unavailable from your registry, use matching tarballs from a source build.

```js
import { defineConfig } from "astro/config"
import { docsAstro } from "@docs-sdk-dev/astro"

export default defineConfig({
  integrations: [docsAstro({ root: "./docs", typegen: true })],
})
```

Omit `root` when `content/` and `docs.config.ts` live in the Astro project root. Set Astro's `base` and the path in `site.url` to the same value when deploying under a prefix.

```ts
/// <reference types="@docs-sdk-dev/astro/client" />
import source from "virtual:docs/publication"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

const publication = createCompiledPublication(source)
export const docs = createDocsRuntime({ reader: publication })
```

Use the publication manifest's routes in Astro's `getStaticPaths()`. For request-time rendering, resolve the document from `Astro.params` in an Astro route with a deployment adapter. Use the same resolved page for document content, navigation, outline and metadata. You can also read Markdown through that page and return it from an Astro endpoint.

## Run the example

The [Astro example](https://github.com/LioRael/docs-sdk/tree/main/examples/astro) uses the React Framework for server-rendered documentation and Astro's renderer integrations for independent React, Solid 2, Vue and Svelte counters.

```sh
bun install --frozen-lockfile
bun run build:packages
cd examples/astro
bun run dev
```

Open [the interactive page](http://localhost:4321/handbook/guide/interactive/). The installation guide renders without page scripts. Its Markdown is available under `/handbook/markdown/guide/install.txt`.

Run `bun run build` and `bun run preview` to serve the static build. Run `DOCS_ASTRO_OUTPUT=server bun run build` and `node dist/server/entry.mjs` to run the standalone Node adapter.

## Delivery scope

The integration compiles public content in both static and server builds. Use Astro's `client:*` directives on individual interactive components. If you use Docs SDK component declarations, the [Vite publication module contract](/framework/vite/#add-docs-to-a-vite-application) provides separate loaders and leaves compiler selection and activation to your host. Set up request-authorized Docs SDK delivery through [Next.js or Site](/framework/hosts/) for projects with access rules.

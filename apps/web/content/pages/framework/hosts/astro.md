---
dimensions: { locale: en }
description: Add documentation to an existing Astro site with docsAstro, Astro routes and selective hydration.
---

# Astro integration

Use `docsAstro()` in an existing Astro app to compile a Docs SDK project as a Web publication. Astro still owns routes, layout and deployment. Read the publication through the same Reader and Framework APIs used by other hosts. Keep your Docs SDK content, resources and dimensions in their existing project.

## Add Docs SDK to an existing Astro site [#configure-the-integration]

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

Open [the interactive page](http://localhost:4321/handbook/guide/interactive/). The installation guide renders without page scripts. Its Markdown is available at `/handbook/markdown/guide/install.txt`. The same page is available to an agent at `/handbook/agent/guide/install.json`. Server endpoints accept a `section` query to return a single section. The public reference fixture includes a native React page and layout loaded from `virtual:docs/modules` on the server.

Run `bun run build` and `bun run preview` to serve the static build. Run `DOCS_ASTRO_OUTPUT=server bun run build` and `node dist/server/entry.mjs` to run the standalone Node adapter.

## Serve request-authorized documents

Set Astro's `output` to `"server"`, configure a deployment adapter, and pass `privateOutput: ".docs-sdk/private.json"` to `docsAstro()`. The path is relative to the Docs project. Deploy that file beside the application in a server-only location. The virtual publication, static parameters and browser registry continue to contain only public content.

In the route, use the request and the same `defineAccess` definition used at build time. Open the filtered view before resolving a page, reading its Markdown or searching. Apply the private response headers to both successful and denied responses.

```ts
import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import { openAstroDocsRequest } from "@docs-sdk-dev/astro/server"
import source from "virtual:docs/publication"

export async function resolveDocsRequest(
  request: Request,
  headers: Headers,
  file: string,
  access: AccessDefinition,
  route: string,
) {
  const session = await openAstroDocsRequest(request, {
    file,
    access,
    publicRevision: source.manifest.buildRevision,
  })
  session.applyHeaders(headers)
  const entry = session.reader.manifest.documents.find((item) => item.route === route)
  return entry && session.runtime.resolvePage({ identity: entry.identity, match: "exact" })
}
```

Call the helper with `Astro.request` and `Astro.response.headers` from a server route. Use the Docs route within the publication when Astro is mounted under a base path, as in the example. Keep protected routes on demand and pass `private: true` to the React page. The example renders protected author views through their portable projection and returns Agent JSON from the same authorized Runtime. Public assets kept under `public/` are served by the host. Place restricted resources in `protected-assets/` and serve them from an authorized endpoint.

## Activate components

Use Astro's `client:*` directives on individual interactive components. For Docs SDK component declarations, the [Vite publication module contract](/framework/vite/#add-docs-to-a-vite-application) provides separate loaders and leaves compiler selection and activation to the host.

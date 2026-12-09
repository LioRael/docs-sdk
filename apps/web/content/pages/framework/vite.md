---
dimensions: { locale: en }
description: Choose the Vite integration for Docs Site or an existing Solid or React application.
order: 72
---

# Vite integration

Docs Site builds a documentation project from its `content/` directory. A project with Markdown and a package manifest can run `docs dev` or `docs build` directly. Site configures Vite programmatically for browser code, server rendering, native pages and styles. A nearby `vite.config.ts` belongs to its own application.

## Customize a Docs Site build

Add `site.vite` to `docs.config.ts`. The options include plugins, `resolve.alias`, `css`, `define`, `optimizeDeps`, and a development HTTP proxy. Site validates entry, environment, manifest and output settings it manages.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    vite: {
      plugins: [
        {
          name: "docs-channel",
          config: () => ({
            define: { __DOCS_CHANNEL__: JSON.stringify(process.env.DOCS_CHANNEL ?? "dev") },
          }),
        },
      ],
    },
  },
})
```

A function receives `command`, `mode`, and `target`. The command is `build` for publication and `serve` for `docs dev`. Site builds the same production-mode bundles in both commands. The target is `server`, `client`, or `native`. The native target runs when a native page requires activation in the browser.

Project-local plugin sources and configuration belong in the captured project inputs. If the project uses `docs.inputs.json`, include config dependencies outside the standard directories. Site reports a disabled Web build cache when `site.vite` is configured because trusted plugins may read inputs outside the snapshot. After an external plugin input changes, rebuild or restart dev if the file is outside the watched project.

For local API development, pass `server: { proxy: { "/api": "http://127.0.0.1:3000" } }`. The proxy runs in `docs dev`. Reserve the prefix for the upstream API. Request-authorized Sites use host endpoints for authentication and API access.

## Add docs to a Vite application

Install `@docs-sdk-dev/vite` as a development dependency from the same release as your host adapter. If npm lacks that version, use the matching tarball from the [source release bundle](/framework/hosts/). Keep the host's framework compiler and add `docsPlugin` in the existing host configuration.

<ContextContent>
<When framework="solid">

```ts
import solid from "@solidjs/vite-plugin"
import { docsPlugin } from "@docs-sdk-dev/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [solid(), docsPlugin({ root: "./docs" })],
})
```

</When>
<When framework="react" integration="react">

Keep the application's existing React plugin, such as `@vitejs/plugin-react`, and add the Docs plugin to its `plugins` list.

```ts
import { docsPlugin } from "@docs-sdk-dev/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [
    // Keep the existing React plugin and any other plugins.
    docsPlugin({ root: "./docs" }),
  ],
})
```

</When>
<When framework="react" integration="next">

Next.js App Router owns its build. Follow [host setup](/framework/hosts/) to prepare the publication.

</When>
</ContextContent>

The plugin runs the Node Producer on `docs/content/` and its discovered resources. Changes rebuild the publication and update its virtual modules through Vite HMR. A host can accept those modules with `import.meta.hot.accept` and update its documentation surface in place. Vite retains the host routes, HTML, compiler and output configuration. The plugin emits documented public assets into that output and reports conflicts with host files.

Include a type reference in the application's existing Vite declarations file.

```ts
/// <reference types="@docs-sdk-dev/vite/client" />
```

| Import                     | Contents                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `virtual:docs/manifest`    | The revision-bound Reader manifest and document index.                                     |
| `virtual:docs/publication` | A compiled public Web publication, including documents, search, context and semantic data. |
| `virtual:docs/modules`     | Lazy component islands, examples, example sources and native view loaders.                 |

Use the manifest for an index or link list. Load the publication when the application needs complete document content. Pass its data to the Framework's compiled publication helper. Add the islands registry to the rendered document surface when the host supports interactive components. Each island's framework must already be installed and compiled by the host. After a successful Vite build or development refresh, import project IDs and authoring types from `docs/.docs-sdk/project.d.ts`. Set `typegen: false` to skip writing the file.

A browser publication requires public content. For documents governed by request-time access policies, prepare a private publication with a server host such as Next or a request-authorized Site. Applications that already receive a compiled publication can use the Reader or Framework directly, including in applications with no Vite build.

---
dimensions: { locale: en }
description: "Serve a compiled Docs SDK publication from a route in your existing Next.js App Router project."
---

# Add docs to an existing Next.js App Router

In an existing Next.js App Router project, keep your layout and routes. In a server module, configure `createDocs` and `publicPublication` from `@docs-sdk-dev/next/server` to load the compiled documentation. Import that module from a route your app owns.

```ts
import { createDocs, publicPublication } from "@docs-sdk-dev/next/server"

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/web-publication.json"),
})
```

Replace the path with your compiled public publication file. Keep it outside `public/` and make sure it is present in the deployment. An app that only reads the publication does not need the CLI at runtime.

Call `docs.getPage(slug)` from your server route with the route’s array of path segments. Call `notFound()` if it returns null; otherwise pass the result to `DocsPage` from `@docs-sdk-dev/react/server` so the page keeps its compiled Context. For static guides, use `docs.generateStaticParams()`; use `docs.getMetadata(slug)` for titles and canonical metadata. Import `@docs-sdk-dev/next/styles.css` in the root layout if you use the default styles.

See the [server API](/reference/api/next-server/) for the route contract or the [starter guide](/framework/hosts/starter/) if you are beginning with an empty project.

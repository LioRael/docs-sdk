# Docs SDK for Next.js

Run `docs init guide --framework next` to create an App Router project. The starter uses `docs prepare-web` to compile its public documentation and `createDocs` from `@docs-sdk-dev/next/server` to present pages. Render them with `DocsPage` from `@docs-sdk-dev/react/server`.

## Request-time access

Define policies with `defineAccess` and register that definition in `docs.config.ts`. A protected publication needs a separate server file. In the application's build script, generate both files before `next build`.

```ts
import { buildPublication } from "@docs-sdk-dev/next/build"

await buildPublication(process.cwd(), undefined, {
  privateOutput: ".docs-sdk/next-private.json",
})
```

Keep both files in the server deployment. A standalone build needs them in `outputFileTracingIncludes`. Files containing restricted content belong outside `public/`. Use `protected-assets/` plus declared asset access for files served by a protected handler.

```ts
import { createDocs, openAccessPublication, publicPublication } from "@docs-sdk-dev/next/server"
import { access } from "./access"

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/next-publication.json"),
  accessPublication: openAccessPublication(".docs-sdk/next-private.json", access),
})
```

Use `getPage`, `getMetadata`, and `generateStaticParams` for publicly cacheable routes. For App Router Server Components and metadata on protected routes, use `await docs.forPage(url)` with a URL constructed from your application's trusted origin. For Route Handlers, use `await docs.forRequest(request)`. Both give you request-scoped page, navigation, outline, Markdown, Reader, semantic facts, Agent context, search, assets, and MCP. Wrap application responses with `view.response(body, init)` to apply the private cache policy. The asset and MCP helpers already return private responses.

Use normal links for protected pages so a navigation always reaches the server. The framework marks these pages for reload when browser history restores them. Keep the routes dynamic, including metadata, and omit them from any CDN or application-level response cache. Return a generic 404 when the view lacks the requested page. Supply `DocsAccess` or the optional `DocsPage` access prop for sign-in, account and upgrade UI using presentation values selected by the host.

Use `authorizePrivate` when the host opens an independently built, already scoped publication.

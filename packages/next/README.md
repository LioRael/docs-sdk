# Docs SDK for Next.js

Run `docs init guide --framework next` to create an App Router project. `createDocs` from `@docs-sdk-dev/next/server` loads the compiled publication, and `DocsPage` from `@docs-sdk-dev/react/server` renders it.

## Native pages

Pass the starter's `{ nativeRoutes }` option to `buildPublication()`, `buildNext()` and `devNext()` to generate App Router entries for public native routes. Each entry uses the same `docs` and `renderDocsPage` exports as the catch-all and loads its own Client Components. The catch-all uses a required `[...slug]` segment and `docs.generateStaticParams({ excludeNative: true })`. Keep the publication outside the public directory and the generated `app/(docs-sdk-native)` group out of version control.

For a custom host managing its own route files, `buildPublication()` also supports a server-only `.docs-sdk/next-native-views.mjs` registry. Pass its `nativeViews` to `publicPublication()` when using that integration. Next may share Client Components across routes handled by the same App Router segment.

The default public native view may be a Server Component or a Client Component. Both receive the canonical semantic body as a `children` slot and serializable document metadata. Export named `Layout` components from the server so they can call theme regions.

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

Protected native views use portable content by default. To render one with a Server Component, supply a revision-bound `NativeViews` registry to `openAccessPublication` or attach a trusted `readNativeView` loader to the authorized publication returned by `accessPublication`. The adapter looks up the module after access filtering and skips the native view if part of its canonical document is withheld. Keep private data in the authorized server render and mark its module with `server-only`. Next serves compiled client modules as public assets.

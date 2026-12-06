# Embedded Solid help

Run `bun run build:playground` at the repository root, then `bunx vite examples/embedded-solid`. The app serves the built publication as static data. Its hash router picks a document identity and its own sidebar and article components render the result. The article loader reads Markdown through the supplied Reader. An unknown hash shows the host's missing-page state.

The embedded search uses the optional UI SDK Command integration over the host's runtime. The host can also call `renderHelp(manifest, readText, identity)` from `src/server.tsx` in a Solid SSR build to render the same help panel on the server. The browser test renders a real publication both ways.

For private help, compose `createPrivateHelpHandler` from `src/server.tsx` into the host's Fetch router. The host maps its own paths to document identities and delegates all other paths to its usual handler. Supply `href` to translate related and search paths to host URLs. Return `undefined` for a result with no host route. After checking the session on each request, return the audience's pinned Reader from `openPinnedReader`, or return `null` to deny access. Build each private audience's publication from the content it can read and keep those artifacts on the server. The Vite demo serves a separate public publication.

For one publication with declared access policies, have the same host callback open a request view before passing it to Solid. This reuses the host's session resolver from `defineAccess` and the compiled, revision-bound server publication.

```ts
import { openWebPublicationView } from "@docs-sdk-dev/node/publication"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"

const authorize = async (request: Request) =>
  createCompiledPublication(
    await openWebPublicationView(serverFile, access, request, publicBuildRevision),
  )
```

Request an authorized help route with `Accept: application/json` to read its Agent context, with an optional `section` query. The response carries the publication revision and the same cache policy as the HTML.

React hosts use the same `createCompiledPublication` entry. Use `createDocsRuntime({ reader: publication })` to read sections, present navigation and outlines, search, and resolve facts against that view.

To place multiple instances inside the host layout, compose the ready-made surfaces under the same provider:

```tsx
import { DocsProvider, type DocsRuntime } from "@docs-sdk-dev/solid"
import { DocsDialog, DocsEmbed, DocsPanel } from "@docs-sdk-dev/solid/experience"

export function HelpCenter({ runtime }: { runtime: DocsRuntime }) {
  return (
    <DocsProvider runtime={runtime}>
      <DocsPanel identity="guide/getting-started" />
      <DocsEmbed identity="guide/authoring" />
      <DocsDialog identity="guide/getting-started" title="Getting started" trigger="Open help" />
    </DocsProvider>
  )
}
```

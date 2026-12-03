# Embedded Solid help

Run `bun run build:playground` at the repository root, then `bunx vite examples/embedded-solid`. The app serves the built publication as static data. Its hash router picks a document identity and its own sidebar and article components render the result. The article loader reads Markdown through the supplied Reader. An unknown hash shows the host's missing-page state.

The embedded search uses the optional UI SDK Command integration over the host's runtime. The host can also call `renderHelp(manifest, readText, identity)` from `src/server.tsx` in a Solid SSR build to render the same help panel on the server. The browser test renders a real publication both ways.

For private help, compose `createPrivateHelpHandler` from `src/server.tsx` into the host's Fetch router. The host maps its own paths to document identities and delegates all other paths to its usual handler. Supply `href` to translate related and search paths to host URLs. Return `undefined` for a result with no host route. After checking the session on each request, return the audience's pinned Reader from `openPinnedReader`, or return `null` to deny access. Build each private audience's publication from the content it can read and keep those artifacts on the server. The Vite demo serves a separate public publication.

For one publication with declared access policies, have the same host callback open a request view before passing it to Solid. This reuses the host's session resolver from `defineAccess` and the compiled, revision-bound server publication.

```ts
import { openWebPublicationView } from "@docs-sdk-dev/node/publication"
import { createCompiledPublication } from "@docs-sdk-dev/solid/publication"

const authorize = async (request: Request) => createCompiledPublication(
  await openWebPublicationView(serverFile, access, request, publicBuildRevision),
)
```

The same view can be opened by React through `createCompiledPublication` from `@docs-sdk-dev/react/server`. Use `createDocsRuntime({ reader: publication })` to read sections, present navigation and outlines, search, and resolve facts against that view.

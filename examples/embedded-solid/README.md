# Embedded Solid help

Run `bun run build:playground` at the repository root, then `bunx vite examples/embedded-solid`. The app serves the built publication as static data. Its hash router picks a document identity and its own sidebar and article components render the result. The article loader reads Markdown through the supplied Reader. An unknown hash shows the host's missing-page state.

The embedded search uses the optional UI SDK Command integration over the host's runtime. The host can also call `renderHelp(manifest, readText, identity)` from `src/server.tsx` in a Solid SSR build to render the same help panel on the server. The browser test renders a real publication both ways.

For private help, compose `createPrivateHelpHandler` from `src/server.tsx` into the host's Fetch router. The host maps its own paths to document identities and delegates all other paths to its usual handler. Supply `href` to translate related and search paths to host URLs. Return `undefined` for a result with no host route. After checking the session on each request, return the audience's pinned Reader from `openPinnedReader`, or return `null` to deny access. Build each private audience's publication from the content it can read and keep those artifacts on the server. The Vite demo serves a separate public publication.

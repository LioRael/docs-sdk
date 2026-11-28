# Embedded Solid help

Run `bun run build` at the repository root, then `bunx vite examples/embedded-solid`. The app serves the built publication as static data. Its hash router picks a document identity and its own sidebar and article components render the result. The article loader reads Markdown through the supplied Reader. An unknown hash shows the host's missing-page state.

The embedded search uses the optional UI SDK Command integration over the host's runtime. The host can also call `renderHelp(manifest, readText, identity)` from `src/server.tsx` in a Solid SSR build to render the same help panel on the server. The browser test renders a real publication both ways.

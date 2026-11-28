# Embedded Solid help

Run `bun run build` at the repository root, then `bunx vite examples/embedded-solid`. The app serves the built publication as static data. Its hash router picks a document identity and its own sidebar and article components render the result. The article loader reads Markdown through the supplied Reader. An unknown hash shows the host's missing-page state.

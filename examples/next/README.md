# Docs SDK in Next.js App Router

From the repository root, run `bun install --frozen-lockfile` and `bun run build:packages`. Then run `bun run build` in this directory. The browser acceptance test copies the standalone deployment outside the workspace, adds `.next/static` and starts its `examples/next/server.js`. Open `/guide/start` on that server.

- `/guide/start`, `/guide/reference` and `/guide/preview` are prerendered. Public pages use a 60-second revalidation policy.
- `/api/markdown/guide/start`, `/api/search?q=install` and `/api/agent/guide/start?section=body` read the public publication.
- `/private/[...slug]` uses the request-time authorization hook. The browser test supplies a temporary publication and credential. Replace the fixture callback with your application's authorization and scoped document source before serving private content.
- `/guide/preview` loads its Solid, Vue or Svelte runtime and module when the corresponding island is activated. Vue and Svelte source files are compiled to JavaScript by the example's Next loaders.
- `/guide/runtime` updates compiled tabs and a separate content variant from the document's authorized Context binding. Its URL accepts `?ctx.runtime=bun`.
- `/guide/reference` has an on-demand section preview and a React playground with editable, resettable props.
- `/guide/profiles` uses two registered Build Profiles. Switching the reading choice changes the portable fallback. Activating an example loads only the selected entry and its styles, and opening the source loads the exact captured file. The stylesheet lives inside the preview's shadow root.

The production wrapper checks the actual HTML emitted by Next. Custom renderers keep each canonical anchor once under the corresponding document section. Independent React hosts can run `checkRenderedDocumentAnchors` at their HTML response boundary.

For a standalone application, start with `docs init handbook --framework next`. Its build compiles the documentation before `next build`. A Vercel project can use the generated Next app as its root. Keep the compiled publication as a traced server input.

For a preview of this workspace example, import the repository into a Vercel project, set the Root Directory to `examples/next`, and include files outside that directory in the build. The example's `vercel.json` installs the workspace, builds the SDK packages and compiles the publication before running Next. Use Node.js 22 and the preview environment. Without the browser fixture's temporary private publication and credential, the private route returns 404.

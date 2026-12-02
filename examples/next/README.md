# Docs SDK in Next.js App Router

From the repository root, run `bun install --frozen-lockfile` and `bun run build:packages`. Then run `bun run build` and `bun run start` in this directory. Open `/guide/start`. The app uses the production Next compiler and App Router renderer.

- `/guide/start`, `/guide/reference` and `/guide/preview` are prerendered. Public pages use a 60-second revalidation policy.
- `/api/markdown/guide/start`, `/api/search?q=install` and `/api/agent/guide/start?section=body` read the public publication.
- `/private/[...slug]` uses the request-time authorization hook. The browser test supplies a temporary publication and credential. Replace the fixture callback with your application's authorization and scoped document source before serving private content.
- `/guide/preview` imports the Solid runtime only when its registered island is activated.

For a standalone application, start with `docs init handbook --framework next`. Its build compiles the documentation before `next build`. A Vercel project can use the generated Next app as its root. Keep the compiled publication as a traced server input.

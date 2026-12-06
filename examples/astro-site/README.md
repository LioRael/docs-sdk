# Docs Site on Astro

This example serves a Docs Site publication through Astro's Node adapter. The Docs Site compiler supplies the content, selected renderer, Web assets and private request policy. Astro owns the listener and dispatches incoming requests to the revision-pinned Site handler.

Build a Docs Site project with `docs build --ssr --root /path/to/project`. From this directory, run:

```sh
export DOCS_ASTRO_SITE_ROOT=/path/to/project
bun run build
HOST=127.0.0.1 PORT=4321 node dist/server/entry.mjs
```

Deploy the Astro adapter output and the matching Docs Site Node deployment from `docs deploy node`. Point `DOCS_ASTRO_SITE_ROOT` at the deployed publication directory and keep its `dist/server` private.

Set `DOCS_ASTRO_SITE_STATIC=1` for `bun run build` and `bun run preview` to test static delivery. Astro copies the verified static deployment, including any URL prefix. Request-time authentication and content negotiation require the server build.

Run `bun run dev` with `DOCS_ASTRO_SITE_ROOT` set to the source project. The example watches convention-based inputs and rebuilds on edits. Reload the page to read the new revision.

From the workspace root, run the comparison against a clean production build. It uses the same React Site project in both hosts and drives Chromium through the same pages and islands.

```sh
bun run build:packages
node --import tsx scripts/bench-astro-site.ts
DOCS_ASTRO_BENCH_ROUNDS=0 DOCS_ASTRO_BENCH_INSTALL=1 node --import tsx scripts/bench-astro-site.ts
```

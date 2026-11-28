# Docs Site

Install `@docs-sdk-dev/site`, write a page in `content/pages/guide/start.md`, then run `npx docs-site dev`. Use `npx docs-site build` to publish HTML, Markdown, search and the semantic index in `dist/site`. Optional site settings belong in the default export of `docs.config.ts`. Import `defineConfig` from `@docs-sdk-dev/site/config`.

A Node host can call `await buildSite(root)` for the same atomic publication, or `await serveSite(root, { port: 0 })` for a development server. Import both functions from `@docs-sdk-dev/site`.

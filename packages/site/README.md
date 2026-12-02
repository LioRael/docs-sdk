# Docs Site

Install `@docs-sdk-dev/site` and `@docs-sdk-dev/cli`, write a page in `content/pages/guide/start.md`, then run `npx docs dev`. Use `npx docs build` to publish HTML, Markdown, search and the semantic index in `dist/site`. Optional site settings belong in the default export of `docs.config.ts`. Import `defineConfig` from `@docs-sdk-dev/site/config`.

For request-time rendering, build with `npx docs build --ssr` and run `npx docs start`. The server uses the same routes, navigation and theme as the static site. Set `PORT` or pass `--port` to choose the listening port.

A Node host can call `await buildSite(root)` for the same atomic publication, or `await serveSite(root, { port: 0 })` for a development server. Import both functions from `@docs-sdk-dev/site`.

Existing `docs-site` scripts forward to the installed CLI. Change them to `docs` when you update your project. The old `@docs-sdk-dev/site-solid` exports forward to the Site adapter during migration. Use `@docs-sdk-dev/site/build-profile` for Vite resource profiles.

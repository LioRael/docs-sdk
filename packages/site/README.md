# Docs Site

Install `@docs-sdk-dev/site` and `@docs-sdk-dev/cli`, write a page in `content/pages/guide/start.md`, then run `npx docs dev`. Use `npx docs build` to publish HTML, Markdown, search and the semantic index in `dist/site`. Optional site settings belong in the default export of `docs.config.ts`. Import `defineConfig` from `@docs-sdk-dev/site/config`.

For request-time rendering, build with `npx docs build --ssr` and run `npx docs start`. The server uses the same routes, navigation and theme as the static site. Set `PORT` or pass `--port` to choose the listening port.

For a private or mixed Site, define host session policies with `defineAccess` from `@docs-sdk-dev/core/access` and register the definition in `docs.config.ts`. Publish `dist/site` as the public build and keep the matching `dist/server/<buildRevision>` in server-only storage. The Node host applies the request’s policies to pages, attachments, search, Markdown and agent tools. `docs dev` uses the same authorization when previewing a protected Site.

A Node host can call `await buildSite(root)` for the same atomic publication, or `await serveSite(root, { port: 0 })` for a development server. Import both functions from `@docs-sdk-dev/site`.

Existing `docs-site` scripts forward to the installed CLI. Change them to `docs` when you update your project. Use `@docs-sdk-dev/site/build-profile` for Vite resource profiles.

## Edition selectors

Declare a `header` or `sidebar` navigation view to use its default region. Use `navigationView`, `dimensionControls`, and `editionList` in theme slots to choose the placement and presentation of each control. Edition pickers use `Dimension.Picker`, keep clickable links before JavaScript loads, and switch languages within the current release.

Set `site.theme.navigationPreset: "legacy"` to retain the automatic directory navigation and reading controls of existing sites.

## Server-rendered island previews

For a registered component, set `islandPreviews` in `defineTheme` in `site/theme.tsx`. The key is the same component name its MDX author uses. Each entry supplies its adapter ID, a revision, and a synchronous `render(props)` that returns passive HTML. That renderer runs while publishing or serving a public Site page. If it throws or cannot render the placement, Site uses the Markdown projection.

To hydrate the snapshot, export a matching `islandLoaders` entry from `site/theme-client.ts` or the installed theme's client module. Use `createIslandLoader` with a hydration-capable adapter and the same revision. Site preserves the server nodes only when the wrapper still matches their markup and props. The existing component mount remains available if the preview or adapter differs. Local preview loaders are requested only on pages with server-rendered islands.

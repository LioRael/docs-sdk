# Docs SDK for One

> Experimental. The API and the starter may change in any release.

Read the [installed guides](docs/index.md) for this release. The package declarations give the exact API signatures.

Run `npm create docs-sdk@latest guide -- --framework one` to create a One project. Install the [One CLI](https://onestack.dev) first. One bundles React, so the project installs neither `react` nor `react-dom`.

`createDocs` from `@docs-sdk-dev/one/server` loads the compiled publication and returns serializable page data for a route loader. `PreparedDocsPage` from `@docs-sdk-dev/react/server` renders it with the default theme. Read the loader result with `docsPage` from `@docs-sdk-dev/one/client`.

## Build and development

`buildOne()` from `@docs-sdk-dev/one/build` compiles the publication, generates a One route for each public native page under `routes/(docs-sdk-native)`, runs `one build` and checks the heading anchors of the rendered pages. `devOne()` rebuilds the publication as project inputs change and starts `one dev`. Route loaders that call `watchFile` on the publication update open pages in place.

Pass `oneRedirects()` to `web.redirects` in `one.config.ts` to apply the published redirects before One matches a route.

## Access control

Pass `openAccessPublication(file, access)` as `accessPublication` to `createDocs`, then render protected pages from a `+ssr` route whose loader returns `docs.loadPageForRequest(slug, request)`. Keep the server-only publication outside `public/`.

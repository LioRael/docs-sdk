# Docs SDK Vite integration

Add `docsPlugin({ root: "./docs", typegen: true })` to an existing Vite application's plugins. Keep your application's framework compiler and build options. The Docs plugin compiles public documentation, emits public assets, and reloads the page after a documentation edit.

Reference `@docs-sdk-dev/vite/client` in your Vite environment declarations, then import the manifest, publication, or lazy module registry from `virtual:docs/manifest`, `virtual:docs/publication`, or `virtual:docs/modules`.

For standalone Docs Site configuration, use the Site package's `docs.config.ts`. The [Vite integration guide](https://docs-sdk.dev/framework/vite/) explains both entry points.

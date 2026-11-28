# Docs Framework for Solid

Create a runtime from a published manifest and your artifact loader with `createDocsRuntime(manifest, readText)`. Provide it to your layout with `<DocsProvider value={runtime}>`. Within that layout, `useDocument(() => identity)` reactively resolves an edition, its outline, navigation and section reader. The application owns routing, authorization, markup and styling. Keep a runtime per publication and authorization scope.

The repository's `examples/embedded-solid/src/help.tsx` renders a product-owned help panel from the host's current document identity. Supply the same manifest and identity to server rendering and client rendering. The artifact loader may use the host's authenticated fetch.

Call `await runtime.search(text, { context: { locale: "en" }, limit: 5 })` for ranked section links. The first nonempty query loads the manifest's index through the same artifact loader. The runtime reuses it for later queries.

For a semantic document assembled from fragments, import `useComposedView` from `@docs-sdk-dev/framework-solid/composition`. Pass accessors for the placement and semantic reader, followed by any custom block projections. The returned accessor carries materialized content, losses and the exact dependency revisions. The host chooses how to project it. The account-help routes in `examples/embedded-solid` show this with two locales.

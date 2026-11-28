# Docs Framework for Solid

Create a runtime from a published manifest and your artifact loader with `createDocsRuntime(manifest, readText)`. Provide it to your layout with `<DocsProvider value={runtime}>`. Within that layout, `useDocument(() => identity)` reactively resolves an edition, its outline, navigation and section reader. The application owns routing, authorization, markup and styling. Keep a runtime per publication and authorization scope.

The repository's `examples/embedded-solid/src/help.tsx` renders a product-owned help panel from the host's current document identity. Supply the same manifest and identity to server rendering and client rendering. The artifact loader may use the host's authenticated fetch.

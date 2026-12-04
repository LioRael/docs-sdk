# Integrate an existing host or Reader

Decide which side owns the publication. A producer builds and exports it. A host reads it and owns its routes or application shell. Use the Framework rendering guide for Solid composition and the Reader guide for read-only access. A program reading Markdown or semantic data has no need for the Site renderer.

Read the installed package's exports before choosing an import. Use the Reader constructor and artifact-access contract provided by that release. Keep credentials and filesystem transport in the host.

For documentation shipped by a software dependency, identify the consuming workspace and its installed dependency version. Where supported, `docs context --package <name> --export <name> --from <consumer-dir>` selects a public documentation export. A successful lookup should identify the selected revision, route or section. Preserve missing, unsupported and ambiguous outcomes when an exact edition cannot be resolved.

For a native React or Next.js host, run `docs prepare-web` if the installed CLI offers it. Read the server publication from the host and use the server export of the selected adapter. Use `docs init <directory> --framework react` or `--framework next` to inspect the version-matched integration. In Next.js, put authorized documents behind the private loader on a dynamic route. Test a production build and check that a request without authorization receives no private text.

The default Site, React, and Next.js shells use a discovered `products` view for product and section navigation. A custom React or Next.js search endpoint can forward the optional `product` filter to the authorized publication’s search. Test both a product-scoped search and a search across all visible products.

For a framework-specific guide, pass a preference such as `{"framework":"next"}` to Context retrieval when the publication declares it. Verify that the guide, imports and selected example belong to that context. Run App Router Server Components and Server Actions in Next.js. A React client preview can exercise the shared client parts.

Use the page's published Context contract for bound React content. Resolve example variants with the effective Context and keep preview loaders in a trusted client registry. For a Next deployment, open the public guide, try the preview and search, then verify that the unauthorized private page returns 404 with no shared cache. Trace the compiled publication as a server build input.

When overriding a React heading, retain `node.anchor` and check the emitted HTML. The Next starter imports `@docs-sdk-dev/next/styles.css` in its root layout and audits prerendered HTML after the build. For resource previews, register a Build Profile with the provider and verify that the chosen variant alone fetches its entry, styles and source. Supply an import map if a profile declares external runtime modules.

Theme changes start with shared tokens and CSS. Use the native `/theme` entry's `defineTheme` for layout, region or renderer overrides. Compose named regions in the host. Next.js uses the React adapter, so keep effects and preview loaders behind its client boundary. Reuse the Web model and the adapter's UI SDK controls when making a change that spans hosts. Check the shared rule once and exercise it through each affected adapter. For headless search or appearance, follow the host and appearance guides for the installed release.

For a custom document shell, use `@docs-sdk-dev/solid/document` with a Solid runtime, or `@docs-sdk-dev/react/document` with explicit server document data. Use `@docs-sdk-dev/react/document/client` with a React `DocsProvider` for Reader-bound UI. Next.js Server Components can use the React server parts and the runtime returned by `docs.forPage` or `docs.forRequest`. Keep the runtime inside the authorized server boundary. Use the installed content, outline, reading, feedback, navigation, search and theme public entries for the feature you need. Keep anchors and links usable before hydration.

## Framework 2.0 lifecycle

Use `createDocs` from `@docs-sdk-dev/web/application` when a host opens a publication for each request or authorizes a private view. Pass an already-filtered view to the access hook and dispose the scope with the request. Use `createDocsRuntime({ reader, ...options })` from `@docs-sdk-dev/web/runtime` for a precompiled publication. Provide it to Solid or React as `<DocsProvider runtime={runtime}>`. Resolve metadata before loading document content, and reuse the installed framework’s document and experience entry points.

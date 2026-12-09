# Integrate an existing host or Reader

Choose the host for routing and rendering. Use the installed host guide or [Choose a Web host](https://docs-sdk.dev/framework/hosts/) for the selected framework. Locate whether the app consumes a compiled publication or owns its content producer. Keep credentials and filesystem transports in the host.

- Solid 2: use the runtime and Solid document parts to compose into the app. Render with the host's Solid server renderer where appropriate.
- React: use the compiled public or authorized publication for the server shell. Use `DocsPage` from `@docs-sdk-dev/react/server` when the whole shell fits. Use a React provider and client document parts for Reader-bound interactions.
- Next.js: use the App Router adapter from `@docs-sdk-dev/next/server` for page lookup, static params and metadata. Use a dynamic request path for private docs. Keep authorized runtime and resource reads in that request. Set `private, no-store` where responses depend on a session.
- One: use `createDocs` from `@docs-sdk-dev/one/server` in a route loader and render its result with `PreparedDocsPage` through One `Link`. One bundles React, so never add `react` or `react-dom` to the app. Build with `buildOne` or `devOne` from `@docs-sdk-dev/one/build`. Docs SDK owns the documents and the publication. One owns routing, bundling and the server, and its `one check`, `one verify` and `one mcp` cover the app. Render private docs from a `+ssr` route with `loadPageForRequest`.

- Astro: add `docsAstro()` from `@docs-sdk-dev/astro` for a public Web publication. Compose Astro routes and layouts with `virtual:docs/publication` and use Astro’s renderer integrations for selective activation. Verify the deployed base, a deep link and a public asset in dev and the chosen production mode.

When the app owns the producer, reuse its existing build pipeline to create the web publication. Use `npm run build` or `npm run dev` in the generated React and Next projects. Those scripts prepare the publication from the project sources and run the host. An existing host with a prepared artifact can run without an installed CLI.

The default Site, React, and Next.js shells use a discovered `products` view for product and section navigation. A custom React or Next.js search endpoint can forward the optional `product` filter to the authorized publication’s search. Test both a product-scoped search and a search across all visible products.

For a framework-specific guide, pass a preference such as `{"framework":"next"}` to Context retrieval when the publication declares it. Verify that the guide, imports and selected example belong to that context. Run App Router Server Components and Server Actions in Next.js. A React client preview can exercise the shared client parts.

Use the page's published Context contract for bound React content. Resolve example variants with the effective Context and keep preview loaders in a trusted client registry. For a Next deployment, open the public guide, try the preview and search, then verify that the unauthorized private page returns 404 with no shared cache. Trace the compiled publication as a server build input.

When overriding a React heading, retain `node.anchor` and check the emitted HTML. The Next starter imports `@docs-sdk-dev/next/styles.css` in its root layout and audits prerendered HTML after the build. For resource previews, register a Build Profile with the provider and verify that the chosen variant alone fetches its entry, styles and source. Supply an import map if a profile declares external runtime modules.

Theme changes start with shared tokens and CSS. Use the native `/theme` entry's `defineTheme` for layout, region or renderer overrides. Compose named regions in the host. Next.js uses the React adapter, so keep effects and preview loaders behind its client boundary. Reuse the Web model and the adapter's UI SDK controls when making a change that spans hosts. Check the shared rule once and exercise it through each affected adapter. For headless search or appearance, follow the host and appearance guides for the installed release.

For a custom document shell, use `@docs-sdk-dev/solid/document` with a Solid runtime, or `@docs-sdk-dev/react/document` with explicit server document data. Use `@docs-sdk-dev/react/document/client` with a React `DocsProvider` for Reader-bound UI. Next.js Server Components can use the React server parts and the runtime returned by `docs.forPage` or `docs.forRequest`. Keep the runtime inside the authorized server boundary. Use the installed content, outline, reading, feedback, navigation, search and theme public entries for the feature you need. Keep anchors and links usable before hydration.

## Framework 2.0 lifecycle

Use `createDocs` from `@docs-sdk-dev/web/application` when a host opens a publication for each request or authorizes a private view. Pass an already-filtered view to the access hook and dispose the scope with the request. Use `createDocsRuntime({ reader, ...options })` from `@docs-sdk-dev/web/runtime` for a precompiled publication. Provide it to Solid or React as `<DocsProvider runtime={runtime}>`. Resolve metadata before loading document content, and reuse the installed framework’s document and experience entry points.

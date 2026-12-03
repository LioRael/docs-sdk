# Choose a Web host

Keep your semantic content, templates, source declarations and dimension policy in one Docs SDK project. [TypeScript content](../site/authoring.md#build-a-semantic-page-in-typescript) works across hosts. Write native TSX with your host's framework. Choose a host for routing, rendering and interactivity.

* **Solid**

  Create a standalone Site with `docs init handbook`. In an existing Solid 2 application, use `@docs-sdk-dev/solid` and follow [Render a guide on the server](rendering.md#render-a-guide-on-the-server).

* **React**

  Create an example React host with `docs init handbook --framework react`. In an existing React application, run `docs prepare-web` to compile the server-side rendering input. Use `DocsPage`, `DocumentContent` or `TableOfContents` from `@docs-sdk-dev/react/server`. Add hooks and controls individually from `@docs-sdk-dev/react/client`.

  Pass the page's compiled Context contract to `DocsPage` to activate bound tabs, reading choices and content variants. Use `ReferencePreview` to load a published section on demand, and `Playground` or `VariantPlayground` with trusted example loaders owned by your application.

  Custom renderers receive each canonical heading ID in `node.anchor`. Pass that ID to the rendered element, or call `renderDefault()` to keep it. The React starter checks the final server HTML. In a custom server, call `checkRenderedDocumentAnchors(html)` from `@docs-sdk-dev/react/validation` before sending the response.

* **Next.js**

  Create an App Router project with `docs init handbook --framework next`. The generated build runs `docs prepare-web` before `next build`. Add an existing publication to an App Router project with `createDocs` and `openPublication` from `@docs-sdk-dev/next/server`. Call `generateStaticParams` for public guides and `getMetadata` for their titles and canonical routes.

  Pass the page returned by `getPage` to `DocsPage` to carry its Context automatically. Keep native route components and their loaders on the server. Place event handlers in Client Components and pass them public, serializable props. Define cross-framework preview loaders in a Client Component and import each framework only when its island is activated. When deploying to Vercel, trace the compiled publication with the application and verify the preview before using it for live traffic.

  The Next starter generates App Router entries for public native pages, so a Client Component used by one page stays out of the initial scripts for unrelated guides. An existing App Router can opt in through the `NativeRoutes` argument to `buildPublication` and `buildNext`. Share a host module exporting `docs` and `renderDocsPage`, then use `docs.generateStaticParams({ excludeNative: true })` in the catch-all route. Reserve `app/(docs-sdk-native)` for generated entries.

  Register resource profiles in `resourceProvider({ buildProfiles })`. Use `esbuildBuildProfile()` from `@docs-sdk-dev/next/build-profile` for captured JavaScript, TypeScript and CSS inputs, or supply your own `defineBuildProfile()` adapter. A profile with a portable Markdown fallback can expose a trusted interactive preview through an `Example` reference. The Next starter serves published profile assets and checks prerendered HTML as part of `npm run build`.

Install the packages from the same Docs SDK release. `docs prepare-web` writes `.docs-sdk/web-publication.json` for the trusted server to read. Keep that JSON outside public assets. The public loader supplies static generation, search and Markdown.

## Share a theme across hosts

Use the same theme tokens and styles across hosts. Call `defineTheme()` from the native adapter when you need to override a region, layout, or content renderer. The layout receives named regions such as `header`, `navigation`, `article`, `outline` and `footer`. A custom layout can compose these with the host's own navigation and controls. Shared Web models resolve navigation, search results and context-dependent choices, while each adapter renders native components. Next.js uses the React adapter.

For a custom search surface, use `Search.Root`, `Search.Input`, `Search.Item` and `Search.Footer`. Solid exposes these through `@docs-sdk-dev/solid/search`; React exposes them through `@docs-sdk-dev/react/client`. Use the built-in search experience when you only need an endpoint. For a custom code view, the Solid content entry and React client entry both provide `CodeBlock` and `createCodeBlockBehavior`. Code stays readable before controls hydrate.

Use the published page and Context contract as the input for edition links, bound tabs and previews. Let the host router handle document links, keeping their `href` available in server-rendered HTML. Test the host's keyboard flow and narrow layout with the same document before adding custom controls. The host sets response headers and cache policy.

## Reuse a host session

Use the same [access definition](../site/access.md) that a Docs Site uses. Compile the public and server-only inputs before building the application.

```sh
docs prepare-web --private-output .docs-sdk/private-publication.json
```

Pass the server-only file to `openAccessPublication(file, access)` in `@docs-sdk-dev/next/server`, then pass the resulting loader as `accessPublication` to `createDocs`. The public loader continues to power static parameters and public metadata. Call `docs.forRequest(request)` on a dynamic route before reading protected pages, metadata, search, facts, Markdown, Agent context or assets. Return API responses with the request view’s response helper so both allowed and denied results carry private cache headers. Keep the server file in the deployment’s function trace and outside any public asset path. A static export cannot host the protected routes.

To combine generated native routes and an access-aware publication, pass `{ nativeRoutes, privateOutput }` to `buildPublication` and `buildNext`. The generated routes and registry contain public views. Supply a trusted server-only loader on the authorized publication for a protected View. The SDK selects it only after resolving the page for the request and checking the revision. When access filtering redacts the View's inputs, render the authorized semantic body instead. Keep protected values in Server Components and pass only public props to client controls.

In a Node-hosted Solid or React app, call `openWebPublicationView(file, access, request, buildRevision)` from `@docs-sdk-dev/node/publication`. Pass the result to `createCompiledPublication` and use that publication with `createDocsRuntime`. The Solid publication entry and React server entry expose the same adapter. Keep the access module, the raw server file and the request runtime behind a server boundary. A standalone Reader consumes the authorized publication data with its usual API.

## Activate a component from an installed extension

An extension can give a component a portable Markdown projection and a separate browser entry with `source.packageModule()`. Publish the client entry as JavaScript for its declared framework. Let the consumer install the matching framework runtime through the package's peer dependencies. The generated Solid Site, React and Next.js hosts register published package components automatically. Use the same activation file and MDX in each host.

The browser entry loads according to the component's activation policy. With `activation: "interaction"`, readers see the portable projection and can open the interactive component on demand. Context access stays scoped to the host's grants. Components used exclusively in protected documents stay out of the public React and Next.js client registry and retain their portable projection in those hosts.

For an existing React host, `writePackageIslands()` from `@docs-sdk-dev/node` generates the client registry from the host's public Web publication. Import the generated `PackageIslands` component and pass it to the `islands` slot of `DocsPage`. Next's `buildPublication()` generates the registry during preparation.

# Choose a Web host

Keep your semantic content, templates, source declarations and dimension policy in one Docs SDK project. [TypeScript content](../site/authoring.md#build-a-semantic-page-in-typescript) works across hosts. Write native TSX with your host's framework. Choose a host for routing, rendering and interactivity.

* **Solid**

  Create a standalone Site with `docs init handbook`. In an existing Solid 2 application, use `@docs-sdk-dev/solid` and follow [Render a guide on the server](rendering.md#render-a-guide-on-the-server).

* **React**

  Create an example React host with `docs init handbook --framework react`. In an existing React application, run `docs prepare-web` to compile the server-side rendering input. Use `DocsPage` from `@docs-sdk-dev/react/server` for a ready-made shell. Compose your own server layout with [Document parts](../reference/api/react-document.md) or use [Reader-bound Document parts](../reference/api/react-document-client.md) in an embedded React app. Import interactive features from their domain entries.

  Pass the page's compiled Context contract to `DocsPage` to activate bound tabs, reading choices and content variants. Use `ReferencePreview` to load a published section on demand, and `Playground` or `VariantPlayground` with trusted example loaders owned by your application.

  Custom renderers receive each canonical heading ID in `node.anchor`. Pass that ID to the rendered element, or call `renderDefault()` to keep it. The React starter checks the final server HTML. In a custom server, call `checkRenderedDocumentAnchors(html)` from `@docs-sdk-dev/react/validation` before sending the response.

  The browser entry can import `SearchDialog` from `@docs-sdk-dev/react/search-dialog`, `ThemeSwitcher` from `@docs-sdk-dev/react/appearance`, and `ContextSurface` from `@docs-sdk-dev/react/context`. The React starter uses these entries to defer the search dialog until it opens.

* **Next.js**

  Create an App Router project with `docs init handbook --framework next`. The generated build runs `docs prepare-web` before `next build`. Add an existing publication to an App Router project with `createDocs` and `openPublication` from `@docs-sdk-dev/next/server`. Call `generateStaticParams` for public guides and `getMetadata` for their titles and canonical routes. Import `@docs-sdk-dev/next/styles.css` in the root layout for the default styles, including on webpack builds.

  The generated `npm run dev` calls `devNext` from `@docs-sdk-dev/next/build`. It rebuilds the publication when a content file changes and starts `next dev`. Render `<DocsDevRefresh docs={docs} />` from `@docs-sdk-dev/next/server` once in the root layout. After each rebuild, open pages refresh in place and keep their scroll position and client state. A failed rebuild keeps the last good page and shows the error until a fix lands. The component renders nothing in production.

  Pass the page returned by `getPage` to `DocsPage` to carry its Context automatically. Keep native route components and their loaders on the server. Place event handlers in Client Components and pass them public, serializable props. Define cross-framework preview loaders in a Client Component and import each framework only when its island is activated. When deploying to Vercel, trace the compiled publication with the application and verify the preview before using it for live traffic.

  The Next starter generates App Router entries for public native pages, so a Client Component used by one page stays out of the initial scripts for unrelated guides. An existing App Router can opt in through the `NativeRoutes` argument to `buildPublication` and `buildNext`. Share a host module exporting `docs` and `renderDocsPage`, then use `docs.generateStaticParams({ excludeNative: true })` in the catch-all route. Reserve `app/(docs-sdk-native)` for generated entries.

  Register resource profiles in `resourceProvider({ buildProfiles })`. Use `esbuildBuildProfile()` from `@docs-sdk-dev/next/build-profile` for captured JavaScript, TypeScript and CSS inputs, or supply your own `defineBuildProfile()` adapter. A profile with a portable Markdown fallback can expose a trusted interactive preview through an `Example` reference. The Next starter serves published profile assets and checks prerendered HTML as part of `npm run build`.

Install the packages from the same Docs SDK release. `docs prepare-web` writes `.docs-sdk/web-publication.json` for the trusted server to read. Keep that JSON outside public assets. The public loader supplies static generation, search and Markdown.

## Compose a document

Compose `Document.Root`, `Document.Title`, `Document.Description` and `Document.Content` with your own layout. The React server parts accept the compiled document explicitly. A custom server layout can render a selected `Document.Section`, inspect `Document.Metadata` and `Document.Source`, show `Document.LastUpdated`, or build a host-owned `Document.EditLink`.

```tsx react
import { Document } from "@docs-sdk-dev/react/document"
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"

export function HelpArticle({ document }: { document: CompiledDocument }) {
  return <Document.Root>
    <Document.Title document={document} />
    <Document.Description document={document} />
    <Document.Content document={document} />
  </Document.Root>
}
```

For an embedded client that owns a Reader, place a `DocsProvider` above `Document.Root identity="guide/install"`. The [Solid parts](../reference/api/solid-document.md) and [React client parts](../reference/api/react-document-client.md) resolve the document through that runtime. Use a root fallback for unavailable editions, and a content loading or error fallback for asynchronous reads.

See [Outline, reading and feedback](reading.md). Arrange a published semantic outline with `Outline.Root`, `Outline.List` and links built from the resolved anchors. For a custom server layout, enable `trackOutline` on `Document.Root` to bind scroll tracking. Mark a nested scroller with `data-docs-scroll-root` when it owns scrolling. `Reading` exposes progress and preferences, and `Feedback` uses a submission callback supplied by the host. Links and the published article remain available before JavaScript loads.

## Share a theme across hosts

Use the same theme tokens and styles across hosts. Both adapters export `defineTokens`, `resolveTheme` and `themeTokenStyles`. A native theme can inherit tokens and override one scheme for one token. Site applies these tokens when it builds its stylesheet. In React or Next.js, render `themeTokenStyles(resolveTheme({}, theme.tokens))` in the host stylesheet or document head. Call `defineTheme()` from the native adapter when you need to override a region, layout, or content renderer. The layout receives named regions such as `header`, `navigation`, `article`, `outline` and `footer`. A custom layout can compose these with the host's own navigation and controls. Shared Web models resolve navigation, search results and context-dependent choices, while each adapter renders native components. Next.js uses the React adapter.

For a custom search surface, use `Search.Root`, `Search.Input`, `Search.Item` and `Search.Footer` with the shared search store or your own async backend. Use a named navigation view for the sidebar or header and leave its link URLs available in the server markup. Solid exposes these through `@docs-sdk-dev/solid/search`; React exposes them through `@docs-sdk-dev/react/client`. Use the built-in search experience when you only need an endpoint. For a custom code view, the Solid content entry and React client entry both provide `CodeBlock` and `createCodeBlockBehavior`. Code stays readable before controls hydrate.

Use the published page and Context contract as the input for edition links, bound tabs and previews. Let the host router handle document links, keeping their `href` available in server-rendered HTML. Test the host's keyboard flow and narrow layout with the same document before adding custom controls. The host sets response headers and cache policy.

A [published `products` view](../site/navigation.md#group-a-site-by-product) drives the default React and Next.js page shell. It scopes the sidebar, adjacent page links and initial search to the active product or section. The starters forward the optional `product` value from the search dialog. A custom search endpoint can pass that value to `publication.search(query, { product })` using the request’s authorized publication.

## Reuse a host session

Use the same [access definition](../site/access.md) that a Docs Site uses. Compile the public and server-only inputs before building the application.

```sh
docs prepare-web --private-output .docs-sdk/private-publication.json
```

Pass the server-only file to `openAccessPublication(file, access)` in `@docs-sdk-dev/next/server`, then pass the resulting loader as `accessPublication` to `createDocs`. The public loader continues to power static parameters and public metadata. Call `docs.forRequest(request)` on a dynamic route before reading protected pages, metadata, search, facts, Markdown, Agent context or assets. The request view exposes its filtered `reader` and, for compiled publications, a `runtime` for Server Components. Use `docs.forPage(url)` to share the request-scoped view between an App Router page and its metadata. Return API responses with the request view’s response helper so both allowed and denied results carry private cache headers. Keep the server file in the deployment’s function trace and outside any public asset path. A static export cannot host the protected routes.

To combine generated native routes and an access-aware publication, pass `{ nativeRoutes, privateOutput }` to `buildPublication` and `buildNext`. The generated routes and registry contain public views. Supply a trusted server-only loader on the authorized publication for a protected View. The SDK selects it only after resolving the page for the request and checking the revision. When access filtering redacts the View's inputs, render the authorized semantic body instead. Keep protected values in Server Components and pass only public props to client controls.

In a Node-hosted Solid or React app, call `openWebPublicationView(file, access, request, buildRevision)` from `@docs-sdk-dev/node/publication`. Pass the result to `createCompiledPublication` and use that publication with `createDocsRuntime`. The Solid publication entry and React server entry expose the same adapter. Keep the access module, the raw server file and the request runtime behind a server boundary. A standalone Reader consumes the authorized publication data with its usual API.

## Activate a component from an installed extension

An extension can give a component a portable Markdown projection and a separate browser entry with `source.packageModule()`. Publish the client entry as JavaScript for its declared framework. Let the consumer install the matching framework runtime through the package's peer dependencies. The generated Solid Site, React and Next.js hosts register published package components automatically. Use the same activation file and MDX in each host.

The browser entry loads according to the component's activation policy. With `activation: "interaction"`, readers see the portable projection and can open the interactive component on demand. Context access stays scoped to the host's grants. Components used exclusively in protected documents stay out of the public React and Next.js client registry and retain their portable projection in those hosts.

For an existing React host, `writePackageIslands()` from `@docs-sdk-dev/node` generates the client registry from the host's public Web publication. Import the generated `PackageIslands` component and pass it to the `islands` slot of `DocsPage`. Next's `buildPublication()` generates the registry during preparation.

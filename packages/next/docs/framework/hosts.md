# Choose a Web host

Keep your semantic content, templates, source declarations and dimension policy in one Docs SDK project. [TypeScript content](https://docs-sdk.dev/site/authoring/#build-a-semantic-page-in-typescript) works across hosts. Write native TSX with your host's framework. Choose a host for routing, rendering and interactivity.

For existing Astro projects, see [Astro integration](https://docs-sdk.dev/framework/hosts/astro/) for public static and server delivery.

If your Next.js App Router project already exists, [add docs to your existing App Router](https://docs-sdk.dev/framework/hosts/next-existing/) and keep your routes. Use `createDocs` and `publicPublication` from `@docs-sdk-dev/next/server` in a server module that your own route imports.

## Match your project

Choose a local manifest to find a guide and check its requirements. You can also choose the host and package manager by hand. Open the suggested link to use those choices in the guide.

Run `docs connect --adapt` in your app to check host versions and [match a guide to your project](https://docs-sdk.dev/sdk/project-context/).

## Quick start

[Open the starter guide](https://docs-sdk.dev/framework/hosts/starter/) or use the command for the selected framework below.

## Create a documentation starter project

#### Next.js starter

Scaffold a new Next.js documentation project for the App Router. Run this npm command in an empty directory.

```sh
npm create docs-sdk@latest handbook -- --framework next
cd handbook
npm install
npm run typecheck
npm run build
npm run start
```

Already have an app? [Connect the host adapter](hosts.md#existing-host) instead.

## Connect an existing application

For an existing application, install the host adapter and its Docs SDK dependencies from the same bundle. If you already have a compiled publication, open it from the host. Adapter-only applications can consume that publication without installing the CLI.

Run the [native App Router preview](hosts/next-native-preview.md) to see a Server Action resolve a guide from the published runtime.

Follow [Add docs to an existing Next.js App Router](https://docs-sdk.dev/framework/hosts/next-existing/) for the server module and host-owned route.

The generated `npm run dev` calls `devNext` from `@docs-sdk-dev/next/build`. It rebuilds the publication when a content file changes and starts `next dev`. Render `<DocsDevRefresh docs={docs} />` from `@docs-sdk-dev/next/server` once in the root layout. After each rebuild, open pages refresh in place and keep their scroll position and client state. A failed rebuild keeps the last good page and shows the error until a fix lands. The component renders nothing in production. When a rebuild reaches no open page and the root layout doesn't name `DocsDevRefresh`, `devNext` prints once how to add it.

Pass the page returned by `getPage` to `DocsPage` to carry its Context automatically. Keep native route components and their loaders on the server. Place event handlers in Client Components and pass them public, serializable props. Define cross-framework preview loaders in a Client Component and import each framework only when its island is activated. When deploying to Vercel, trace the compiled publication with the application and verify the preview before using it for live traffic.

With the default Islands layout, pass `appearance="outline"` to `DocsPage` to render the System / Light / Dark dropdown separately at the bottom of the right rail. Narrow layouts put it after the article, or in the navigation drawer when it is available on mobile. This does not render a footer. Keep the shared `appearanceScript` in the document head to restore a saved preference before hydration.

The Next starter generates App Router entries for public native pages, so a Client Component used by one page stays out of the initial scripts for unrelated guides. An existing App Router can opt in through the `NativeRoutes` argument to `buildPublication` and `buildNext`. Share a host module exporting `docs` and `renderDocsPage`, then use `docs.generateStaticParams({ excludeNative: true })` in the catch-all route. Reserve `app/(docs-sdk-native)` for generated entries.

Register resource profiles in `resourceSource({ buildProfiles })`. Use `esbuildBuildProfile()` from `@docs-sdk-dev/next/build-profile` for captured JavaScript, TypeScript and CSS inputs, or supply your own `defineBuildProfile()` adapter. A profile with a portable Markdown fallback can expose a trusted interactive preview through an `Example` reference. The Next starter serves published profile assets and checks prerendered HTML as part of `npm run build`.

Set `DOCS_SDK_PROJECTION_CACHE=on` to persist compatible Markdown projections. Set `DOCS_SDK_INDEX_CACHE=on` to persist semantic entities and search text. Hosts use the project’s `.docs-sdk/cache` directory across builds and development server restarts. Projection reuse depends on the host’s rendering inputs.

Set `DOCS_SDK_ASSEMBLY_CACHE=on` to share compiled pages between compatible Site and native Web builds. Standalone pages follow their inputs and rendering plan. Local declarative Includes and JSON templates follow the complete captured snapshot. Protected projects and executable composition use the host compiler.

Use packages from the same Docs SDK release or source checkout. This page follows the source tree, so confirm a host API in the installed package's exports before you use it. [Package compatibility](https://docs-sdk.dev/reference/compatibility/#release-behavior) shows how to check the installed version. If a host generates a compiled publication for server rendering, keep that file outside public assets. The public loader supplies static generation, search and Markdown.

## Compose a document

Compose `Document.Root`, `Document.Title`, `Document.Description` and `Document.Content` with your own layout. Use the resolved document for the active route. A custom server layout can render a selected `Document.Section`, inspect `Document.Metadata` and `Document.Source`, show `Document.LastUpdated`, or build a host-owned `Document.EditLink`.

```tsx react
import { Document } from "@docs-sdk-dev/react/document"
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"

export function HelpArticle({ document }: { document: CompiledDocument }) {
  return (
    <Document.Root>
      <Document.Title document={document} />
      <Document.Description document={document} />
      <Document.Content document={document} />
    </Document.Root>
  )
}
```

For an embedded client that owns a Reader, place a `DocsProvider` above `Document.Root identity="guide/install"`. The [Solid parts](https://docs-sdk.dev/reference/api/solid-document/) and [React client parts](https://docs-sdk.dev/reference/api/react-document-client/) resolve the document through that runtime. Use a root fallback for unavailable editions, and a content loading or error fallback for asynchronous reads.

See [Outline, reading and feedback](https://docs-sdk.dev/framework/reading/). Arrange a published semantic outline with `Outline.Root`, `Outline.List` and links built from the resolved anchors. For a custom server layout, enable `trackOutline` on `Document.Root` to bind scroll tracking. Mark a nested scroller with `data-docs-scroll-root` when it owns scrolling. `Reading` exposes progress and preferences, and `Feedback` uses a submission callback supplied by the host. Links and the published article remain available before JavaScript loads.

For a host that supplies its own CSS, see [Use your own styles](https://docs-sdk.dev/framework/custom-layout/#use-your-own-styles).

## Share a theme across hosts

Use the same theme tokens and styles across hosts. Both adapters export `defineTokens`, `resolveTheme` and `themeTokenStyles`. A native theme can inherit tokens and override one scheme for one token. Site applies these tokens when it builds its stylesheet. In React or Next.js, render `themeTokenStyles(resolveTheme())` in the document head for the default tokens. `DocsPage` writes the tokens of the theme passed to it with the page. Pass `themeConfig` with the host's theme settings to keep them above the theme's tokens, or `false` when the host writes all token CSS itself. Call `defineTheme()` from the native adapter when you need to override a region, layout, or content renderer. The layout receives named regions such as `header`, `navigation`, `article`, `outline` and `footer`. A custom layout can compose these with the host's own navigation and controls. Shared Web models resolve navigation, search results and context-dependent choices, while each adapter renders native components. Next.js uses the React adapter.

For a custom search surface, use `Search.Root`, `Search.Input`, `Search.Item` and `Search.Footer` with the shared search store or your own async backend. Use a named navigation view for the sidebar or header and leave its link URLs available in the server markup.

Import search parts from `@docs-sdk-dev/react/search` and native code parts from `@docs-sdk-dev/react/content/client`.

Use the published page and Context contract as the input for edition links, bound tabs and previews. Let the host router handle document links, keeping their `href` available in server-rendered HTML. Test the host's keyboard flow and narrow layout with the same document before adding custom controls. The host sets response headers and cache policy. Mount the composed `SearchDialog` from the Solid or React `/search-dialog` entry and supply the current publication’s search. The matching `/access` entry exposes `DocsAccess` for displaying a host-selected sign-in, denied, locked or account state. Authorize requests on the server before creating the Runtime.

A [published `products` view](https://docs-sdk.dev/site/navigation/#group-a-site-by-product) drives the default page shell. It scopes the sidebar, adjacent page links and initial search to the active product or section. The starters forward the optional `product` value from the search dialog. A custom search endpoint can pass that value to `publication.search(query, { product })` using the request’s authorized publication.

## Reuse a host session

Use the same [access definition](https://docs-sdk.dev/site/access/) that a Docs Site uses. Compile the public and server-only inputs before building the application.

```sh
docs prepare-web --private-output .docs-sdk/private-publication.json
```

Pass the server-only file to `openAccessPublication(file, access)` in `@docs-sdk-dev/next/server`, then pass the resulting loader as `accessPublication` to `createDocs`. The public loader continues to power static parameters and public metadata. Call `docs.forRequest(request)` on a dynamic route before reading protected pages, metadata, search, facts, Markdown, Agent context or assets. The request view exposes its filtered `reader` and, for compiled publications, a `runtime` for Server Components. Use `docs.forPage(url)` to share the request-scoped view between an App Router page and its metadata. Return API responses with the request view’s response helper so both allowed and denied results carry private cache headers. Keep the server file in the deployment’s function trace and outside any public asset path. A static export cannot host the protected routes.

To combine generated native routes and an access-aware publication, pass `{ nativeRoutes, privateOutput }` to `buildPublication` and `buildNext`. The generated routes and registry contain public views. Supply a trusted server-only loader on the authorized publication for a protected View. The SDK selects it only after resolving the page for the request and checking the revision. When access filtering redacts the View's inputs, render the authorized semantic body instead. Keep protected values in Server Components and pass only public props to client controls.

In a Node-hosted documentation app, call `openWebPublicationView(file, access, request, buildRevision)` from `@docs-sdk-dev/node/publication`. Pass the result to `createCompiledPublication` and use that publication with `createDocsRuntime`. The Solid publication entry and React server entry expose the same adapter. Keep the access module, the raw server file and the request runtime behind a server boundary. A standalone Reader consumes the authorized publication data with its usual API.

## Activate a component from an installed extension

An extension can give a component a portable Markdown projection and a separate browser entry with `source.packageModule()`. Publish the client entry as JavaScript for its declared framework. Let the consumer install the matching framework runtime through the package's peer dependencies. The generated Solid Site, React and Next.js hosts register published package components automatically. Use the same activation file and MDX in each host.

The browser entry loads according to the component's activation policy. With `activation: "interaction"`, readers see the portable projection and can open the interactive component on demand. Context access stays scoped to the host's grants. Components used exclusively in protected documents stay out of the public React and Next.js client registry and retain their portable projection in those hosts.

In Next.js, `buildPublication()` generates the client registry when it prepares the build.

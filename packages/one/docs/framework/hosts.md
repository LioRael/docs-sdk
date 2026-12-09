# Choose a Web host

Keep your semantic content, templates, source declarations and dimension policy in one Docs SDK project. [TypeScript content](https://docs-sdk.dev/site/authoring/#build-a-semantic-page-in-typescript) works across hosts. Write native TSX with your host's framework. Choose a host for routing, rendering and interactivity.

For existing Astro projects, see [Astro integration](https://docs-sdk.dev/framework/hosts/astro/) for public static and server delivery.

## Quick start

One support is experimental: its APIs and starter may change in any release, and it is not yet recommended for production sites. The One adapter is available from the source workspace. Install the [One CLI](https://onestack.dev), then pack one Docs SDK checkout and use its starter and tarballs together.

```sh
curl -fsSL https://onestack.dev/install.sh | sh
bun install --frozen-lockfile
bundle=$(mktemp -d)
bun run release:pack "$bundle"
node packages/create/dist/cli.js handbook --framework one
cd handbook
npm install "$bundle"/create-docs-sdk-*.tgz "$bundle"/docs-sdk-dev-cli-*.tgz \
  "$bundle"/docs-sdk-dev-core-*.tgz "$bundle"/docs-sdk-dev-reader-*.tgz \
  "$bundle"/docs-sdk-dev-web-*.tgz "$bundle"/docs-sdk-dev-node-*.tgz \
  "$bundle"/docs-sdk-dev-react-*.tgz "$bundle"/docs-sdk-dev-one-*.tgz
npm run check
npm run build
npm start
```

One bundles React and its own toolchain, so the project installs neither `react`, `react-dom`, Vite nor Next.js. The starter's `.npmrc` and `bunfig.toml` keep the package manager from adding React for peer dependencies. If a second React copy is installed, `npm run dev` stops with `DOCS_ONE_REACT` and names the packages to remove.

`npm run build` calls `buildOne` from `@docs-sdk-dev/one/build`. It compiles the publication, generates a route for each public native page under `routes/(docs-sdk-native)`, runs `one build` and checks the heading anchors in the rendered HTML. `npm run dev` calls `devOne`. It rebuilds the publication when a content file changes and starts `one dev`. Route loaders call `watchFile` on the publication, so open pages update in place and keep their client state.

Docs pages render through the same `PreparedDocsPage` as the React host. In a route, return `docs.loadPage(slug)` from the loader and pass `useLoader(loader)` to the starter's `DocsRoute`. `createDocs` in `@docs-sdk-dev/one/server` takes the same publication loaders as the Next adapter and returns serializable page data with its head entries. Document links use One `Link`, so sidebar and adjacent links navigate without a full reload. The catch-all route is `+ssg` and calls `docs.generateStaticParams({ excludeNative: true })`. Rename it to `+ssr` to render each request instead.

Search, Markdown, Agent context, resource assets, `robots.txt` and `sitemap.xml` are One API routes in the starter. `one.config.ts` passes the published redirects to One with `oneRedirects()`. A root `_middleware.ts` returns Markdown to requests that prefer `text/markdown`.

Run `npm run check` for `docs check` and `one check --target web`, and `npm run verify` to audit the production build with `one verify`. One's own documentation is written to `.one/docs/`. Run `one mcp` to serve it to an agent. Docs SDK adds no MCP tools to a One project.

### One limits

* The starter renders documentation on the web only and sets `native: false`. One's iOS and Android targets do not render Docs SDK pages.
* One runs middleware only on `one serve` and the serverless targets, not during a static render. Markdown negotiation needs a running server. The `/api/markdown/` route works in every mode.
* `oneRedirects()` reads the publication when One loads its config. Restart `npm run dev` after changing redirects.
* The search, Markdown and Agent routes read the publication from the file system at request time. `one serve` on Node and Bun is verified. The `cloudflare` and `vercel` deploy targets are not verified yet.
* In development, One loads React from the project if one is installed, and its build uses the bundled copy. Keep React out of `package.json`.
* Each page's loader data carries the whole navigation, and One writes it into the page's HTML. With 1,000 pages that is about 400 KB per page, and request-time rendering slows accordingly. The Solid Site's `sidebar: "window"` setting does not apply to One yet. Prefer the Solid Site for sites with thousands of pages.

Set `DOCS_SDK_PROJECTION_CACHE=on` to persist compatible Markdown projections. Set `DOCS_SDK_INDEX_CACHE=on` to persist semantic entities and search text. Hosts use the project’s `.docs-sdk/cache` directory across builds and development server restarts. Projection reuse depends on the host’s rendering inputs.

Set `DOCS_SDK_ASSEMBLY_CACHE=on` to share compiled pages between compatible Site and native Web builds. Standalone pages follow their inputs and rendering plan. Local declarative Includes and JSON templates follow the complete captured snapshot. Protected projects and executable composition use the host compiler.

Use packages from the same Docs SDK release or source checkout. If a host generates a compiled publication for server rendering, keep that file outside public assets. The public loader supplies static generation, search and Markdown.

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

## Share a theme across hosts

Use the same theme tokens and styles across hosts. Both adapters export `defineTokens`, `resolveTheme` and `themeTokenStyles`. A native theme can inherit tokens and override one scheme for one token. Site applies these tokens when it builds its stylesheet. In React or Next.js, render `themeTokenStyles(resolveTheme({}, theme.tokens))` in the host stylesheet or document head. Call `defineTheme()` from the native adapter when you need to override a region, layout, or content renderer. The layout receives named regions such as `header`, `navigation`, `article`, `outline` and `footer`. A custom layout can compose these with the host's own navigation and controls. Shared Web models resolve navigation, search results and context-dependent choices, while each adapter renders native components. Next.js uses the React adapter.

For a custom search surface, use `Search.Root`, `Search.Input`, `Search.Item` and `Search.Footer` with the shared search store or your own async backend. Use a named navigation view for the sidebar or header and leave its link URLs available in the server markup.

Import search parts from `@docs-sdk-dev/react/search` and native code parts from `@docs-sdk-dev/react/content/client`.

Use the published page and Context contract as the input for edition links, bound tabs and previews. Let the host router handle document links, keeping their `href` available in server-rendered HTML. Test the host's keyboard flow and narrow layout with the same document before adding custom controls. The host sets response headers and cache policy. Mount the composed `SearchDialog` from the Solid or React `/search-dialog` entry and supply the current publication’s search. The matching `/access` entry exposes `DocsAccess` for displaying a host-selected sign-in, denied, locked or account state. Authorize requests on the server before creating the Runtime.

A [published `products` view](https://docs-sdk.dev/site/navigation/#group-a-site-by-product) drives the default page shell. It scopes the sidebar, adjacent page links and initial search to the active product or section. The starters forward the optional `product` value from the search dialog. A custom search endpoint can pass that value to `publication.search(query, { product })` using the request’s authorized publication.

## Reuse a host session

Use the same [access definition](https://docs-sdk.dev/site/access/) that a Docs Site uses. Compile the public and server-only inputs before building the application.

```sh
docs prepare-web --private-output .docs-sdk/private-publication.json
```

Pass the server-only file to `openAccessPublication(file, access)` in `@docs-sdk-dev/one/server`, then pass the resulting loader as `accessPublication` to `createDocs`. Render protected pages from a `+ssr` route whose loader returns `docs.loadPageForRequest(params.slug, request)`. The page and its head entries come from the request's filtered view, and restricted pages carry `noindex`. Keep the server file outside `public/`. A static build cannot host the protected routes.

In a Node-hosted documentation app, call `openWebPublicationView(file, access, request, buildRevision)` from `@docs-sdk-dev/node/publication`. Pass the result to `createCompiledPublication` and use that publication with `createDocsRuntime`. The Solid publication entry and React server entry expose the same adapter. Keep the access module, the raw server file and the request runtime behind a server boundary. A standalone Reader consumes the authorized publication data with its usual API.

## Activate a component from an installed extension

An extension can give a component a portable Markdown projection and a separate browser entry with `source.packageModule()`. Publish the client entry as JavaScript for its declared framework. Let the consumer install the matching framework runtime through the package's peer dependencies. The generated Solid Site, React and Next.js hosts register published package components automatically. Use the same activation file and MDX in each host.

The browser entry loads according to the component's activation policy. With `activation: "interaction"`, readers see the portable projection and can open the interactive component on demand. Context access stays scoped to the host's grants. Components used exclusively in protected documents stay out of the public React and Next.js client registry and retain their portable projection in those hosts.

In One, `buildPublication()` generates the client registry at `.docs-sdk/package-islands.mjs` when it prepares the build.

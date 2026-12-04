# Docs SDK for React

Read the [installed guides](docs/index.md) for this release. The package declarations give the exact API signatures.

Use `@docs-sdk-dev/react/server` for React Server Components and `@docs-sdk-dev/react/client` for interactive bindings. Import the embedded layout CSS from `@docs-sdk-dev/web/ui-sdk-layout.css`.

In a Node host, pass the incoming request to `openWebPublicationView` from `@docs-sdk-dev/node/publication` using the same `defineAccess` installed in the content project. Adapt the result with `createCompiledPublication` and pass it to `createDocsRuntime({ reader: publication })`. Use that request view for navigation, outlines, search, facts, and the document sent to `DocsPage`. Set `page.private: true` for a protected page to revalidate upon restoration from browser history, and send the response with `Cache-Control: private, no-store` and `Vary: Authorization, Cookie`.

Pass safe account and status data through the `DocsPage` access prop or render `DocsAccess` separately. Use `defineTheme` to replace the sign-in, account, denial, locked, or upgrade presentation.

A native View receives `NativePageProps` with its public `document` metadata and compiled semantic `children`. Place the children where the canonical body should appear. Use `Content` for other semantic fragments inside the View. Pass `projections={registry.projections}`, `facts` and `context` to resolve fragments that need them. Start with `docs init guide --framework react` for a complete host with route-scoped publishing and activation.

Render `<DocsMetadata metadata={resolved} />` from `@docs-sdk-dev/react/server` in the server-rendered document head. Use the resolved metadata for the current public document from the Web publication. The scaffold serves discovery files and social images from that publication and mounts them at the configured documentation URL. For request-time images using the default renderer, install `@takumi-rs/core` with its platform binding in the Node.js server project. Build-time images and their metadata are deployable as publication artifacts.

## Search

Use `@docs-sdk-dev/react/search` for an inline surface, a dialog, or your own composition. `SearchDialog` accepts an `endpoint` or a client-side `search(text, signal)` function, plus an optional router callback. `SectionSearch` accepts the same backend and requires `navigate(route)`. Both accept `renderInput`, `renderResult`, `renderFooter`, and `groupLabel` in client components.

For a custom surface, call `useSearchBehavior({ search, select, filters, historyLimit })` and pass its result as `<Search.Root behavior={behavior}>`. The backend receives `(text, { signal, filters })`. Render ranked hits with `Search.Results` and `Search.Item` and call `behavior.select(hit)` on selection. Use `setFilters` and `retry` for filter controls and retries. `Search.Loading`, `Search.Empty`, and `Search.Error` handle request state. `Search.History` provides recent queries and their actions to its render prop. History is local to the surface and opt-in. Inside `DocsProvider`, `useRuntimeSearchBehavior` uses the runtime's search backend, including a host's authorized Reader adapter.

## Navigation and outline

`DocsPage` renders a published `sidebar` view when available. Use `Navigation.Tree`, `Breadcrumb`, and `Pagination` from `@docs-sdk-dev/react/navigation` to compose a server-rendered view. Pass `view` and `documentKey`, or pass the presented `navigation`, a view `name`, and `documentKey`. Pass `placement` when the host retains which occurrence of a document the reader selected. `Navigation.Tree` accepts `windowSize` and a host `link` component. Its disclosures and links work without JavaScript.

For a keyboard-operated tree, use `InteractiveNavigationTree` from `@docs-sdk-dev/react/navigation-tree` with the same view inputs. Supply `navigate(route, placement)` to integrate your router. Standard links remain available for modified clicks. Control expansion or compose virtualized rows with `useNavigationTreeModel`, `NavigationTreeParts` and `visibleTreeRows`.

`DocsPage` displays per-dimension edition links using the published options and their fallback labels. Compose your own server-rendered links with `DimensionSwitcher` from `/navigation`. In a client component import `Dimension` from `@docs-sdk-dev/react/dimension-picker`. `Dimension.Picker` accepts an edition switcher and `navigate(route)`. `Dimension.DocumentPicker` uses a shared `useDimensionBehavior(manifest)` to resolve editions and read scoped preferences. `Dimension.BoundPicker` updates a finite string key through a writable Context grant and can render a server fallback until the grant is available.

The default page includes a small-screen outline disclosure. For custom reading surfaces, render `TableOfContents` with the published `outline` and place the client `ScrollSpy` inside the same `data-docs-page` container. Pass a `scrollRoot` ref when the article scrolls in its own pane.

### Island resources and server previews

Use `createIslandLoader(adapter, load, { resources })` and `useIslands` for a host-owned island registry. A resource plan identifies the deployed revision and the ordered, static module and CSS closure. Pass only resources authorized for the current page. The shared Web scheduler can fetch the files early while the existing activation policy still controls mounting. `IslandResourceHints` passes a bounded public plan through React DOM resource hints during SSR. `DocsPage` supplies these hints for explicit eager Build Profile previews with a fixed published Context.

For a real preview, pass `islandPreviews` to `DocsPage` with the adapter ID, the matching loader revision and a trusted server render callback. The callback emits passive HTML for that placement's literal props. The shared runtime checks the preview markup, adapter identity and revision before calling `hydrate`. Use the normal mount path in adapters for browsers that receive the portable fallback or different markup.

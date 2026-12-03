# Docs SDK for React

Use `@docs-sdk-dev/react/server` for React Server Components and `@docs-sdk-dev/react/client` for interactive bindings. Import the embedded layout CSS from `@docs-sdk-dev/web/ui-sdk-layout.css`.

In a Node host, pass the incoming request to `openWebPublicationView` from `@docs-sdk-dev/node/publication` using the same `defineAccess` installed in the content project. Adapt the result with `createCompiledPublication` and pass it to `createDocsRuntime({ reader: publication })`. Use that request view for navigation, outlines, search, facts, and the document sent to `DocsPage`. Set `page.private: true` for a protected page to revalidate upon restoration from browser history, and send the response with `Cache-Control: private, no-store` and `Vary: Authorization, Cookie`.

Pass safe account and status data through the `DocsPage` access prop or render `DocsAccess` separately. Use `defineTheme` to replace the sign-in, account, denial, locked, or upgrade presentation.

A native View receives `NativePageProps` with its public `document` metadata and compiled semantic `children`. Place the children where the canonical body should appear. Use `Content` for other semantic fragments inside the View. Pass `projections={registry.projections}`, `facts` and `context` to resolve fragments that need them. Start with `docs init guide --framework react` for a complete host with route-scoped publishing and activation.

Render `<DocsMetadata metadata={resolved} />` from `@docs-sdk-dev/react/server` in the server-rendered document head. Use the resolved metadata for the current public document from the Web publication. The scaffold serves discovery files and social images from that publication and mounts them at the configured documentation URL. For request-time images using the default renderer, install `@takumi-rs/core` with its platform binding in the Node.js server project. Build-time images and their metadata are deployable as publication artifacts.

## Search

Render `SearchDialog` from `@docs-sdk-dev/react/client` with your search endpoint for a keyboard-accessible dialog. For an inline surface, pass a `search(text, signal)` backend and `navigate(route)` to `SectionSearch`. Both accept `renderInput`, `renderResult`, `renderFooter`, and `groupLabel` from a client component. Set a label and message props when localizing the surface. Compose the headless `Search` parts to supply your own trigger, dialog, or filters.

## Navigation and outline

`DocsPage` renders a published `sidebar` view when one is available. To compose your own server-rendered tree, pass `view` and `documentKey` to `NavigationTree` from `@docs-sdk-dev/react/server`. Pass `placement` when the host retains which occurrence of a document the reader selected. For an interactive tree, use `InteractiveNavigationTree` from `@docs-sdk-dev/react/client` with the same inputs. Supply a `navigate(route, placement)` callback to integrate your router. Standard links remain available for modified clicks.

`DocsPage` displays per-dimension edition links using the published options and their fallback labels. Use `DimensionPicker` from the client entry for a UI SDK Select backed by one of `page.navigation.switchers`. Pass the switcher as `dimension`, a descriptive `label`, and your own `navigate(route)`. To change a reading preference, use `DimensionSelect` with your own observable choices and `select(value)` callback.

The default page includes a small-screen outline disclosure. For custom reading surfaces, render `TableOfContents` with the published `outline` and place the client `ScrollSpy` inside the same `data-docs-page` container. Pass a `scrollRoot` ref when the article scrolls in its own pane.

### Island resources and server previews

Use `createIslandLoader(adapter, load, { resources })` and `useIslands` for a host-owned island registry. A resource plan identifies the deployed revision and the ordered, static module and CSS closure. Pass only resources authorized for the current page. The shared Web scheduler can fetch the files early while the existing activation policy still controls mounting. `IslandResourceHints` passes a bounded public plan through React DOM resource hints during SSR. `DocsPage` supplies these hints for explicit eager Build Profile previews with a fixed published Context.

For a real preview, pass `islandPreviews` to `DocsPage` with the adapter ID, the matching loader revision and a trusted server render callback. The callback emits passive HTML for that placement's literal props. The shared runtime checks the preview markup, adapter identity and revision before calling `hydrate`. Use the normal mount path in adapters for browsers that receive the portable fallback or different markup.

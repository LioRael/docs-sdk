# Docs Framework for Solid

Create a runtime from a published manifest and your artifact loader with `createDocsRuntime(manifest, readText)`. Provide it to your layout with `<DocsProvider value={runtime}>`. Within that layout, `useDocument(() => identity)` reactively resolves an edition, its outline, navigation and section reader. The application owns routing, authorization, markup and styling. Keep a runtime per publication and authorization scope.

The repository's `examples/embedded-solid/src/help.tsx` renders a product-owned help panel from the host's current document identity. Supply the same manifest and identity to server rendering and client rendering. The artifact loader may use the host's authenticated fetch.

Call `await runtime.search(text, { context: { locale: "en" }, limit: 5 })` for ranked section links. The first nonempty query loads the manifest's index through the same artifact loader. The runtime reuses it for later queries.

For a semantic document assembled from fragments, import `useComposedView` from `@docs-sdk-dev/framework-solid/composition`. Pass accessors for the placement and semantic reader, followed by any custom block projections. The returned accessor carries materialized content, losses and the exact dependency revisions. The host chooses how to project it. The account-help routes in `examples/embedded-solid` show this with two locales.

For a keyboard-accessible section picker, import `SectionSearch` from `@docs-sdk-dev/framework-solid/search-ui` in a Solid 2 web app with `@ui-sdk/solid` installed. Pass the host's `search(text)` and `navigate(route)` functions, an accessible `label`, an `empty(query)` message and a `failure` message. The default Site uses the same Command with its sharded search backend. The headless entry and composition entry do not import the presentation peers.

## Use a shared Solid layout

Import `DocsLayout` from `@docs-sdk-dev/framework-solid/theme` when the host wants to use the same theme as a documentation site. Give it the exact document and navigation returned by `useDocument`, the host locale and title, and an article renderer. Supply additional region functions for the controls the application owns. Routing and authorization stay in the host.

```tsx
import { DocsLayout } from "@docs-sdk-dev/framework-solid/theme"
import manual from "@acme/manual/layout"

function Panel(props) {
  return <DocsLayout theme={manual} document={props.page.document}
    navigation={props.page.navigation} locale={props.locale} siteTitle="Product help"
    regions={{ article: () => props.children, search: () => props.search }} />
}
```

By default the host uses `EmbeddedLayout`, then `Layout`, then its own article. Pass `surface="page"` to prefer the full-page layout. A host can opt into layout without adopting Site routing, global styles or browser state. If the layout expects the SDK token variables, generate a stylesheet with `themeTokenStyles(resolveTheme(config), ".product-help")` from `@docs-sdk-dev/core/theme/css` and `@docs-sdk-dev/core/theme`. Apply `data-docs-theme="light"` or `"dark"` to that element for a local appearance. A host using a theme's browser module calls its `mountTheme(panel, signal)` after mounting and aborts the signal when the panel unmounts.

### Use the built-in UI SDK layout

Docs Site selects this shell automatically for its default preset. Embedded apps can select the same shell explicitly and load its optional, container-responsive grid. Wrap the panel in `class="docs-ui-panel"`. Supply a top-level `nav` for navigation, an `article` or `main` for the document, and an `aside` for the outline. Missing regions collapse. The host controls its fonts, content and interactive components.

```tsx
import { DocsLayout, uiSdkTheme } from "@docs-sdk-dev/framework-solid/theme"
import "@docs-sdk-dev/framework-solid/ui-sdk-layout.css"

const Help = props => <section class="docs-ui-panel">
  <DocsLayout {...props} theme={uiSdkTheme} />
</section>
```

New Solid applications use `@docs-sdk-dev/solid`. These compatibility entries forward the runtime, composition, theme, search control and stylesheet to that package.

A host with its own search index can pass `search(query, options)` to `createDocsRuntime({reader, search})`. Return ranked SDK search results and forward `options?.signal` to the host request. A search UI can pass its current signal with `runtime.search(query, {context, limit, signal})`. Cancelling one lookup leaves the default shared index available to other readers.

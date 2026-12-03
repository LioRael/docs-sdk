# Docs SDK for Solid

`@docs-sdk-dev/solid` embeds published documentation in a Solid 2 application. Complete documentation sites install `@docs-sdk-dev/site` and `@docs-sdk-dev/cli`, which uses the same SDK for themes and rendering.

Import `componentReference` from `@docs-sdk-dev/solid/component-reference` to build pages from exported Solid components (functions or consts) with local props types. Extraction comes from `@docs-sdk-dev/typescript`; the preset adds the Solid example entity, installation text and page template. The props table gains a Default column when any prop has a `@default` tag, and marks `@deprecated` props. The text the preset writes inside sections (the installation, preview and source sentences, table headers, Yes/No) follows the entry's `locale`: English and French are built in, a regional locale uses its language, others use English, and `componentReference({ text: { fr: { required: "Obligatoire" } } })` replaces single strings. Section titles are named per entry with section overrides, like any template's. The sidebar and edition switcher come from Core `buildNavigation`. Set an entry's `example` to any project-relative module that exports a default component. The build bundles exactly the declared examples, each as its own chunk, and previews load only when opened. Add `site/style.css` for local overrides. To retain the previous full-replacement behavior, set `site.theme.cssMode` to `"replace"`.

On wider screens, a long default sidebar scrolls independently of the article and stays in view as you read. On phones, opening Menu shows a scrollable list up to half the viewport height. Both layouts support keyboard navigation with JavaScript disabled.

## Solid application SDK

Install `@docs-sdk-dev/solid` for the document runtime, `/composition`, `/theme`, and `/search-ui`. Use `solid-js` at the matching version. The visual entries use `@solidjs/web`, and the optional search control uses `@ui-sdk/solid`. The runtime does not load the site builder.

Site projects install `@docs-sdk-dev/site`, which supplies the build adapter and the component reference provider. Existing low-level `buildSite` and `searchFiles` imports from the Solid root are supported when Site is installed. New integrations should use the Site CLI for project builds. The same low-level functions are available explicitly at `@docs-sdk-dev/solid/legacy-site`. Projects using only the component reference preset can install `@docs-sdk-dev/typescript` alongside Solid.

To migrate from `@docs-sdk-dev/framework-solid`, replace the package name in dependencies and imports with `@docs-sdk-dev/solid`. Keep the same subpath for themes, composition, navigation, search and CSS.


## Server content renderers

Define content overrides in a trusted `site/theme.tsx` or an installed server theme module. A plain Site compiles directly to static HTML. A project with a server theme also records ranges from the same sanitized tree during compilation. No plan is sent to the browser, Markdown, search, or Reader. The server passes unchanged ranges directly through and renders matches with Solid. Earlier artifacts that only contain HTML remain static.

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  renderers: {
    link: { variants: { external: p => <a href={p.node.href} rel="external">{p.children}</a> } },
    codeBlock: { variants: { bash: p => <figure class="terminal">{p.renderDefault()}</figure> } },
  },
  profiles: { print: { renderers: { link: p => <>{p.children} ({p.node.href})</> } } },
})
```

Set `rendererProfile` in page metadata to select a profile. Generated template pages default to `reference`, other pages to `page`. Profiles override inherited variants, then defaults, for that surface. An object entry merges with its parent by variant. A function replaces the entire entry. Set a key or variant to `null` to restore static rendering. `renderDefault()` renders the current element with all its nested overrides. A heading override that supplies its own element must keep `id={p.node.anchor}`; Site validates emitted anchors before publishing. For an independent server, call `renderArtifact(artifact, context, renderers)` from `@docs-sdk-dev/solid/render` on artifacts compiled with `createCompiler(..., { renderPlan: true })` (fourth argument).

The plan distinguishes headings by depth, links by destination class, code blocks by language, Markdown block/inline elements, table parts, native media, built-in semantic MDX groups and registered MDX components (`component:Name`). Component nodes expose their literal props. Generated references and TypeScript templates use the same element renderers as Markdown. Their document template and provenance are in the renderer context. Island fallback wrappers and the original browser lifecycle are preserved by `renderDefault()`. Portable projections and content identity are independent of Web rendering.

Run `node scripts/bench-hybrid.mjs 30` from the built workspace for cold, repeat and one-page edit builds of the same 30-page corpus, with static content, heading overrides, broad overrides and an island. The script also reports HTML and gzip JavaScript bytes. Each timing is one local build.

A Solid host can use `createNavigationBehavior(view, page.key, placement?)` and `Navigation.Tree` from `@docs-sdk-dev/solid/navigation` to render published groups as native disclosures with real links. For an interactive application, `InteractiveNavigationTree` from `/navigation-tree` uses UI SDK tree navigation and accepts a host router. `Outline.Label` and `createScrollSpyBehavior` from `/outline` share canonical anchors. Pass a surface, optional scroll container, link and target lookups, and an abort signal. Use `observeChanges` for dynamically inserted content.

Pass an already opened publication to a Solid host with `createDocsRuntime({ reader })`. Both `openDocs({ revision, host })` and `openPinnedReader(revision, host)` supply this adapter. Navigation uses its manifest, document reads use its Reader, and search and semantic queries load verified artifacts on demand. A host can supply its own search function. Supplying a scoped registry keeps inferred content and entity builders available at `runtime.registry`, including `runtime.registry.read(runtime.facts, reference)`. The positional manifest and text-loader entry remains available.

In a Node host with declared access policies, call `openWebPublicationView` from `@docs-sdk-dev/node/publication` with the incoming request and the revision-bound server publication. Pass its result to `createCompiledPublication` from `@docs-sdk-dev/solid/publication` before giving that Reader to `createDocsRuntime`. Every lookup then sees the same eligible documents. Return private responses with `Cache-Control: private, no-store` and `Vary: Authorization, Cookie`.

Use `createDimensionBehavior(manifest)` from `@docs-sdk-dev/solid/context` to read a page's offered editions and their exact routes. `DimensionSwitcher.Option` renders a link or an unavailable label. `DimensionPicker` from `/dimension-picker` renders the same choices as a keyboard-operable UI SDK Select and passes the selected route to the host.

Use `createSearchBehavior({ search, select, filters, historyLimit })` from `@docs-sdk-dev/solid/search` in a custom inline search, sidebar or dialog. The backend receives `(text, { signal, filters })` and returns ranked hits. `query`, `setFilters` and `retry` supersede pending requests. Observe `status()` and `results()`, and invoke `select(hit)` for the current result. Pass the behavior to `Search.Root` to wire the query and request state to `Search.Input`, `Search.Loading`, `Search.Empty`, and `Search.Error`. `Search.History` exposes opt-in recent queries and their actions. Use `createRuntimeSearchBehavior` inside `DocsProvider` to search an existing runtime. `/search` also exports the ready-made `SectionSearch` used by Docs Site. Customize it with `renderInput`, `renderResult`, `renderFooter`, and `groupLabel`. The input and footer slots read the current query through a Solid accessor.

## Headless content

Import `Heading`, `CodeBlock`, `Table`, `TypeTable`, `Callout`, `Steps`, `Cards`, `FileList`, `Media`, `Reference`, `CodeGroup`, `ContentTabs`, `Accordion`, `PackageInstall`, `Playground` and `ApiReference` from `@docs-sdk-dev/solid/content`. Each family exposes semantic parts. Supply children, labels and classes in your host. FileList uses nested lists and native disclosures. The browser-only `/content/interactive` entry adds keyboard tree, reference popover and media dialog parts. Interactive content requires the SDK's optional UI SDK peer.

```tsx
const behavior = createCodeBlockBehavior(() => ({ value: "bun install", language: "sh" }))
return <CodeBlock.Root behavior={behavior}>
  <CodeBlock.CopyTrigger>Copy command</CodeBlock.CopyTrigger>
  <CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport>
</CodeBlock.Root>
```

The clipboard writer, package choices, playground inputs, API request transport and Agent permissions accept host callbacks. Use `/content/code-block`, `/content/choices`, `/content/playground` and `/content/api-request` for individual behaviors. The `/agent` entry exports `createDocsAgent` and `createDocumentNavigationActions`. Supply the current allowed links and a navigation function. Site exposes this bridge on localhost with `?agent=1`. Project island actions require a person by default.

For custom hosts, `mountContentIslands(root, registry, { signal })` from `/islands` discovers registered wrappers under the supplied surface. Each loader resolves to a mount function that returns its disposer. Abort when replacing the view. Site retains the readable fallback while loading and restores it on disposal.

Add `--browser` to check Chromium paint, no-JavaScript reading, soft navigation, island disposal and retained heap across eight transitions. The [benchmark record](../../docs/hybrid-rendering-benchmark.md) includes a static baseline.

A manifest-only host can call `reader.navigation(identity)` to obtain the default sidebar, including localized directory labels for a zero-config publication. Named views are available to layout and region overrides through `props.navigation.views`. The `/navigation` entry exports `Breadcrumb`, `Pagination` and `navigationWindow` alongside the disclosure tree. Pass the same placement state to each component to preserve the selected path when a document occurs twice.

## Document and reading surfaces

Within `DocsProvider`, `Document.Root` resolves a string such as `"guide/install"` or a full identity against the runtime Reader. Its fallback receives unresolved states. The parts live at `@docs-sdk-dev/solid/document`.

```tsx
<Document.Root identity={identity} fallback={result => <p>{result.status}</p>}>
  <Document.Title />
  <Document.Description />
  <Document.Content loading={<p>Loading…</p>} render={markdown => <HostMarkdown text={markdown} />} />
  <Document.Source href={source => host.sourceUrl(source)} />
  <Document.EditLink href={(source, page) => host.editUrl(source, page)}>Edit</Document.EditLink>
</Document.Root>
```

`Document.Content` reads the published Markdown lazily. It defaults to escaped preformatted text. `Document.Section` reads one section or passes its descriptor to host children. `Document.Metadata` renders frontmatter pairs, with optional value formatting. `Document.Source` shows provenance paths and inclusive line ranges. Links come from the host. `Document.LastUpdated` uses `meta.updatedAt` or the host's `when(page)` callback. `Document.EditLink` checks the presenter's editable entry source and renders only when the host returns an edit URL.

The `/reading` entry supplies `Reading.Progress` (percentage or indeterminate), `observeReadingProgress` for an optional scroll surface, and `Reading.Preference` with a `Reading.Mode` shortcut for the `mode` preference. Supply labels, supported values, a current-value accessor and an optional change callback. Hosts control persistence. The `/feedback` entry exposes `Feedback.Root`, `Feedback.Trigger` and `Feedback.Status` over a host-owned `createFeedbackBehavior({ allowed, submit })`. The same behavior serves UI and host actions, rechecking permissions on every submission.

Breadcrumbs and pagination are available under `/navigation`. `Reference.Link` lives at `/content` and the interactive reference preview at `/content/interactive`.

The `apiReference` and `componentReference` renderers target fragments in the corresponding generated template. Their variant is the section ID. The wrapper receives `node.derivedFrom` and can call `renderDefault()` to retain element overrides below it. A custom embedded host can pass its composed view ID through `context.view`. Built-in Callout variants use their declared type (default `note`).

`Breadcrumb` and `Pagination` from `/navigation` remain complete components. Compose `Breadcrumb.Root/List/Item/Link/Label` or `Pagination.Root/Previous/Next` to supply your own arrangement with real links. `createAnchorNavigationBehavior` from `/outline` accepts a host surface, an optional scroll container and an anchor resolver. `open(anchor, { smooth: true, focus: true })` restricts movement to that surface and respects reduced motion. The optional `navigated` callback lets the host update history.

In localhost Agent mode, `docsAgent.playgrounds.list()` returns refs, control types, options and current values for open previews. Use `set(ref, name, value)` or `reset(ref)` and inspect the returned `ok`. Closing or disposing the preview invalidates access. An independent host can construct the same interface with `createPlaygroundActions(allow)` from `/agent`, register its playground behavior, and dispose its registration. The host checks permission on every action. Fixed props and executable modules remain private.

Code renderers receive raw code and the compiled title on the existing figure. A media renderer receives the full figure, its audio/video variant, resolved source, title and transcript link. Table cells retain alignment. Nested caption links remain ordinary link renderers.

A registered island renderer can supply server HTML for the visible preview with `renderIslandFallback(portable => <aside>{portable}</aside>)`. The callback receives the declared readable projection. The SDK retains the original child slot, validated props, activation policy and mount wrapper. On activation the registered client replaces the server preview. Portable outputs keep their original projection. Use `renderDefault()` when this optional hook is absent on a static or older artifact.

Use `createReferenceBehavior(runtime, { href, describeEntity, allowed })` from `/content/reference` alongside `Reference.Link` or the browser preview popup. It resolves `doc("help/start", { section: "setup" })` or `entity("component:counter")` against the requested context and returns Reader resolution states. An exact result provides its label, provenance, optional host href and a lazy `preview()`. Opening a document link needs no Markdown read. Previewing a section reads that section. An entity preview uses the scoped runtime's fact resolver. Hosts retain access and URL policy.

The [Hybrid RFC acceptance record](../../docs/hybrid-rendering-acceptance.md) maps the public contracts to their consumer tests and explains the server-theme planning boundary.

## Scoped dimension controls

The Site theme renders declared edition choices as static links. Preferences can opt into a picker with `presentation: { regions: ["document-header"] }`. Built-in placements include `header`, `sidebar` and `document-header`. A custom theme region can render its own named placement with `props.dimensionControls?.("my-inspector")`. Inline `<Tabs context="inputMethod">` and pickers for the same visible definition share selection.

Embedded hosts can use the same state without a theme. Create one behavior per publication and reuse it across controls. The published identity selects the applicable project, scope and document definitions.

```ts
import { createDimensionBehavior } from "@docs-sdk-dev/solid/context"

const dimensions = createDimensionBehavior(manifest)
const options = { edition: page.identity.dimensions }
const state = dimensions.inspect(page.identity, options)
const choices = dimensions.choices(page.identity, "inputMethod", options)
const stop = dimensions.subscribe(refreshControls)
dimensions.select(page, "inputMethod", "keyboard", navigate)
```

The UI SDK-backed `DimensionSelect` from `@docs-sdk-dev/solid/dimension-picker` accepts reactive `choices`, a `label` and a `select(value)` callback. Each choice supplies its value, availability and current selection. Use the inspection result to render requested values and fallback explanations alongside the control. Dispose the subscription with the host component.

On the Site, a concrete URL selects the displayed edition. Internal document links resolve against the requested values and the destination's definitions. The URL carries a still-requested fallback or preference as `ctx.<name>` (`pm` for package managers). A choice outside the destination's scope travels under `want.<qualified-id>` until a subsequent document inherits it. Traversing browser history reopens the recorded edition. With localhost Agent mode enabled, `docsAgent.dimensionContext()` returns the active inspection.

A host with its own search index can pass `search(query, options)` to `createDocsRuntime({reader, search})`. Return ranked SDK search results and forward `options?.signal` to the host request. A search UI can pass its current signal with `runtime.search(query, {context, limit, signal})`. Cancelling one lookup leaves the default shared index available to other readers.

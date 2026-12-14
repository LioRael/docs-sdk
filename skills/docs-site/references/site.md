# Maintain a Site

## Organize pages

Use `node_modules/@docs-sdk-dev/site/docs/index.md` to find the matching guide. For TypeScript pages, open `node_modules/@docs-sdk-dev/site/docs/site/authoring.md` directly. If missing, check the version in the installed Site package manifest. Releases such as npm 0.8.1 lack the manual. When online, consult the [authoring guide](https://docs-sdk.dev/content/site/authoring/index.md) and verify its signatures against the local declarations. Offline, rely on those declarations and neighboring examples.

For unpublished pages or records, use `draft: true`. Verify local visibility and absence from production routes, search and Markdown. Publish editions through dimensions. Keep package-manager preferences in reading Context. Put UI labels in `site/labels/<locale>.json`.

## Choose the source

Follow the [authoring guide](https://docs-sdk.dev/site/authoring/) and the consuming project's types. A semantic `.ts` page exports Content API data. A native `.tsx` page exports a host component. Hybrid pages also export a canonical `body`. Put helpers under an underscore-prefixed directory. Compare visible sections, anchors and Outline with the Markdown fallback.

For one reused passage use [Include](https://docs-sdk.dev/site/composition/#include-a-reusable-document), with inputs only where the callers vary. For repeated pages use a Template with stable section IDs. If each page is driven by records, add a Collection and View instead of repeating frontmatter or generating loose Markdown files. For generated facts, edit the source inputs, not output pages. For a stale `.data.json` overlay, compare the upstream field with the translation before updating `from` and `value`. Follow [edition review](editions.md) for derived content.

## Component previews

Open [component library generation](https://docs-sdk.dev/site/composition/#publish-a-component-library) or the [variant playground](https://docs-sdk.dev/framework/components/examples/variant-playground/). Register the existing example with `defineExample`; point preview and displayed snippet to the same captured source. Use framework Context to select the real implementation, not just change an import label. Use a local Dimension only for an independent comparison. Check one interaction per variant and confirm portable Markdown still explains the example.

## Presentation and search

For links under the article heading or beside the outline, use authored [presentation items](https://docs-sdk.dev/site/presentation/) rather than another navigation layer. Match the consumer's installed version first.

Start with theme tokens for visual changes. Compose the existing theme parts for layout changes. Check affected viewports, keyboard controls, both themes and the production route before and after activation. Keep preview code tied to the runnable example.

For a public search provider check the [Site search guide](https://docs-sdk.dev/site/search/). Test a natural question and its direct citation. Keep protected views on local search.

For Islands, declare reading choices in dimensions and opt into their UI with `site.theme.chrome.selectors` or ordered `chrome.regions`. Bind a named view at the desired `depth` and use `chrome.tree` for its active branch. For a Solid Site branch switcher, start brand with a view using presentation `"brand"`, then set the primary tabs and tree depths independently. React Site also requires explicit selectors for global preferences. Use a link when no reading state is needed. Check conditional and single-value cases, the drawer, and a second page with the same selection. Keep the slate default or set `site.theme.palette`, a six-digit `accent`, and optional `neutral`. Check both schemes before overriding derived tokens.

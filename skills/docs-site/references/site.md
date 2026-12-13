# Maintain a Site

## Organize pages

Use `node_modules/@docs-sdk-dev/site/docs/index.md` to find the matching guide. For TypeScript pages, open `node_modules/@docs-sdk-dev/site/docs/site/authoring.md` directly. If missing, check the version in the installed Site package manifest. Releases such as npm 0.8.1 lack the manual. When online, consult the [authoring guide](https://docs-sdk.dev/content/site/authoring/index.md) and verify its signatures against the local declarations. Offline, rely on those declarations and neighboring examples.

A semantic `.ts` page default-exports Content API data. A native `.tsx` page default-exports a component for the actual host. A hybrid page exports the canonical `body` and renders it through that host's Content renderer. Use the host's native TSX and put helper files in an underscore-prefixed directory. Match registered content types to the same project extension in every format.

For unpublished pages or records, use `draft: true`. Verify local visibility and absence from production routes, search and Markdown. Publish editions through dimensions. Keep package-manager preferences in reading Context. Put UI labels in `site/labels/<locale>.json`.

## Choose the source

Follow the [authoring guide](https://docs-sdk.dev/site/authoring/) and the consuming project's types. A semantic `.ts` page exports Content API data. A native `.tsx` page exports a host component. Hybrid pages also export a canonical `body`. Put helpers under an underscore-prefixed directory. Compare visible sections, anchors and Outline with the Markdown fallback.

For repeated structure use a Template. Edit generated facts in their source records. For a stale `.data.json` overlay, compare the upstream field with the translation before updating `from` and `value`. Follow [edition review](editions.md) for derived content.

## Presentation and search

Start with theme tokens for visual changes. Compose the existing theme parts for layout changes. Check affected viewports, keyboard controls, both themes and the production route before and after activation. Keep preview code tied to the runnable example.

For a public search provider check the [Site search guide](https://docs-sdk.dev/site/search/). Test a natural question and its direct citation. Keep protected views on local search.

For Islands, declare reading choices in dimensions and opt into their UI with `site.theme.chrome.selectors` or ordered `chrome.regions`. Bind a named view at the desired `depth` and use `chrome.tree` for its active branch. For a Solid Site branch switcher, start brand with a view using presentation `"brand"`, then set the primary tabs and tree depths independently. React Site also requires explicit selectors for global preferences. Use a link when no reading state is needed. Check conditional and single-value cases, the drawer, and a second page with the same selection. Keep the slate default or set `site.theme.palette`, a six-digit `accent`, and optional `neutral`. Check both schemes before overriding derived tokens.

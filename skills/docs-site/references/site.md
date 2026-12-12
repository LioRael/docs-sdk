# Maintain a Site

## Organize pages

Set folder order in existing metadata. For named navigation, default-export `defineNavigation` from `content/navigation/<id>.navigation.ts` and use `nav.directory`. Use `docs explain /page` to find the outline policy. Preserve public IDs and fragments. Check an old link after a move.

For unpublished pages or records, use `draft: true`. Verify local visibility and absence from production routes, search and Markdown. Publish editions through dimensions. Keep package-manager preferences in reading Context. Put UI labels in `site/labels/<locale>.json`.

## Choose the source

Follow the [authoring guide](https://docs-sdk.dev/site/authoring/) and the consuming project's types. A semantic `.ts` page exports Content API data. A native `.tsx` page exports a host component. Hybrid pages also export a canonical `body`. Put helpers under an underscore-prefixed directory. Compare visible sections, anchors and Outline with the Markdown fallback.

For repeated structure use a Template. Edit generated facts in their source records. For a stale `.data.json` overlay, compare the upstream field with the translation before updating `from` and `value`. Follow [edition review](editions.md) for derived content.

## Presentation and search

Start with theme tokens for visual changes. Compose the existing theme parts for layout changes. Check affected viewports, keyboard controls, both themes and the production route before and after activation. Keep preview code tied to the runnable example.

For a public search provider check the [Site search guide](https://docs-sdk.dev/site/search/). Test a natural question and its direct citation. Keep protected views on local search.

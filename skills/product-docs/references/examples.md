# Worked decisions

Use the same reasoning on the project's actual inputs. Match capabilities to the difference they make in published output.

## A small single-language utility

The executable exposes one invocation and one useful recovery case. Run the help and a clean invocation before writing. Publish one Markdown page for installation, a successful use and recovery. Let directory conventions supply navigation. A separate FAQ, a template and a dimension would all add maintenance without a reader choice. Build and follow the usage example with static HTML and the Markdown output available.

## A component library with multiple frameworks

Check the installed `@docs-sdk-dev/typescript/component-docs` declarations first. For a captured JSX library, start with `componentDocs()` in a discovered extension. Verify the public entry, selected props, stable IDs and one real sibling `.example.tsx` before adding more examples. Use `props: "local"` only when inherited package attributes are deliberately out of scope. Link a registered multi-framework example via `overrides` and use `componentCatalog` for a shared index. Rebuild after adding, editing and deleting a public export. Compare the rendered page, catalog, Markdown and prop entities. Check installation guidance against package exports and visibility.

Readers share component concepts and need different imports, props and interaction examples. For different declarations, declare an edition axis and use `componentDocs({ framework: { dimension: "renderer" } })` with matching sibling packages. Place `"renderer"` in `site.theme.chrome.selectors`. For Vue or Svelte, pair a typed public entry with a runnable sibling `.example.vue` or `.example.svelte`. Verify actual native events or slots against the declarations. When inference is ambiguous, set each implementation’s `packageJson`, such as `framework.react.packageJson` or `framework.vue.packageJson`. Map aliases to a shared ID and unrelated namesakes to distinct IDs. Verify a component missing in one edition stays absent from its catalog. Storybook indexes supply links. Connect a trusted registered example through `storybook.examples` without executing the story module. Use a template for recurring reference sections, extract public prop facts from the source and author use cases, accessibility and tradeoffs. Use the library's real components in route-scoped islands where a behavior must be tried. If prop extraction rejects a compound export or an open index signature, verify one public part first. Use a declaration-backed reference or an explicit selection of supported props when that preserves the public contract. Avoid a named framework tab whose content is a screenshot or whose code imports the other adapter. Switch editions and test valid props, keyboard interaction, static fallback and search in each supported host.

## An API or CLI SDK

The public OpenAPI contract or command table owns lookup facts. Generate the endpoints, options or commands from that source using the matching provider or an existing typed collection. Handwrite the path from credentials or install to a successful request, plus the failures a user must handle. Avoid duplicate static tables and raw generated schemas as the entry guide. Execute the guide and change one source fact in a scratch build. It should reach the reference while the narrative remains useful.

## An existing manual with a wrong option

Reproduce the claim using the installed release's help and relevant test. Search for the option in docs and generated inputs. Correct its owning source and inspect sibling editions. Preserve the stable route, surrounding text and layout. Use a scoped check and rebuild the affected publication. Confirm the corrected option in HTML and Markdown and preserve unrelated pages. If the latest manual shows a different feature, verify the target release and report the limitation instead of upgrading it to make the new example work.

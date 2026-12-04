# Docs SDK authoring DX audit

The audit follows the same document from project discovery through authoring, compilation, a local or Extension contribution, and the published Reader. The [implementation receipts](convention-first-dx-acceptance.md) cover the build, package and browser checks for the shipped workflows.

## Resource discovery

A minimal Site already works with `content/index.md`. The published [starter](../packages/create/template) adds a package manifest and example pages and requires no configuration module. [Project discovery](../packages/core/src/resource-discovery.ts) and the [Node loader](../packages/node/src/project-resources.ts) recognize templates, sources, providers, collections, views, contexts, connections, components, outlines, metadata, Extensions and named navigation. [Navigation integration tests](../tests/navigation-conventions.test.ts) exercise a configless view, custom roots, precedence and located errors. Keep explicit registration available for SDK consumers that do not build from this filesystem layout.

## Repeated declarations

The [official configuration](../apps/web/docs.config.ts) now derives the product choices from the published view and uses the shared theme language pack. The [component catalog](../apps/web/content/collections/framework-components.collection.ts) also used to keep eight group names in code, list the two site locales and parse MDX headings and descriptions with regular expressions. It now reads the same folder metadata and authored page fields as Core. A new group needs only its document. Add a folder title when the inferred label needs different wording. The catalog keeps its editorial title for Interactive examples.

## Top-level configuration

[DocsConfig](../packages/node/src/config.ts) still accepts programmatic pages, sources, dimensions and views. These are the integration points for embedding and non-file producers. The official site's explicit public URL, URL style, persistence identity, default choices and sidebar policy match existing delivery and reading behavior. The [separate reference starter](../starter/docs.config.ts) intentionally demonstrates a typed template and generated component reference. The package starter remains the shortest path for an ordinary Site.

## API overlap

[Context](../packages/core/src/context.ts) declares writable data and component grants. [Dimensions](../packages/reader/src/dimensions.ts) use declared finite values to resolve editions and reading preferences. [Persistence](../packages/reader/src/dimension-runtime.ts) applies the selected policy to those choices. A key can be shared where these roles meet. Keep existing Context and preference registration forms for consumers that use their distinct published contracts. New project-wide reading preferences can use a single dimension declaration.

## Composition

The [official product view](../apps/web/content/navigation/products.navigation.ts) automatically includes component folders and their subgroups. Primitives and Behaviors join curated cross-folder entries with discovered pages. Existing collections supply generated reference links. Explicit placements remain where a single folder order cannot express the published grouping. The [reference index](../apps/web/content/extensions/reference-index.extension.ts) already reads its API modules and MCP operations from their owning definitions.

## Default path

Plain Markdown, ordinary sidebar navigation and English theme labels work without site declarations. A locale axis and translated source pages opt into the multilingual experience. The [general migration guide](../apps/web/content/pages/reference/migration.md) and [authoring Skill](../skills/docs-sdk/SKILL.md) cover when a project needs deliberate navigation, overrides or Extensions. Server adapters, package distribution and access policy remain separate integration choices. The [DX budget](../scripts/eval-content-dx.ts) exercises single-file navigation and label edits through the actual build.

## Local resources and Extensions

Discovered and configured navigation definitions and activated Extension contributions are indexed by [the same project loader](../packages/node/src/load-config.ts). The [Extension descriptor](../packages/core/src/extensions.ts) retains contribution provenance and dependency order. [Independent pack tests](../scripts/test-pack.ts) install, activate and upgrade an external package. Installed packages still require activation because they can execute producer code. Local resources use a declared file suffix or an explicit import.

## Boundaries retained

The catalog's source adapter still provides a custom link for each component to combine title and description. It uses the official site's existing locale-prefix route policy for these links. Replacing this convention with a generic link-to-document contract would change the Source View interface and its resolution order. JSON folder metadata supplies the shared catalog labels in this change. Typed folder metadata continues to be supported by the main project navigation compiler.

The navigation-scoped package-manager binding still declares presentation and selection separately for existing consumers. Its value list lives in the same key. Renaming that binding or removing either published contract would affect reading URLs, example matching or hosts that consume legacy preferences. The existing package-manager behavior is covered by [its context tests](../tests/context.test.ts) and [example browser tests](../tests/registered-examples.spec.ts).

## Verification

The changed catalog was compiled as a native Web publication before and after the audit fix. Its two catalog pages had the same document identity, route, title and complete Markdown bytes in both builds. The English body was 5,303 bytes and the Simplified Chinese body was 5,165 bytes. A separate fixture added a new folder and a translated component without modifying the collection or view. Both appeared in the catalog. Adding a localized `_meta.json` then changed both headings through the same workflow.

The catalog fixture also included an access-controlled source. The public publication excluded its title and description, and the sealed server publication retained both.

---
dimensions: { locale: en }
description: "Set up internationalization (i18n) and versioning with a canonical route for each translation and release."
---

# Publish languages and versions

For localization, give each translation its own language directory and keep the same document ID across editions. These two files both publish the document `cli/install` with a different language context and canonical route.

```text
content/pages/cli/install.md
content/pages/cli/@language=fr/install.md
```

The first file uses the default language. If you name the second file `installer.md`, set `id: install` in its frontmatter to keep the identity. Nest an `@version=v2` directory when instructions also vary by release.

```ts
import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: defineDimensions({
    language: {
      role: "locale",
      values: ["en", "fr"],
      default: "en",
      derivation: { from: "en" },
    },
  }),
})
```

The derivation policy makes the French edition depend on the English edition. File placement and identity are sufficient. Add the policy under `scopes[scope].dimensions` when only one section uses it. Descendant documents inherit their effective dimension policy. An edition dimension without a derivation policy can publish independently authored variants.

`role: "locale"` controls language switching, theme labels, search, and canonical alternates even when the dimension is called `language`. The edition switcher links the combinations that exist. Site sets the document's HTML language. In React and Next.js, `DocsPage` sets `lang` on its content wrapper, and the application layout owns the language of the surrounding interface.

## Track framework, platform, and product editions

Use the same policy for instructions ported between runtimes or products. For example, define an edition dimension `framework` with `values: ["solid", "react", "vue"]` and `derivation: { from: "solid" }`. A React edition follows the Solid edition with the same language, version, and other context. If both language and framework have policies, French React follows English React and French Solid. Keeping each edge to one dimension lets you review the two sources separately.

Use a [reading preference](/framework/rendering/) for a smaller difference such as an installation command or code example within one page. Choose full editions when readers need separate instructions, routes, or review.

## Limit a document to reading conditions

Use `when` in frontmatter to make a document available under selected reading preferences. This page is available to React and Next readers.

```yaml
when:
  framework: react
  integration: next
```

Set `defaults.when` in a folder's `_meta.json` to share a condition. Descendant folders, pages, and generated entries can add their own conditions. All inherited conditions must match. Use `[any, …]` to match one or more expressions, `[all, …]` to require each expression, and `[not, …]` to negate one expression. A match value of `null` checks that a reading choice is absent.

The page keeps its identity and URL. A request-time host reports an unavailable page for an inapplicable reading context. Reader, navigation, and search use the reader's active choices. Use [access rules](/site/access/) to restrict who can read published material.

## Select a different source

Use the semantic document ID when a page depends on another guide. Add a context selection when the source differs on one or more axes.

```yaml
derivedFrom:
  - document: sdk/quickstart
    context:
      framework: solid
  - reference/platform-requirements
```

A single reference can be a string or an object. This list replaces the dimension policy's inferred sources for the edition. Set `derivedFrom: false` for an independently maintained variant. Keep document IDs stable when changing paths or routes so sources and review records continue to identify the same editions.

In TypeScript, `doc("sdk/quickstart")` from `@docs-sdk-dev/reader` is also a valid source. A partial context overrides those values from the target edition and leaves the other values available to the reference resolver.

## Review and confirm a derivation [#review-a-translation]

1. Run `docs derivations --context '{"language":"fr"}' --json` to inspect a set of editions. Filter by `--document`, `--scope`, `--dimension`, `--status`, or `--source`. Repeat `--document` to select several named documents for one review. A source filter includes downstream dependants. Use `docs impact` against the previous publication to inspect changed facts and sections.
2. Use the reported source and target locations to edit the derived content. Create missing pages, review untracked pages, and check every stale page against the source changes. If an edited edition is also a source for another edition, review it first. Use `docs explain` to locate the owning input for generated pages.
3. Run `docs check` and preview the affected routes. Pass the same document and context filters to `docs derivations plan` and add `--json` to save a machine-readable plan. Pass the first report’s `sourceReview` via `--source-review` to require that the inspected sources still match. Review the sources and targets named in the plan.
4. After review, pass the plan's opaque `review` value to `docs derivations confirm <review>`. If the plan reports no pending rows, there is no confirmation to apply. If an input changed, generate and review a fresh plan. Commit `docs.derivations.json` with the associated source edits.

Each reported edge is `missing` when either endpoint is absent (see the row’s `missing` field), `untracked` when the target has no acknowledgement for that source, `stale` when the current source revision differs from the acknowledged revision, or `current` when they match. Multiple-source targets are reviewed against every listed source. Independently maintained editions have no target row of their own.

The default `track: "revision"` follows the title, description, custom metadata, and portable content, including generated sections. Use `track: "authored"` when the relationship covers source prose only, including projects migrating old prose-based translation reviews. The acknowledgement file stores the reviewed revision, domain and fingerprint version for each exact source and target variant. A historical review whose source snapshot cannot be verified is reported as `unverifiable`. The SDK maintains it when you confirm a review. Build, dev, check, and report read the existing state.

A generated edition translated through a [field overlay](/framework/generation/#keep-edition-text-next-to-its-definition) is reviewed in that overlay, not through a confirmation. Each overlay field with `from` is checked against the generated source text, and a changed source string fails the build with `DOCS_OVERLAY_STALE`. The edition is `current` when every source text field it shows has such a field and `untracked` otherwise. Its row's `overlay` names the overlay file and lists the `pending` fields. Add each one with its `from` and `value`. A plan leaves these rows out, so `docs.derivations.json` records only authored editions. The TypeScript, CLI and OpenAPI references track their translated editions this way.

Use `docs derivations --require-current` for a strict CI gate. Apply `--context` to gate just the editions that must ship together. Use `derivation-current` in your [contract configuration](/sdk/contracts/) to control how checks report untracked or stale existing content. The [CLI reference](/reference/cli/) covers typed operations and SDK integration.

---
dimensions: { locale: en }
description: "Preview a Fumadocs migration, preserve old URLs, and apply the files you reviewed."
---

# Migrate an existing manual

Begin in a project with the source content available. Read its navigation metadata, public URL prefix, supported languages and custom MDX components. Keep the original project until the published routes have been verified.

```sh
docs migrate fumadocs content/docs --source-base /docs --scope handbook --preview
```

The preview lists pages, proposed files, redirects and located diagnostics. A page can depend on another page that cannot yet be written. Resolve the reported dependency or keep the original hosted page with a maintained Markdown projection. Review code and custom MDX elements individually.

## Apply a reviewed plan

Run the same migration with `--write --expected-plan <planRevision>`, supplying the revision returned by the preview. Include the same source, route and locale options. A stale review requires a new plan. Inspect the candidate files and register the generated redirects in the destination config.

Run `docs validate` and `docs check`, then build with `docs build` for Site or `npm run build` in the Next starter. The Next starter loads the published redirects into its router. Open an old route, follow a translated link and verify an anchor in its destination. Read one migrated page through `docs context` as well as in the browser to catch a missing portable projection.

Run `docs --help` to see which importers your CLI supports. For Mintlify, Docusaurus, Starlight, VitePress, Nextra, GitBook or Lenso Docs, inspect the matching source mode in the [command catalog](/reference/cli/commands/). Format-specific diagnostics and supported mappings differ. Start with a read-only preview and review what the planner can carry over for the actual project.

## Move legacy social image settings

Keep `site.title` and `site.url` as the project's identity and deployment address. Existing `site.image` still works. To move it into content, place the file at `content/og.png` or declare it through `defineMetadata` in `content/metadata.ts`. Use the latter when the image must keep its existing public URL. Review the [metadata guide](/site/metadata/) for automatic cards and the current public indexing policy before changing crawler-facing URLs.

The top-level `metadata` field now uses the Metadata API. Keep application data under `meta`, or in another application-owned frontmatter field.

## Preserve existing translation reviews

Before upgrading, retain a full local publication, including its artifact inventory and semantic index, built by the old compiler from the current content. Run this from the documentation project with the new CLI.

```sh
docs derivations migrate /path/to/legacy/site --json > derivations.candidate.json
```

The export keeps the originally acknowledged source revisions, including stale reviews, keyed by their source and target variants. Inspect the candidate and install it as `docs.derivations.json`. In a project that already tracks derivations, merge the records by variant and review any conflict before replacing the file.

Declare the former source-language policy with `derivation: { from: "en", track: "authored" }`, substituting the project's source language. If a legacy collection entry followed a different source context, give it an equivalent explicit `derivedFrom` reference with `track: "authored"`. Remove the old `translatedFrom` and collection `translation` fields. Run the new [derivation report](/site/editions/) and compare it with the previous status report before editing prose or confirming anything.

If an existing theme relied on the automatic metadata table, add `showMetadata` with the fields readers should see. Check the article, portable Markdown and SEO output independently.

## Keep a page on its original host

Use `hostedPages` from `@docs-sdk-dev/core/sources` when the original host still runs an executable MDX page. Register the configured Source in `sources`. Give each page its source path, original URL and a separate Markdown projection. The projection supplies Reader and search content. Site can open the original page in a sandboxed frame on request. Both input revisions are recorded. If the Markdown is a full export, set `projectionFormat: "document"` to resolve relative links against the original URL.

## Load a migration Skill

The [docs-site Skill](/agent/skills/) includes a shared migration workflow and source notes for all six adapters. Use the installed CLI to confirm preview and apply options.

## Adopt file-based navigation and labels

Move a programmatically registered named view to `content/navigation/<id>.navigation.ts`, default-export its definition, and remove the duplicate from `site.navigation.views`. Keep its ID and the explicit IDs of groups used by saved preferences. Use `nav.directory` for a folder already ordered in `_meta`. A customized product list can use `fromNavigation` for reading preference values.

Remove a full theme dictionary when it only supplies the built-in English, French or Simplified Chinese text. Move the keys you intentionally customize to `site/labels/<locale>.json`, or retain `site.labels` for a programmatic override. Compare published URLs, alternate language links, product entry routes, and saved reading choices before publishing.

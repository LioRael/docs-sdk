---
description: "Plan a Fumadocs site's move, see what needs attention, then write the pages and redirects."
---

# Migrate from Fumadocs

`docs migrate fumadocs` reads a Fumadocs content folder and plans its move to Docs SDK without writing anything:

```sh
bun run docs migrate fumadocs content/docs --scope docs
```

When changing the public path, pass the old Fumadocs prefix as `--source-base` and the destination as `--scope`. For example, `docs migrate fumadocs content/docs --source-base /docs --scope manual --preview` reviews a move from `/docs` to `/manual`. Use the same flags when applying the plan. For JSON requests, including `docs migrate-page` and MCP, send `sourceBasePath` and `scope`. If omitted, the source prefix follows the scope as in earlier migrations.

### Translated sites

For a site that uses Fumadocs i18n, pass the languages from its `defineI18n` with `--locales en,fr`. The first language is the default unless you set `--default-locale`. Add `--i18n-parser dir` when each language has its own folder; the default, `dot`, reads `page.fr.mdx` files. Add `--hide-locale default-locale` or `--hide-locale always` if the site hides the prefix. JSON requests take `i18n: { languages, defaultLanguage, parser, hideLocale }`.

Each language becomes a `locale` edition under an `@locale=fr` folder. Fumadocs puts the language first, so the plan proposes the [values URL style](/guide/editions/#put-the-language-or-version-first) in `config`, and `redirects.ts` exports it as `migratedDimensions`, `migratedEditions` and `migratedUrls`. With these settings, `/fr/docs/guide` keeps its URL as `/fr/docs/guide/`. A page with no translation is reported as `MIGRATE_UNTRANSLATED`, and its default-language edition stands in, as it did in Fumadocs.

## Keep a page on its original host

If a page uses executable MDX, keep its Fumadocs route and give Docs SDK a separate Markdown file for search and agent reads. Register the page in your project's collections:

```ts
import { legacyPages } from "@docs-sdk-dev/core/authoring"

export default {
  collections: [legacyPages({
    id: "handbook",
    pages: [{
      id: "terms",
      title: "Terms",
      source: "legacy/terms.mdx",
      url: "https://support.example.org/terms",
      projection: "portable/terms.md",
    }],
  })],
}
```

The original MDX contributes its source revision. The Site shows the Markdown and a link to the original page. Opening the interactive view loads the host page in a sandboxed frame. Set `scripts: true` only for a page that requires scripts in that frame. Without a Markdown projection the build records a projection warning, which the `projection-complete` contract can report.


### Import a full Markdown export

Set `projectionFormat: "document"` when `projection` points to a complete Markdown page exported by the original host. Docs SDK uses the collection page title, converts level-one headings in the export to level two, and resolves relative link, image and reference-definition URLs against the page's original `url`. Use the canonical page URL, including its trailing slash when applicable. The semantic record tracks the revisions of both the original source and the Markdown projection. For a Markdown fragment already written for the new site, omit the option or use `"fragment"`.

### Reproduce the hosted migration

From the Docs SDK repository, build the packages and run the broad migration against a Fumadocs Git checkout containing commit `794a87cef5cef0c130a207d64fcd0c79a1fd5516`. Keeping the trial preserves its route inventory and native output for the hosted migration.

```sh
bun install --frozen-lockfile
bun run build:packages
DOCS_KEEP_MIGRATION=1 node scripts/competitive/fumadocs-broad-migration.mjs /path/to/fumadocs
```

Use the trial directory printed on stderr as the second argument. Supply a new directory for the combined project.

```sh
node scripts/competitive/fumadocs-hosted-migration.mjs /path/to/fumadocs /path/to/trial /path/to/new-project
```

The script retains native pages and imports the remaining routes from the pinned deployment's Markdown exports. It verifies the export digests before building. An optional fourth argument supplies a local directory of the same captures for offline use. The finished project includes `migration-routes.json` with each locale and route's migration mode, and `migration-receipt.json` with the verified inventory revision and coverage counts. Verification checks published HTML and Reader output, original redirects, and the source and projection revisions for hosted pages.

## The plan

The plan lists:

- **Pages** in the order Fumadocs shows them, from each folder's `meta.json`, including nested entries such as `kernel/define-a-primitive`, with section separators, `...rest` and excluded items. Each page gets a scope, ID, title, its old URL and its new route.
- **Redirects** for pages that will be written and whose URL moves, such as `/docs` to `/docs/index/`.
- **Diagnostics** with file and line for anything that cannot carry over: MDX elements without a projection, such as a project-specific `<ProductDemo>`, imports and expressions, malformed YAML and fields that conflict with Docs SDK page semantics, and links that must name the source file, with the target to use.

The summary counts a page as ready only when it and all pages it links to can be written. For each skipped page, the plan identifies a direct error or a link to another skipped page.

MDX is checked with the same rule the compiler uses, so a page the plan calls ready will compile. Imports of only built-in Fumadocs UI elements are removed for you.

Files already in the project’s `public/` folder keep their site URLs. For example, a link from `/docs/faq` to `../downloads/kit` becomes `/downloads/kit` when the FAQ moves. Images and downloads keep their query strings and fragments. The plan pins the bytes of each referenced public file, so changing one requires a fresh review.

## Write the pages

```sh
bun run docs migrate fumadocs content/docs --write
```

This writes the ready pages to `content/pages/docs`, the folder of the `--scope`, where they are found without registering anything. Each keeps its YAML metadata, including lists, nested fields and multiline descriptions. A missing title uses the leading page heading or the filename. Fields such as `slug` and `dimensions` require review because they change how Docs SDK identifies a page. The migration edits the destination inside each link, reference definition and Card href. Inline code samples and link titles keep their original text. Rewritten links retain their query strings and section anchors, and a `_meta.json` per folder keeps the Fumadocs order. Pages with errors are skipped, along with the pages that link to them, and the result says why for each. The folder is written in one step into a path that must not exist yet, so a failure leaves nothing behind.

The redirects for moved URLs are in `redirects.ts` in the same folder: spread them into the project's `redirects`, then build. Old URLs keep working, and `docs impact` lists any that would not.

## Review and apply exact files

Run `docs migrate fumadocs content/docs --preview`. The response includes each candidate file's relative path, SHA-256, byte length and text. It also includes a `planRevision` covering the migration inputs, decisions, target and candidate files. Omitting `--preview` returns the same revision and file digests with a smaller response.

For a large plan, run `docs migrate-page '{"from":"fumadocs","section":"files","limit":25}'` or call the read-only MCP tool `docs_migrate_page`. Choose `pages`, `diagnostics`, `redirects`, `skipped` or `files`. The files section lists digests and byte lengths. To continue, pass `nextOffset` as `offset` and `planRevision` as `expectedPlan`. Keep the same source and scope. Use the same pin when starting a different section so every page remains tied to the reviewed migration.

To inspect one candidate, pass its relative `path` and the plan's `expectedPlan` to `docs migrate-file '<request-json>'` or the read-only MCP tool `docs_migrate_file`. Include `"from":"fumadocs"` and the same source, source prefix and scope as the file list. Append the returned `text` verbatim. Repeat the request with `nextCursor` as `cursor` until it is absent. Each response includes the whole file's byte length and SHA-256. The `maxBytes` limit applies to each text fragment and defaults to 8192 bytes.

The plan hashes the original source bytes. An input with invalid UTF-8 receives a diagnostic. A page with invalid UTF-8 or malformed MDX is skipped, along with pages that depend on it. Invalid navigation metadata produces a diagnostic and the folder falls back to alphabetical order.

After review, run `docs migrate fumadocs content/docs --write --expected-plan <planRevision>`. Changes to the reviewed input or candidate return `DOCS_PLAN_STALE`. A retry against an identical target reports `already-current`. Extra files, different bytes and non-regular files in an existing target produce a conflict. Existing callers can continue using `--write` without a revision to create a new target.

---
name: docs-sdk-migrate-fumadocs
description: Migrate Fumadocs documentation to Docs SDK using the installed CLI. Use for source inventory, migration preview, pinned apply and verification of legacy links.
---

# Migrate Fumadocs to Docs SDK

Work from the destination project root with the upstream source available under it. The command below assumes `content/docs` as the source directory and `/docs` as the old public URL prefix. Adjust both commands together to reflect the existing site.

Inspect meta.json order and folder groups, localized filenames and the application's source loader. For dot-suffixed English/French files, add `--locales en,fr --default-locale en --i18n-parser dot --hide-locale default-locale` to both commands only if those settings match the original URLs. For localized directories select `dir`. Review each unsupported MDX component and public asset finding. Include returned dimension, edition and URL declarations when the plan supplies them.

```sh
docs migrate fumadocs content/docs --scope manual --source-base /docs --preview > migration-plan.json
```

Read the plan's pages, skipped files, diagnostics, redirects and proposed file contents. Follow source locations for explicit losses. Check the old URL, title, description, linked assets and important heading anchors against the upstream site. Keep blocked files and any blocked dependencies in the inventory.

After reviewing the plan, apply its exact revision to generate the ready pages under `content/pages/manual`.

```sh
revision=$(node -p "require('./migration-plan.json').planRevision")
docs migrate fumadocs content/docs --scope manual --source-base /docs --write --expected-plan "$revision"
```

Follow the apply result's `next` instructions to integrate the generated exports from `content/pages/manual/redirects.ts` with the existing project configuration. Run `docs check` and `docs build`. Open representative old URLs with fragments, follow redirects and compare the rendered page, navigation and target anchors. Report verified pages and outstanding work separately.

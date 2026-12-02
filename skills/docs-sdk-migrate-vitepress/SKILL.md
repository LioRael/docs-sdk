---
name: docs-sdk-migrate-vitepress
description: Migrate VitePress documentation to Docs SDK using the installed CLI. Use for source inventory, migration preview, pinned apply and verification of legacy links.
---

# Migrate VitePress to Docs SDK

Work from the destination project root with the upstream source available under it. The command below assumes `docs` as the source directory and `/` as the old public URL prefix. Adjust both commands together to reflect the existing site.

Inspect .vitepress/config.* for base, rewrites, cleanUrls and localized sidebars. When the English sources are rewritten to the root, select the English directory for both commands. Check legacy .html URLs and fragments in a browser. Review container titles, Vue interpolation, script setup, custom theme components and home layout. Computed URL policies require comparison with the original build.

```sh
docs migrate vitepress docs --scope manual --source-base / --preview > migration-plan.json
```

Read the plan's pages, skipped files, diagnostics, redirects and proposed file contents. Follow source locations for explicit losses. Check the old URL, title, description, linked assets and important heading anchors against the upstream site. Keep blocked files and any blocked dependencies in the inventory.

After reviewing the plan, apply its exact revision to generate the ready pages under `content/pages/manual`.

```sh
revision=$(node -p "require('./migration-plan.json').planRevision")
docs migrate vitepress docs --scope manual --source-base / --write --expected-plan "$revision"
```

Follow the apply result's `next` instructions to integrate the generated exports from `content/pages/manual/redirects.ts` with the existing project configuration. Run `docs check` and `docs build`. Open representative old URLs with fragments, follow redirects and compare the rendered page, navigation and target anchors. Report verified pages and outstanding work separately.

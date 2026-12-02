---
name: docs-sdk-migrate-docusaurus
description: Migrate Docusaurus documentation to Docs SDK using the installed CLI. Use for source inventory, migration preview, pinned apply and verification of legacy links.
---

# Migrate Docusaurus to Docs SDK

Work from the destination project root with the upstream source available under it. The command below assumes `docs` as the source directory and `/docs` as the old public URL prefix. Adjust both commands together to reflect the existing site.

Read the docs plugin’s routeBasePath and select the matching source base. Check numeric file prefixes, explicit slugs, IDs, category metadata and heading IDs such as {#quick-start}. Underscore-prefixed partials are imports. Inspect pages using those partials, computed sidebars, versioned docs, translated docs and React components against their original published routes.

```sh
docs migrate docusaurus docs --scope manual --source-base /docs --preview > migration-plan.json
```

Read the plan's pages, skipped files, diagnostics, redirects and proposed file contents. Follow source locations for explicit losses. Check the old URL, title, description, linked assets and important heading anchors against the upstream site. Keep blocked files and any blocked dependencies in the inventory.

After reviewing the plan, apply its exact revision to generate the ready pages under `content/pages/manual`.

```sh
revision=$(node -p "require('./migration-plan.json').planRevision")
docs migrate docusaurus docs --scope manual --source-base /docs --write --expected-plan "$revision"
```

Follow the apply result's `next` instructions to integrate the generated exports from `content/pages/manual/redirects.ts` with the existing project configuration. Run `docs check` and `docs build`. Open representative old URLs with fragments, follow redirects and compare the rendered page, navigation and target anchors. Report verified pages and outstanding work separately.

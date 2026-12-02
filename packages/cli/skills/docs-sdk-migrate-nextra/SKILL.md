---
name: docs-sdk-migrate-nextra
description: Migrate Nextra documentation to Docs SDK using the installed CLI. Use for source inventory, migration preview, pinned apply and verification of legacy links.
---

# Migrate Nextra to Docs SDK

Work from the destination project root with the upstream source available under it. The command below assumes `app` as the source directory and `/` as the old public URL prefix. Adjust both commands together to reflect the existing site.

Choose the directory actually supplying MDX. For App Router use the nearest app root and preserve route groups and page.mdx placements. For content-directory projects change both commands to that directory. Check _meta ordering, external links, root homepage and any computed layouts or metadata. Inspect relative media and Next.js asset routes against the original deployment.

```sh
docs migrate nextra app --scope manual --source-base / --preview > migration-plan.json
```

Read the plan's pages, skipped files, diagnostics, redirects and proposed file contents. Follow source locations for explicit losses. Check the old URL, title, description, linked assets and important heading anchors against the upstream site. Keep blocked files and any blocked dependencies in the inventory.

After reviewing the plan, apply its exact revision to generate the ready pages under `content/pages/manual`.

```sh
revision=$(node -p "require('./migration-plan.json').planRevision")
docs migrate nextra app --scope manual --source-base / --write --expected-plan "$revision"
```

Follow the apply result's `next` instructions to integrate the generated exports from `content/pages/manual/redirects.ts` with the existing project configuration. Run `docs check` and `docs build`. Open representative old URLs with fragments, follow redirects and compare the rendered page, navigation and target anchors. Report verified pages and outstanding work separately.

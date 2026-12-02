---
description: "Build the sample site, read sections without a browser, and maintain a shared template."
---

# Getting started

Docs SDK compiles shared document structure into a Solid website, Markdown and a manifest. A guide can use Markdown directly. Use a collection when several pages share a structure.

## Set up with an agent

Copy this into your agent. It creates the project and points the agent at the documentation and skill of the installed version, which ship inside the package:

```text title="Prompt for your agent"
Set up Docs SDK for this project's documentation. Use Node 22.12 or later.

1. Run `npm create docs-sdk@0.3.0 <new-folder>`, then `npm install` in the new folder.
2. Read AGENTS.md in the new project and follow it. It points at the docs for the installed version in node_modules/@docs-sdk-dev/cli: llms.txt, docs/index.md and the docs-sdk skill in skills/docs-sdk/SKILL.md.
3. Run `npm run check` and `npm run build`, and report their results.
```

A project made from the starter has an `AGENTS.md` that tells agents the same, so the next session starts informed too. To give an agent the documentation over MCP instead, see [Agents](/guide/agents/).

## Preview an existing Markdown folder

From an installed Docs SDK project, run `docs dev --root /path/to/handbook`. A plain documentation directory needs no package manifest or configuration. Its Markdown and MDX pages appear under `/guide/`. A root `README.md` maps to `/guide/index/`. Folder and file names become lowercase URL segments, and relative links to other source files retain their destinations. Hidden files and agent instruction files stay outside the page list. Put static assets in `public/` and link to them by site path.

To start a new project using an installed CLI, run `docs init my-docs`, install the generated project's dependencies, then run `npm run dev`. The initializer shares the `create-docs-sdk` starter and accepts a new or empty directory. The Site package exposes `docs` and retains `docs-site` for existing scripts. Run `docs doctor` to see available capabilities and `docs preview` after building to serve the exported files without reloading project code.

Use `docs audit --site` after a build to check the published canonical URLs, sitemap membership, heading anchors, redirect destinations and metadata alongside project diagnostics. A custom host can import `auditSite` from `@docs-sdk-dev/cli/audit` and provide the manifest, artifact text reader and inventory membership check. Use `docs sync <name>` to fetch a registered source, and `docs upgrade source <name>` to review changes to an installed resource. `docs template-preview <planId>` displays a saved template plan. The existing `docs preview <planId>` spelling still works.

## Start locally

To work with the current repository source, run the following commands from a Docs SDK checkout.

```sh
bun install --frozen-lockfile
bun run dev
```

`bun run dev` builds the site and serves it at http://localhost:4173/. Save a page and open pages reload with the change; if the build fails, the error and the line it points at appear on the page until you save a fix.

Read the [release notes](/releases/0.0.1/) or open a component reference in the sidebar.

## Read without a browser

This checkout provides the standalone `@docs-sdk-dev/reader` for published documents. The released Core compatibility entry is `@docs-sdk-dev/core/reader`. Both accept the generated manifest and a function that reads artifacts. A document key includes its complete edition. The reader returns `null` for a missing edition or section.

```sh
bun run docs read '{"scope":"components","id":"disclosure","dimensions":{"locale":"en","version":"v1"}}' props
```

## Maintain a shared template

Inspect a binding before planning an edit. A plan validates all editions and reports which pages change. Apply uses the plan ID and checks source revisions again before writing.

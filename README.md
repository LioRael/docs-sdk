# Docs SDK

Build a documentation site, embed guides in an app, or publish source-backed Markdown that tools and agents can read.

[Documentation](https://docs-sdk.dev/) · [Examples](examples) · [Use with a coding agent](skills/product-docs/SKILL.md)

[![Docs SDK — Documentation for the agent era.](.github/assets/readme.svg)](https://docs-sdk.dev/)

## Quick start

Use Node.js 22.12 or later to create and preview a Docs Site.

```sh
npm create docs-sdk@latest handbook
cd handbook
npm install
npm run dev
```

Add a Markdown page under `content/`. Run `npm run build` to generate the site.

## Try it on a real project

[Open the playground](https://docs-sdk.dev/playground/) to switch between Solid and React, edit two guides through a shared template and inspect the Markdown available to agents. Download the result as a starter project.

- [Match a guide to your app](apps/web/content/pages/sdk/project-context.md) using local package metadata.
- [Ship guides with a package](apps/web/content/pages/sdk/package-guides.md) and [compare two installed releases](apps/web/content/pages/sdk/upgrade-guide.md).
- [Run a tutorial](examples/executable-guides) or reuse one keyboard interaction across implementations.
- [Build a directory, a component guide and a CLI reference](examples/showcases) from working examples.
- [Review opt-in aggregate feedback](apps/web/content/pages/agent/insights.md) and retain failed questions as retrieval tests.

Check the installed CLI's `docs --help` for the commands available in your release. See [release notes](apps/web/content/pages/project/releases.md) and the [task benchmark](scripts/competitive) for compatibility checks and reproducible comparisons.

## Choose a starting point

- [Docs Site](https://docs-sdk.dev/site/development/) for a standalone documentation site with static or server rendering.
- [Docs Framework](https://docs-sdk.dev/framework/overview/) to render documentation inside an existing app.
- [Docs SDK](https://docs-sdk.dev/sdk/overview/) to compile or read documentation from another tool.

For an awesome-list or project directory, copy the [resource catalogue starter](starter/catalogue). One Markdown file supplies the detail page, filterable directory, and generated README listing.

## Develop locally

```sh
bun install --frozen-lockfile
bun run dev
```

The official site lives in [apps/web](apps/web). See [AGENTS.md](AGENTS.md) for workspace requirements and verification commands.

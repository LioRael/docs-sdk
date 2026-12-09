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

## Choose a starting point

- [Docs Site](https://docs-sdk.dev/site/development/) for a standalone documentation site with static or server rendering.
- [Docs Framework](https://docs-sdk.dev/framework/overview/) to render documentation inside an existing app.
- [Docs SDK](https://docs-sdk.dev/sdk/overview/) to compile or read documentation from another tool.

## Develop locally

```sh
bun install --frozen-lockfile
bun run dev
```

The official site lives in [apps/web](apps/web). See [AGENTS.md](AGENTS.md) for workspace requirements and verification commands.

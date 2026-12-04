# Docs SDK

Publish documentation from Markdown, structured records and source declarations. Docs Site publishes static HTML or renders the same routes on demand with its Node server. Applications and agents can read the same publication as Markdown, resolve an edition and trace a section to its source.

## Start a project

Use Node.js 22.12 or later. The published starter creates a project in a new or empty directory.

```sh
npm create docs-sdk@latest handbook
cd handbook
npm install
npm run dev
```

For a coding agent, install the product Skill with `npx skills@latest add LioRael/docs-sdk --skill docs-site`. Use [`docs-site`](skills/docs-site/SKILL.md) for a documentation site, [`docs-framework`](skills/docs-framework/SKILL.md) for an application integration or [`docs-sdk`](skills/docs-sdk/SKILL.md) for the libraries. Verify APIs against the guides and types in your installed release. See the [installation guide](apps/web/content/pages/get-started/installation.md) for manual setup.

## Choose a layer

| What you want to build                                | Start here                                         |
| ----------------------------------------------------- | -------------------------------------------------- |
| A documentation site, from Markdown to deployment     | [Docs Site](apps/web/content/pages/site)           |
| A documentation experience inside an existing app     | [Docs Framework](apps/web/content/pages/framework) |
| A documentation producer or a reader for another tool | [Docs SDK](apps/web/content/pages/sdk)             |

## Work on this repository

Use Bun with Node.js 22.18+ on the Node 22 line, 24.11+ on the Node 24 line, or 26 and later.

```sh
bun install --frozen-lockfile
bun run dev
```

The official application lives in [apps/web](apps/web). [apps/playground](apps/playground) exercises components, editions and themes. [examples](examples) contains runnable consumers. Package source lives under [packages](packages).

```sh
bun run check
bun run test
bun run build
bunx playwright install chromium
bun run test:browser
bun run test:pack
```

Use `bun run watch:packages` for incremental JavaScript while working on the SDK, or pass `--filter @docs-sdk-dev/reader` to watch a single package. Run `bun run build:packages` to prepare matching runtime files and declarations. See [package build and watch](docs/package-build.md).

When changing a public API, update the relevant guide and its examples in the same change. After editing the official manual or skill, run `bun run guide` and `bun run docs:package` to refresh the installed copies. See [AGENTS.md](AGENTS.md) for development commands and architecture boundaries.

## Release packages

Include a changeset with changes to published packages. On the release branch, run `bun run release:version` and review the versions, lockfile and regenerated guides together. The **Publish Docs SDK** workflow validates and packs the release from `main`. Its publish option uses the `npm-release` environment. Verify installation from the public registry after publishing.

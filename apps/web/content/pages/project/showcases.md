---
route: "/showcases/"
dimensions: { locale: en }
description: "Build a curated directory, try a component in Solid and React, and publish a command catalog from the installed CLI."
---

# Build the example projects

The [showcase project](https://github.com/LioRael/docs-sdk/tree/main/examples/showcases) shares one publication across three examples. From the repository root, install the workspace dependencies and build the site.

```sh
bun install --frozen-lockfile
bun run docs build --root examples/showcases
bun run docs preview --root examples/showcases
```

Open the preview address printed in the terminal.

## Publish a directory and a README

Open `/awesome/ui-sdk/`. Edit the summary of that entry in `examples/showcases/content/sources/awesome.json` and rebuild. The change appears on the page and in `examples/showcases/dist/site/delivery/awesome/README.md`. Each entry in this selection from [Awesome UI SDK](https://github.com/LioRael/awesome-ui-sdk) has a stable ID. The README reads the listing and category sections from the [published Markdown](/sdk/publication/).

## Compare a component across frameworks

Open `/components/bookmark/?ctx.framework=solid`. Focus **Bookmark** and press Space. Check that `aria-pressed` changes to `true`. Repeat with `?ctx.framework=react` and compare the imports in the Code tab. The page selects a [native example](/framework/components/examples/variant-playground/) for each framework.

## Check an installed command

From `/cli/check/`, open the generated catalog. Find `docs.context` in the operations table and check which MCP profile exposes it. Run the following query from the repository root to find the bookmark guide and its source citation.

```sh
bun run docs context "How do I bookmark a guide?" --root examples/showcases
```

For a reproducible comparison of documentation edits across hosts, see the [agent benchmark](https://github.com/LioRael/docs-sdk/tree/main/scripts/competitive#compare-documentation-tasks).

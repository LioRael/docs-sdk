# Three products in one publication

From a Docs SDK checkout with dependencies installed, run:

```sh
bun run docs build --root examples/showcases
bun run docs check --root examples/showcases
bun run docs preview --root examples/showcases
```

Open the URL printed by the preview command.

## Awesome UI SDK

The six sample entries in [awesome.json](content/sources/awesome.json) come from the [community list](https://github.com/LioRael/awesome-ui-sdk). Each record produces a page under `/awesome/`. Edit one summary and build again. Compare its published page with `dist/site/delivery/awesome/README.md`. The delivery adapter reads the published listing and category sections so it never needs its own copy of the catalog.

## Bookmark a guide

Open `/components/bookmark/?ctx.framework=solid` and `/components/bookmark/?ctx.framework=react`. Press Space on **Bookmark** and inspect `aria-pressed`. Switch to the Code tab to inspect the selected implementation. The two variants use UI SDK's Toggle and the same native stylesheet. The Markdown projection describes the initial and selected states.

## Command reference

Open `/cli/check/`, then follow the command and operation links. The installed CLI's `cliReference` extension supplies the signatures and permission profiles. Run the query from the workspace to locate the bookmark guide with a source citation:

```sh
bun run docs context "How do I bookmark a guide?" --root examples/showcases
```

The browser test builds a fresh copy with a changed record and checks both framework variants, the new README and the command catalog.

```sh
bunx playwright test tests/showcases.spec.ts
```

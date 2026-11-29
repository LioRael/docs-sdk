# Publish a reference from a Storybook index

Run `bun run docs build --root examples/storybook` from the Docs SDK checkout. The built site contains a page for the AlertDialog documentation and a page for its default story. Each page links to the corresponding view in the Storybook manager and to its standalone preview. The Statuses story appears only in the semantic index.

```sh
bun run docs entity storybook:lenso-ui/components-overlays-alertdialog--statuses --root examples/storybook
bun run docs trace section:lenso-ui/components-overlays-alertdialog-default#preview --root examples/storybook
```

The fixture contains three entries from the [Lenso UI Storybook](https://github.com/LioRael/lenso-ui/tree/06f36b0c6b0f1a6c5fc51a7a5a64d9e63990ed28/packages/storybook) built with Storybook 10.6.6. The Provider reads the captured v4 or v5 index and records its source path and revision. The original Storybook ID identifies each fact. The collection selects which facts get a document and gives those documents URL-safe IDs.

For your own catalogue, copy the built Storybook's `index.json` to `content/sources/storybook-index.json`. Update the base URL and the selected IDs in `docs.config.ts`. The base URL defaults to `http://127.0.0.1:6006/` and can include a path such as `https://stories.example.com/library/`. Serve the artifacts from the same Storybook build at that URL. Docs SDK compiles the captured index without contacting the Storybook host. Storybook runs the previews and owns their dependencies.

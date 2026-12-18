# Headless Docs SDK

The Fieldnotes example owns its header, sidebar, navigation, layout, and CSS. Docs SDK supplies the published document, sidebar items, outline, edition destinations, and search. A host click or Back changes the article without replacing the shell.

From the repository root:

```sh
bun run build:packages
node packages/cli/dist/cli.js build --root examples/headless/publication
bunx vite examples/headless
```

`createHeadlessDocs` takes the same publication reader as the Web runtime. Resolve a document by identity, or use `resolveRoute` with a canonical route from the manifest. A resolved page exposes `read()`, `navigation`, `selectOutline()`, and link actions. Pass that page to `search()` to filter by the active edition. The host owns how links map to its routes and which document projection it renders. The example uses portable Markdown; native views and protected delivery remain explicit host integrations.

The public fixture server exposes publication JSON and Markdown, not generated Site HTML or styles. The only stylesheet requested is the host's own.

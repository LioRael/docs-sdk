# {{name}}

Documentation built with [Docs SDK](https://github.com/LioRael/docs-sdk).

```sh
npm install
npx docs-site dev
```

`npx docs-site dev` serves the site at http://localhost:4173/ and rebuilds on every save. `npx docs-site build` writes it to `dist/site`, ready for any static host.

## Theme customization

The default theme works without configuration. To change the accent, add `theme: { tokens: { colors: { accent: "#7366d9" } } }` to `site` in `docs.config.ts`. Put additional CSS in `site/style.css`. For preset registration and typed Solid slots, read `node_modules/@docs-sdk-dev/cli/docs/configuration.md`.

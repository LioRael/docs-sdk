# {{name}}

Documentation built with [Docs SDK](https://github.com/LioRael/docs-sdk).

```sh
npm install
npx docs dev
```

`npx docs dev` serves the site at http://localhost:4173/ and rebuilds on every save. `npx docs build` writes it to `dist/site`, ready for any static host. To render the same routes on a Node server, run `npm run build:ssr` followed by `npm start`. Set `PORT` to the port supplied by your host.

## TypeScript authoring

Add a `.ts` semantic document or a Solid `.tsx` view under `content/pages`. This starter includes the JSX settings and packages used by the native authoring guide at `node_modules/@docs-sdk-dev/cli/docs/site/authoring.md`. Run `npm run typecheck` after editing TypeScript.

## Theme customization

The default theme works without configuration. To change the accent, add `theme: { tokens: { colors: { accent: "#7366d9" } } }` to `site` in `docs.config.ts`. Put additional CSS in `site/style.css`. For preset registration and typed Solid slots, read `node_modules/@docs-sdk-dev/cli/docs/reference/configuration.md`.

## Add a reading choice to one guide

Start with a single Markdown page. When a guide needs two ways to follow the same instructions, save it as `content/pages/guide/verify.mdx` and add a preference in frontmatter.

```mdx
---
dimensionDefinitions:
  inputMethod:
    kind: preference
    values: [keyboard, pointer]
    default: keyboard
---

# Verify a disclosure

<Tabs context="inputMethod">
<Tab value="keyboard">Focus the button and press Enter.</Tab>
<Tab value="pointer">Click the button.</Tab>
</Tabs>
```

Both choices use `/guide/verify/`. To share this choice across the guides, move its definition to `scopes.guide.dimensions` in `docs.config.ts`. For a translation, add an actual edition in an `@locale=fr` folder. The logical document inherits its definitions across all editions. The installed CLI guide `docs/site/editions.md` covers defaults, sparse availability and migration.

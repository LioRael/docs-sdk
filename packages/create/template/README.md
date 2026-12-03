# {{name}}

Documentation built with [Docs SDK](https://github.com/LioRael/docs-sdk).

```sh
npm install
npx docs dev
```

`npx docs dev` serves the site at http://localhost:4173/ and rebuilds on every save. `npx docs build` writes it to `dist/site`, ready for any static host. To render the same routes on a Node server, run `npm run build:ssr` followed by `npm start`. Set `PORT` to the port supplied by your host.

Create or edit pages under `content/pages`. For example, `content/pages/guide/deploy.md` becomes `/guide/deploy/` when you save it.

## TypeScript authoring

Add a `.ts` semantic document or a Solid `.tsx` view under `content/pages`. This starter includes the JSX settings and packages used by the native authoring guide at `node_modules/@docs-sdk-dev/cli/docs/site/authoring.md`. Run `npm run typecheck` after editing TypeScript.

## Theme customization

Create `docs.config.ts` to set the site title or theme. Put additional CSS in `site/style.css`.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { title: "{{name}}", theme: { tokens: { colors: { accent: "#7366d9" } } } },
})
```

For preset selection and typed Solid slots, read `node_modules/@docs-sdk-dev/cli/docs/reference/configuration.md`.

## Enable an extension

Install the package with your package manager. Add a `.extension.ts` file under `content/extensions/` and default-export the configured extension. To disable it, remove that file. The extension author's instructions specify the package export and options.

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

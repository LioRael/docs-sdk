# {{name}}

Documentation built with [Docs SDK](https://github.com/LioRael/docs-sdk).

```sh
npm install
npm run dev
```

`npm run dev` serves the site at http://localhost:4173/ and rebuilds on every save. `npm run build` writes it to `dist/site`, ready for any static host. To render the same routes on a Node server, run `npm run build:ssr` followed by `npm start`. Set `PORT` to the port supplied by your host.

Create or edit pages under `content`. For example, `content/guide/deploy.md` becomes `/guide/deploy/` when you save it.

## TypeScript authoring

Add a `.ts` semantic document or a Solid `.tsx` view under `content`. This starter includes the JSX settings and packages used by the [native authoring guide](https://docs-sdk.dev/site/authoring/). Run `npm run typecheck` after editing TypeScript.

## Theme customization

Edit `content/pages/index.tsx` to customize the Islands homepage. See [the homepage guide](https://docs-sdk.dev/site/authoring/#customize-the-islands-homepage) for optional desktop and mobile previews.

Create `docs.config.ts` to set the site title or theme. Put additional CSS in `site/style.css`.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { title: "{{name}}", theme: { tokens: { colors: { accent: "#7366d9" } } } },
})
```

To change the layout or add a named region, create `site/theme.tsx` and export `defineTheme` from `@docs-sdk-dev/solid/theme`. A project created with `--renderer react` uses `@docs-sdk-dev/react/theme` in the same file. See the [layout guide](https://docs-sdk.dev/framework/custom-layout/) for the slot and layout APIs.

## Enable an extension

Install the package with your package manager. Add a `.extension.ts` file under `content/extensions/` and default-export the configured extension. To disable it, remove that file. The extension author's instructions specify the package export and options.

## Add a reading choice to one guide

Start with a single Markdown page. When a guide needs two ways to follow the same instructions, save it as `content/guide/verify.mdx` and add a preference in frontmatter.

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

Both choices use `/guide/verify/`. To share this choice across the guides, set `defaults.dimensionDefinitions` in `content/guide/_meta.json`. For a translation, add an actual edition in an `@locale=fr` folder. The logical document inherits its definitions across all editions. The [official editions guide](https://docs-sdk.dev/site/editions/) covers defaults, sparse availability and migration.

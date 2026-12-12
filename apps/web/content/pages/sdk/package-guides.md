---
dimensions: { locale: en }
description: "Include an existing Markdown guide in an npm package so agents can read the instructions for the installed version offline."
---

# Ship a guide with an npm package

If you already publish a README or static Markdown, you can keep your current documentation site. Use `embedPackageDocs` from `@docs-sdk-dev/cli/dependency` during packaging to expose a named guide to consumers. The library gains no runtime dependency.

## Prepare the package

Install the CLI as a development dependency. Build your library into a **fresh staging directory** such as `dist/package/` with its release `package.json`, public `README.md` and runtime files. Check that its entry points are relative to that directory. Run this before `npm pack`.

```js title="prepare-guides.mjs"
import { embedPackageDocs } from "@docs-sdk-dev/cli/dependency"

const release = await embedPackageDocs({ directory: "dist/package" })
console.log(release.software, release.inventoryRevision)
```

```sh
node prepare-guides.mjs
npm pack ./dist/package --ignore-scripts
```

By default, `setup` exposes the exact Markdown bytes from `README.md`. The helper writes the release under `docs/<inventoryRevision>/`, adds a `docsSdk` declaration to the staged manifest and updates its `files` list if needed. An existing declaration stops the operation. Start from a clean stage each time.

Only select files intended for public distribution. The helper copies Markdown verbatim, including frontmatter. It does not execute a site configuration, expand MDX or bundle linked assets. For selectable sections, semantic facts and content with access policies, use [a documentation module](/sdk/publication/).

## Offer multiple guides and translations

Replace the call above with the following once you have these public files in the staging directory. Each localized guide must include the default locale, which is `en` unless you set `defaultLocale`.

```js
import { embedPackageDocs } from "@docs-sdk-dev/cli/dependency"

await embedPackageDocs({
  directory: "dist/package",
  guides: {
    setup: { en: "README.md", "zh-CN": "README.zh-CN.md" },
    migration: "manual/upgrade.md",
  },
})
```

## Verify the installed guide

Install the tarball into a separate project with the Docs SDK CLI. Run the following from that project, replacing `@acme/widget` with the package name.

```sh
docs context --package @acme/widget --export setup --from . --json
docs context --package @acme/widget --export setup --context '{"locale":"zh-CN"}' --json
```

Check for `exact`, the installed version and the original text in `value.markdown`. Check `inventoryRevision` against the packaging output. An unknown export returns `not-found`. A missing `docsSdk` declaration returns `declaration-missing`. A release directory omitted from the archive produces `publication-missing`.

The Docs SDK release archives built with this helper expose `setup`. Packages with an installed manual also expose `guides` for the index. Try `docs context --package @docs-sdk-dev/react --export setup` with that package installed. See [Linker](/sdk/linker/) to compare guides across two installations.

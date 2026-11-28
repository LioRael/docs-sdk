---
description: "Set the site's title, URL, navigation, edit links, preview image, interface language, static files and redirects."
---

# Configuration

Write Markdown or MDX in `content/pages` and run `docs-site dev` or `docs-site build`. Both work without a configuration file. Add a root `docs.config.ts` when you need site settings.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    title: "Acme Docs",
    url: "https://docs.example.com",
    editUrl: "https://github.com/acme/docs/edit/main/{path}",
    image: "/images/social.png",
    navigation: { sidebar: "section" },
    labels: { de: { onThisPage: "Auf dieser Seite", search: "Suchen" } },
  },
})
```

## Collections and migration

The host discovers default exports in `content/collections/*.collection.ts` and `content/providers/*.provider.ts`. Use a Core collection or provider in each file. For a collection that reads project sources, return it from `collections: read => [apiReference(options, read)]` in the config. A definition in the root config overrides a discovered definition with the same ID. Duplicate IDs within either group are errors. Templates can live in ordinary imported modules.

Older projects can keep their named exports in `content/project.ts`. When that file is active, `docs validate` includes a `DOCS_LEGACY_CONFIG` migration note. To migrate, export one config object at the root, move the existing site, providers, redirects and contracts into it, and return the underlying collections in an array. Remove the CLI registration wrappers. The root config takes precedence when both files exist. Headless CLI projects can import the same config contract from `@docs-sdk-dev/cli/config`.

`docs validate` checks these settings before a build does, and reports a mistake as `DOCS_SITE_INVALID` with the field it found it in.

## Title and URL

`title` names the site in page titles, the header and `llms.txt`. Without one the site is called "Documentation".

With a `url`, every build writes `sitemap.xml` and each page names its absolute canonical URL. Editions that differ only in `locale` list each other as language alternates, so search engines send readers to their own language. Without a `url` there is no sitemap, since a sitemap needs absolute URLs. Set `url` to the public address of the site. For example, `https://example.org/products/sdk/` mounts it under `/products/sdk/`. Keep writing document and public asset links from the site root. See [Deploy](/guide/deploy/) for publishing.

## Navigation

Scopes nest by path: a page in `reference/api/pets` sits in the Reference section, inside an Api folder. Sections are the header's tabs; folders open only on the current page's path, and work without JavaScript.

`navigation.sidebar` sets how much each page lists:

- `"all"`, the default, lists every section.
- `"section"` lists the current section in full, and every other section or folder as one link to its first page. Large sites need it: listing every page on every page makes a site grow with its page count squared.
- `"window"` also collapses folders outside the current path. Inside a large folder it shows the current group of 20 pages, links into the previous and next groups, and the first and last pages. These static links work with JavaScript disabled.

`navigation.titles` names sections and folders by scope, such as `{ reference: "API", "reference/api": "Endpoints" }`, in the navigation and `llms.txt`. A title can also give one text per language, such as `{ reference: { en: "API", fr: "Référence" } }`. Without one, a scope is named from its last path segment.

On phones the navigation starts closed behind a Menu toggle, with or without JavaScript.

## Home page

The site opens on the first page. Give that page `layout: home` in its frontmatter for a landing page: the site's title as the heading, the page's description as the lead, the links in `actions` as buttons, and the page's first list as cards. Agents still read it as ordinary Markdown.

```yaml
layout: home
actions:
  - text: Get started
    href: /guide/getting-started/
```

Every page ends with links for agents: `llms.txt`, `manifest.json` and the page itself in Markdown.

## Edit links and link previews

`editUrl` is a URL pattern with `{path}`. Every page then links to the project file that defines it, as "Edit this page".

`image` is the picture link previews show in chat apps and social networks: a site path to a file in `public/`, made absolute with `url`, or an absolute http(s) URL. Every page already carries its title and description for previews.

## Interface language

The site's own text, such as the skip link, "On this page" and the search dialog, follows each page's `locale`. English and French are built in. For other languages, `labels` supplies the text by locale or language; a regional locale such as `fr-CA` uses its language's labels.

## Static files

Files under `public/` are copied to the site root byte for byte: `public/images/logo.png` is served at `/images/logo.png`. Image links must name such a file, or the build fails. A file that would replace a generated output, or sit inside a page's path, fails the build with `DOCS_PUBLIC_CONFLICT`. When an image points into the adapter’s generated `/assets/` directory, the build checks the emitted file before switching the published revision.

## Redirects

When a page moves, keep its old URL working with the `redirects` setting:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ redirects: [{ from: "/guide/start/", to: "/guide/getting-started/" }] })
```

Each build writes a redirect page at every `from` that works on any static host, and a `_redirects` file that Netlify and Cloudflare Pages answer with a real 301. A redirect that would hide a page, or point at a route the site does not publish, fails the build. `docs impact` lists the URLs a change would leave without a page or a redirect.

## Compose the Site layout

Export a Solid theme from `site/theme.tsx` to customize server-rendered regions. Import a stylesheet from the theme module to load it after the site stylesheet on each page. Relative image and font URLs in the theme stylesheet work under a deployment subpath. Each part receives the current document, locale, site title, navigation model and the default region as children.

```tsx
import type { SiteTheme } from "@docs-sdk-dev/solid"

export default {
  Header: props => <header><a href="/">{props.siteTitle}</a></header>,
  Footer: props => <div data-section={props.document.identity.scope}>{props.children}</div>,
} satisfies SiteTheme
```

The default footer lets readers follow their system appearance or save a light or dark preference in browser storage. Without JavaScript, the default stylesheet follows the system. A custom stylesheet can style the explicit choices with `:root[data-docs-theme="light"]` and `:root[data-docs-theme="dark"]`.

The same contract applies to `Sidebar` and `Outline`. For CSS-only changes, target the default regions by their `data-slot` values: `docs-header`, `docs-sidebar`, `docs-outline` and `docs-footer`.

## Limit project snapshot discovery

In a larger repository, add `docs.inputs.json` to keep unrelated work out of the documentation revision. The development server watches the same selection. Editing the configuration adds and removes directory subscriptions while the server is running.

```json
{ "schemaVersion": 1, "include": ["shared/site.ts", "specs"] }
```

The CLI captures the content, site and public directories, project and Git source configuration, root package manifests, lockfiles, TypeScript configs and production Vite environment files. The include list adds exact project-relative file or directory paths. A project without this file retains full discovery. In both modes, local modules observed while loading the project definition must match the captured revisions. A scoped project must include those files. If a file changes after capture, restore it or start a new build. A retry loads fresh module exports after a rejected load. Project code and plugins remain trusted host code, including any direct filesystem or environment access.

The Solid adapter compiles ordinary project JavaScript, TypeScript and JSON imports in themes and browser examples from the captured file. A text import such as `import notice from "./notice.md?raw"` uses the exact captured text, including line breaks. For example, if `site/theme.tsx` imports `../shared/brand.ts`, include `shared/brand.ts` or `shared` in a scoped project. Previewing an earlier snapshot uses the captured brand, even after its file has been edited. The adapter resolves captured theme and example entry files and exact relative or site-root imports, such as `./brand.ts` or `/site/logo.png`, from the snapshot. A cold preview can replay them after their source directory moves. For an extensionless local import such as `./brand`, the adapter checks captured files in Vite’s extension order, then directory index files. For local JavaScript filenames, an exact captured file wins. If it is absent, `./brand.js` can resolve to `brand.ts` or `brand.tsx`, in that order. The corresponding TypeScript sources for `.mjs`, `.cjs` and `.jsx` are `.mts`, `.cts` and `.tsx`. Adding a higher-priority file invalidates cached bundles that used the old choice. Directory packages with a `package.json`, bare package imports and aliases use the host resolver. Direct imports of assets recognized by Vite, such as `import logo from "./logo.png"`, use captured bytes. An explicit `?url` also uses captured bytes. Vite decides whether to inline each asset based on its size. Use `?inline` to embed a recognized asset or `?no-inline` to emit it as a separate file. Assets referenced only by a server-rendered theme are included in the static publication. Installed dependencies and other Vite query flags follow their host loaders.

### Capture deployment inputs for project configuration

A host can opt into named environment inputs in `docs.inputs.json`. Use this for public deployment settings such as the audience of a help site.

```json
{ "schemaVersion": 1, "include": [], "environment": ["HELP_AUDIENCE"] }
```

The default export of `docs.config.ts` can be a configuration factory. The CLI calls it with the values captured for this snapshot. Missing variables are `null` and empty strings stay empty.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig(({ environment }) => {
  const audience = environment.HELP_AUDIENCE ?? "Visitors"
  return {
    site: { title: audience + " help" },
    providers: [{ id: "audience", revision: "1", inputs: [], collect() {
      return { entities: [{ id: "record:audience", type: "record", data: audience, provenance: [] }] }
    } }],
  }
})
```

Changing a declared value changes the snapshot, invalidates Provider and collection reuse, and requires a fresh review for snapshot-pinned plans. The manifest records a digest for the declared environment. Values explicitly returned in page content, site configuration or Provider facts are published as usual. Direct reads of `process.env` by trusted project code still observe the live process. Restart a development server to give it updated shell variables.

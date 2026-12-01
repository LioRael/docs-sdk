# Docs SDK

**Documentation, as composable as software.** Authors can publish Markdown and semantic facts with their software. Applications can import a public documentation export for the version they actually use, combine it with team knowledge, and verify the source. Docs Site builds a Solid 2 website from the same content.

This checkout includes the next-generation Reader and Linker. The npm starter below uses the released 0.3.0 packages. To exercise the new capabilities locally, follow the [documentation dependency example](docs/documentation-dependencies.md).

## Start a project

Create a project with `npm create docs-sdk@0.3.0 my-docs`, or install the packages that fit your host.

- **Docs Site** uses `@docs-sdk-dev/site`. Add Markdown under `content/pages` and run `docs-site dev` or `docs-site build`. The creator writes a typed root config, two pages and project instructions.
- **Solid Framework** uses `@docs-sdk-dev/framework-solid` with an application's own reader, router and layout. See [the embedded help example](examples/embedded-solid/src/help.tsx).
- **Foundation** uses the standalone Reader for published documents, semantic queries and composition. Producers use Core to compile sources. A query view selects records in context and supplies placement-specific navigation with source receipts on the selected records.

To try the latest source from a local checkout, generate a project from the checkout in an empty or new directory.

```sh
bun install --frozen-lockfile
bun run starter ../my-docs
cd ../my-docs
bun install --frozen-lockfile
bun run build
```

The generated workspace includes the SDK source and its lockfile so it can build independently of the checkout. Its README walks through adding a Markdown guide, reading an edition without a browser, and applying a reviewed reorder to two component references.

## npm packages

The workspace packages build ESM JavaScript and TypeScript declarations. They use the same version and require Node 22.12+.

| Package | Public surface |
| --- | --- |
| `@docs-sdk-dev/reader` | Dependency-free publication and semantic reads, indexed headings and composition. Node package discovery is an optional subpath. |
| `@docs-sdk-dev/linker` | Resolve integration guides, compare pinned dependency upgrades and verify local documentation locks. |
| `@docs-sdk-dev/core` | Producer model, templates, compiler and artifact contracts, plus compatibility Reader entry points. |
| `@docs-sdk-dev/typescript` | Framework-independent code provider. `extractComponent` and `componentEntities` turn an exported component and its props interface into symbol, component and prop entities. |
| `@docs-sdk-dev/openapi` | Framework-independent OpenAPI 3 (JSON or YAML) provider and API reference preset. `apiReference` makes one page per operation with `api`, `schema` and `field` entities. |
| `@docs-sdk-dev/cli` | The `docs` executable and headless project operations. Reads and validation of a plain project work without Solid. |
| `@docs-sdk-dev/solid` | The Solid 2 site adapter and the `@docs-sdk-dev/solid/component-reference` preset. The CLI loads it for builds and candidate Web validation. |
| `@docs-sdk-dev/framework-solid` | Solid provider, document parts, publication search and reactive composed views. |
| `@docs-sdk-dev/site` | The complete Site, its configuration and the `docs-site` executable. |
| `create-docs-sdk` | The project creator: `bunx create-docs-sdk my-docs` or `npm create docs-sdk my-docs`. |

Pages are discovered under `content/pages`. The [starter configuration](starter/docs.config.ts) shows a Solid component reference collection. For migration from named exports in `content/project.ts`, see the [configuration guide](content/pages/guide/configuration.md). Keep the project's Bun, npm, pnpm or Yarn lockfile for planning. If several root lockfiles are present, each contributes to the toolchain revision. Use `npm exec -- docs build` and `npm exec -- docs read …` from the project root.

Build and test the installable packages with `bun run test:pack`. To retain the tarballs, run `bun run build:packages` and pack into an existing output directory:

```sh
npm pack --pack-destination /path/to/output \
  --workspace @docs-sdk-dev/reader \
  --workspace @docs-sdk-dev/linker \
  --workspace @docs-sdk-dev/framework-solid \
  --workspace @docs-sdk-dev/site \
  --workspace @docs-sdk-dev/core \
  --workspace @docs-sdk-dev/typescript \
  --workspace @docs-sdk-dev/openapi \
  --workspace @docs-sdk-dev/cli \
  --workspace @docs-sdk-dev/solid \
  --workspace create-docs-sdk
```

## Release packages

Run `bun run changeset` in a PR that changes a published package. The packages share a fixed version because they pin one another and the project creator installs CLI and Solid at its own version.

On a release branch from `main`, run `bun run release:version` and open a PR with the version bumps, changelogs, Bun lockfile and regenerated CLI guides. After merging the version PR, run **Publish Docs SDK** from `main` in GitHub Actions. The default run validates the packages and prints the publish plan. Enable **Publish new package versions to npm** to publish through the `npm-release` environment and npm Trusted Publishing.

npm may accept a publish before making the version installable. Check the public registry for every package in the release before announcing the release. If a run stops after publishing part of a release, wait for npm to finish validating the accepted versions and rerun the workflow from the same release commit.

## Set up with an agent

Edit Markdown and MDX under `content/pages` with your usual file tools. Use `docs context "question" '{"version":"v2"}'` for published knowledge in a specific edition, or `docs context --package <name> --export <name> --from <directory>` for installed software. Run `docs check --changed` to locate affected editions and documentation findings. The installed CLI ships a short guide in `llms.txt` and task-specific guides under `docs/`.

## Deploy

`npx docs build` writes static files to `dist/site` (a link to the newest revision in `dist/revisions`, switched in one step). The [Deploy guide](content/pages/guide/deploy.md) covers GitHub Pages (a workflow uploading `dist/site`), Netlify, Cloudflare Pages and Vercel (copy with `cp -RL dist/site public`, which resolves the link), what each does with `404.html` and `_redirects`, and the checks to run on pull requests. `site.url` must be the root of a domain or subdomain: pages link by site path, so a URL with a path fails with `DOCS_SITE_INVALID`.

## Run the reference site

Requires Node 22.12+ and Bun.

```sh
bun install --frozen-lockfile
bun run dev
```

`bun run dev` (`docs dev [--port <port>]`) builds the site, serves it at http://localhost:4173/, rebuilds on every save and reloads open pages. Each rebuild is the same build `docs build` runs; content edits reuse the cached Web build, so they take a few hundred milliseconds on this site. A failed build keeps the last good site up and shows its error, code, file and line on every open page and in the terminal until a fix builds. Files that `docs.config.ts` imports reload too: each project revision loads in a fresh module namespace. `bun run build` publishes once.

The build generates ten documents. The component reference uses real TypeScript interfaces and runnable examples. Disclosure has English and French editions; the sidebar lists it once in the reader's edition, and the page links to its other editions. Callout overrides its section order. Embedded help replaces the complete template body. The release note uses the same template API with different data. Three API reference pages come from `content/api/components.openapi.json`. Guides use Markdown or semantic MDX.

- `docs.config.ts` combines the collections from `content/reference-collections.ts` with the policies in `content/settings.ts`. The legacy reference entry reuses both modules.
- `site` contains the sample components and examples. The Solid adapter renders static HTML and bundles exactly the examples documents declare, each loaded on demand through UI SDK Collapsible; file names follow no convention. On localhost, `?agent=1` enables the UI SDK Agent Bridge for examples. When an example is one element of its component with literal props, the preview also gets a props playground: controls generated from the prop facts (UI SDK Switch, Field and Input, Select) that start from the example's values (`exampleProps` in `@docs-sdk-dev/typescript`), render the component again on each change, and reset; the component module is bundled next to the example.
- `dist/site` points to one completed revision containing HTML, Markdown, Manifest and the example assets.

## Pages

Every Markdown or MDX file under `content/pages` is a page, as in Lenso Docs: its folder path is its scope and its file name its ID (`content/pages/guide/deploy.md` is `guide/deploy`, at `/guide/deploy/`), and its first `#` heading is its title. Frontmatter is optional YAML (parsed with `yaml`, errors naming the file and line): `description`, `order`, `title` (instead of the heading), `id` (instead of the file name), `slug` (the URL segment), `dimensions` (adds to edition folders, may not contradict them), `translatedFrom` and `references` (entity IDs, each optionally pinned to a `revision`). The default site reads two `meta` fields: `layout: home` gives a page the home layout (the site's name, the description as the lead, `actions` as buttons, the first list as cards, no outline), and every page ends with a footer linking `llms.txt`, `manifest.json` and the page's Markdown for agents. Other fields are kept in the page's `meta`, which the manifest entry and the document entity carry for themes, plugins and agents. `frontmatter` in `docs.config.ts` takes a Standard Schema (Zod, Valibot, ArkType) or a function choosing one per page; pages must match it, and its output, with defaults, becomes `meta`. A reference adds a `references` relation from the document, and the `reference-current` contract reports a missing entity or a pin older than the entity's current revision. `page-fields-known` warns when a `meta` field is one letter (two for longer names) from a field Docs SDK reads. MDX `export` metadata is not read: it would need the page's code to run. A folder's `_meta.json` takes `title` (its name in the navigation and `llms.txt`, which `site.navigation.titles` can still override) and `pages`, the file IDs and subfolder names in order; the rest follow by `order`, then title. Frontmatter and the title heading are blanked rather than cut, so diagnostics and provenance keep the file's line numbers. Mistakes fail with `DOCS_PAGE_INVALID` and the file. `discoverPages` in Core applies these rules to paths and text, without a file system. The `pages` setting in `docs.config.ts` still declares pages kept elsewhere.

`@name=value` folders give a page an edition, as in Lenso Docs: `content/pages/cli/@version=v2/@locale=fr/install.md` is the v2 French edition of `cli/install`, and a translation with another file name sets `id: install`. An edition's URL names each dimension and value as path segments, `/cli/version/v2/locale/fr/install/`, in the order of the project's `dimensions` export (default `["version", "locale"]`; others follow alphabetically). Relative links resolve within the same edition. Collection entries with `dimensions` use the same URLs.

A page with editions shows one switcher per dimension its editions differ in, in that order (`createNavigation(...).for(page).switchers`): each value links to the edition that changes only that dimension, a value without one is listed unlinked as "v1 (unavailable)", and an "All editions" list names every combination. Languages are named in their own language through `Intl.DisplayNames` ("Français"), and the labels follow the page's locale. Everything is plain links, without JavaScript. The switchers are the Editions primitive (`createEditions` in `@docs-sdk-dev/core/reader`): state (`state(page)`), actions (`switch`, and `resolve(document, context)` with `exact`, `fallback`, `entry` or `unavailable`) and framework-free parts (`editionParts`: element, attributes and text, styled by `data-slot`, `aria-current`, `data-unavailable` and `data-via`). Navigation, the Solid site and the React example all render from it, and a switcher's link always matches `resolve` for the same context.

The `editions` setting sets the publication policy, as Lenso Docs' `editions` does: `defaultVersion` and `defaultLocale` (editions with these values also answer at URLs without them, as redirects that never take a page's or a declared redirect's URL and stay out of the sitemap; `defaultEditionRedirects` in Core), `locales` (the language switcher offers each), `fallbackToDefaultLocale` (a missing translation links to the original in `defaultLocale`, labelled "Deutsch (in English)") and `entry` (default `index`: when a page is missing from a version the section publishes, the version switcher opens that version's entry page). Version switchers list the versions the page's section publishes. Mistakes fail with `DOCS_PROJECT_INVALID` and the field (`editionPolicy`).

The opt-in `urls` setting changes how edition URLs read. `urls: { editions: "values" }` leads with the values in `dimensions` order, so `/v2/fr/cli/install/`, or `/fr/v2/cli/install/` with `dimensions: ["locale", "version"]`. `omitDefaults: true` makes the short URL of a default edition canonical (`/cli/install/`, `/fr/cli/install/`), and the full URLs redirect to it. Each edition prefix answers for its sections and itself (`/fr/cli/`, `/fr/`). Links, redirects, the sitemap and `hreflang` alternates, switchers, search and the React example follow, since they all read `document.route`. Because the values come first, the build rejects a value that matches a top-level section, a generated directory or a value of another dimension with `DOCS_PROJECT_INVALID` at the page (`checkEditionRoutes`). Switching style changes URLs: `docs impact` lists the old ones in `removedRoutes`, and `redirectPairs: true` redirects every pairs-style URL to its new one. Core resolves the settings with `urlPolicy` and `routeStyle`, which `editionRoute`, `defaultEditionRedirects` and `scopeRootRedirects` accept.

`docs translations [--scope s] [--locale l] [--version v]` (operation `docs.translations`, MCP `docs_translations`) reports each original in `defaultLocale` against every other locale in `locales` (or, without it, the locales its scope publishes): `missing`, `untracked` (a translation that records no revision), `stale` or `current`, with the original's current authored revision (`translationReport` in Core). A discovered translation records the revision it was reviewed against as `translatedFrom` in its frontmatter, which becomes `translation: { from: { locale: defaultLocale }, revision }`; it needs `defaultLocale` and a `@locale=` folder other than the default. Collection entries keep using `translation`.

## Page descriptions

Pages and collection entries accept an optional `description`: one or two sentences for search results, link previews and the HTML `<meta name="description">`. It appears in the manifest entry and the document entity's data, and must be non-empty text when given. Migration carries Fumadocs `description` frontmatter into the generated pages.

## Sitemap

Set `site: { title: "Acme Docs", url: "https://docs.example.com" }` in `docs.config.ts`. The `title` names the site in page titles, the header and `llms.txt`; without one the site is called "Documentation". With a `url`, every build writes `sitemap.xml` with each page's absolute URL. It has no timestamps, so unchanged inputs still produce identical output. An invalid URL or an empty title fails the build and template plans with `DOCS_SITE_INVALID`. Without a `url`, no sitemap is written, since a sitemap needs absolute URLs. This project uses `https://docs-sdk.dev`. The editions of a page that differ only in `locale` list each other as `hreflang` alternates (`xhtml:link`), so search engines send readers to their language's edition. `localeAlternates(documents)` in `@docs-sdk-dev/core/reader` computes them for other renderers. With a `url`, each page's head also names its absolute canonical URL and the same alternates as `<link rel="alternate" hreflang>`. Every page also carries Open Graph tags for link previews (`og:title`, `og:description`, `og:site_name`, and `og:url` with a `url`). `site.image` adds `og:image`: a site path to a file in `public/` (such as `/images/social.png`, made absolute with `url`, and a build error with `DOCS_SITE_INVALID` if the file is missing) or an absolute http(s) URL.

## Navigation

Scopes nest by path, as in Lenso Docs: `reference/api/pets` sits in the `reference` section, inside an `api` folder. Top-level sections are the header's tabs and the sidebar's groups; nested scopes are folders (`<details>`) that are open only on the current page's path, so a deep reference stays short and still opens without JavaScript. `createNavigation(...).for(page).sections` gives the same tree, with each node's pages, nested nodes and whether it is on the current path, to other renderers; `groups` still lists each scope flatly. A site whose scopes are flat renders as before. Large sites set `site.navigation = { sidebar: "section" }`, like Lenso Docs' section-scoped sidebar: a page then lists its own section in full, with other sections, and folders off its path, as one link each to their first page (styled as headings with an arrow). The header tabs still reach every section. `"all"`, the default, lists every section. A scope is named from its last path segment unless `site.navigation.titles` names it (`{ reference: "API", "reference/api": "Endpoints" }`); the same names head its sections in `llms.txt`. A title, there or in `_meta.json`, can give one text per locale (`{ en: "API", fr: "Référence" }`, a `LocalizedText`): each page reads its own locale, then its language, then `editions.defaultLocale`, then the first given (`localizedText`), and `llms.txt` uses the default locale's. This site names its sample collections "Sample components", "Sample API" and "Sample releases", since they show what the presets generate rather than document Docs SDK, and its first page, the Overview, is the home page.

## Navigation on phones

As in Lenso Docs, every page writes its navigation twice: open for wider screens, and inside a closed `<details>` Menu for screens 560px wide or narrower. CSS shows exactly one, so phones start at the page's content and open the navigation with Menu, with or without JavaScript, and screen readers find a single navigation. Large sites keep both copies small, since they list only the current group (see Benchmarks).

## Syntax highlighting

The site highlights labelled code blocks (```` ```ts ````) at build time with Pierre Highlights, the engine Lenso Docs chose after measuring it against Shiki (about 20 times faster to start, a sixth of the memory). Each token carries its light and dark color, from GitHub's light and dark themes with comments darkened for contrast, so pages need no script and follow the reader's color scheme. A block in a language Pierre does not know, or whose tokens would not reproduce the source exactly, stays plain. Only the Web site is highlighted: Core's HTML, the published Markdown and agent output keep plain code. On `bench:site` with 2,500 code blocks, highlighting costs no measurable build time beyond run-to-run noise.

## Copying code

Code blocks get a Copy button when JavaScript runs. Its 0.7 KB of plain DOM code loads only on pages that have code. The button says "Copied" (or "Copy failed"), and a polite status region announces the result without moving focus. Its text follows the page's interface language.

## Previous and next

Each page ends with links to the pages before and after it in navigation order, across groups and in the reader's edition (a French page's next page is French where one exists). `createNavigation(...).for(page)` returns them as `previous` and `next` for other renderers.

## Edit links

With `site.editUrl`, a URL pattern containing `{path}` such as `https://github.com/acme/docs/edit/main/{path}`, every page links to the project file that defines it ("Edit this page"). For a guide that's its Markdown file; for a collection entry it's the file that declares the entry, such as `docs.config.ts`. A pattern without `{path}` or without an http(s) URL fails with `DOCS_SITE_INVALID`. `editSource(document)` in `@docs-sdk-dev/core/reader` gives other renderers the same path.

## Interface language

The default site's own text (skip link, navigation names, "On this page", the search dialog, example controls) follows each page's `locale`. English and French ship; other locales use English unless the project supplies labels:

```ts
export const site = { title: "Acme Docs", labels: { de: { onThisPage: "Auf dieser Seite", search: "Suchen" } } }
```

Labels for a locale come from the project's entry for that locale, then its language (`fr` for `fr-CA`), then the built-in labels, then English. An unknown label name or empty text fails with `DOCS_SITE_INVALID`. On a localized page, the Agent Bridge controls carry the localized names, such as "Requête de recherche" for the search query.

## Static files

Files under `public/` are copied to the site root byte for byte: `public/images/logo.png` is served at `/images/logo.png`. A file that would replace a generated output (`index.html`, `manifest.json`, `_redirects` and the like), sit inside a generated directory (`assets/`, `content/`, `semantic/`), or sit inside a page or redirect path fails the build with `DOCS_PUBLIC_CONFLICT`. Image links in content must name a file in `public/` or a built asset, or the build fails with `DOCS_LINK_BROKEN`. Other file links, such as downloads, are not checked. Relative file links (`![](./diagram.png)`) fail with `DOCS_REFERENCE_UNKNOWN`, which says to move the file into `public/`. `docs migrate fumadocs` reports Fumadocs images the same way: a site path such as `/images/logo.png` is a `MIGRATE_ASSET` warning to copy the file from the Fumadocs app's `public/`, and a relative image is a `MIGRATE_ASSET_RELATIVE` error. Static files have the `projection` role, so changing one makes `docs impact` recommend a rebuild.

## Not found page

Every build writes `404.html`, which Netlify, Cloudflare Pages and GitHub Pages serve for unknown URLs. It uses the site's layout, with navigation and search, so a reader who follows a dead link can still find the page. It has no canonical URL and is not listed in the manifest or sitemap.

## Redirects

When a page moves, keep its old URL working by setting `redirects` in `docs.config.ts`:

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ redirects: [{ from: "/guide/start/", to: "/guide/getting-started/" }] })
```

Each build writes a static redirect page at every `from` and lists the redirects in `manifest.json`. The page uses a meta refresh, a canonical link, `noindex` and a plain link, so it works on any static host and without JavaScript. The build also writes `_redirects`, which Netlify and Cloudflare Pages read to answer old URLs with a real 301; other hosts serve the static pages, which return 200. `from` is a site path; `/guide/start` and `/guide/start/` are the same. `to` is a route the build publishes, optionally with a `#fragment`, or an absolute `http(s)` URL. The build fails with `DOCS_REDIRECT_INVALID` if a redirect would hide a page, repeat a `from`, or point at a route that does not exist.

Each section and folder also answers at its own URL: `/components/` redirects to its first page in navigation order, the page its header tab links to, in the default edition where `editions` names one. A page or declared redirect at that URL takes precedence. `scopeRootRedirects(documents, policy, taken)` in Core computes the same redirects for other publishers.

Builds and `docs validate` also check every site-absolute link in the content, including relative links after they resolve to routes. A link to a page path (one ending in `/` or without a file extension) must be a page route or a redirect. A link into the published Markdown (`/content/...`) must name a published file. A `#fragment`, on a page link or on its own, must name a section or heading of that page. Otherwise the build fails with `DOCS_LINK_BROKEN`, naming the source file and line. Other files, such as images, downloads and `/robots.txt`, belong to the host and are not checked. Fragments on links through a redirect are not checked either. `docs validate` also checks the `site` settings a build would reject (`url`, `title`, `editUrl`, `image`) with `DOCS_SITE_INVALID`; `site.labels` are checked by the web adapter when it renders, so only a build reports them.

The "On this page" list comes from `pageOutline(document)` in `@docs-sdk-dev/core/reader`. It lists the titled sections, then the shallowest headings inside each, nested under the section; a guide with one untitled section lists its own headings. Other renderers can use the same function.

Headings inside sections get GitHub-style anchors (`## Install the CLI` → `#install-the-cli`; repeats become `-1`, `-2`), which is what Fumadocs and most Markdown hosts produce, so migrated links keep working. Fumadocs' custom anchors work too: `## Install the CLI [#install]` reads "Install the CLI" with the anchor `#install` (letters, digits, `_` and `-`). An anchor that appears twice on a page, such as a `### Props` heading inside the `props` section, fails with `DOCS_ANCHOR_DUPLICATE`, since links to it would be ambiguous.

`docs impact` lists the former public paths of removed pages and redirects in `removedRoutes`, including their mount prefix. In a pull request (`--against` the base build), these are the links the change would break. The Markdown report lists them first. For an unchanged mount, declare redirects using publication-relative paths. When the mount changes, configure redirects for the former mount on the host. `docs migrate fumadocs --write` generates `migratedRedirects` for URLs that changed, next to `migratedPages`.

## Read and edit

```sh
bun run docs read '{"scope":"components","id":"disclosure","dimensions":{"locale":"en","version":"v1"}}' props

snapshot=$(bun --silent run docs inspect components | jq -r .snapshot)
request=$(jq -cn --arg snapshot "$snapshot" '{
  schemaVersion: 1, binding: "components", expectedSnapshot: $snapshot,
  operation: {type: "section.move", section: "props", before: "examples"}
}')
plan=$(bun --silent run docs plan "$request")
printf '%s\n' "$plan"
plan_id=$(printf '%s' "$plan" | jq -er .planId)
bun run docs preview "$plan_id" 0 25
bun run docs apply "$plan_id"
bun run build
```

The proposed move changes two editions. The report identifies the pages with custom ordering and replacement body. Plans validate candidate output and save exact candidate bytes. Apply checks the captured project revision and target bytes under a cooperative lock, then replaces the JSON atomically. A repeat apply reports the candidate already current. Rebuild publishes the source change separately.

Use `createReader(manifest, readText)` to consume artifacts in a CLI, application or agent service. `reader.read(identity, sectionId)` loads only the selected artifact and returns `null` when the edition or section is absent. `reader.resolve(identity)` explains a miss: `not-found`, or `unsupported-context` with the editions that exist.

## Query the semantic model

Each build also writes a sharded semantic index under `semantic/`, listed in `manifest.semantic`. It holds typed entities with stable IDs, context variants, revisions and provenance, and the relations between them. Documents and sections are always entities. The component reference preset adds components, props, source symbols and examples extracted from TypeScript source. Plain Markdown pages need nothing extra.

| Entity | ID | Context |
| --- | --- | --- |
| Document | `document:components/disclosure` | One variant per edition, such as `locale=fr,version=v1` |
| Section | `section:components/disclosure#props` | Same as its document |
| Component | `component:components/disclosure` | Edition dimensions except `locale` |
| Prop | `prop:components/disclosure#title` | Same as its component |
| Source symbol | `symbol:site/disclosure.tsx#Disclosure` | Same as its component |
| Example | `example:site/disclosure-example.tsx` | Same as its component |

```sh
bun run docs entity component:components/disclosure '{"version":"v1","locale":"fr"}'
bun run docs trace 'section:components/disclosure#props' '{"version":"v1","locale":"fr"}'
```

`entity` resolves the variant for a context and lists its relations. `trace` follows `derivedFrom` and `contains` from a section to the props and symbol it was generated from, with each one's data (such as a prop's type and required flag) and its file, revision and line range. A request matches a variant when every dimension the variant declares is equal; extra dimensions are ignored. A miss returns `unsupported-context` with the available contexts, and equally specific matches return `ambiguous`. There is no silent fallback.

The index is split by subject, the entity ID without its type and `#` fragment, so a document, its sections, a component and its props share one shard, and each source file and example has its own. A shard holds its entities, every relation that touches them, and its provenance records once.

In code, `createSemanticLoader(manifest.semantic, readText)` from `@docs-sdk-dev/core/reader` provides async `entity`, `resolve`, `relations` and `trace`, reading only the shards a query reaches; `loadAll()` reads every shard for full scans. `createSemanticReader(index)` offers the same queries synchronously over a complete in-memory index. Neither needs a build toolchain. Templates and presets connect generated content to entities with `derivedFrom` on a fragment, and providers contribute entities through an entry's `entities` field. Conflicting facts for one variant, relations to unknown entities and malformed IDs fail the build with `DOCS_ENTITY_CONFLICT`, `DOCS_RELATION_UNKNOWN` or `DOCS_ENTITY_INVALID_ID`.

## Search and retrieval evaluation

Every page of the default site has a search box in the header, built from UI SDK `Dialog` and `Command`. It opens with a click or Cmd/Ctrl+K, ranks sections from the site's static search index (below), and moves to the chosen section; Escape closes it and returns focus to the trigger. It searches the page's edition: a French page offers French editions and pages without editions, and pages without a locale use their language. The Dialog and Command mount on startup. The first query loads the search engine and index shards. Example previews load on pages that have them. Without JavaScript the search box is hidden rather than dead. On localhost, `?agent=1` connects the UI SDK Agent Bridge (`window.docsAgent`) before anything mounts and mounts search at once, so an agent can open the "Documentation search" dialog, call `setQuery` on "Search query", read the highlighted result's route as the command's `value`, and `run` it. The bridge allows only previews, the dialog and the command; nothing on the site changes data.

Each build writes `search.json`, a BM25 index over section editions, and `manifest.search` points to it. The site's search box reads a separate, static index instead, as Lenso Docs does: ZBSearch shards under `search/<locale>/` (or `search/all/` for a site in one language), built from the same section text with `searchRecords`. It fetches the dictionary and only the shards a query needs, so the first query stays small however large the site grows, and nothing is parsed up front. Titles count most, then headings and subheadings, then descriptions and body text; results keep only editions compatible with the page and point at the closest subheading, as `docs.search` does. `search.json` stays whole and is what agents, `docs.search` and `docs eval` rank with, so its scores and the retrieval baseline do not depend on the site's index. `docs search <query> [context-json]` (operation `docs.search`, MCP tool `docs_search`) returns ranked sections with their section and document IDs, route, snippet and sources, so an agent can go from a question to `docs_read` or `semantic_trace`. When a result names a subheading, `docs read <identity-json> <section> <heading>` (`docs.read` with `heading`) returns only that heading's part of the section, through its deeper headings. Heading reads support both ATX (`##`) and setext (underlined) headings. A context filters editions: a French question never gets an English page, and pages without editions always match. Tokens cover every script and split camelCase. A page description counts toward the page's first section at twice body weight, so page-level questions reach it. Query words of four or more letters also match longer indexed words at half weight ("install" finds "Installation"), and each query word counts once per section, at its best match, so a long page holding "reads", "reader" and "readtext" does not score "read" three times; there is no language-specific stemming, so ask in the language of the edition. A query leaves out the function words of its locale's language ("how", "do", "the"; "comment", "la"), from built-in English and French lists, and without a locale it uses English; negations and "have" stay, and a query of only function words keeps them. The site's search box applies the same rule. Ranking is per section. When a heading inside the ranked section shares the most query words, the result's `route` targets that heading's anchor and `subheading` names it. "theme colors" opens `/guide/setup/#configure-the-theme`, not the top of the section.

`content/evals/retrieval.json` holds questions with the section that answers each one and, optionally, the source that section must cite. `docs eval` reports recall@k, mean reciprocal rank and citation correctness, and fails when recall falls below `minimumRecall` or a citation is wrong. Checks are deterministic; no model scores answers. CI runs it after the build. The sample set has thirty-three questions in English and French, including four about the API reference, two about the CLI reference and sixteen that only the site's own guides or CLI reference answer; recall is 1.0 and MRR 0.98 at k = 3. Before queries left out function words, MRR was 0.96: long guides outranked reference sections on words such as "how" and "the". Its first run failed on "Can the disclosure be opened with the keyboard?" because the accessibility text never said "keyboard", a documentation gap that was fixed in the content.

## Analyze the impact of a change

Each build records the project snapshot it was made from in `manifest.snapshot` and writes `dependencies.json`, which maps every source file to the entity variants whose provenance names it. The host keeps the complete file map of the last local build in `.docs-sdk/snapshot.json`; published output does not list every project file.

```sh
bun run build
# edit site/disclosure.tsx
bun run docs impact
```

`impact --files` compares the project with that snapshot and follows `derivedFrom` and `contains` backwards from the changed files, matching edition contexts. A change to the Disclosure source reports both Disclosure editions and the sections, component, props and symbol it reaches. A change to the French note reports only the French props section. Every document lists the files that caused it.

By default `impact` runs in semantic mode: it compiles the current project and compares it with the published semantic index fact by fact, using each variant's data rather than its revision (revisions include the whole file's revision). Editing one response description in an OpenAPI spec reports only that operation's Responses section and its `api` entity, where file attribution would mark every operation in the file. Changes the project definition causes indirectly, such as a helper it imports, are found the same way, and new facts are reported as `added`. A changed document title or route, or an added or removed page, sets `navigation` and recommends rebuilding all pages, since every page lists them. If the project does not compile, `impact` falls back to file attribution and says why. `docs impact --files` runs file attribution only.

`docs impact --against <dir>` compares with another build's published directory instead of the last local build, for example the base branch's `dist/site` in a pull request job. It needs no local file map: file changes come from the source revisions that build published in `dependencies.json` and its lockfile revision, and inputs it did not record, such as `site/style.css`, are listed under `unchecked` rather than assumed unchanged. This mode is semantic only. Add `--format markdown` for a table of pages, editions, sections and causes instead of JSON. This repository's CI builds the base branch in a git worktree on every pull request and appends that report to the job summary; the step is informational and needs no extra permissions.

In file attribution, changes the index cannot attribute are never reported as harmless. The lockfile and `package.json` (`toolchain`), `docs.config.ts` (`project`) and any unattributed code or JSON file (`unknown-effect`) make the report `conservative` with `rebuild-all`. `site/style.css` (`projection`) changes rendered output only. Other unattributed files report `no-dependants`. The report explains what is stale; builds still rebuild the whole site.

Rebuilding unchanged inputs reproduces the same build revision and manifest bytes. The revision covers the web adapter's output too (its renderer, client chunks and stylesheet), so upgrading or editing the adapter publishes a new revision even when the content is unchanged.

## API reference from OpenAPI

`apiReference({ id, scope, spec }, read)` from `@docs-sdk-dev/openapi` turns an OpenAPI 3 document in JSON, or YAML when the file ends in `.yaml` or `.yml`, into one page per operation, in document order. Page IDs are the kebab-case `operationId` and titles are its summary. Each page has Overview, Parameters, Request body and Responses sections; empty ones are omitted. Request and response body schemas get a field table (type, required, description), one per schema. Fields of an inline object follow their parent as `address.street` (or `links[].href` for an array of inline objects) and are `field` entities too; referenced schemas keep their own table. An operation, parameter or field the spec marks `deprecated: true` carries `deprecated: true` in its entity data and reads **Deprecated.** on the page. A media type's `example` and `examples` (references to `#/components/examples/<Name>` followed) are kept as `examples` on the request body or response and printed as code blocks; `externalValue` examples are left out. `security` (the operation's, else the document's) resolves each scheme in `components.securitySchemes` into `security` alternatives on the `api` entity, and the Overview states it: `Authentication: \`publisherToken\` (HTTP bearer).`; `security: []` reads `Authentication: none.`

For a large API, give each tag its own navigation group: declare one `apiReference` per tag with its own `scope` and `tags: ["pets"]`, and the same `entityScope` so `api`, `schema` and `field` entities stay shared rather than copied per group. An operation with several tags appears in each of their groups; `tags: [], untagged: true` collects the operations without tags. A listed tag that matches no operation is `DOCS_OPENAPI_INVALID`.

```ts
const pets = apiReference({ id: "pets", scope: "reference/pets", spec, tags: ["pets"], entityScope: "reference" }, read)
const store = apiReference({ id: "store", scope: "reference/store", spec, tags: ["store"], entityScope: "reference" }, read)
``` The provider reads JSON with TypeScript's JSON parser and YAML with the `yaml` package, keeping source positions either way, so every entity records the line it was declared on:

| Entity | ID | Relations |
| --- | --- | --- |
| Operation | `api:reference/updateComponent` | `requires` its request schema, `references` its response schemas |
| Schema | `schema:reference/ComponentInput` | `contains` its fields in order |
| Field | `field:reference/ComponentInput#deprecated` | |

Sections are `derivedFrom` the operation and schemas, so `trace`, `impact` and contracts work as they do for components: editing the spec reports the API pages built from it. Semantic impact reports exactly the operations whose facts changed; file attribution (`--files`) marks every operation in an edited spec. Operations need an `operationId`, since it is the stable identity. Schema references resolve to `#/components/schemas/<Name>` in the same file, the same pointer in another project file (`shared.yaml#/components/schemas/Pet`), or a whole file holding one schema (`models/Tag.yaml`, named `Tag`). Paths are relative to the file that holds the reference, and schema and field entities cite the file they are declared in, so editing a shared schema file reports the operations that use it. Parameters, responses and request bodies may refer to `#/components/parameters|responses|requestBodies/<Name>` the same way, and the operation's `api` entity cites each component it reached. Types show composition: `oneOf`/`anyOf` as `A | B`, `allOf` as `A & B`, enums and `const` as literals, and 3.0 `nullable` as `| null`. A schema composed with `allOf` lists the fields of its members (references followed) and then its own, each citing the file it is declared in. URLs, paths outside the project, other pointers and two different schemas with one name are reported with `DOCS_OPENAPI_REF` rather than guessed. Malformed YAML and duplicate keys fail with `DOCS_OPENAPI_INVALID` and their line, as does a YAML root that is not a mapping.

## Projection completeness

Every build records what each target could not express, instead of losing it silently. Raw HTML in Markdown content (`<details>`, an inline `<br>`) stays in the Markdown output but the web sanitizer removes it, so it is a `warning` loss for `web` with its source line. An interactive example appears in Markdown as its description and source only, an `info` loss for `markdown`. Losses appear in the section's semantic data, in each manifest document entry (`losses`, with the section) and, for warnings, as `projection-complete` contract findings, so the usual severities, reasoned exceptions and `check --changed` apply. The sample site has three `info` losses (its interactive previews) and no warnings.

## Migrate from Fumadocs

`docs migrate fumadocs [source] [--scope docs]` (operation `docs.migrate`, MCP `docs_migrate`) compiles a Fumadocs content folder (default `content/docs`) into a migration plan without writing anything:

- **pages** in Fumadocs navigation order from each folder's `meta.json`, including `---Section---` separators, `...rest` and `!excluded` items, each with a stable scope and ID, title, original URL, new route and the line where its body starts after frontmatter;
- **redirects** for every URL that changes, such as `/docs` to `/docs/index/`;
- **diagnostics** with file and line for everything that does not carry over: each MDX component without a projection (such as `<Cards>`, or a `<Callout>` with an unknown type), imports and expressions (an import of only built-in components from `fumadocs-ui/components` is removed instead, as an info fix), frontmatter that is not plain `key: value`, fields with no Docs SDK equivalent yet (`title` and `description` carry over), links and reference definitions that need to name the source file (with the proposed target; links are read from the syntax tree, so text in code is never treated as a link), unknown links, unlisted pages and duplicate IDs.

`inspectMdx` in Core reports MDX constructs with the same rule compilation uses, so the plan cannot promise a page will compile when it will not. A sample plan for `tests/fixtures/fumadocs` maps five pages and one redirect with no errors: two warnings (a `tags` list in frontmatter and a link to rewrite) and an import to remove. `docs migrate fumadocs [source] --write` (operation `docs.migrate.apply`, a write) then writes the ready pages to `content/pages/<scope>`, where they are discovered without registration: each with its title and description as frontmatter and link fixes applied, a `_meta.json` per folder keeping the Fumadocs order, and a `redirects.ts` to spread into the project's `redirects`. Pages with errors are skipped, and so are pages that link to them, since they would not compile; the result lists each with its reason. The files are staged under `.docs-sdk/` and moved into place with one directory rename into a target that must not exist, so a failure leaves nothing behind and a repeat refuses with `DOCS_WRITE_CONFLICT`. For the fixture this writes all five pages, which then build, with the Tabs as labelled panels and the changelog link resolving to the migrated Installation page.

## Documentation contracts

Contracts are checkable promises about the documentation, evaluated against the semantic model. Each finding names the rule, the entity variant and the source evidence (file, revision and line).

| Contract | Applies to | Default |
| --- | --- | --- |
| `component-documented` | A section is derived from the component | error |
| `component-has-example` | An example demonstrates the component | warning |
| `prop-has-description` | The prop has a JSDoc description | warning |
| `api-documented` | A section is derived from the API operation | error |
| `field-has-description` | The API schema field has a description | warning |
| `projection-complete` | Every target can express the section's content | warning |
| `translation-current` | A translated edition was made from its source edition's current authored text | warning |
| `reference-current` | Every entity a page references exists, and a pinned revision is current | warning |
| `page-fields-known` | A page's own frontmatter fields are not misspellings of the fields Docs SDK reads | warning |

Set `contracts` in `docs.config.ts` to change a severity (`error`, `warning` or `off`) or add exceptions. An exception names an entity or variant and requires a reason; one that waives nothing is reported so it can be removed. This project raises `prop-has-description` to an error.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ contracts: {
  "prop-has-description": { severity: "error" },
  "component-has-example": { exceptions: [{ entity: "component:components/internal", reason: "Not public." }] },
} })
```

### Translations

A translated edition names the edition it translates and the revision it was made from:

```ts
{ id: "disclosure", title: "Disclosure (français)", dimensions: { version: "v1", locale: "fr" },
  translation: { from: { locale: "en" }, revision: "71b13f94…" }, data: { … } }
```

`from` lists only the dimensions that differ; the rest come from the translated edition. The revision is the source document's `authored` value in the semantic index (`bun run docs entity document:components/disclosure '{"locale":"en","version":"v1"}'`). It covers the title, description, and every section artifact that people wrote, and leaves out content generated from code: extracted props and examples are rendered from the same source in every locale, so changing a component does not mark its translations stale. When someone edits the English prose, `translation-current` warns on the French edition and gives the new revision to set after the translation has been reviewed. A missing source edition is also a finding.

Builds fail on an unwaived error with `DOCS_CONTRACT_FAILED` and the source line, and publish `contracts.json` for agents. `bun run docs check` checks the current project without building the site. `bun run docs check --changed` checks only the entities whose facts changed since the last build, including ones the changes add, and the translations of documents they reach; if impact cannot compare facts it checks everything. Both exit with status 1 on failure. `checkContracts(index, reader, { contracts, config, only })` runs the same checks in code, including custom contracts.

## Operations

Every command is an operation with a published contract: a versioned ID, an input and output schema, an effect (`read` or `write`), the state it changes (`sources`, `output` or `host-state`) and whether a repeat is safe. The CLI, SDK callers and agent tool adapters run the same operations.

The site's CLI section is generated from the same registry and from the command table in `packages/cli/src/commands.ts` (which also builds the usage line): a page per operation with its commands, MCP tool name, effect and input fields, each derived from an `operation:cli/<id>` entity that cites the lines declaring it, so `trace` and `impact` reach it. `content/cli-reference.ts` defines that collection.

| Operation | Effect | Changes |
| --- | --- | --- |
| `docs.build` | write | output, host state |
| `template.apply` | write | sources |
| `template.plan` | write | host state (saved plan) |
| `docs.validate`, `template.inspect`, `docs.read`, `semantic.entity`, `semantic.trace`, `docs.impact`, `contracts.check` | read | nothing |

```sh
bun run docs operations
bun run docs op semantic.trace '{"id":"section:components/disclosure#props","context":{"version":"v1","locale":"fr"}}' --allow read
```

`docs operations` lists the contracts for discovery. `docs op <id> <input-json>` returns an envelope with `status` (`ok`, `invalid`, `denied` or `error`), the `result`, structured `diagnostics` and a request digest. `--allow read` denies write operations, which a read-only agent should use. Input that breaks the schema returns field-level `DOCS_OPERATION_INPUT` diagnostics, and a result that breaks the output schema is reported rather than returned. Every request to an operation that changes state, including denied and rejected ones, is appended to `.docs-sdk/audit.jsonl`. The original commands (`docs build`, `docs plan`, …) run the same operations and print the result alone. In a terminal, `build`, `validate` and `check` print text, and errors read as severity, code and `file:line` followed by the message and the source line it names. A pipe gets JSON, so scripts and agents see the same output as before; `--json` or `--format json|text` chooses explicitly. `docs op` always prints the JSON envelope.

### Agent guide

`docs guide` prints the shipped agent guide (`llms.txt`). Use `docs guide --advanced` to inspect every operation's effects and schema.

### Connect an agent over MCP

`docs mcp` exposes Context and Check. `docs mcp --advanced` serves the complete set of operations as Model Context Protocol tools on stdio. It implements the tools and resources parts of the protocol (`initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`, `resources/read`) and negotiates protocol versions 2024-11-05 through 2025-11-25. Each published document edition is a read-only `text/markdown` resource at `docs://site/<its Markdown path>`, named by its entity variant (`document:guide/getting-started`) and titled with its edition, so clients can attach whole pages as context. Each semantic subject is also an attachable JSON resource with its entity variants, provenance and relations at `docs://semantic/<encoded subject>`, including in model-only publications. Only listed URIs can be read, and before the first build the list is empty. Tool names replace dots with underscores (`semantic.trace` becomes `semantic_trace`). Each tool carries its operation's input schema, an output schema when the result is always an object, and annotations from its contract (`readOnlyHint`, `idempotentHint`).

The server is read-only by default and lists only tools that change nothing. `--allow read,write` adds `template_plan`, `template_apply` and `docs_build` for a development agent. A call to a tool the server does not offer is refused and, if it would change state, audited. Use `--root` when the client cannot set the working directory, and point the client at the project's installed `docs` binary rather than `npx docs`, which could resolve an unrelated package outside the project:

```json
{
  "mcpServers": {
    "docs-sdk": { "command": "/path/to/project/node_modules/.bin/docs", "args": ["mcp", "--root", "/path/to/project"] }
  }
}
```

`docs mcp --remote <site-url> [--pin <inventory-sha256>]` serves a deployed static site instead, with no project, build or project code. The URL is where the site is served, including its mount path. Tools `docs_search` (ranked with the published `search.json`), `docs_read` (document, section or heading) and `docs_context` (a question, optionally from one of the site's pages) are always offered; `semantic_entity` and `semantic_trace` appear when the site publishes a semantic index. Markdown editions and semantic subjects are resources. Every file is verified against the size and SHA-256 in the site's `artifacts.json`, results carry the `inventoryRevision`, and only the files a call needs are fetched, cached in memory by digest. With `--pin`, a different active publication fails every call with `DOCS_REMOTE_PIN_MISMATCH`. `serveRemoteMcp({ url, pin })` and `createRemoteMcpServer` from `@docs-sdk-dev/cli` are the library forms. `tests/remote-mcp.test.ts` serves a built site under a mount path on a local HTTP server.

```json
{
  "mcpServers": {
    "acme-docs": { "command": "npx", "args": ["-y", "@docs-sdk-dev/cli", "mcp", "--remote", "https://docs.example.com/", "--pin", "<sha256>"] }
  }
}
```

With Claude Code: `claude mcp add acme-docs -- npx -y @docs-sdk-dev/cli mcp --remote https://docs.example.com/`.

Tested with Claude Code 2.1.325 as the client, loading only this server with `--mcp-config` and `--strict-mcp-config`. It connected, listed the seven read-only tools and answered from `semantic_trace` and `docs_read` with correct facts, line numbers and a verbatim French section. Other clients have not been tested.

In code, `execute(root, request, allow)` from `@docs-sdk-dev/cli` runs a host operation, and `executeOperation`, `defineOperation` and `describeOperations` from `@docs-sdk-dev/core` define and run your own.

## React

`examples/react` renders a documentation page with React 19 (`react-dom/server`) from Docs SDK's published contracts alone: navigation and editions from `createNavigation` over the manifest, and a component's props table from the semantic index through `createSemanticReader`. It depends on `@docs-sdk-dev/core`, `react` and `react-dom`, and on no Solid package, which shows Core does not depend on Solid. It is an example, not a published adapter; a React Docs Framework package would build on the same reader API.

## Site theme

Configure presets, semantic tokens, appearance, density and contrast in `site.theme`. The [configuration guide](content/pages/guide/configuration.md#configure-the-site-theme) includes the token reference and the migration for full replacement stylesheets. Run `bun run docs dev --root tests/fixtures/theme-site` to try a local preset, an article header slot and an additive stylesheet together.

## Verification

```sh
bun run check
bun run test
bun run test:pack
bun run build
bunx playwright install chromium
bun run test:browser
bun run bench 1000
bun run bench:site 100 1000
```

To compare the existing appearance across two static builds, run `bun run test:theme-visual <baseline-site> <candidate-site> <screenshot-directory>`. It compares the desktop home, dark component reference and mobile guide in the same browser and saves both captures for each page.

`bench:site` copies the sample project, adds generated Markdown pages, and times each phase of a real build: capture, project load, compile, Vite builds, rendering with indexes and writes, and a full publish. At 1,000 generated pages on an Apple M2 Pro (10 cores, 16 GB, Node 26), a full publish took 1.7–2.3 s after writes were batched and navigation grouped once per build, down from 4.0–5.9 s; runs vary with machine load, so compare ranges. The `bench` script reports Core compile time, warm fragment-cache reorder time, semantic index build, shard and query time, impact analysis time, exact section-read time, process RSS and built asset sizes. The warm measurement runs within one process. The local CLI builds the whole site and reuses parsed fragments across the before/after candidate compilation.

Use `bun run bench:site --sidebar all 100 1000` and `bun run bench:site --sidebar section 100 1000` to compare the same generated documents under both sidebar settings. The default is 100 pages per folder. Add `--group-size 1000` to measure one large folder. Each result reports uncompressed bytes across all document HTML files (`htmlBytes`), their combined sidebar markup (`sidebarBytes`), and the largest single sidebar (`largestSidebarBytes`). Sidebar bytes include both the desktop and mobile menus.

Every page carries its navigation in its HTML, so it reads without JavaScript. Listing every page on every page makes a site grow with its page count squared, so large sites should set `site.navigation.sidebar` to `"section"` (see Navigation): each page then lists its own section and path in full and every other section or folder as one link. Measured with `bench:site`, which uses that setting and puts 100 pages in each folder: at 2,500 pages a page is about 13 KB and the site about 81 MB, where listing everything made them 122 KB and 342 MB; a full publish takes roughly 3–5 s at 2,500 pages and 6–10 s at 5,000 (runs vary with machine load), against 8.7 s and 21.7 s listing everything. Splitting a very large scope into nested scopes keeps each folder short. Set `site.navigation.sidebar` to `"window"` when a folder has many pages or subfolders, or the site has many top-level sections. It shows 20 siblings at a time with links to the neighboring groups and both ends. Choose `"auto"` to switch from the full directory to this windowed layout when navigation passes 100 distinct pages.

`bun run bench:search 100 1000 10000 50000` measures site search at scale for synthetic pages of a title and a short paragraph. It compares the static index the search box uses (what its first query fetches) with loading a whole BM25 index, as the search box did before:

| Pages | Static index, first query | Gzipped | Whole index | Gzipped | Whole index, parse in browser |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 77 kB | 5 kB | 660 kB | 38 kB | 7 ms |
| 10,000 | 353 kB | 7 kB | 6.7 MB | 370 kB | 76–93 ms |
| 50,000 | 1.7 MB | 22 kB | 33.9 MB | 1.85 MB | 544–965 ms |

Synthetic text repeats more than real prose and compresses better, but the trend holds: the static index's first query grows slowly and needs no parsing up front. The first query also downloads the search engine, which subsequent queries reuse.

## Web build cache

The Solid renderer and client bundle do not depend on page content, so builds and template plans reuse them from `.docs-sdk/cache/web`. A cached build is reused only when the lockfile revision, the adapter, the declared examples and every source module the previous build bundled are unchanged; the build records each bundled module's digest, including files an example imports, such as `site/card.tsx`. Any edit is a miss. Entries are named by their sources, so reverting an edit or switching back to a branch hits again. Vite loads only on a miss. `docs build` reports `webCache` as `hit`, `miss` or `off`, and `DOCS_SDK_WEB_CACHE=off` disables the cache. On the sample site a cached build takes 605–635 ms against 772–796 ms without it, and published output is byte-identical.

## Implementation scope

The default Web adapter pins Solid 2 and UI SDK. Template edits cover `section.move` in registered JSON. The host conservatively snapshots project files and membership for validation. This can invalidate a plan after an unrelated edit. It protects cooperating SDK writers and checks the target again before the atomic rename.

Project components declared with `defineComponent` in `docs.config.ts` (literal props, a required Markdown projection, an optional Solid `web` module mounted as an island) work in any MDX page; see `docs/mdx-components.md`. Semantic MDX supports plain Markdown, `<Callout>` with an optional `type` (`note`, `info`, `warning`/`warn`, `danger`/`error`, `tip`/`success`/`idea`) and `title`, `<Steps>` of `<Step>` items, `<Tabs>` of `<Tab value>` items (with an optional literal `items` array), `<Cards>` of `<Card title href? description?>`, `<Accordions type?>` of `<Accordion title>`, `<Files>` trees of `<Folder name defaultOpen?>` and `<File name>`, and `<TypeTable type={{ … }} />`, projected to a labelled blockquote, an ordered list, labelled panels, a list of links, labelled panels, nested lists and a props table in every target. TypeTable's `type` is read as an object literal of names to literal `description`, `type`, `typeDescription`, `default`, `required` and `deprecated` without being evaluated; variables, calls, spreads and substitutions stay unsupported. A Card's `href` is checked and migrated like any link. A code block with a `title` in its meta (```` ```ts title="docs.config.ts" ````) keeps the meta in Markdown and shows the title as a caption on the web. Tabs keep all of their content; only switching between panels is not projected. Unknown JSX and executable MDX require an explicit projection. Interactive Solid examples are the modules entries declare, with readable source and descriptions. The source extractor covers exported functions or consts (arrow or function expressions, or `Component<Props>`-typed) with a local props interface or object type alias; props from interfaces in other modules are not read. Public npm publishing, cross-process incremental builds, and broader MDX and source adapters are later milestones.

The Disclosure sample and template behavior regressions derive from [Lenso Docs](https://github.com/LioRael/lenso-docs). Its license is included. The implementation follows the [Docs SDK design](https://chatgpt.com/space/page_6b07035d9cbc8191b93247f70bf02c11).

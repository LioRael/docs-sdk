---
dimensions: { locale: en }
description: "Check runtime requirements, package versions and the framework boundary before installing."
---

# Runtime and package compatibility

The CLI and Site build require Node.js 22.12 or later. The Astro adapter requires Node.js 22.23.4 or later. Use your existing package manager to install Docs SDK. The repository uses Bun for workspace development. The table lists the runtime requirements for npm 0.8.1. Check the peer dependencies of your installed release before upgrading.

| Consumer             | Runtime boundary                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Static Site          | Build on Node and deploy to static hosting. Solid 2 is the default. Select React with `site.renderer` in 0.5.0 or later.                       |
| Site SSR             | A Node process serves the built site with `docs start`. Build with `docs build --ssr` on a distribution that includes these commands.          |
| Solid Framework      | Use `solid-js@2.0.5` and the matching `@solidjs/web@2.0.5` for Web rendering.                                                                  |
| React Framework      | Use React and React DOM `^19.3.1`. The application owns routing and layout.                                                                    |
| Next.js              | Use Next.js `^16.4.6` with the React peers above. App Router supports static and request-time rendering.                                       |
| Astro                | Use Astro `^7.4.14` with Vite `8.4.1`. See [Astro integration](/framework/hosts/astro/) for static routes, request-time rendering and islands. |
| Custom host          | Use the portable Reader with your own byte access and SHA-256 implementation. A host built with React can read the same publication.           |
| Node consumer        | The Reader's Node subpath resolves installed documentation relative to the importing module.                                                   |
| Compiler or provider | Core handles framework-independent facts and projections. Install the TypeScript or OpenAPI provider only when the input requires it.          |

The Site can mount declared Solid, React, Vue or Svelte component islands with the appropriate framework dependencies. The rest of the page continues to use the Site renderer. A framework island is a narrower integration than a complete host adapter.

The Solid and React Frameworks both expose `/experience` for document surfaces, `/search-dialog` for command search and `/access` for account and access states. Astro’s static build emits public routes and artifacts. Use a server adapter when the application must resolve a request’s authorization or choose a conditional document from its URL. An embedded help panel can use the portable projection of a native page inside the host’s layout.

## Verify the installed distribution

This manual describes the current source distribution. Registry releases can lag the source or differ by package. Check the app adapter or Reader by name before installing it, and confirm the relevant entry in the exact release. From the consuming workspace, use the installed package guides and public declarations for API details.

```sh
npm view @docs-sdk-dev/reader version
npm view '@docs-sdk-dev/core@<installed-version>' exports --json
node --input-type=module -e 'console.log(import.meta.resolve("@docs-sdk-dev/reader"))'
```

Substitute the package you plan to use for Reader in the first command. For a package or entry unavailable from your registry, use a matching workspace checkout or a complete set of locally built tarballs from the same source revision. The [public module index](/reference/api/module-index/) covers this source tree. `docs guide` describes the installed CLI.

## Compare the published and source contracts [#release-behavior]

The npm baseline verified here for Core, CLI, and Site is 0.8.1. The source packages also declare {{docsSourceVersion}}. Matching version numbers do not mean matching APIs: the checkout can include unpublished changes. The comparison below covers only the listed scenarios. Select all runtime packages from one distribution and check the exports of the package you installed.

For npm 0.8.1, check the installed types before copying these examples from the source reference.

- The compiler returned by `createCompiler()` and used by `project()` now has `describe`. The published compiler lacks this method.
- On 0.8.1, use `createSourceCache().begin().getDeclaration(key)` and `saveDeclaration(key, extraction)`. Only the source checkout supports `loadDeclaration(persistentKey)` and a third argument to `saveDeclaration`.
- `SiteSsrInput` now includes `requestOnly`. Omit this field on 0.8.1.

| Task                        | npm 0.3.0                                                           | npm 0.4.0                                                            | npm 0.8.1 and source                    |
| --------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------- |
| Edit a Markdown draft       | Use `@docs-sdk-dev/core/edit` with a ContentStore.                  | The same entry supports the checked edit and revision-conflict flow. | Same as 0.4.0.                          |
| Read a publication          | Use an available Reader entry such as `@docs-sdk-dev/core/reader`.  | Use the standalone `@docs-sdk-dev/reader`.                           | Same as 0.4.0.                          |
| Check authored pages        | `docs check --json` reports the source location of an invalid link. | Same pass status and invalid-link diagnostic.                        | Same as 0.4.0.                          |
| Serve a built Site          | Use the static output. The CLI has no `docs start` command.         | Static output and request-time Site SSR with `docs start`.           | Same as 0.4.0.                          |
| Edit locally with Workbench | Not available.                                                      | `docs dev --workbench`.                                              | Same as 0.4.0.                          |
| Publish a WebMCP page       | Not available.                                                      | `publish.webMcp()` from `@docs-sdk-dev/node/config`.                 | Same as 0.4.0.                          |
| Render the Site with React  | Not available.                                                      | Not available. The creator rejects `--renderer`.                     | `--renderer react` and `site.renderer`. |

The 0.5.0 release includes the [Astro adapter](/framework/hosts/astro/) and the React Site renderer. To try a source-only capability, build tarballs from one checkout with `bun run release:pack <directory>` and install every Docs SDK package your project uses from that directory. The [pending changesets](https://github.com/LioRael/docs-sdk/tree/main/.changeset) track unpublished changes.

The comparison installs the exact 0.3.0, 0.4.0, and 0.8.1 registry tarballs in clean projects, checks their integrity in the npm lockfile, and runs the same fixtures with the workspace build. It checks a Markdown edit with retained line endings and a stale write, a pinned public revision, configuration exports, the development Workbench route, `docs start`, and whether the creator accepts `--renderer`. Scope these results to those fixtures.

## Workbench [#workbench]

Workbench is an opt-in local editor, available since 0.4.0. In a trusted workspace, run `docs dev --workbench --port 4173` and open `http://localhost:4173/__docs/workbench`. Preview a change to an authored Markdown, MDX or supported template document before saving. Workbench validates the preview against the source revision when applying it. If the source changed during review, inspect the new file and produce a fresh preview. For generated pages, use the scaffold review to create an authored document when appropriate.

The server serves Workbench only on loopback and accepts edit requests from that local origin. The client bundle loads on demand. The route is off by default and the published Site omits it. CLI 0.3.0 does not expose the Workbench option. The `@docs-sdk-dev/site/workbench-bundle` subpath is a development bundle entry used by the Site, without an application editor contract.

## Browser WebMCP [#webmcp]

`publish.webMcp()` from `@docs-sdk-dev/node/config` opts into a separate browser tool page. It is available since 0.4.0. The CLI 0.3.0 config export does not provide `publish`. The WebMCP target requires Markdown and does not load scripts on ordinary documentation pages.

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/node/config"

export default defineConfig({
  publication: definePublication({ targets: [publish.web(), publish.webMcp()] }),
})
```

Build and serve the Site, then open `delivery/webmcp/index.html` under the deployment base path. A browser with `document.modelContext.registerTool` registers `read_documentation`. Call it with an empty object to list public document keys and titles or with `{ key }` to read one exact key's Markdown. Unknown keys fail. The tool uses the published manifest and same-publication paths, and offers read-only access. A browser without that API can follow the page's documentation index and full Markdown links. Use the [CLI's MCP transport](/reference/cli/#integrate-with-another-tool) when an agent client needs a server connection.

## Internal Node entries [#internal-node-entrypoints]

The Node package exposes named capabilities such as `@docs-sdk-dev/node/internal/project` for packages in this workspace. For example, the Site and CLI share project capture through `internal/project`. These internal entries carry no consumer compatibility guarantee. Use public Node configuration, assets or publication entries for host integration, Core for compilation, or Reader for consuming an artifact. The standalone Node package was first published in 0.4.0.

## Stylesheets and assets

For an application that uses React document components, import `@docs-sdk-dev/react/styles.css` from the host's stylesheet entry. In a Next.js App Router root layout, import `@docs-sdk-dev/next/styles.css` for the default styles. `@docs-sdk-dev/react/ui-sdk-layout.css` and `@docs-sdk-dev/solid/ui-sdk-layout.css` expose the shared interaction layout styles for integrations with a custom visual theme.

Host authors can also load `@docs-sdk-dev/web/site.css` and `@docs-sdk-dev/web/default-theme.css` directly. `@docs-sdk-dev/web/ui-sdk-layout.css` supplies the shared interaction styles. `@docs-sdk-dev/web/fonts.css` defines the bundled font faces and refers to the assets under `@docs-sdk-dev/web/fonts/*`. Use the host theme's imports when you already load the complete theme.

The draft Editor is not available on npm. Local DevTools compiles the opted-in `@docs-sdk-dev/editor/browser` entry and loads `@docs-sdk-dev/editor/editor.css` only in development; production sites do not need either asset.

The Islands Site stylesheet is `@docs-sdk-dev/web/islands.css`. Its font definitions are in `@docs-sdk-dev/web/islands-fonts.css`. Load them after the base Site styles when supplying the built-in Islands layout from a custom host.

The Solid theme plugins import `@docs-sdk-dev/solid/banner.css` and `@docs-sdk-dev/solid/page-actions.css` when enabled. See [the appearance guide](/site/appearance/#combine-plugins) for composition.

Use `@docs-sdk-dev/solid/image-zoom.css` with the [Image Zoom theme plugin](/site/appearance/#let-readers-enlarge-images). Ask AI uses `@docs-sdk-dev/solid/ask-ai.css`.

Verified example badges use `@docs-sdk-dev/solid/verified-examples.css`.

The [hand-drawn theme](/site/appearance/#draw-the-site-by-hand) uses `@docs-sdk-dev/solid/sketch.css` on the Site and `@docs-sdk-dev/react/sketch.css` in React and Next hosts. Both import the shared `@docs-sdk-dev/web/sketch.css`, which loads the bundled Caveat font from `@docs-sdk-dev/web/fonts/*`.

React and Next hosts import `@docs-sdk-dev/react/banner.css`, `@docs-sdk-dev/react/page-actions.css`, `@docs-sdk-dev/react/image-zoom.css`, `@docs-sdk-dev/react/ask-ai.css` and `@docs-sdk-dev/react/verified-examples.css` with [the React plugins](/site/appearance/#use-the-plugins-in-react-and-next). The Solid and React stylesheets import the same shared files: `@docs-sdk-dev/web/banner.css`, `@docs-sdk-dev/web/page-actions.css`, `@docs-sdk-dev/web/image-zoom.css`, `@docs-sdk-dev/web/ask-ai.css` and `@docs-sdk-dev/web/verified-examples.css`.

Twoslash types use `@docs-sdk-dev/solid/twoslash.css` on the Site and `@docs-sdk-dev/react/twoslash.css` in React and Next hosts. Both import the shared `@docs-sdk-dev/web/twoslash.css`. See [types in code blocks](/site/appearance/#show-types-in-code-blocks).

Hosts that render a standalone API request panel can import `@docs-sdk-dev/web/api-request.css` for its shared layout and interaction styles.

Modules that render a [Segmented Control](/framework/components/disclosure/segmented-control/) import `@docs-sdk-dev/web/segmented-control.css` for its track, indicator and states.

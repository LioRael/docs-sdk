---
dimensions: { locale: en }
description: "Check runtime requirements, package versions and the framework boundary before installing."
---

# Runtime and package compatibility

The producer CLI and Site build run on Node.js 22.12 or later. The repository uses Bun for workspace development. A consumer can install the packages with its existing package manager. Read the installed manifests for exact dependency and peer versions.

| Consumer             | Runtime boundary                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Static Site          | A Node build emits files. A static host serves the result.                                                                            |
| Site SSR             | A Node process serves the built site with `docs start`. Build with `docs build --ssr` on a distribution that includes these commands. |
| Solid Framework      | The rendering APIs target Solid 2. Check peer requirements for the runtime, renderer and UI SDK packages you use.                     |
| Custom host          | Use the portable Reader with your own byte access and SHA-256 implementation. A host built with React can read the same publication.  |
| Node consumer        | The Reader's Node subpath resolves installed documentation relative to the importing module.                                          |
| Compiler or provider | Core handles framework-independent facts and projections. Install the TypeScript or OpenAPI provider only when the input requires it. |

The Site can mount declared Solid, React, Vue or Svelte component islands with the appropriate framework dependencies. The rest of the page continues to use the Site renderer. A framework island is a narrower integration than a complete host adapter.

## Published 0.3.0 and the source distribution

The npm release covered here supports static Site builds. Read documents through `@docs-sdk-dev/core/reader` (`createReader`, `openPinnedReader`); use `@docs-sdk-dev/framework-solid` for `createDocsRuntime` and `DocsProvider`. Consult the installed CLI's `docs guide` for its own commands. The newer standalone Reader, Linker, Core authoring entry, source presets and consolidated Solid runtime in this manual are available from the source distribution. The same version string on a workspace manifest does not establish that its exports have shipped to npm.

When a documented import fails, compare the package version with the release of the reference, then inspect its export map. Versions under development in a workspace can expose entries absent from an earlier npm release. See [diagnostics](/reference/diagnostics/) for the checks to run after upgrading.

### Verify an import against npm

The [public module index](/reference/api/module-index/) describes the source distribution used to build this manual. On December 3, 2026, npm served version 0.3.0 of the CLI, Core, Site, TypeScript, OpenAPI, Solid, Framework Solid and `create-docs-sdk`. The standalone Reader, Linker, Node, Web, React and Next packages were available in the source workspace. Many new subpaths on previously published packages are also source-only.

Use these commands in a consumer checkout to inspect the published package and the installed declaration entry before copying an import.

```sh
npm view @docs-sdk-dev/core@0.3.0 exports --json
node --input-type=module -e 'console.log(import.meta.resolve("@docs-sdk-dev/core/reader"))'
```

A package name, subpath and export name can survive an API change. Read the declaration from your installation and run its bundled `docs guide` for version-matched workflows. The [Site, Framework and SDK overview](/get-started/choosing-an-approach/) explains which runtime each use case needs.

An older starter may declare only `@docs-sdk-dev/site`. When upgrading to a release with a separate CLI, add the matching `@docs-sdk-dev/cli` dependency. Existing `docs-site` scripts delegate to that CLI. You can also use `docs` in your project scripts. Build the upgraded project and verify its existing routes.

## Stylesheets and assets

For an application that uses React document components, import `@docs-sdk-dev/react/styles.css` from the host's stylesheet entry. In a Next.js App Router root layout, import `@docs-sdk-dev/next/styles.css` for the default styles. `@docs-sdk-dev/react/ui-sdk-layout.css` and `@docs-sdk-dev/solid/ui-sdk-layout.css` expose the shared interaction layout styles for integrations with a custom visual theme.

Host authors can also load `@docs-sdk-dev/web/site.css` and `@docs-sdk-dev/web/default-theme.css` directly. `@docs-sdk-dev/web/ui-sdk-layout.css` supplies the shared interaction styles. `@docs-sdk-dev/web/fonts.css` defines the bundled font faces and refers to the assets under `@docs-sdk-dev/web/fonts/*`. Use the host theme's imports when you already load the complete theme.

The Solid theme plugins import `@docs-sdk-dev/solid/banner.css` and `@docs-sdk-dev/solid/page-actions.css` when enabled. See [the appearance guide](/site/appearance/#combine-plugins) for composition.

Use `@docs-sdk-dev/solid/image-zoom.css` with the [Image Zoom theme plugin](/site/appearance/#let-readers-enlarge-images). Ask AI uses `@docs-sdk-dev/solid/ask-ai.css`.

Verified example badges use `@docs-sdk-dev/solid/verified-examples.css`.

React and Next hosts import `@docs-sdk-dev/react/banner.css`, `@docs-sdk-dev/react/page-actions.css`, `@docs-sdk-dev/react/image-zoom.css`, `@docs-sdk-dev/react/ask-ai.css` and `@docs-sdk-dev/react/verified-examples.css` with [the React plugins](/site/appearance/#use-the-plugins-in-react-and-next). The Solid and React stylesheets import the same shared files: `@docs-sdk-dev/web/banner.css`, `@docs-sdk-dev/web/page-actions.css`, `@docs-sdk-dev/web/image-zoom.css`, `@docs-sdk-dev/web/ask-ai.css` and `@docs-sdk-dev/web/verified-examples.css`.

Twoslash types use `@docs-sdk-dev/solid/twoslash.css` on the Site and `@docs-sdk-dev/react/twoslash.css` in React and Next hosts. Both import the shared `@docs-sdk-dev/web/twoslash.css`. See [types in code blocks](/site/appearance/#show-types-in-code-blocks).

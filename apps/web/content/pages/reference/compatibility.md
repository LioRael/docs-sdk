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

## Verify the installed distribution

This manual describes the current source distribution. Registry releases can lag the source or differ by package. Check the app adapter or Reader by name before installing it, and confirm the relevant entry in the exact release. From the consuming workspace, use the installed package guides and public declarations for API details.

```sh
npm view @docs-sdk-dev/reader version
npm view '@docs-sdk-dev/core@<installed-version>' exports --json
node --input-type=module -e 'console.log(import.meta.resolve("@docs-sdk-dev/reader"))'
```

Substitute the package you plan to use for Reader in the first command. For a package or entry unavailable from your registry, use a matching workspace checkout or a complete set of locally built tarballs from the same source revision. The [public module index](/reference/api/module-index/) covers this source tree. `docs guide` describes the installed CLI.

## Stylesheets and assets

For an application that uses React document components, import `@docs-sdk-dev/react/styles.css` from the host's stylesheet entry. In a Next.js App Router root layout, import `@docs-sdk-dev/next/styles.css` for the default styles. `@docs-sdk-dev/react/ui-sdk-layout.css` and `@docs-sdk-dev/solid/ui-sdk-layout.css` expose the shared interaction layout styles for integrations with a custom visual theme.

Host authors can also load `@docs-sdk-dev/web/site.css` and `@docs-sdk-dev/web/default-theme.css` directly. `@docs-sdk-dev/web/ui-sdk-layout.css` supplies the shared interaction styles. `@docs-sdk-dev/web/fonts.css` defines the bundled font faces and refers to the assets under `@docs-sdk-dev/web/fonts/*`. Use the host theme's imports when you already load the complete theme.

The Solid theme plugins import `@docs-sdk-dev/solid/banner.css` and `@docs-sdk-dev/solid/page-actions.css` when enabled. See [the appearance guide](/site/appearance/#combine-plugins) for composition.

Use `@docs-sdk-dev/solid/image-zoom.css` with the [Image Zoom theme plugin](/site/appearance/#let-readers-enlarge-images). Ask AI uses `@docs-sdk-dev/solid/ask-ai.css`.

Verified example badges use `@docs-sdk-dev/solid/verified-examples.css`.

React and Next hosts import `@docs-sdk-dev/react/banner.css`, `@docs-sdk-dev/react/page-actions.css`, `@docs-sdk-dev/react/image-zoom.css`, `@docs-sdk-dev/react/ask-ai.css` and `@docs-sdk-dev/react/verified-examples.css` with [the React plugins](/site/appearance/#use-the-plugins-in-react-and-next). The Solid and React stylesheets import the same shared files: `@docs-sdk-dev/web/banner.css`, `@docs-sdk-dev/web/page-actions.css`, `@docs-sdk-dev/web/image-zoom.css`, `@docs-sdk-dev/web/ask-ai.css` and `@docs-sdk-dev/web/verified-examples.css`.

Twoslash types use `@docs-sdk-dev/solid/twoslash.css` on the Site and `@docs-sdk-dev/react/twoslash.css` in React and Next hosts. Both import the shared `@docs-sdk-dev/web/twoslash.css`. See [types in code blocks](/site/appearance/#show-types-in-code-blocks).

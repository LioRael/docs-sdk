---
dimensions: { locale: en }
description: "Check runtime requirements, package versions and the framework boundary before installing."
---

# Runtime and package compatibility

These requirements come from each package’s `package.json` at the time this manual was built (CLI {{docsSourceVersion}}). Use the rows for your project. Site defaults to Solid. Set `site.renderer` to `"react"` to use React.

| Tool or host                     | Node.js               | Framework peers or usage                                                      |
| -------------------------------- | --------------------- | ----------------------------------------------------------------------------- |
| CLI                              | {{cliNode}}           | Run `docs` commands                                                           |
| Site                             | {{siteRuntime#node}}  | Build static pages or serve requests with `docs build --ssr` and `docs start` |
| Solid                            | {{solidRuntime#node}} | {{solidRuntime#peers}}                                                        |
| React                            | {{reactRuntime#node}} | {{reactRuntime#peers}}                                                        |
| Next.js                          | {{nextRuntime#node}}  | {{nextRuntime#peers}}                                                         |
| [Astro](/framework/hosts/astro/) | {{astroRuntime#node}} | {{astroRuntime#peers}}                                                        |
| Vite                             | {{viteRuntime#node}}  | {{viteRuntime#peers}}                                                         |

For Solid Web rendering, also install @solidjs/web@{{solidRuntime#web}}.

## Check your installed version [#release-behavior]

The website can include changes ahead of npm. Use Docs SDK packages from the same release. In your project, find the installed version, then look up its requirements and public entries. The following example uses React.

```sh
npm ls @docs-sdk-dev/react
npm view '@docs-sdk-dev/react@<version>' engines peerDependencies exports --json
```

Replace `<version>` with the version from the first command. Before upgrading, check the [package changelog](https://github.com/LioRael/docs-sdk/blob/main/packages/react/CHANGELOG.md).

## Workbench [#workbench]

Workbench is an opt-in local editor. In a trusted workspace, run `docs dev --workbench --port 4173` and open `http://localhost:4173/__docs/workbench`. Preview a change to an authored Markdown, MDX or supported template document before saving. Workbench validates the preview against the source revision when applying it. If the source changed during review, inspect the new file and produce a fresh preview. For generated pages, use the scaffold review to create an authored document when appropriate.

The server serves Workbench only on loopback and accepts edit requests from that local origin. The client bundle loads on demand. The route is off by default and the published Site omits it. The `@docs-sdk-dev/site/workbench-bundle` subpath is a development bundle entry used by the Site, without an application editor contract.

## Browser WebMCP [#webmcp]

`publish.webMcp()` from `@docs-sdk-dev/node/config` opts into a separate browser tool page. The WebMCP target requires Markdown and does not load scripts on ordinary documentation pages.

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/node/config"

export default defineConfig({
  publication: definePublication({ targets: [publish.web(), publish.webMcp()] }),
})
```

Build and serve the Site, then open `delivery/webmcp/index.html` under the deployment base path. A browser with `document.modelContext.registerTool` registers `read_documentation`. Call it with an empty object to list public document keys and titles or with `{ key }` to read one exact key's Markdown. Unknown keys fail. The tool uses the published manifest and same-publication paths, and offers read-only access. A browser without that API can follow the page's documentation index and full Markdown links. Use the [CLI's MCP transport](/reference/cli/#integrate-with-another-tool) when an agent client needs a server connection.

## Internal Node entries [#internal-node-entrypoints]

The Node package exposes named capabilities such as `@docs-sdk-dev/node/internal/project` for packages in this workspace. For example, the Site and CLI share project capture through `internal/project`. These internal entries carry no consumer compatibility guarantee. Use public Node configuration, assets or publication entries for host integration, Core for compilation, or Reader for consuming an artifact.

## Stylesheets and assets

For an application that uses React document components, import `@docs-sdk-dev/react/styles.css` from the host's stylesheet entry. In a Next.js App Router root layout, import `@docs-sdk-dev/next/styles.css` for the default styles. `@docs-sdk-dev/react/ui-sdk-layout.css` and `@docs-sdk-dev/solid/ui-sdk-layout.css` expose the shared interaction layout styles for integrations with a custom visual theme.

Host authors can also load `@docs-sdk-dev/web/site.css` and `@docs-sdk-dev/web/default-theme.css` directly. `@docs-sdk-dev/web/ui-sdk-layout.css` supplies the shared interaction styles. `@docs-sdk-dev/web/fonts.css` defines the bundled font faces and refers to the assets under `@docs-sdk-dev/web/fonts/*`. Use the host theme's imports when you already load the complete theme.

The draft Editor is not available on npm. Local DevTools compiles the opted-in `@docs-sdk-dev/editor/browser` entry and loads `@docs-sdk-dev/editor/editor.css` only in development; production sites do not need either asset.

The Islands Site stylesheet is `@docs-sdk-dev/web/islands.css`. Its font definitions are in `@docs-sdk-dev/web/islands-fonts.css`. Load them after the base Site styles when supplying the built-in Islands layout from a custom host.

The Solid theme plugins import `@docs-sdk-dev/solid/banner.css` and `@docs-sdk-dev/solid/page-actions.css` when enabled. See [the appearance guide](/site/appearance/#combine-plugins) for composition.

Use `@docs-sdk-dev/solid/image-zoom.css` with the [Image Zoom theme plugin](/site/appearance/#let-readers-enlarge-images). Ask AI uses `@docs-sdk-dev/solid/ask-ai.css`.

Verified example badges use `@docs-sdk-dev/solid/verified-examples.css`.

The [hand-drawn theme](/site/sketch/) uses `@docs-sdk-dev/solid/sketch.css` on the Site and `@docs-sdk-dev/react/sketch.css` in React and Next hosts. Both import the shared `@docs-sdk-dev/web/sketch.css`, which loads the bundled Caveat font from `@docs-sdk-dev/web/fonts/*`.

React and Next hosts import `@docs-sdk-dev/react/banner.css`, `@docs-sdk-dev/react/page-actions.css`, `@docs-sdk-dev/react/image-zoom.css`, `@docs-sdk-dev/react/ask-ai.css` and `@docs-sdk-dev/react/verified-examples.css` with [the React plugins](/site/appearance/#use-the-plugins-in-react-and-next). The Solid and React stylesheets import the same shared files: `@docs-sdk-dev/web/banner.css`, `@docs-sdk-dev/web/page-actions.css`, `@docs-sdk-dev/web/image-zoom.css`, `@docs-sdk-dev/web/ask-ai.css` and `@docs-sdk-dev/web/verified-examples.css`.

Twoslash types use `@docs-sdk-dev/solid/twoslash.css` on the Site and `@docs-sdk-dev/react/twoslash.css` in React and Next hosts. Both import the shared `@docs-sdk-dev/web/twoslash.css`. See [types in code blocks](/site/appearance/#show-types-in-code-blocks).

Hosts that render a standalone API request panel can import `@docs-sdk-dev/web/api-request.css` for its shared layout and interaction styles.

Modules that render a [Segmented Control](/framework/components/disclosure/segmented-control/) import `@docs-sdk-dev/web/segmented-control.css` for its track, indicator and states.

Import `@docs-sdk-dev/web/project-guide.css` alongside the [project guide picker](/sdk/project-context/#your-releases).

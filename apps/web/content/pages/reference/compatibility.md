---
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

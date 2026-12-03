# Official manual content audit

The December 2026 site split separates the product manual in `apps/web` from the integration project in `apps/playground`. The former manual has been removed. Four short playground pages exercise the home layout, source-code copying, MDX widgets and reading preferences. Eleven small passages in `tests/fixtures/playground-guides` and the original retrieval questions build into an isolated test publication. This inventory covers the Markdown pages and every collection that contributed additional routes to the former site.

## Previous page inventory

| Previous input under content/pages      | Official destination or disposition                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| guide/overview.md                       | Get Started → Introduction and Choosing an approach. Discard the old sample catalog.                                                       |
| guide/getting-started.md                | Get Started → Quick Start and Installation. Shared-template maintenance moves to Framework → Generate reference documentation.             |
| guide/agents.md                         | Build with an Agent → Documentation for agents, workflows and validation. Protocol configuration also appears in Reference → Command line. |
| guide/authoring.mdx                     | Site → Write a page; grammar and native JSON in Reference → Content syntax. Interactive coverage stays in the playground.                  |
| guide/mdx-components.md                 | Framework → Embed documentation in a Solid application and Reference → Content syntax.                                                     |
| guide/editions.md                       | Site → Publish languages and versions.                                                                                                     |
| guide/reading-preferences.mdx           | Framework → Embed documentation in a Solid application. Keep only the behavior required by playground tests.                               |
| guide/configuration.md                  | Reference → Configuration; task-specific navigation, appearance and hosting instructions in Site.                                          |
| guide/deploy.md                         | Site → Deploy a static site; portable targets in SDK → Publish documentation as a dependency.                                              |
| guide/search.md                         | Site → Help readers find an answer. The Disclosure retrieval dataset stays in the playground.                                              |
| guide/contracts.md                      | SDK → Check contracts and change impact.                                                                                                   |
| guide/impact.md                         | Merged into the contracts guide and the diagnostic reference.                                                                              |
| guide/editors.md                        | Reference → Configuration covers the LSP command and editor setup.                                                                         |
| guide/existing-host.md                  | SDK → Read a pinned publication; host rendering in Framework. Runnable hosts stay under examples.                                          |
| guide/primitives.md                     | Split by owner: Framework content integration, SDK identity, Reader, publication and Reference API.                                        |
| guide/component-reference.md            | Framework → Generate reference documentation and generated TypeScript reference.                                                           |
| guide/api-reference.md                  | Framework → Generate reference documentation and generated OpenAPI reference.                                                              |
| guide/generating-documentation.md       | Framework → Bring existing content into a publication and Generate reference documentation.                                                |
| guide/portable-publication.md           | SDK → Publish documentation as a dependency.                                                                                               |
| guide/migrate-from-fumadocs.md          | Reference → Migrate an existing manual. Contributor benchmark recipes remain in internal docs.                                             |
| guide/migrate-from-lenso-docs.md        | Reference → Migrate an existing manual, with importer names from the installed CLI.                                                        |
| components/@locale=en/accessibility.mdx | Playground localization and accessibility fixture.                                                                                         |
| components/@locale=fr/accessibility.mdx | Playground paired translation fixture.                                                                                                     |
| components/@locale=en/callout-check.md  | Playground contract-check fixture.                                                                                                         |
| _meta.json, guide/_meta.json            | Replaced by goal-based navigation in the official application.                                                                             |

## Generated content and public surface

| Previous collection                                              | Decision                                                                                                                                                    |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component pages (Disclosure editions, Callout and embedded help) | Preserve source and assertions in the playground. Use a retention calculator in the Framework guide to teach a real island with a portable projection.      |
| Example API operations from the component OpenAPI file           | Playground. The official guide builds references from a user's versioned OpenAPI file.                                                                      |
| Reader hosts                                                     | Merge host choices into the Reader and Framework guides.                                                                                                    |
| 0.0.1 sample release                                             | Keep its template coverage in the playground. It is not a release history for the current site.                                                             |
| CLI operation and command pages                                  | Publish argument forms and summaries from the installed CLI command and operation registries, with full machine-readable schemas available through the CLI. |

The production API collection uses the TypeScript consumer resolver and `extractSdkExports` over the installed declaration files. Its selection covers Site configuration, Core authoring, context, extensions, portable Reader, installed-package Reader, Linker, Solid runtime, TypeScript and OpenAPI. The generator requires each selected name to resolve, publishes its symbol with declaration provenance, and links the rendered section to the extracted fact. The remaining public exports stay discoverable through package type declarations. CLI and TypeScript reference pages share the publication pipeline with authored Markdown.

The registry and source distributions differ even where their manifests both say 0.3.0. The published Core exports the Reader subpath; the published Solid Framework uses its own package. The source distribution additionally exposes the standalone Reader, Linker, Core authoring APIs and consolidated Solid runtime. The compatibility page and installation examples distinguish those entry points. Proposed signatures, general source translators and unpublished host adapters have no entries in the stable installation path.

## Reference project evidence

Fumadocs makes the host selection once at the beginning, then links to task-specific setup and deeper Core, UI or content-source guides. Its live introduction places agent instructions before layer selection. Its official source implements this using the shared AgentInstructions component. The application derives its llms index from the same source navigation, collapsing repeated framework branches. Its implementation currently excludes generated API pages without Markdown; Docs SDK publishes generated references through its normal Markdown projection. [Introduction](https://fumadocs.dev/docs) · [Introduction source](https://github.com/fuma-nama/fumadocs/blob/dev/apps/docs/content/docs/%28framework%29/index.mdx) · [llms renderer](https://github.com/fuma-nama/fumadocs/blob/dev/apps/docs/lib/llms.ts)

The Fumadocs repository's Radix/Base UI synchronization skill is a narrowly triggered maintainer workflow. Its scope and checks concern two packages maintained together. The consumer entry on the live site uses copyable task instructions and llms.txt. These are different audiences; Docs SDK's repository guidance and its installable consumer skill serve different readers as well. [Maintainer skill](https://github.com/fuma-nama/fumadocs/blob/dev/.cursor/skills/radix-base-ui-sync/SKILL.md) · [Markdown index](https://fumadocs.dev/llms.txt)

## Ongoing acceptance

Each guide answers a user task. Add an API declaration to the generated selection when a guide depends on it, and verify the package actually exports it. Add a release-specific qualification wherever the source and registry interfaces differ. Review page links, deployment prefixes, Markdown projections and the installed tarball alongside the website. Keep reproduction pages in the playground and independently runnable consumer applications in examples.

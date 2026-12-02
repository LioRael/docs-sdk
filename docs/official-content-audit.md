# Official manual migration

The former root project served as a reader fixture, a component gallery, an API sample and the public manual. Its complete input is now in `apps/playground`, including both localized component editions, the OpenAPI input, section overrides, the visual examples and the original retrieval questions. The original fixtures still exercise automatic generation, incremental builds, navigation and semantic attribution. New product guidance belongs under `apps/web/content/pages`.

| Former guide or generated route | Destination in the public manual | Treatment |
| --- | --- | --- |
| overview | Get Started / Introduction | Introduce the product and the three entry points. |
| getting-started, start | Get Started / Quick Start and Installation | Separate the task to hand to an agent from the manual commands. |
| agents | Build with an Agent | Separate using the downstream skill from exposing a reader to agents. |
| authoring, mdx-components | Docs Site / Authoring and Reference / Content syntax | Keep the supported authoring paths. Preserve the MDX gallery in the playground. |
| editions, reading-preferences | Docs Site / Editions | Cover variant selection, preferences and localization. Preserve the interaction fixture in the playground. |
| primitives, existing-host | Docs Framework / Rendering and Docs SDK / Reader | Explain host integration and rendering from a publication. Complete applications stay in examples. |
| component-reference, generating-documentation | Docs Framework / Generation | Teach discovery and optional templates. Keep Disclosure and Callout as test inputs. |
| configuration, editors | Reference / Configuration and Build with an Agent | Replace the repository-specific configuration tour with project configuration and editor setup. |
| deploy | Docs Site / Deploy | Publish the static output and verify a production revision. |
| search | Docs Site / Search | Cover discovery and retrieval quality. |
| impact, contracts | Docs SDK / Contracts | Reconcile source changes and contract findings. |
| api-reference | Reference / API and Docs Framework / Sources | Generate the SDK's own reference from installed declarations. Keep the sample endpoints in the playground. |
| migrate-from-fumadocs, migrate-from-lenso-docs | Reference / Migration | Consolidate the migration workflow and its supported adapters. |
| portable-publication, reader-host | Docs SDK / Publication and Reader | Describe reading and transporting verified artifacts. |
| Generated CLI commands and individual operations | Reference / CLI / Command catalog | Build command usage from the installed registry. Preserve old URLs as redirects. |
| Disclosure (English, French), Callout, accessibility (English, French), callout-check, embedded-help | Playground / Components | Preserve the source, interactive examples, editions, assertions and fixture Markdown together. |
| list-components, get-component, update-component | Playground / Reference | Retain the sample OpenAPI spec and request examples for tests. |
| releases/0.0.1 | Playground / Releases | Retain the release-template sample outside product navigation. |

The redirect map lives in [the official app](../apps/web/redirects.ts). CI builds and checks the official publication, runs its retrieval questions, builds the playground, runs the original retrieval questions, and tests both browser surfaces. Only the official static output is archived for deployment.

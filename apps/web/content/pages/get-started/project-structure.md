---
description: "Find the files to edit in a Site project."
---

# Project structure

In a site created with the starter, work from the directory containing its `package.json`.

| Path                             | What belongs here                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------- |
| `content/pages/`                 | Authored pages, grouped by scope                                                                    |
| `content/pages/guide/_meta.json` | Ordering and labels for the guide directory                                                         |
| `content/`                       | Templates, sources, connections, views, collections, components, contexts and extension activations |
| `docs.config.ts`                 | Optional site identity, routing, theme, access policies, and other project-wide settings            |
| `public/`                        | Files served as static assets                                                                       |
| `AGENTS.md`                      | Project-specific instructions and pointers for coding agents                                        |
| `dist/site/`                     | The built publication for deployment                                                                |
| `.docs-sdk/`                     | Local build state, snapshots and caches                                                             |

Put a resource next to the pages that use it, or group resources by type under `content/`. The filename tells Docs SDK what to load: `handbook.collection.ts`, `article.template.ts`, or `api.extension.ts`, for example. Create a directory when it has a file. For the default site, add a Markdown page under `content/pages/` and build without a config file.

Keep generated output out of source edits. If a reference page reports a source declaration, edit that declaration and rebuild. For a page you wrote by hand, edit the page itself. See [authoring](/site/authoring/).

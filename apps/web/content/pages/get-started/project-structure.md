---
dimensions: { locale: en }
description: "Find the files to edit in a Site project."
---

# Project structure

In a site created with the starter, work from the directory containing its `package.json`.

| Path                             | What belongs here                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| `content/`                       | Pages and resources                                                                      |
| `content/guide/_meta.ts`         | Optional ordering, labels and defaults for guides                                        |
| `docs.config.ts`                 | Optional site identity, routing, theme, access policies, and other project-wide settings |
| `content/products.navigation.ts` | Optional named product navigation                                                        |
| `site/`                          | Optional `theme.tsx` and theme text overrides under `labels/`                            |
| `public/`                        | Files served as static assets                                                            |
| `AGENTS.md`                      | Project-specific instructions and pointers for coding agents                             |
| `dist/site/`                     | The built publication for deployment                                                     |
| `.docs-sdk/`                     | Local build state, snapshots and caches                                                  |

Put a resource next to the pages that use it, or group resources by type under `content/`. The filename tells Docs SDK what to load: `handbook.collection.ts`, `article.template.ts`, `products.navigation.ts`, or `api.extension.ts`, for example. Create a directory when it has a file. For a site with a single page, write `content/index.md` and use the default site settings. `content/pages/` remains a compatible page root.

Keep generated output out of source edits. If a reference page reports a source declaration, edit that declaration and rebuild. For a page you wrote by hand, edit the page itself. See [authoring](/site/authoring/).

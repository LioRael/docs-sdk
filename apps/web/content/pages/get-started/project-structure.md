---
description: "Find the files to edit in a Site project."
---

# Project structure

In a site created with the starter, work from the directory containing its `package.json`.

| Path | What belongs here |
| --- | --- |
| `content/pages/` | Authored pages, grouped by scope |
| `content/pages/guide/_meta.json` | Ordering and labels for the guide directory |
| `docs.config.ts` | Site settings, redirects, contracts and additional sources |
| `public/` | Files served as static assets |
| `AGENTS.md` | Project-specific instructions and pointers for coding agents |
| `dist/site/` | The built publication for deployment |
| `.docs-sdk/` | Local build state, snapshots and caches |

Keep generated output out of source edits. If a reference page reports a source declaration, edit that declaration and rebuild. For a page you wrote by hand, edit the page itself. See [authoring](/site/authoring/).

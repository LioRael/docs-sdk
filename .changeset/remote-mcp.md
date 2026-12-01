---
"@docs-sdk-dev/cli": minor
---

Serve any deployed static site over MCP with `docs mcp --remote <site-url> [--pin <inventory-sha256>]`, or `serveRemoteMcp({ url, pin })` in code. The read-only server needs no project or build: `docs_search`, `docs_read`, `docs_context`, `semantic_entity` and `semantic_trace` and the Markdown and semantic resources read the site's published files over HTTP(S), fetch only what a call needs, verify every file against `artifacts.json` and cache verified bytes by digest. A pinned server refuses any other active publication with `DOCS_REMOTE_PIN_MISMATCH`.

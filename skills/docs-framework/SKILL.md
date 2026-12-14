---
name: docs-framework
description: Embed Docs SDK in a Solid, React, Next.js or Astro app that owns its routes. Use for host rendering, providers, custom layouts, search, themes and live multi-framework examples.
---

# Start at the host route

Reuse the existing publication and installed adapter. In official Next.js docs select `{"framework":"react","integration":"next"}`. Confirm `@docs-sdk-dev/next/server` and the server/client boundary before copying.

- **Render a document, search or compose existing regions:** [Host integration](references/integration.md).
- **Keep Context selections across navigation and SSR:** [Reading preferences](references/persistence.md).
- **Render the same component in several frameworks:** [Examples and islands](references/islands.md). Use a registered example and its variant loader rather than building another preview system.
- **Only programmatic reads, no UI:** use the `docs-sdk` Skill. **Docs SDK owns the website:** use the `docs-site` Skill instead.

Check the installed guide or declarations before copying [Hosts](https://docs-sdk.dev/framework/hosts/) examples. Type-check, build, then check actual HTML, anchors and affected interactions. Keep protected Readers server-side; test denied responses, assets and cache headers.

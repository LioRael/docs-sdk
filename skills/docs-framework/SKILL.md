---
name: docs-framework
description: Embed Docs SDK in a Solid, React, Next.js or Astro app that owns its routes. Use for host rendering, providers, search, themes and interactive examples.
---

# Start at the route

Find the app’s installed adapter and where it loads the publication. Open only its `docs/framework/hosts.md` under `@docs-sdk-dev/solid`, `react` or `next`. For Astro use `@docs-sdk-dev/astro/docs/framework/hosts/astro.md`. Check the installed exports if a guide is absent. Reuse the app’s producer or existing artifact.

For Next.js, the official Hosts guide uses `{"framework":"react","integration":"next"}`. Confirm `--framework next` and `@docs-sdk-dev/next/server` before copying. Keep credentials and authorized views on the server, callbacks and effects in client modules.

- [Host wiring, layout and search](references/integration.md)
- [Reading preferences and SSR](references/persistence.md)
- [Examples and islands](references/islands.md)

For integration changes, type-check and build the app. Check the real route’s initial HTML and anchors. Exercise affected hydration, keyboard controls or Context switches. For restricted pages test both access outcomes, assets and cache headers.

---
name: docs-framework
description: Render or integrate Docs Framework inside a Solid, React, Next.js, One or Astro application. Use for native hosts, runtime and providers, document components, custom layouts, navigation, search, themes and browser islands.
---

# Build a documentation experience in your app

Start in the app that owns the route. Read its instructions, lockfile, framework version and scripts. Find which producer creates the publication and where the host loads it. A framework can consume an existing publication through Reader and its native adapter. A producer build step belongs where the content is built.

## Read first

Resolve the installed `@docs-sdk-dev/solid`, `@docs-sdk-dev/react`, `@docs-sdk-dev/next`, `@docs-sdk-dev/one` or `@docs-sdk-dev/astro` from the app. Open its `docs/index.md` when present and read the relevant guide. Shared application, rendering and runtime guides may be under `@docs-sdk-dev/web/docs/index.md`. For older packages, use their README, export maps and TypeScript declarations. Verify the imports on the installed version before adapting online documentation.

## Pick your workflow

- Mount a native route or compose a shell, runtime, search, navigation or theme. Read [host integration](references/integration.md).
- Keep a reading choice, bind a Dimension or hydrate an SSR preference snapshot. Read [reading preferences](references/persistence.md).
- Project and activate examples, custom views or browser islands. Read [island resources](references/islands.md).

Use Component-first, Composition-first, Custom Styling-last. Check the installed UI SDK component exports and official recipes, then reuse the closest styled component or compose its native framework parts with the Docs SDK default theme. Keep shared visual rules in the Web stylesheet and preserve server-rendered content, keyboard navigation and named controls. Use a primitive when the installed components cannot express the interaction. Reuse the default theme styles for cards, callouts, badges, steps, file trees and reference tables. Keep authored content portable and compose its native counterpart with the same Web styles.

On React and Next.js, keep event callbacks, hooks, preview loaders and effects within the client boundary. Keep credentials, private loaders and request-scoped runtimes on the server. Use serializable props that reflect the allowed publication view. Register lifecycle work with the host's runtime and release subscriptions and island lifetimes when leaving a page. Reuse the installed search and navigation models so discovery follows the same Context and access decisions as document reads.

Use `content/examples/id.solid.tsx` or `id.react.tsx` for a shared example. To keep an example beside its guide, put `counter.react.tsx` in `content/pages/guide/` and refer to `guide/counter` from MDX. Use the same ID for a Solid variant in `counter.solid.tsx`. Declare a Next-to-React alias only when the React module works in that host. Keep controls and any specialized projection in the example declaration.

## Verify the result

For changes to the default component styles, compare rendered pages with the published UI SDK documentation in light and dark themes. Check the default Site and the official component guides, including active, focused and expanded states. Run the app's type check and production build. Open the real route and read its initial HTML before hydration. Test keyboard focus, accessible names, fragments, narrow layouts and the requested Context or preview. For a Next integration, exercise App Router and client hydration in Next. One support is experimental. For a One integration, run `npm run check`, build with `npm run build` and serve with `npm start`, then follow a sidebar link and check that the page does not reload. For a protected route, exercise allowed and denied requests on the actual server and check publication resources and cache headers. Report which app, versions and route you exercised.

When a guide demonstrates running code, use the runnable example as the source of its displayed snippet where the host supports it. Preserve Twoslash caret columns and any specimen whose original source bytes are verified.

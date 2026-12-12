# Connect the selected host

Read the matching adapter’s bundled guide first. For the official site’s [Hosts guide](https://docs-sdk.dev/framework/hosts/), use `{"framework":"solid"}` for Solid, `{"framework":"react","integration":"react"}` for React or `{"framework":"react","integration":"next"}` for Next.js. Other publications define their own values. If a Next example shows `--framework solid`, switch to the installed Next guide.

- Solid 2 uses `@docs-sdk-dev/solid/document` and a Solid runtime for custom document parts.
- React can render `DocsPage` from `@docs-sdk-dev/react/server` or use `@docs-sdk-dev/react/document` with explicit server data. Put Reader-bound client parts under `DocsProvider`.
- Next.js App Router uses `@docs-sdk-dev/next/server` for lookup, static params and metadata. Import `@docs-sdk-dev/next/styles.css` in the root layout. Use a dynamic path and `private, no-store` for session-specific content. Exercise Server Components and Actions in Next.js.
- [Astro](https://docs-sdk.dev/framework/hosts/astro/) uses `docsAstro()` and `virtual:docs/publication`. Check the deployed base path, deep link, public asset and chosen renderer integrations.

For a request-scoped publication use `createDocs` from `@docs-sdk-dev/web/application`, pass an authorized view and dispose the request scope. For a precompiled Reader use `createDocsRuntime` from `@docs-sdk-dev/web/runtime`. Keep search and navigation scoped to the same authorized view and Context. Try a product filter and an unfiltered search.

For layout changes, compose the host’s existing theme regions and controls. Preserve `node.anchor` on headings. Prefer shared Web styles for rules spanning adapters. Test the affected themes, focus states and narrow layouts. Dispose subscriptions and islands on navigation.

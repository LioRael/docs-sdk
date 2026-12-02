# Docs SDK for Next.js

Use `createDocs` from `@docs-sdk-dev/next/server` in App Router Server Components. Connect a revision-bound publication, render it with `DocsPage` from `@docs-sdk-dev/react/server`, and keep request-specific authorizers out of public route generation.

`docs init guide --framework next` creates an App Router project. `docs prepare-web` compiles the server data before `next build`. Keep it outside the public directory. Call `getPrivatePage` from a request-time route and scope the publication in `authorizePrivate` before returning it. Static generation, public search and Markdown use only `publicPublication`.

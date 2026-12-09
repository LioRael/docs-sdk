---
dimensions: { locale: en }
availability: { framework: react, integration: next }
description: Run the Docs Framework example in Next.js to exercise the App Router, a Server Component, and a Server Action.
---

# Next.js native preview

## Run the preview

This example requires a running Next.js App Router host. From the repository root, build the workspace and start the example.

```sh
bun install --frozen-lockfile
bun run build:packages
cd examples/next
bun run build
bun run start
```

Open [the native authoring example](http://localhost:3000/guide/native-author/). The document heading and portable body are in the initial HTML. Choose a published guide and submit the form. Next.js sends a Server Action request, and the action reads the built Docs SDK publication on the server and returns the selected title. The separate counter updates in the browser.

## Source and execution

The [Server Component](https://github.com/LioRael/docs-sdk/blob/main/examples/next/content/pages/guide/native-author.tsx) declares the portable document body and renders it through the Framework. The [Client Component](https://github.com/LioRael/docs-sdk/blob/main/examples/next/content/pages/guide/_components/author-counter.tsx) owns the counter and the form state. The [Server Action](https://github.com/LioRael/docs-sdk/blob/main/examples/next/content/pages/guide/_components/author-action.ts) resolves the selected guide through the same public publication the App Router uses. The fixture [README](https://github.com/LioRael/docs-sdk/tree/main/examples/next) covers the rest of the application and deployment.

For previews of ordinary client components, the Next.js selection uses the corresponding React module. The App Router preview on this page runs in the separate Next.js application.

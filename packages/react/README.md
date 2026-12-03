# Docs SDK for React

Use `@docs-sdk-dev/react/server` for React Server Components and `@docs-sdk-dev/react/client` for interactive bindings. Import the embedded layout CSS from `@docs-sdk-dev/web/ui-sdk-layout.css`.

In a Node host, pass the incoming request to `openWebPublicationView` from `@docs-sdk-dev/node/publication` using the same `defineAccess` installed in the content project. Adapt the result with `createCompiledPublication` and pass it to `createDocsRuntime({ reader: publication })`. Use that request view for navigation, outlines, search, facts, and the document sent to `DocsPage`. Set `page.private: true` for a protected page to revalidate upon restoration from browser history, and send the response with `Cache-Control: private, no-store` and `Vary: Authorization, Cookie`.

Pass safe account and status data through the `DocsPage` access prop or render `DocsAccess` separately. Use `defineTheme` to replace the sign-in, account, denial, locked, or upgrade presentation.
A native View receives `NativePageProps` with its public `document` metadata and compiled semantic `children`. Place the children where the canonical body should appear. Use `Content` for other semantic fragments inside the View. Pass `projections={registry.projections}`, `facts` and `context` to resolve fragments that need them. Start with `docs init guide --framework react` for a complete host with route-scoped publishing and activation.

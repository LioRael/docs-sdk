# Choose a Web host

Keep your Markdown, templates, source declarations and dimension policy in one Docs SDK project. Choose a host for routing, rendering and interactivity.

* **Solid**

  Create a standalone Site with `docs init handbook`. In an existing Solid 2 application, use `@docs-sdk-dev/solid` and follow [Render a guide on the server](rendering.md#render-a-guide-on-the-server).

* **React**

  Create an example React host with `docs init handbook --framework react`. In an existing React application, run `docs prepare-web` to compile the server-side rendering input. Use `DocsPage`, `DocumentContent` or `TableOfContents` from `@docs-sdk-dev/react/server`. Add hooks and controls individually from `@docs-sdk-dev/react/client`.

  Pass the page's compiled Context contract to `DocsPage` to activate bound tabs, reading choices and content variants. Use `ReferencePreview` to load a published section on demand, and `Playground` or `VariantPlayground` with trusted example loaders owned by your application.

* **Next.js**

  Create an App Router project with `docs init handbook --framework next`. The generated build runs `docs prepare-web` before `next build`. Add an existing publication to an App Router project with `createDocs` and `openPublication` from `@docs-sdk-dev/next/server`. Call `generateStaticParams` for public guides and `getMetadata` for their titles and canonical routes.

  Pass the page returned by `getPage` to `DocsPage` to carry its Context automatically. Define cross-framework preview loaders in a Client Component and import each framework only when its island is activated. When deploying to Vercel, trace the compiled publication with the application and verify the preview before using it for live traffic.

Install the packages from the same Docs SDK release. `docs prepare-web` writes `.docs-sdk/web-publication.json` for the trusted server to read. Keep that JSON outside public assets. For a private Next.js route, authorize the current request and return only its visible publication from `authorizePrivate`. The public loader supplies static generation, search and Markdown.

Use `defineTheme()` from the native adapter for layout and renderer overrides. The host sets response headers and cache policy and handles routing for the controls it adds.

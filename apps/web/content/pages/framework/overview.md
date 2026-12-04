---
dimensions: { locale: en }
description: "Choose the framework layer when your application already owns routes, layouts, sessions and data loading."
---

# Docs Framework

Use Docs Framework when your application owns the page around documentation. A customer portal can render a help article in its own layout, preserve its session, and use the SDK's navigation, outline and search contracts against one publication.

| Host               | Rendering boundary                                                               | Start                                                                                      |
| ------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Solid 2            | Server markup and native Solid controls                                          | [Embed a publication](/framework/rendering/)                                               |
| React              | Server document components and a separate client entry for interactive parts     | [Choose a Web host](/framework/hosts/)                                                     |
| Next.js App Router | React components with a Next host for building publications, routes and metadata | [Runnable App Router example](https://github.com/LioRael/docs-sdk/tree/main/examples/next) |

Documentation remains a publication. Resolve the route and its edition against that publication, render the content, and hydrate the navigation and interactive reading controls that your app uses. Keep private publication loading and session evaluation on the server.

## Choose the integration level

- Use [ready-made surfaces](/framework/surfaces/) for a full page, panel, dialog or inline article.
- Use [document and content parts](/framework/content-primitives/) to compose an article in your own layout.
- Build custom controls from public [behavior contracts](/framework/behaviors/) where your app owns the markup and state integration.
- Open the publication with the [Reader](/sdk/reader/) when you only need bytes, sections, references or search results.

For request-specific access or persistence, open an [application scope](/framework/application/). For an existing Vite app, see the [Vite build integration](/framework/vite/).

Start with [installation and compatibility](/reference/compatibility/) to select the entry points your installed version provides.

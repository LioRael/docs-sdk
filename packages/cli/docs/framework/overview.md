# Docs Framework

Use Docs Framework when your application owns the page around documentation. A customer portal can render a help article in its own layout, preserve its session, and use the SDK's navigation, outline and search contracts against one publication.




Render server markup and native Solid controls. Start by [embedding a publication](rendering.md).














Documentation remains a publication. Resolve the route and its edition against that publication, render the content, and hydrate the navigation and interactive reading controls that your app uses. Keep private publication loading and session evaluation on the server.

## Choose the integration level

- Use [ready-made surfaces](surfaces.md) for a full page, panel, dialog or inline article.
- Use [document and content parts](content-primitives.md) to compose an article in your own layout.
- Build custom controls from public [behavior contracts](behaviors.md) where your app owns the markup and state integration.
- Open the publication with the [Reader](../sdk/reader.md) when you only need bytes, sections, references or search results.

For request-specific access or persistence, open an [application scope](application.md). For an existing Vite app, see the [Vite build integration](vite.md).

Start with [installation and compatibility](../reference/compatibility.md) to select the entry points your installed version provides.

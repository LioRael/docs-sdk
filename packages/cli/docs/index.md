# Docs SDK guides (@docs-sdk-dev/cli 0.3.0)

The guides for this installed version. Read the guide for your task. `../llms.txt` covers everyday agent workflows. Run `docs guide --advanced` for the operation reference.

- [Overview](./overview.md): Documentation as structure: one build makes a website, Markdown and a manifest that readers, applications and agents all read alike.
- [Getting started](./getting-started.md): Build the sample site, read sections without a browser, and maintain a shared template.
- [Authoring](./authoring.md): Write guides in Markdown or MDX with built-in Callout, Steps and Tabs components.
- [Custom components](./mdx-components.md): Declare MDX components with literal props and a required Markdown projection, and render them on the web with Solid, React, Vue or Svelte.
- [Editor integration](./editors.md): Run docs lsp in VS Code, Neovim or Zed for diagnostics, completion, hover and go to definition while you write pages.
- [Versions and languages](./editions.md): Publish a page in several versions or languages as editions of one document, each at its own URL.
- [Primitives](./primitives.md): Use documentation behaviors from an app or script without a browser, such as picking a page's version and language with the Editions primitive, and render their parts in any framework.
- [Add Docs SDK to an existing content host](./existing-host.md): Read host-owned MDX, check provider facts against local pages, and migrate a structured draft.
- [Configuration](./configuration.md): Set the site's title, URL, navigation, edit links, preview image, interface language, static files and redirects.
- [Deploy](./deploy.md): Publish the built site to GitHub Pages, Netlify, Cloudflare Pages, Vercel or any static host, and check changes before they go live.
- [Agents](./agents.md): Answer agents from the documentation's structure: search, sections, traced facts, an MCP server that is read-only until you allow edits, and the agent guide.
- [Search](./search.md): Site search and agent search rank sections; a retrieval evaluation checks them on every build.
- [Impact](./impact.md): See which pages, editions, sections and facts an edit affects before publishing, locally or in a pull request.
- [Contracts](./contracts.md): Checkable promises about the documentation: complete reference pages, written descriptions and current translations.
- [Solid reference pages](./component-reference.md): Generate reference pages from Solid source files: input tables, live previews, examples, editions and a shared section order.
- [API reference](./api-reference.md): Generate one page per OpenAPI operation, with field tables, tag groups and schemas shared across files.
- [Migrate from Fumadocs](./migrate-from-fumadocs.md): Plan a Fumadocs site's move, see what needs attention, then write the pages and redirects.
- [Generating documentation](./generating-documentation.md): Discover source entries, validate template data and overlay generated pages.
- [Migrate from Lenso Docs](./migrate-from-lenso-docs.md): Review a Lenso Docs checkout, migrate compatible content and shared templates to a separate SDK project, and compare its published editions.
- [Publish without a website](./portable-publication.md): Publish Markdown and semantic shards for a Reader or Agent, select search and add a custom delivery file.
- [Reading preferences](./reading-preferences.md)
- [Choose a Reader host](./reader-host.md)

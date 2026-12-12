# Metadata and social previews

Read the [official metadata guide](https://docs-sdk.dev/site/metadata/) when changing SEO, social cards, or indexing. Use `content/metadata.ts` for shared metadata, a scoped declaration under `content/pages/` for directory or edition defaults, and page metadata for an individual override. Place the shared image at `content/og.png` or a page image beside its source as `<document>.og.png`. For automatic cards, enable `openGraph: { image: "auto" }` and install the renderer documented for that SDK version.

Choose article fields explicitly with `showMetadata`. To support structured consumers, keep user-defined fields in custom metadata and validate them with a project or named Standard Schema. Read system and semantic values from the Reader, manifest or diagnostics when needed.

Set `site.url` to the eventual deployment URL and mount path. Inspect the built HTML without JavaScript and request its social image directly. Compare canonical, alternates, indexing directives, and sitemap membership for the changed editions. When the site uses access control, make the same requests anonymously and verify that protected routes and their images remain outside public output. Use `docs audit --site` and the dev inspector to locate configuration and rendering problems.

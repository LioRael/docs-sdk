# Field notebook

Run `node --import tsx examples/blog/src/site.ts` from the repository root after `bun run check`. Open the printed URL for the chronological archive, article pages, monthly, category, author and tag archives and RSS feed. The same host serves `sitemap.xml` under the configured base URL, including alternate links between localized help pages.

Posts are Markdown with frontmatter or native JSON with a `post` metadata object and literal content blocks. Both describe a title, author, category and publication date. Use a calendar date in YYYY-MM-DD format. The home page links to each published month, newest first. A post can opt into the shared field-note footer. The source and footer revisions identify the rendered article.

The host selects published records once and serves that snapshot. To publish a draft, remove its draft flag, assign its publication date and rebuild the host snapshot. Run `bunx playwright test tests/blog-site.spec.ts` to check the publication transition in a browser. The host accepts an explicit canonical base URL for deploying under a subdirectory.

The native Seedlings article includes a structured blockquote. Its paragraph is selectable in the rendered article and stays quoted in the content projection.

A post ending in `.portable.json` is a CMS export with an `_id`, the blog's metadata and a Portable Text `body`. The host uses the original document ID in article routes and hashes the original bytes for provenance. It accepts text blocks with spans, decorators and annotations. The Portable Text serializer handles adjacent marks and link definitions before Core projects the resulting content. A lossy mark or style stops the build with the source file and Portable Text path. Keep custom media in the CMS until the host has a matching renderer. Records with draft IDs stay unpublished.

The sample in `posts/sowing-notes.portable.json` can be published by assigning a publication date and clearing its draft flag. See the [Portable Text Markdown serializer](https://github.com/portabletext/markdown) for the conversion contract.

A block or inline Portable Text image accepts a resolved `src` or `asset.url`, an `alt` string (empty for a decorative image), and an optional `title`. For example, `{"_type":"image","asset":{"url":"https://media.example.org/tray.jpg"},"alt":"Seedlings in a tray"}` embeds the same image in the article and RSS. The exporter owns asset delivery and resolves asset IDs before import. Supply the final crop and project any caption separately. The importer reports the source field if it cannot preserve an image.

A Portable Text `postReference` annotation carries a CMS reference in `post._ref`. The blog resolves that ID to an article URL under its configured canonical base, including in RSS item descriptions. The target must be published whenever the referring post is published. Withdrawing a referenced article reports the originating export and field. Remove the citation or withdraw both articles in the same snapshot. Ordinary link annotations and post references each occupy one link destination per span.

The native Seedlings post uses a `notebook.tag` inline annotation. The host checks the tag against the article’s tags and renders its label as a link to the corresponding archive.

Run `node --import tsx examples/blog/src/archive.ts --review-tag-upgrade examples/blog/posts/seedlings.json` from the repository root to print the upgraded candidate. Version 2 stores `{ "tag": "Shade" }` and accepts an optional link title. The checked-in example exercises the version-1 read path.

To give the native Seedlings article durable edit addresses, pass its original JSON text to `upgradeContentJsonDocument` from `@docs-sdk-dev/core/content-json`. Review the returned `source` before saving. Version 2 requires a unique `blockId` on each top-level block. The migration keeps existing IDs and assigns unused IDs to anonymous roots. Nested content, post metadata and whitespace retain their original bytes. Repeating the migration returns the same text.

Both native file versions decode to the portable v1 content tree. Use `sourceVersion` to identify the file format and the returned source text for subsequent source edits. The browser integration migrates the existing tag annotation, upgrades the file, edits the addressed block and publishes the resulting article.

A published article can attach one recording through its post metadata. The native JSON format uses `post.recording`, and a Portable Text export uses a top-level `recording`. For example:

```json
{
  "title": "Greenhouse sounds",
  "url": "https://media.example.org/greenhouse.mp3",
  "type": "audio/mpeg",
  "length": 216038,
  "transcript": "https://media.example.org/greenhouse.txt"
}
```

The host renders a labeled audio or video player with a direct file link. RSS readers receive the same file as an enclosure, including its MIME type and size in bytes. An optional transcript link appears both on the page and in the feed description. The publisher supplies the media file and its metadata.

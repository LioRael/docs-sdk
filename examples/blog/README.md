# Field notebook

Run `node --import tsx examples/blog/src/site.ts` from the repository root after `bun run check`. Open the printed URL for the chronological archive, article pages, category, author and tag archives and RSS feed.

Posts are Markdown with frontmatter or native JSON with a `post` metadata object and literal content blocks. Both describe a title, author, category and publication date. A post can opt into the shared field-note footer. The source and footer revisions identify the rendered article.

The host selects published records once and serves that snapshot. To publish a draft, remove its draft flag, assign its publication date and rebuild the host snapshot. Run `bunx playwright test tests/blog-site.spec.ts` to check the publication transition in a browser. The host accepts an explicit canonical base URL for deploying under a subdirectory.

The native Seedlings article includes a structured blockquote. Its paragraph is selectable in the rendered article and stays quoted in the content projection.

# Writing pages

Create a Markdown file in a folder under `content`. Its folder is its section, its file name its URL, and its first `#` heading its title. Frontmatter is optional:

```md
---
description: One sentence for search results and link previews.
---

# Deploy

Publish this guide with your application.
```

Add optional `_meta.json` or `_meta.ts` in a folder to set its navigation label, order and defaults. Pages it does not list follow by title.

Use the Content API in `.ts` to build semantic content from typed records. Use `.tsx` for a native page or hybrid view. The [authoring guide](https://docs-sdk.dev/site/authoring/) shows the export conventions for Solid, React and Next.js.

Before publishing, run `npm run check` to check the documentation and `npm run build` to build it for your host. Use `docs guide` for the commands available in your installed CLI.

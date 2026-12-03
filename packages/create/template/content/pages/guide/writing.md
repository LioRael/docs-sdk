---
description: "Add a page, order a section, and check the site before publishing."
---

# Writing pages

Create a Markdown file in a folder under `content/pages`. Its folder is its section, its file name its URL, and its first `#` heading its title. Frontmatter is optional:

```md
---
description: One sentence for search results and link previews.
---

# Deploy

Publish this guide with your application.
```

`_meta.json` in a folder sets the section's name and the order of its pages. Pages it does not list follow by title.

Use the Content API in `.ts` to build semantic content from typed records. Use `.tsx` for a native page or hybrid view. The installed authoring guide, `node_modules/@docs-sdk-dev/cli/docs/site/authoring.md`, shows the export conventions for Solid, React and Next.js.

Before publishing, run `npm run check` to check the documentation and `npm run build` to build it for your host. The full guides for this version are in `node_modules/@docs-sdk-dev/cli/docs`.

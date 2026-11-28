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

Serve the files in dist/site from any static host.
```

`_meta.json` in a folder sets the section's name and the order of its pages. Pages it does not list follow by title.

Before publishing, run `npx docs-site check` for broken promises such as missing descriptions, and `npx docs-site build` to write the site to `dist/site`. The full guides for this version are in `node_modules/@docs-sdk-dev/cli/docs`.

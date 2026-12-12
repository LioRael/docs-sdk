# Migrate Astro Starlight to Docs SDK

Read astro.config.mjs and compare sidebar groups, slugs, locale prefixes and root placement. Literal Steps and FileTree preserve their Markdown lists. Supported Tabs and TabItem preserve panel content and labels. Confirm layout and tab synchronization losses, splash page hero content, Astro imports and any custom content loader before accepting each page.

Use this preview with the [migration workflow](migrate.md). Replace the source directory and URL prefix together if your project differs.

```sh
docs migrate starlight src/content/docs --scope manual --source-base / --preview
```

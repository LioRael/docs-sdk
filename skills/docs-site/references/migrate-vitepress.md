# Migrate VitePress to Docs SDK

Inspect .vitepress/config.* for base, rewrites, cleanUrls and localized sidebars. When the English sources are rewritten to the root, select the English directory for both commands. Check legacy .html URLs and fragments in a browser. Review container titles, Vue interpolation, script setup, custom theme components and home layout. Computed URL policies require comparison with the original build.

Use this preview with the [migration workflow](migrate.md). Replace the source directory and URL prefix together if your project differs.

```sh
docs migrate vitepress docs --scope manual --source-base / --preview
```

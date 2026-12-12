# Migrate Docusaurus to Docs SDK

Read the docs plugin’s routeBasePath and select the matching source base. Check numeric file prefixes, explicit slugs, IDs, category metadata and heading IDs such as {#quick-start}. Underscore-prefixed partials are imports. Inspect pages using those partials, computed sidebars, versioned docs, translated docs and React components against their original published routes.

Use this preview with the [migration workflow](migrate.md). Replace the source directory and URL prefix together if your project differs.

```sh
docs migrate docusaurus docs --scope manual --source-base /docs --preview
```

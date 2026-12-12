# Migrate Mintlify to Docs SDK

Point the adapter at the tree containing docs.json or mint.json. Check the original group, tab and page order against the generated sidebar. Inspect domain-relative links and verify their fragments on the target. Literal callouts preserve their content. CardGroup column counts, generated schema markup, imported snippets and custom React components require individual review.

Use this preview with the [migration workflow](migrate.md). Replace the source directory and URL prefix together if your project differs.

```sh
docs migrate mintlify docs --scope manual --source-base / --preview
```

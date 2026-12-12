# Migrate Fumadocs to Docs SDK

Inspect meta.json order and folder groups, localized filenames and the application's source loader. For dot-suffixed English/French files, add `--locales en,fr --default-locale en --i18n-parser dot --hide-locale default-locale` to both commands only if those settings match the original URLs. For localized directories select `dir`. Review each unsupported MDX component and public asset finding. Include returned dimension, edition and URL declarations when the plan supplies them.

Use this preview with the [migration workflow](migrate.md). Replace the source directory and URL prefix together if your project differs.

```sh
docs migrate fumadocs content/docs --scope manual --source-base /docs --preview
```

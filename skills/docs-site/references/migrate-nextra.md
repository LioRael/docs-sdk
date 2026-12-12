# Migrate Nextra to Docs SDK

Choose the directory actually supplying MDX. For App Router use the nearest app root and preserve route groups and page.mdx placements. For content-directory projects change both commands to that directory. Check _meta ordering, external links, root homepage and any computed layouts or metadata. Inspect relative media and Next.js asset routes against the original deployment.

Use this preview with the [migration workflow](migrate.md). Replace the source directory and URL prefix together if your project differs.

```sh
docs migrate nextra app --scope manual --source-base / --preview
```

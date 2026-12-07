# Working on the documentation

Edit pages in `content/pages`. Generated references cite the source to edit. Colocate templates and views with their pages. Use `@dimension=value/` subdirectories for edition data. This source workspace's `docs.config.ts` wires the shared reference example to the captured file reader. Use the existing project settings for site-wide changes.

Use `bun run docs dev` for a preview. Use `bun run docs context <question>` for edition-specific knowledge and `bun run docs check --changed` to validate edits. Run `bun run docs build` to generate the site.

<!-- product-docs:start -->

Use product-docs when writing or maintaining product documentation. Check the product source and the official Docs SDK guide for the installed version. Follow content/ conventions and verify the affected publication. Use docs-site for Site mechanics if available.
<!-- product-docs:end -->

Install the official Skill with `npx skills@latest add LioRael/docs-sdk --skill product-docs`. Use the [official Site guide](https://docs-sdk.dev/site/) and the commands printed by the installed `docs guide`.

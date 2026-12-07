# Working on the documentation

Edit pages in `content/pages`. Generated references cite the source to edit. Colocate templates and views with their pages. Use `@dimension=value/` subdirectories for edition data. This source workspace's `docs.config.ts` wires the shared reference example to the captured file reader. Use the existing project settings for site-wide changes.

Use `bun run docs dev` for a preview. Use `bun run docs context <question>` for edition-specific knowledge and `bun run docs check --changed` to validate edits. Run `bun run docs build` to generate the site.

<!-- docs-site:start -->

Follow the docs-site Skill and the manual for the installed release. Use `docs.config.ts` and `content/` conventions. Run the Site check and build after changes.
<!-- docs-site:end -->

Install the official Skill with `npx skills@latest add LioRael/docs-sdk --skill docs-site`. Use the [official Site guide](https://docs-sdk.dev/site/) and the commands printed by the installed `docs guide`.

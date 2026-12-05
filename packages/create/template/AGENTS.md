# Working on the documentation

Edit pages in `content`. Generated references cite the source to edit. Keep resources next to the content they serve. Docs SDK discovers suffixes such as `.view.ts`, `.template.ts` and `.extension.ts` throughout `content/`. Query existing documents with `query.documents`. Add `docs.config.ts` when the project needs site-wide settings.

Use `docs dev` for a preview. Use `docs context <question>` for edition-specific knowledge and `docs check --changed` to validate edits. Run `docs build` to generate the site.

<!-- docs-site:start -->

Follow the docs-site Skill and the manual for the installed release. Use `docs.config.ts` and `content/` conventions. Run the Site check and build after changes.
<!-- docs-site:end -->

Install the official Skill with `npx skills@latest add LioRael/docs-sdk --skill docs-site`. For request-time rendering, run `npm run build:ssr` and `npm start`.

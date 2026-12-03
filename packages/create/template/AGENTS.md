# Working on the documentation

Edit pages in `content/pages`. Generated references cite the source to edit. Discoverable resources live under `content/` and use a type suffix such as `.collection.ts` or `.extension.ts`. Add `docs.config.ts` when the project needs site-wide settings.

Use `docs dev` for a preview. Use `docs context <question>` for edition-specific knowledge and `docs check --changed` to validate edits. Run `docs build` to generate the site.

Read the official Skill at `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md` first. Follow its task reference and the matching guide in `node_modules/@docs-sdk-dev/cli/docs/index.md`. For request-time Site rendering, use `npm run build:ssr` and `npm start`.

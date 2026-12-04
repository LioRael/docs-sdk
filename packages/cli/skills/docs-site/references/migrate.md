# Migrate a site

Choose the source notes before planning: [Fumadocs](migrate-fumadocs.md), [Mintlify](migrate-mintlify.md), [Docusaurus](migrate-docusaurus.md), [Starlight](migrate-starlight.md), [VitePress](migrate-vitepress.md), or [Nextra](migrate-nextra.md). Read the installed [migration reference](https://docs-sdk.dev/reference/migration/) for adapter options and match them to the source deployment.

1. Work from the destination with the upstream tree available. Inventory the original URL prefix, locale layout, navigation, assets and custom MDX before running the preview.
2. Run `docs migrate <adapter> <source-dir> --scope manual --source-base <old-prefix> --preview > migration-plan.json` with options from the source notes. Inspect pages, skipped files, diagnostics, redirects and proposed file bytes. Follow diagnostic locations, check whether any ordered groups, IDs or headings were lost, and track blocked files or dependencies.
3. When authorized, apply the reviewed revision using identical source arguments and adding `--write --expected-plan "$revision"` in place of `--preview`. Read the value with `revision=$(node -p "require('./migration-plan.json').planRevision")`. A stale plan needs a fresh review. Follow the apply result's `next` instructions to merge generated redirects and any dimension or edition configuration.
4. Run `docs check` and `docs build`. Exercise old URLs, fragments, redirects, navigation, media and new Markdown. Verify affected locales and manually converted components against the original site. Keep upstream content available until its dependents are verified.

When simplifying an existing Docs SDK project, keep named view and group IDs when moving definitions to `content/navigation/`. Use `nav.directory` for directory order and keep actual interface copy overrides in `site/labels/`. Check saved preferences against the resulting values.

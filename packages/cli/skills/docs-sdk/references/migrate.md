# Review a migration

Identify the source framework, original URL prefix, locale layout, navigation metadata, assets and custom MDX. Read the matching migration guide in the installed docs index. The CLI package also ships source-specific runbooks under `skills/docs-sdk-migrate-<framework>/SKILL.md` for Fumadocs, Docusaurus, Mintlify, Nextra, Starlight and VitePress in releases that support them. These can be read directly without installing six skills into the agent.

Begin with the installed CLI's read-only migration preview. Confirm representative pages, blocked components, proposed redirects, skipped content and the source revision. If a URL or anchor has an external consumer, test it explicitly. Apply the reviewed plan against its expected revision and integrate the returned config with the existing config. A stale plan needs a fresh review.

When simplifying an existing Docs SDK project, retain named view and group IDs when moving definitions to `content/navigation/`. Replace manual directory enumerations with `nav.directory` and leave actual copy overrides in `site/labels/`. Check saved preferences against the resulting values.

Build the destination and visit a representative old link, its new page and a nested anchor. Report any hand conversions alongside the migrated routes. Keep upstream content available until the pages that depend on it have been verified.

# Migrate a site

For a preview, run the matching command from the destination with the upstream tree available locally. Adjust the directory, original URL prefix and locale settings. Use `docs migrate --help` to check your installed adapter.

- [Fumadocs](migrate-fumadocs.md) · [Mintlify](migrate-mintlify.md) · [Docusaurus](migrate-docusaurus.md)
- [Starlight](migrate-starlight.md) · [VitePress](migrate-vitepress.md) · [Nextra](migrate-nextra.md)
- GitBook Git Sync. Use `docs migrate gitbook book --scope kb --source-base /handbook --preview`. Check `.gitbook.yaml`, the content root, README, summary and redirects.
- Lenso Docs. Use `docs migrate lenso . --preview` from the local checkout. Review the proposed `migrated-lenso` directory and any unsupported configuration. A partial import takes an HTTP(S) origin for `--source-base`.

Read skipped files, diagnostics, planned paths, navigation, assets and redirects. For a preview-only request, report blockers and stop before writes.

When authorized, replace `--preview` with `--write --expected-plan "$revision"` using the reviewed `planRevision` and identical input arguments. Review again if stale. Follow `next` for redirects and dimensions. Check and build the destination. Test old URLs, fragments, media, converted MDX, navigation and Markdown in each affected locale.

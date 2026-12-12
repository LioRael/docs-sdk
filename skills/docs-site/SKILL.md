---
name: docs-site
description: Create, maintain, migrate or deploy a standalone Docs SDK Site. Use for pages, editions, navigation, themes, search, access and imports from other documentation tools.
---

# Work in the package that builds the Site

For a page edit, follow a neighbor’s path and metadata. Use Markdown, preserve IDs and fragments, and edit the source reported by `docs explain TARGET` for generated pages. Check the changed links and affected editions. Use the installed `docs check --changed` with a build baseline, otherwise `docs check`. For new routes or output changes, build and inspect the HTML and Markdown. Stop there for ordinary edits.

Open only the matching procedure. Use `docs <command> --help` for unfamiliar flags.

Check the installed Site version in `node_modules/@docs-sdk-dev/site/package.json` and use the local `docs guide` for commands. Open `node_modules/@docs-sdk-dev/site/docs/index.md` and read only the guide for this task. If the manual is absent, as in npm 0.8.1, use the [authoring guide](https://docs-sdk.dev/content/site/authoring/index.md) when online. Confirm examples against installed declarations and CLI help, especially on older releases.

- [New Site or SSR](references/setup.md) · [Stage and verify a deployment](references/verification.md)
- [Translation review or stale editions](references/editions.md)
- [Navigation, generated pages, TSX, appearance or search](references/site.md)
- [Metadata and social images](references/metadata.md)
- [Login or restricted pages](references/access.md). Test both allowed and denied requests and check for leaks in public output.
- [Migration preview and apply](references/migrate.md). Start with the source adapter’s preview.

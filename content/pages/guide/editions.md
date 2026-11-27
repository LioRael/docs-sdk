---
description: "Publish a page in several versions or languages as editions of one document, each at its own URL."
---

# Versions and languages

Put editions of a page in `@name=value` folders. A translation that uses another file name sets the shared `id`:

```text
content/pages/cli/@version=v2/@locale=en/install.md
content/pages/cli/@version=v2/@locale=fr/installer.md   (id: install)
```

Both are editions of `cli/install`, published at `/cli/version/v2/locale/en/install/` and `/cli/version/v2/locale/fr/install/`. The `dimensions` export in `content/project.ts` sets the order the URL names them in.

## Switch editions

A page with editions shows one switcher per dimension it varies in, such as Version and Language. Each value links to the edition that keeps the others: switching to French stays on v2. A value with no such edition is listed without a link, and All editions lists every combination. Languages are named in their own language, such as Français. The switchers are plain links and work without JavaScript.

Each edition is a page of its own for readers, search and agents, and they share one document identity, so tools such as `docs trace` and the language alternates search engines read know they are the same page.

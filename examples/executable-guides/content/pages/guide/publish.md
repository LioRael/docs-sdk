# Publish a support page

Create a short guide that explains how to restore a backup.

```md title="content/pages/guide/restore.md" docs-write
# Restore a backup

Verify the checksum before restoring the archive.
```

Check the page and its links.

```sh docs-run
docs validate
```

Build the static site.

```sh docs-run
docs build
```

Find the safety instruction in the HTML article and the portable Markdown.

```json docs-expect
{ "file": "guide/restore/index.html", "contains": "Verify the checksum" }
```

```json docs-expect
{ "file": "content/guide/restore/index.md", "contains": "Verify the checksum" }
```

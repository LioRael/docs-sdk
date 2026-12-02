---
description: "Publish a Markdown page, add a callout, and serve images from your project."
---

# Write a page

Create `content/pages/guide/recovery.md`. The folder supplies the scope, the filename supplies the document ID, and the first heading names the page. Run `docs dev` and open `/guide/recovery/`.

```markdown
# Restore a backup

Download the archive for the release you want to restore.

## Check the archive

Compare its SHA-256 digest with the checksum in the release notes.
```

The second heading gives readers a shareable anchor. Link to it as `/guide/recovery/#check-the-archive`. Add a `description` in frontmatter when the first sentence alone would be a poor search result.

## Include a warning

Rename the file to `.mdx` when it needs a built-in content component. Docs SDK can project a callout to both the web and a plain Markdown warning. A reader using the CLI gets the instruction too.

```mdx
<Callout type="warn" title="Before restoring">

Save a copy of the current archive.

</Callout>
```

Keep images and downloads in `public/`. For `public/images/restore.png`, write `![The restore dialog with an archive selected](/images/restore.png)`. Write site paths from the root even when deploying under a prefix.

Use the [content syntax reference](/reference/syntax/) for structured documents and custom components. Run `docs validate` after moving pages or renaming headings.

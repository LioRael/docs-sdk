# @docs-sdk-dev/web/page-actions

## Exports

Import from `@docs-sdk-dev/web/page-actions`. Inspect the installed entry’s TypeScript declarations for full signatures.

### PageAction

### PageActionTarget

Page actions: copy the page's published Markdown, or open it in an AI assistant. Framework-free, so the Site and
every native host offer the same actions with their own markup.

### copyPageMarkdown

Write a page's Markdown to the clipboard while the click's user activation lasts. Browsers that accept a pending
ClipboardItem (Safari requires it) receive the fetch as a promise; others fetch first, then write the text.

### pageActionTargets

### pageActions

The actions a page offers. A page without public Markdown (such as one behind access control) offers none, and an
assistant link needs the Markdown's absolute URL, which only a site with `site.url` has: the assistant fetches it.

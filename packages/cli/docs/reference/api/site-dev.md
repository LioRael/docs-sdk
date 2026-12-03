# @docs-sdk-dev/site/dev

## Exports

Import from `@docs-sdk-dev/site/dev`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DevEvent

### DevMessage

### DevServer

`docs dev`: build, serve the site, rebuild when a project file changes, and reload open pages. Each rebuild is the
same build `docs build` runs, so what you see is what you publish; content edits reuse the cached Web build, so
they only recompile and rewrite. A failed rebuild keeps the last good site up and shows the error on every open
page, with its file and line, until a rebuild succeeds.

### serveDev

### servePreview

Serve the current exported files without loading project code or triggering a build.

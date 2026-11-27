# Edit a structured article

From the repository root run `bun run build:packages`, then `bunx vite examples/editor`. Edit the visitor guide and inspect its reader preview. Select the hours fragment to detach it, or select the custom note to edit its text. Publish once, make another change, then switch the preview between Draft and Published.

ProseMirror owns browser selection, text entry, marks, keyboard commands and undo history. The host converts changed top-level nodes into a Core block splice. Existing fragments, slots, custom blocks and raw Markdown remain atomic nodes with their original data. Editable paragraphs and headings support inline code, bold, emphasis and strikethrough. Press Command-Shift-X on macOS or Control-Shift-X on other platforms to toggle strikethrough. Changed inline content is normalized to ProseMirror's mark order. The example uses an in-memory store for the current tab; the Node file adapter is tested separately.

Run `bunx playwright test tests/editor.spec.ts` for the browser interactions. Browser automation covers typing, selection, undo, detachment, custom properties and draft/publication separation. The Chromium browser test drives its input-method composition API through a Chinese candidate change, commit and cancellation, then checks the saved publication. Physical keyboards, operating-system candidate windows and collaborative input require separate device and integration tests.

Hosts can assign a unique `blockId` to any authored top-level block. The example assigns addresses to its title and welcome paragraph. Single-block edits retain the address through `block.replace`; a split keeps it on the first paragraph and pasted copies have no inherited address. Session commits still compare the document revision. Composed views omit authoring addresses so repeated fragment instances can share a document.

The initial draft contains a version-1 note. The host calls `upgradeContentBlocks` with its note schema and commits the migrated tree against the old revision before opening ProseMirror. This also handles registered blocks inside slot defaults and include overrides. Each referenced fragment has its own revision and can be upgraded independently.

Open `/collaboration.html` in the same Vite server to edit two copies of an article. Each editor keeps unconfirmed ProseMirror steps and its own Docs SDK edit session. Sync exchanges versioned steps through an in-page authority and rebases pending changes with `prosemirror-collab`. Publish commits the synchronized draft and pins its revision. The example runs in one browser tab. A networked host owns authentication, transport and durable storage for the step log.

The editor creates its initial article and shared hours fragment with one `commitBatch`. Both revisions become visible together. An adapter with single-document writes can still be used by a single-document edit session.

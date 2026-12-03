# @docs-sdk-dev/core/edit

## Exports

Import from `@docs-sdk-dev/core/edit`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AtomicContentStore

Adapters offering atomic multi-document writes expose this additional capability.

### AuthoredContent

### ContentDiff

### ContentPatch

### ContentRelease

### ContentRevision

### ContentStore

### DraftWatchOptions

### DraftWrite

### MarkdownBlockEdit

### MdxAttributeEdit

### PublicationStore

Public read capabilities shared by the in-memory and file adapters.

### WatchableContentStore

### createEditSession

An editor owns its working copy. A failed batch or durable commit leaves the last working copy intact.

### createMemoryContentStore

In-memory revision history with atomic draft writes and one publication pointer. Select the public read set explicitly.

### createPublishedView

Pin a release and expose only the document IDs the host authorized for this audience.

### diffContent

Compare authored content, keeping the common prefix and suffix outside the candidate patch.

### editMdxAttribute

Replace one literal MDX property, preserving all other source bytes.

### editableMdxElements

Locate elements and literal properties in supported semantic MDX, keeping offsets into the original source.

### inspectMarkdownBlocks

Child indices start at the document root. A list item occupies one level between its list and its blocks.

### isAuthoredContent

### locateMarkdownBlock

Locate the authored Markdown block at a path from inspectMarkdownBlocks.

### markdownValueSpans

Source spans whose text can contain a value binding, using the same nodes as projection.

### patchContent

Pure patch against the current working value. Move destinations index the sequence after removal.

### reviewMarkdownBlock

Review a positional replacement against one pinned source, returning the exact original slice and candidate.

### supportsAtomicDrafts

Narrow an existing draft store without performing a write.

### supportsDraftWatch

Draft observation is optional and separate from publishing.

### supportsPublication

Publishing includes pinned reads and rollback. All four methods belong to the same adapter.

### watchDraft

Derive a draft watch from an adapter's verified, revision-aware reads.

import { isContentTree, type ContentBlock, type ContentTree } from "./content.js"
import {
  editMdxAttribute,
  editMarkdownBlock,
  type MarkdownBlockEdit,
  type MdxAttributeEdit,
} from "./markdown.js"
export {
  supportsAtomicDrafts,
  supportsDraftWatch,
  supportsPublication,
} from "./store-capabilities.js"
export {
  editableMdxElements,
  markdownValueSpans,
  editMdxAttribute,
  inspectMarkdownBlocks,
  locateMarkdownBlock,
  reviewMarkdownBlock,
  type MarkdownBlockEdit,
  type MdxAttributeEdit,
} from "./markdown.js"
import { DocsError } from "./model.js"
import { canonicalJson } from "./semantic.js"

export type AuthoredContent =
  { format: "markdown"; source: string } | { format: "blocks"; content: ContentTree }
export function isAuthoredContent(value: unknown): value is AuthoredContent {
  if (!value || typeof value !== "object" || !("format" in value)) return false
  return value.format === "markdown"
    ? "source" in value && typeof value.source === "string"
    : value.format === "blocks" && "content" in value && isContentTree(value.content)
}

export interface ContentRevision {
  id: string
  revision: string
  value: AuthoredContent
}
export interface ContentStore {
  read(id: string, revision?: string): Promise<ContentRevision | null>
  /** null requires the document to be absent. Compare and replace as one operation. */
  commit(id: string, expected: string | null, value: AuthoredContent): Promise<ContentRevision>
}
export interface DraftWatchOptions {
  signal?: AbortSignal
  /** Interval between samples for polling adapters. Defaults to 250 milliseconds. */
  pollIntervalMs?: number
}
export interface WatchableContentStore extends ContentStore {
  /** The current draft (null if absent), then changes to its revision. Changes between samples may be coalesced. */
  watch(id: string, options?: DraftWatchOptions): AsyncIterable<ContentRevision | null>
}

/** Derive a draft watch from an adapter's verified, revision-aware reads. */
export async function* watchDraft(
  store: Pick<ContentStore, "read">,
  id: string,
  { signal, pollIntervalMs = 250 }: DraftWatchOptions = {},
) {
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 1 || pollIntervalMs > 2_147_483_647)
    throw new DocsError(
      "DOCS_EDIT_INVALID",
      "The draft polling interval must be a positive timer duration.",
    )
  let previous: string | null | undefined
  while (!signal?.aborted) {
    const current = await store.read(id)
    if (signal?.aborted) return
    const revision = current?.revision ?? null
    if (revision !== previous) {
      previous = revision
      yield current
    }
    if (signal?.aborted) return
    await new Promise<void>((resolve) => {
      function finish() {
        clearTimeout(timer)
        signal?.removeEventListener("abort", finish)
        resolve()
      }
      const timer = setTimeout(finish, pollIntervalMs)
      signal?.addEventListener("abort", finish, { once: true })
    })
  }
}

export interface DraftWrite {
  id: string
  expected: string | null
  value: AuthoredContent
}
/** Adapters offering atomic multi-document writes expose this additional capability. */
export interface AtomicContentStore extends ContentStore {
  /** Check every expected draft revision and persist all writes or none. IDs must be distinct. Results follow input order. */
  commitBatch(writes: readonly DraftWrite[]): Promise<ContentRevision[]>
}
export type ContentPatch =
  | MdxAttributeEdit
  | MarkdownBlockEdit
  | { type: "source.replace"; start: number; end: number; expected: string; text: string }
  | { type: "block.replace"; blockId: string; block: ContentBlock }
  | { type: "blocks.splice"; index: number; remove: number; insert: ContentBlock[] }
  | { type: "blocks.move"; index: number; count: number; destination: number }

function invalid(message: string): never {
  throw new DocsError("DOCS_EDIT_INVALID", message)
}
function offset(value: number, max: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max
}

/** Pure patch against the current working value. Move destinations index the sequence after removal. */
export function patchContent(value: AuthoredContent, patch: ContentPatch): AuthoredContent {
  if (patch.type === "markdown.block") {
    if (value.format !== "markdown")
      return invalid("A Markdown block edit requires authored source.")
    return { format: "markdown", source: editMarkdownBlock(value.source, patch) }
  }
  if (patch.type === "mdx.attribute") {
    if (value.format !== "markdown")
      return invalid("An MDX property edit requires authored source.")
    return { format: "markdown", source: editMdxAttribute(value.source, patch) }
  }
  if (patch.type === "source.replace") {
    if (value.format !== "markdown") return invalid("A source replacement requires Markdown.")
    const { source } = value
    if (
      !offset(patch.start, source.length) ||
      !offset(patch.end, source.length) ||
      patch.start > patch.end ||
      source.slice(patch.start, patch.end) !== patch.expected
    )
      return invalid("Source range or expected text differs.")
    return {
      format: "markdown",
      source: source.slice(0, patch.start) + patch.text + source.slice(patch.end),
    }
  }
  if (value.format !== "blocks") return invalid("A block patch requires structured content.")
  if (patch.type === "block.replace") {
    const index = value.content.blocks.findIndex((block) => block.blockId === patch.blockId)
    if (typeof patch.blockId !== "string" || index < 0)
      return invalid("The addressed block is missing.")
    if (patch.block.blockId !== undefined && patch.block.blockId !== patch.blockId)
      return invalid("A replacement must retain its block ID.")
    return patchContent(value, {
      type: "blocks.splice",
      index,
      remove: 1,
      insert: [{ ...patch.block, blockId: patch.blockId }],
    })
  }
  const blocks = structuredClone(value.content.blocks)
  if (!offset(patch.index, blocks.length)) return invalid("Block index is outside the document.")
  if (patch.type === "blocks.splice") {
    if (!offset(patch.remove, blocks.length - patch.index))
      return invalid("Removal exceeds document length.")
    blocks.splice(patch.index, patch.remove, ...structuredClone(patch.insert))
    if (!isContentTree({ schemaVersion: 1, blocks }))
      return invalid("Invalid inserted blocks or duplicate block IDs.")
  } else {
    if (
      patch.type !== "blocks.move" ||
      !offset(patch.count, blocks.length - patch.index) ||
      !offset(patch.destination, blocks.length - patch.count)
    )
      return invalid("Invalid block move.")
    const moved = blocks.splice(patch.index, patch.count)
    blocks.splice(patch.destination, 0, ...moved)
  }
  return { format: "blocks", content: { ...value.content, blocks } }
}

export type ContentDiff =
  | { kind: "unchanged" }
  | { kind: "patch"; patch: Extract<ContentPatch, { type: "source.replace" | "blocks.splice" }> }
  | { kind: "replacement"; before: AuthoredContent; after: AuthoredContent }

function changedSpan(
  beforeLength: number,
  afterLength: number,
  same: (beforeIndex: number, afterIndex: number) => boolean,
) {
  let start = 0
  while (start < beforeLength && start < afterLength && same(start, start)) start++
  let beforeEnd = beforeLength,
    afterEnd = afterLength
  while (beforeEnd > start && afterEnd > start && same(beforeEnd - 1, afterEnd - 1)) {
    beforeEnd--
    afterEnd--
  }
  return { start, beforeEnd, afterEnd }
}

function splitsCodePoint(source: string, offset: number) {
  const left = source.charCodeAt(offset - 1),
    right = source.charCodeAt(offset)
  return left >= 0xd800 && left <= 0xdbff && right >= 0xdc00 && right <= 0xdfff
}

/** Compare authored content, keeping the common prefix and suffix outside the candidate patch. */
export function diffContent(before: AuthoredContent, after: AuthoredContent): ContentDiff {
  if (before.format === "markdown" && after.format === "markdown") {
    const original = before.source,
      candidate = after.source
    if (original === candidate) return { kind: "unchanged" }
    let { start, beforeEnd, afterEnd } = changedSpan(
      original.length,
      candidate.length,
      (left, right) => original[left] === candidate[right],
    )
    if (splitsCodePoint(original, start) || splitsCodePoint(candidate, start)) start--
    if (splitsCodePoint(original, beforeEnd) || splitsCodePoint(candidate, afterEnd)) {
      beforeEnd++
      afterEnd++
    }
    return {
      kind: "patch",
      patch: {
        type: "source.replace",
        start,
        end: beforeEnd,
        expected: original.slice(start, beforeEnd),
        text: candidate.slice(start, afterEnd),
      },
    }
  }
  if (before.format === "blocks" && after.format === "blocks") {
    const { blocks: previous, ...beforeMetadata } = before.content
    const { blocks: next, ...afterMetadata } = after.content
    if (canonicalJson(beforeMetadata) === canonicalJson(afterMetadata)) {
      const previousKeys = previous.map(canonicalJson),
        nextKeys = next.map(canonicalJson)
      const { start, beforeEnd, afterEnd } = changedSpan(
        previous.length,
        next.length,
        (left, right) => previousKeys[left] === nextKeys[right],
      )
      if (start === beforeEnd && start === afterEnd) return { kind: "unchanged" }
      return {
        kind: "patch",
        patch: {
          type: "blocks.splice",
          index: start,
          remove: beforeEnd - start,
          insert: structuredClone(next.slice(start, afterEnd)),
        },
      }
    }
  }
  return { kind: "replacement", before: structuredClone(before), after: structuredClone(after) }
}

/** An editor owns its working copy. A failed batch or durable commit leaves the last working copy intact. */
export function createEditSession(base: ContentRevision, store: ContentStore) {
  const id = base.id
  let revision = base.revision
  let committed = structuredClone(base.value)
  let working = committed
  let committing = false
  return {
    preview: () => structuredClone(working),
    review: () => ({ baseRevision: revision, diff: diffContent(committed, working) }),
    apply(patches: readonly ContentPatch[]) {
      if (committing) throw new DocsError("DOCS_EDIT_BUSY", "Commit in progress.")
      working = patches.reduce(patchContent, working)
    },
    async commit() {
      if (committing) throw new DocsError("DOCS_EDIT_BUSY", "Commit in progress.")
      committing = true
      try {
        const saved = await store.commit(id, revision, structuredClone(working))
        revision = saved.revision
        committed = structuredClone(saved.value)
        return saved
      } finally {
        committing = false
      }
    },
  }
}

export interface ContentRelease {
  revision: string
  documents: Record<string, string>
}

type Awaitable<T> = T | Promise<T>
/** Public read capabilities shared by the in-memory and file adapters. */
export interface PublicationStore extends ContentStore {
  release(): Awaitable<ContentRelease | null>
  publish(
    expectedLive: string | null,
    selected: Readonly<Record<string, string>>,
  ): Awaitable<ContentRelease>
  rollback(expectedLive: string, revision: string): Awaitable<ContentRelease>
  readPublished(id: string, release?: string): Awaitable<ContentRevision | null>
  /** Read one pinned release. Results follow the requested IDs, with null for missing members. */
  readPublishedBatch?(
    ids: readonly string[],
    release: string,
  ): Awaitable<readonly (ContentRevision | null)[]>
}

/** Pin a release and expose only the document IDs the host authorized for this audience. */
export function createPublishedView(
  store: Pick<PublicationStore, "readPublished" | "readPublishedBatch">,
  release: ContentRelease,
  allowed: Iterable<string>,
) {
  const pinned = release.revision
  const entries = [...new Set(allowed)]
    .sort()
    .flatMap((id) =>
      Object.hasOwn(release.documents, id) ? [[id, release.documents[id]!] as const] : [],
    )
  const documents = new Map(entries)
  function verify(id: string, result: ContentRevision | null | undefined) {
    if (!result || result.id !== id || result.revision !== documents.get(id))
      throw new DocsError("DOCS_STORE_INTEGRITY", `Published revision differs for ${id}.`)
    return result
  }
  async function read(id: string) {
    return documents.has(id) ? verify(id, await store.readPublished(id, pinned)) : null
  }
  return {
    list: () => [...documents.keys()],
    /** Hash only visible identities and revisions. Include host rendering and access policy in response caches. */
    revision: (digest: (input: string) => string) => digest(canonicalJson(entries)),
    read,
    async exportDocuments() {
      if (!store.readPublishedBatch)
        return Promise.all(entries.map(async ([id]) => (await read(id))!))
      const ids = [...documents.keys()]
      if (!ids.length) return []
      const batch = await store.readPublishedBatch(ids, pinned)
      if (batch.length !== ids.length)
        throw new DocsError(
          "DOCS_STORE_INTEGRITY",
          "Published batch differs from the requested document set.",
        )
      return ids.map((id, index) => verify(id, batch[index]))
    },
  }
}

/** In-memory revision history with atomic draft writes and one publication pointer. Select the public read set explicitly. */
export function createMemoryContentStore(digest: (text: string) => string) {
  const drafts = new Map<string, string>()
  const history = new Map<string, Map<string, AuthoredContent>>()
  const releases = new Map<string, ContentRelease>()
  let live: string | null = null
  const conflict = (id: string): never => {
    throw new DocsError("DOCS_REVISION_CONFLICT", `Revision changed for ${id}.`)
  }
  const lookup = (id: string, revision?: string): ContentRevision | null => {
    if (revision === undefined) return null
    const value = history.get(id)?.get(revision)
    return value ? { id, revision, value: structuredClone(value) } : null
  }
  function published(id: string, release: ContentRelease | undefined) {
    return release && Object.hasOwn(release.documents, id)
      ? lookup(id, release.documents[id])
      : null
  }
  async function commitBatch(writes: readonly DraftWrite[]) {
    const ids = new Set<string>()
    const prepared = writes.map(({ id, expected, value }) => {
      if (ids.has(id)) return invalid("A draft batch must contain distinct document IDs.")
      ids.add(id)
      if ((drafts.get(id) ?? null) !== expected) return conflict(id)
      if (!isAuthoredContent(value)) return invalid("Invalid authored content.")
      return { id, revision: digest(canonicalJson(value)), value: structuredClone(value) }
    })
    const result = structuredClone(prepared)
    for (const { id, revision, value } of prepared) {
      let versions = history.get(id)
      if (!versions) history.set(id, (versions = new Map()))
      versions.set(revision, value)
      drafts.set(id, revision)
    }
    return result
  }
  const store: AtomicContentStore = {
    async read(id, revision) {
      return lookup(id, revision ?? drafts.get(id))
    },
    async commit(id, expected, value) {
      return (await commitBatch([{ id, expected, value }]))[0]!
    },
    commitBatch,
  }
  return {
    ...store,
    watch: (id: string, options?: DraftWatchOptions) => watchDraft(store, id, options),
    release: () => (live === null ? null : structuredClone(releases.get(live)!)),
    publish(expectedLive: string | null, documents: Readonly<Record<string, string>>) {
      if (live !== expectedLive) return conflict("publication")
      for (const [id, revision] of Object.entries(documents))
        if (drafts.get(id) !== revision) return conflict(id)
      const revision = digest(canonicalJson(documents))
      const release = { revision, documents: structuredClone(documents) }
      releases.set(revision, release)
      live = revision
      return structuredClone(release)
    },
    rollback(expectedLive: string, revision: string) {
      if (expectedLive !== live) return conflict("publication")
      const release = releases.get(revision)
      if (!release) throw new DocsError("DOCS_RELEASE_MISSING", `Unknown release ${revision}.`)
      live = revision
      return structuredClone(release)
    },
    readPublished(id: string, release = live) {
      return published(id, release === null ? undefined : releases.get(release))
    },
    readPublishedBatch(ids: readonly string[], revision: string) {
      const release = releases.get(revision)
      return ids.map((id) => published(id, release))
    },
  }
}

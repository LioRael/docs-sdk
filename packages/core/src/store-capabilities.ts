import type {
  AtomicContentStore,
  ContentStore,
  PublicationStore,
  WatchableContentStore,
} from "./edit.js"

/** Narrow an existing draft store without performing a write. */
export function supportsAtomicDrafts(store: ContentStore): store is AtomicContentStore {
  return "commitBatch" in store && typeof store.commitBatch === "function"
}

/** Publishing includes pinned reads and rollback. All four methods belong to the same adapter. */
export function supportsPublication(store: ContentStore): store is PublicationStore {
  return (
    "release" in store &&
    typeof store.release === "function" &&
    "publish" in store &&
    typeof store.publish === "function" &&
    "rollback" in store &&
    typeof store.rollback === "function" &&
    "readPublished" in store &&
    typeof store.readPublished === "function"
  )
}

/** Draft observation is optional and separate from publishing. */
export function supportsDraftWatch(store: ContentStore): store is WatchableContentStore {
  return "watch" in store && typeof store.watch === "function"
}

import type { Operation } from "@docs-sdk-dev/core"
import { openPinnedReader } from "@docs-sdk-dev/reader"

/**
 * A published site that read operations consult instead of the project's `dist/site`, such as a deployed static site.
 * Every read it returns is verified against the artifact inventory of the publication it opened.
 */
export interface PublicationSource {
  /** Open the active publication. With an inventory SHA-256, refuse any other active publication. */
  open(
    expectedInventoryRevision?: string,
  ): Promise<Awaited<ReturnType<typeof openPinnedReader>> & { inventoryRevision: string }>
}

export interface Host {
  root: string
  signal?: AbortSignal
  publication?: PublicationSource
}

/** Operations keep their typed handlers. Only the heterogeneous registry hides the individual input types. */
export type HostOperation = Operation<never, unknown, Host>

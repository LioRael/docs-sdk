import type { Context, EntityVariant, Identity, Provenance } from "@docs-sdk-dev/core"
import type { Manifest, Resolution } from "@docs-sdk-dev/reader"
import type { DocsRuntime } from "./runtime.js"
export { classifyLink } from "@docs-sdk-dev/reader"

type Page = Manifest["documents"][number]
export type ReferenceTarget = (Identity & { section?: string }) | { entity: string }
export interface ResolvedReference {
  kind: "document" | "section" | "entity"
  title: string
  href?: string
  description?: string
  provenance: readonly Provenance[]
  /** A document reads only its requested section; a fact already carries its data. */
  preview(): Promise<string | EntityVariant | undefined>
}

/** Resolve against the host's current Reader; opening a link never requires fetching its article body. */
export function createReferenceBehavior(
  runtime: Pick<DocsRuntime, "reader"> & {
    facts?: { resolve(id: string, context: Context): Promise<Resolution<EntityVariant>> }
  },
  host: {
    allowed?(target: ReferenceTarget, context: Context): boolean
    href?(page: Page, section?: Page["sections"][number]): string | undefined
    describeEntity?(
      id: string,
      fact: EntityVariant,
    ): { title: string; href?: string; description?: string }
  } = {},
) {
  return {
    async resolve(
      target: ReferenceTarget,
      context: Context = {},
    ): Promise<Resolution<ResolvedReference>> {
      const permitted = () => host.allowed?.(target, context) ?? true
      if (!permitted()) return { status: "not-found" }
      if ("entity" in target) {
        if (!runtime.facts) return { status: "not-found" }
        const result = await runtime.facts.resolve(target.entity, context)
        if (!permitted()) return { status: "not-found" }
        if (result.status !== "exact") return result
        const fact = result.value
        const description = host.describeEntity?.(target.entity, fact) ?? { title: target.entity }
        return {
          status: "exact",
          value: {
            kind: "entity",
            ...description,
            provenance: fact.provenance,
            preview: async () => (permitted() ? fact : undefined),
          },
        }
      }
      const requested = { ...context, ...target.dimensions }
      const preferences = runtime.reader
        .context(target)
        .definitions.filter(
          ({ kind, name }) => kind === "preference" && Object.hasOwn(requested, name),
        )
      const dimensions = { ...requested }
      for (const { name } of preferences) delete dimensions[name]
      const result = runtime.reader.resolve({ ...target, dimensions })
      if (result.status !== "exact") return result
      const page = preferences.length
        ? runtime.reader.projection(result.value.identity, requested)
        : result.value
      if (!page)
        return {
          status: "unsupported-context",
          available: [result.value.availability ?? result.value.identity.dimensions],
        }
      const section =
        target.section === undefined
          ? undefined
          : page.sections.find((item) => item.id === target.section)
      if (target.section !== undefined && !section) return { status: "not-found" }
      const href = host.href
        ? host.href(page, section)
        : page.route + (section ? "#" + encodeURIComponent(section.id) : "")
      return {
        status: "exact",
        value: {
          kind: section ? "section" : "document",
          title: section?.title ?? page.title,
          href,
          description: page.description,
          provenance: section?.provenance ?? page.provenance,
          async preview() {
            if (!permitted()) return undefined
            const value = await runtime.reader.read(
              page.identity,
              section?.id,
              undefined,
              preferences.length ? requested : undefined,
            )
            return permitted() ? value?.markdown : undefined
          },
        },
      }
    },
  }
}

export type ReferencePreviewState =
  { status: "loading" | "empty" | "error" } | { status: "ready"; text: string }

/** Load an excerpt on demand. Close cancels pending reads without clearing the exiting surface. */
export function createReferencePreviewLoader(
  load: (signal: AbortSignal) => Promise<string | undefined>,
  notify: (state: ReferencePreviewState) => void,
) {
  let request: AbortController | undefined
  function close() {
    request?.abort()
    request = undefined
  }
  async function open() {
    close()
    request = new AbortController()
    const { signal } = request
    notify({ status: "loading" })
    let text: string | undefined
    try {
      text = await load(signal)
    } catch {
      if (!signal.aborted) notify({ status: "error" })
      return
    }
    if (!signal.aborted) notify(text?.trim() ? { status: "ready", text } : { status: "empty" })
  }
  return { open, close }
}

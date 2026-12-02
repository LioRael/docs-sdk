import type { JsonValue, LiteralBlock } from "./content-schema.js"
import type { PublishedContext } from "./context.js"
import { DocsError, type Artifact, type ContentScope } from "./model.js"
import type { ValueBinding } from "./values.js"

type Key = string | { id: string }
type Item = { value: string; label: string; content: LiteralBlock }
type Context = { get(key: Key): JsonValue; options(key: Key): readonly string[] }
type Declaration = { bind: ValueBinding; items: readonly Item[] | ((host: { context: Context }) => readonly Item[]) }
export interface BoundTabs {
  boundTabs: Declaration
  source?: string
}
export const boundTabs = (boundTabs: Declaration): BoundTabs => ({ boundTabs })
const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

/** Authors execute in the producer. The browser receives only pre-rendered panels and a granted key. */
export async function projectBoundTabs(
  content: BoundTabs,
  source: string,
  placement: ContentScope | undefined,
  effective: Record<string, string>,
  bridge: PublishedContext | undefined,
  project: (block: LiteralBlock, variant: Record<string, string>) => Promise<Artifact>,
): Promise<Artifact> {
  const { bind, items } = content.boundTabs
  const grant = bridge?.grants.Tabs
  if (!bind || bind.kind !== "binding" || typeof bind.key !== "string" || !bind.key)
    throw new DocsError("DOCS_CONTEXT_UNAUTHORIZED", "Tabs need a writable context binding.", { source })
  const key = bind.key
  const denied = (id: string): never => {
    throw new DocsError("DOCS_CONTEXT_UNAUTHORIZED", "Tabs cannot access " + id, { source })
  }
  const definition = (key: Key) => {
    const id = typeof key === "string" ? key : key.id
    const entry = bridge?.keys.find((field) => field.id === id)
    if (!entry || !grant?.read.includes(id)) return denied(id)
    return entry
  }
  const spec = definition(key)
  if (
    spec.writable === false ||
    !grant?.write?.includes(key) ||
    grant.scope?.locked?.includes(key) ||
    placement?.locked?.includes(key)
  )
    denied(key)
  const values = { ...effective, ...grant?.scope?.values, ...placement?.values }
  const optionsFor = (key: Key) => {
    const field = definition(key)
    if (!field.values?.every((v): v is string => typeof v === "string"))
      throw new DocsError("DOCS_TABS_INVALID", "Expected finite string choices for " + field.id, { source })
    return field.values
  }
  const active = values[key] ?? spec.default
  const branches: { when: Record<string, string>; rows: readonly Item[]; panels: Artifact[] }[] = []
  let projections = 0
  // Branch only on keys actually observed. A conditional provider can introduce another dependency in one branch.
  async function expand(when: Record<string, string>) {
    const reads = new Set<string>()
    const selection = { ...values, ...when }
    const context: Context = {
      get(key) {
        const field = definition(key)
        reads.add(field.id)
        return selection[field.id] ?? field.default
      },
      options: optionsFor,
    }
    const rows = typeof items === "function" ? items({ context }) : items
    const choices = optionsFor(key)
    if (
      !rows.length ||
      rows.length > 64 ||
      rows.some((row) => !row.label || !choices.includes(row.value)) ||
      new Set(rows.map((row) => row.value)).size !== rows.length
    )
      throw new DocsError("DOCS_TABS_INVALID", "Provide distinct, labeled tab values from the bound key.", { source })
    if (!rows.some((row) => row.value === active))
      throw new DocsError("DOCS_TABS_INVALID", "Tabs have no panel for the selected value.", { source })
    projections += rows.length
    if (projections > 512)
      throw new DocsError("DOCS_TABS_BUDGET", "Bound tabs exceeded 512 projected panels.", { source })
    const local = Object.fromEntries(
      Object.entries(selection).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    )
    const panels = await Promise.all(rows.map((row) => project(row.content, { ...local, [key]: row.value })))
    for (const panel of panels)
      for (const read of panel.valueReads ?? [])
        if (read.ref.kind === "context") {
          definition(read.ref.key)
          reads.add(read.ref.key)
        }
    const next = [...reads].find(
      (id) =>
        id !== key &&
        !Object.hasOwn(when, id) &&
        !placement?.locked?.includes(id) &&
        !grant?.scope?.locked?.includes(id),
    )
    if (!next) {
      branches.push({ when, rows, panels })
      return
    }
    for (const choice of optionsFor(next)) await expand({ ...when, [next]: choice })
  }
  await expand({})
  const selected = branches.find((branch) =>
    Object.entries(branch.when).every(([id, v]) => v === (values[id] ?? definition(id).default)),
  )
  if (!selected) throw new DocsError("DOCS_TABS_INVALID", "No branch for the publication context.", { source })
  const fallback = selected.panels[selected.rows.findIndex((row) => row.value === active)]!
  const html = branches
    .map((branch) => {
      const scope = placement ? ' data-docs-bound-scope="' + escape(JSON.stringify(placement)) + '"' : ""
      const list =
        '<ul data-docs-tabs="panels" data-docs-bound-key="' +
        escape(key) +
        '"' +
        scope +
        ">" +
        branch.rows
          .map(
            (row, i) =>
              '<li data-docs-tab-value="' +
              escape(row.value) +
              '"' +
              (row.value === active ? "" : " hidden") +
              "><strong>" +
              escape(row.label) +
              "</strong>" +
              (row.content.type === "codeBlock"
                ? branch.panels[i]!.html.replace("<pre>", '<pre data-docs-bound-code="">')
                : branch.panels[i]!.html) +
              "</li>",
          )
          .join("") +
        "</ul>"
      return Object.keys(branch.when).length
        ? '<div data-docs-bound-case="' +
            escape(JSON.stringify(branch.when)) +
            '"' +
            scope +
            (branch === selected ? "" : " hidden") +
            ">" +
            list +
            "</div>"
        : list
    })
    .join("")
  const panels = branches.flatMap((branch) => branch.panels)
  return {
    html,
    markdown: fallback.markdown,
    provenance: panels.flatMap((p) => p.provenance),
    losses: panels.flatMap((p) => p.losses ?? []),
    links: panels.flatMap((p) => p.links ?? []),
    valueReads: panels.flatMap((p) => p.valueReads ?? []),
    derivedFrom: [...new Set(panels.flatMap((p) => p.derivedFrom ?? []))],
  }
}

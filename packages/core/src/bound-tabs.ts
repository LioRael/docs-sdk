import type { ContentTree, JsonValue, LiteralBlock } from "./content-schema.js"
import type {
  CallbackRead,
  ContextKey,
  ContextRead,
  dynamicContent,
  PublishedContext,
} from "./context.js"
import { DocsError, type Artifact, type ContentScope, type Provenance } from "./model.js"
import { value, type ValueBinding, type ValueObservation } from "./values.js"

type Key = string | { id: string }
type Item<Choice extends string> = { value: Choice; label: string; content: LiteralBlock }
type Context = ContextRead & {
  get(key: Key): JsonValue
  options<Choice extends string>(key: ContextKey<Choice>): readonly Choice[]
  options(key: Key): readonly string[]
}
type Items<Choice extends string> =
  | readonly Item<Choice>[]
  | ((host: { context: Context; read: CallbackRead }) => readonly Item<Choice>[])

export interface BoundTabs {
  boundTabs: { bind: ValueBinding; items: Items<string> }
  source?: string
}
export type CallbackContent = BoundTabs | (ReturnType<typeof dynamicContent> & { source?: string })
export function boundTabs<Choice extends string>({
  bind,
  items,
}: {
  bind: ValueBinding | ContextKey<Choice>
  items: Items<NoInfer<Choice>>
}): BoundTabs {
  return { boundTabs: { bind: "kind" in bind ? bind : value.bind(value.context(bind)), items } }
}
const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
type Observations = {
  readValue: CallbackRead
  reads: ValueObservation[]
  provenance: Provenance[]
  entities: Set<string>
}

function artifacts(panels: readonly Artifact[], active: Artifact, html: string): Artifact {
  return {
    ...active,
    renderPlan: undefined,
    ...(active.dependencyContexts && { dependencyContexts: undefined }),
    html,
    provenance: panels.flatMap((p) => p.provenance),
    losses: panels.flatMap((p) => p.losses ?? []),
    links: panels.flatMap((p) => p.links ?? []),
    valueReads: panels.flatMap((p) => p.valueReads ?? []),
    derivedFrom: [...new Set(panels.flatMap((p) => p.derivedFrom ?? []))],
  }
}

/** Execute callbacks on the producer and publish only the finite branches they actually observe. */
export async function projectCallbackContent(
  content: CallbackContent,
  source: string,
  placement: ContentScope | undefined,
  effective: Record<string, string>,
  bridge: PublishedContext | undefined,
  observe: (variant: Record<string, string>) => Observations,
  project: (tree: ContentTree, variant: Record<string, string>) => Promise<Artifact>,
): Promise<Artifact> {
  const tabs = "boundTabs" in content ? content.boundTabs : undefined
  const owner = tabs ? "Tabs" : "Dynamic",
    grant = bridge?.grants[owner]
  const denied = (id: string): never => {
    throw new DocsError("DOCS_CONTEXT_UNAUTHORIZED", owner + " cannot access " + id, { source })
  }
  const definition = (key: Key) => {
    const id = typeof key === "string" ? key : key.id
    const entry = bridge?.keys.find((k) => k.id === id)
    if (!entry || !grant?.read.includes(id)) return denied(id)
    return entry
  }
  const key = tabs?.bind?.key
  if (
    tabs &&
    (!key ||
      tabs.bind.kind !== "binding" ||
      definition(key).writable === false ||
      !grant?.write?.includes(key) ||
      grant.scope?.locked?.includes(key) ||
      placement?.locked?.includes(key))
  )
    denied(key ?? "binding")
  const values = { ...effective, ...grant?.scope?.values, ...placement?.values }
  function optionsFor<Choice extends string>(key: ContextKey<Choice>): readonly Choice[]
  function optionsFor(key: Key): readonly string[]
  function optionsFor(key: Key) {
    const field = definition(key)
    if (!field.values?.every((v): v is string => typeof v === "string"))
      throw new DocsError("DOCS_TABS_INVALID", "Expected finite string choices for " + field.id, {
        source,
      })
    return field.values
  }
  const active = key ? (values[key] ?? definition(key).default) : undefined
  const scope = placement
    ? ' data-docs-bound-scope="' + escape(JSON.stringify(placement)) + '"'
    : ""
  const branches: { when: Record<string, string>; output: Artifact }[] = []
  let projections = 0
  function budget(count: number) {
    projections += count
    if (projections > 512)
      throw new DocsError("DOCS_TABS_BUDGET", "Content callback exceeded 512 projections.", {
        source,
      })
  }
  async function expand(when: Record<string, string>) {
    const selection = { ...values, ...when }
    const local = Object.fromEntries(
      Object.entries(selection).filter((v): v is [string, string] => typeof v[1] === "string"),
    )
    const observations = observe(local),
      dependencies = new Set<string>()
    function get<T extends JsonValue>(key: Key): T {
      const field = definition(key)
      dependencies.add(field.id)
      const current = selection[field.id] ?? field.default
      observations.reads.push({ ref: { kind: "context", key: field.id }, value: current })
      return current as T
    }
    const context = { get, options: optionsFor }
    let output: Artifact
    if ("dynamicBody" in content) {
      budget(1)
      output = await project(content.dynamicBody(context, observations.readValue), local)
    } else {
      const rows =
        typeof content.boundTabs.items === "function"
          ? content.boundTabs.items({ context, read: observations.readValue })
          : content.boundTabs.items
      const choices = optionsFor(key!)
      if (
        !rows.length ||
        rows.length > 64 ||
        rows.some((row) => !row.label || !choices.includes(row.value)) ||
        new Set(rows.map((r) => r.value)).size !== rows.length
      )
        throw new DocsError(
          "DOCS_TABS_INVALID",
          "Provide distinct, labeled tab values from the bound key.",
          { source },
        )
      const selected = rows.findIndex((row) => row.value === active)
      if (selected < 0)
        throw new DocsError("DOCS_TABS_INVALID", "Tabs have no panel for the selected value.", {
          source,
        })
      budget(rows.length)
      const panels = await Promise.all(
        rows.map((row) =>
          project({ schemaVersion: 1, blocks: [row.content] }, { ...local, [key!]: row.value }),
        ),
      )
      const list = rows
        .map((row, i) => {
          const body =
            row.content.type === "codeBlock"
              ? panels[i]!.html.replace("<pre>", '<pre data-docs-bound-code="">')
              : panels[i]!.html
          return (
            '<li data-docs-tab-value="' +
            escape(row.value) +
            '"' +
            (i === selected ? "" : " hidden") +
            "><strong>" +
            escape(row.label) +
            "</strong>" +
            body +
            "</li>"
          )
        })
        .join("")
      output = artifacts(
        panels,
        panels[selected]!,
        '<ul data-docs-tabs="panels" data-docs-bound-key="' +
          escape(key!) +
          '"' +
          scope +
          ">" +
          list +
          "</ul>",
      )
    }
    // Reads made by a registered computation are checked just like direct callback reads.
    for (const read of observations.reads)
      if (read.ref.kind === "context") {
        definition(read.ref.key)
        dependencies.add(read.ref.key)
      }
    for (const read of output.valueReads ?? [])
      if (read.ref.kind === "context") {
        definition(read.ref.key)
        if (read.ref.key !== key) dependencies.add(read.ref.key)
      }
    const next = [...dependencies].find(
      (id) =>
        !Object.hasOwn(when, id) &&
        !placement?.locked?.includes(id) &&
        !grant?.scope?.locked?.includes(id),
    )
    if (next) {
      for (const choice of optionsFor(next)) await expand({ ...when, [next]: choice })
      return
    }
    branches.push({
      when,
      output: {
        ...output,
        valueReads: [...observations.reads, ...(output.valueReads ?? [])],
        derivedFrom: [...new Set([...observations.entities, ...(output.derivedFrom ?? [])])],
        provenance: [...observations.provenance, ...output.provenance],
      },
    })
  }
  await expand({})
  const selected = branches.find((branch) =>
    Object.entries(branch.when).every(
      ([id, value]) => value === (values[id] ?? definition(id).default),
    ),
  )
  if (!selected)
    throw new DocsError("DOCS_TABS_INVALID", "No branch for the publication context.", { source })
  const html = branches
    .map(({ when, output }) =>
      Object.keys(when).length
        ? '<div data-docs-bound-case="' +
          escape(JSON.stringify(when)) +
          '" data-docs-bound-grant="' +
          owner +
          '"' +
          scope +
          (output === selected.output ? "" : " hidden") +
          ">" +
          output.html +
          "</div>"
        : output.html,
    )
    .join("")
  return artifacts(
    branches.map((b) => b.output),
    selected.output,
    html,
  )
}

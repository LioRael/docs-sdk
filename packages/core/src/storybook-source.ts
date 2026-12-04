import type { SourceContext } from "./source.js"
import { defineSource } from "./source.js"
import { defineCollection, defineTemplate } from "./authoring.js"
import { DocsError } from "./model.js"
import { inlineCode } from "./template.js"
import type { SourceInstance } from "./source.js"

export interface StorybookEntry {
  id: string
  type: "story" | "docs"
  title: string
  name: string
  importPath: string
  tags?: readonly string[]
  componentPath?: string
  exportName?: string
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function storybookEntry(value: unknown): value is StorybookEntry {
  return (
    object(value) &&
    (value.type === "story" || value.type === "docs") &&
    typeof value.id === "string" &&
    /^[a-z0-9]+(?:-+[a-z0-9]+)*$/.test(value.id) &&
    typeof value.title === "string" &&
    !!value.title.trim() &&
    typeof value.name === "string" &&
    !!value.name.trim() &&
    typeof value.importPath === "string" &&
    !!value.importPath.trim() &&
    (value.tags === undefined ||
      (Array.isArray(value.tags) && value.tags.every((tag) => typeof tag === "string"))) &&
    (value.componentPath === undefined || typeof value.componentPath === "string") &&
    (value.exportName === undefined || typeof value.exportName === "string")
  )
}

function entries(text: string, source: string): StorybookEntry[] {
  let index: unknown
  try {
    index = JSON.parse(text)
  } catch {
    throw new DocsError("DOCS_STORYBOOK_INDEX", "Invalid Storybook index JSON.", { source })
  }
  if (!object(index) || (index.v !== 4 && index.v !== 5) || !object(index.entries))
    throw new DocsError(
      "DOCS_STORYBOOK_INDEX",
      "Expected a Storybook v4 or v5 index with entries.",
      { source },
    )
  return Object.entries(index.entries).map(([id, value]) => {
    if (!storybookEntry(value) || value.id !== id)
      throw new DocsError("DOCS_STORYBOOK_ENTRY", `Invalid Storybook entry "${id}".`, { source })
    return value
  })
}

export function storybookCatalog({
  scope,
  index,
  url,
}: {
  scope: string
  index: string
  url: string
}) {
  const base = URL.parse(url)
  if (
    !base ||
    (base.protocol !== "http:" && base.protocol !== "https:") ||
    base.search ||
    base.hash ||
    base.username ||
    base.password
  )
    throw new DocsError(
      "DOCS_STORYBOOK_URL",
      "Set the HTTP(S) base directory of the built Storybook.",
    )
  if (!base.pathname.endsWith("/")) base.pathname += "/"
  const prefix = `storybook:${scope}/`
  const publisher = defineSource<never>({
    sourceId: scope,
    implementationRevision: JSON.stringify([1, scope, index]),
    async load({ read }) {
      const file = await read(index)
      return {
        facts: entries(file.text, index).map((data) => ({
          id: prefix + data.id,
          type: "storybook",
          data,
          provenance: [{ source: index, symbol: data.id, revision: file.revision, git: file.git }],
        })),
      }
    },
  })

  const template = defineTemplate<StorybookEntry>({
    id: scope,
    source: index,
    sections: [
      {
        id: "preview",
        title: "Storybook",
        build({ data }) {
          const manager = new URL(base)
          manager.searchParams.set("path", `/${data.type}/${data.id}`)
          const preview = new URL("iframe.html", base)
          preview.searchParams.set("id", data.id)
          preview.searchParams.set("viewMode", data.type)
          return {
            source: index,
            derivedFrom: [prefix + data.id],
            markdown: `[Open in Storybook](<${manager.href}>) · [Open preview](<${preview.href}>)\n\nSource: ${inlineCode(data.importPath)}.`,
          }
        },
      },
    ],
  })

  function reference(include: readonly string[]) {
    const from = defineSource<StorybookEntry>({
      async load({ readSource }) {
        if (!readSource) throw Error("Storybook reference requires a project capture.")
        const { facts = [] } = await readSource(publisher)
        const byId = new Map(facts.map((fact) => [fact.id, fact.data]))
        return {
          records: include.map((id) => {
            const data = byId.get(prefix + id)
            if (!storybookEntry(data))
              throw new DocsError(
                "DOCS_STORYBOOK_ENTRY",
                `No entry with ID "${id}" in the Storybook index.`,
                { source: index },
              )
            return {
              id: id.replace(/-+/g, "-"),
              title: `${data.title} · ${data.name}`,
              source: index,
              data,
            }
          }),
        }
      },
    })
    return defineCollection<StorybookEntry>({ id: scope, scope, template, from })
  }

  return { source: publisher, reference }
}

/** Capture Storybook index metadata without loading the stories or running a preview. */
export function storybook(options: { index: string }): SourceInstance<StorybookEntry> {
  return defineSource({
    sourceId: "storybook",
    load: async ({ scope, read }: SourceContext) => {
      const file = await read(options.index)
      return {
        records: entries(file.text, options.index).map((data) => {
          const provenance = [
            { source: options.index, revision: file.revision, symbol: data.id, git: file.git },
          ]
          return {
            id: data.id.replace(/-+/g, "-"),
            title: data.title + " · " + data.name,
            data,
            source: options.index,
            provenance,
            entities: [
              { id: "storybook:" + scope + "/" + data.id, type: "storybook", data, provenance },
            ],
          }
        }),
      }
    },
  })
}

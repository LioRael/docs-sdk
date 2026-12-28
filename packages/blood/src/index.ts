import {
  inlineCode,
  markdown,
  type Context,
  type EntityInput,
  type Provenance,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { defineSource } from "@docs-sdk-dev/core/sources"
import {
  invalid,
  parseStandardLibrary,
  readMap,
  selectSymbols,
  type BloodSelection,
  type BloodSymbol,
} from "./model.js"

export {
  parseStandardLibrary,
  type BloodSymbol,
  type BloodMember,
  type BloodSelection,
  type BloodSnapshot,
} from "./model.js"

export interface BloodOptions extends BloodSelection {
  groupBy?: "namespace" | "file"
  context?: Context
  entityScope?: string
}

export interface BloodReferenceOptions extends BloodOptions {
  id: string
  scope: string
  input: string
}

export interface BloodModule {
  name: string
  id: string
  source: string
  revision: string
  symbols: BloodSymbol[]
}

function uniqueSlug(label: string, used: Set<string>) {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || Array.from(label, (c) => c.codePointAt(0)!.toString(16)).join("-")
  let id = base
  for (let i = 2; used.has(id); i++) id = base + "-" + i
  used.add(id)
  return id
}

/** Read a compiler map, a docs-blood snapshot or a standard library release index. */
export async function extractBlood(
  read: ReadSource,
  input: string,
  options: BloodOptions = {},
): Promise<BloodModule[]> {
  const { text, revision } = await read(input)
  let declarations: BloodSymbol[]
  if (input.endsWith(".sig")) declarations = parseStandardLibrary(text, input)
  else {
    let value: unknown
    try {
      value = JSON.parse(text)
    } catch {
      invalid(input, "Invalid Blood JSON. Expected a snapshot or compiler map.")
    }
    declarations = readMap(value, input)
  }
  const symbols = selectSymbols(declarations, options, input)
  const names = new Set(declarations.map((row) => row.name))
  const owners = new Set(declarations.map((row) => row.name.split(".").slice(0, -1).join(".")))
  const groups = new Map<string, BloodSymbol[]>()
  for (const row of symbols) {
    const parts = row.name.split(".")
    let name: string
    if (options.groupBy === "file") {
      if (!row.file) invalid(input, "Grouping by file requires a snapshot with source paths.")
      name = row.file.replace(/\.blood$/, "")
    } else if (parts[0] === "std" && parts.length >= 2) {
      name = parts.length > 2 || owners.has(row.name) ? "std." + parts[1] : "std.core"
    } else {
      parts.pop()
      while (parts.length && names.has(parts.join("."))) parts.pop()
      name = parts.join(".") || "root"
    }
    const group = groups.get(name) ?? []
    group.push(row)
    groups.set(name, group)
  }
  const used = new Set<string>()
  return [...groups].map(([name, symbols]) => ({
    name,
    id: uniqueSlug(name.replace(/^std\./, ""), used),
    source: input,
    revision,
    symbols,
  }))
}

export function bloodEntities(
  module: BloodModule,
  options: { scope: string; context?: Context },
): EntityInput[] {
  const context = options.context ?? {}
  const at = (symbol: string, line?: number): Provenance => ({
    source: module.source,
    revision: module.revision,
    symbol,
    evidence: "extracted",
    ...(line && { range: { start: line, end: line } }),
  })
  const symbols = module.symbols.map((row) => ({
    id: "symbol:" + options.scope + "/" + row.name,
    type: "symbol",
    context,
    data: row,
    provenance: [at(row.name, row.line)],
  }))
  return [
    {
      id: "module:" + options.scope + "/" + module.id,
      type: "module",
      context,
      data: { name: module.name },
      provenance: [at(module.name)],
      relations: symbols.map(({ id }, order) => ({
        type: "contains",
        target: id,
        evidence: "extracted",
        order,
      })),
    },
    ...symbols,
  ]
}

type Page = BloodModule & { entity: string }

export function blood(input: string, options: BloodOptions = {}) {
  return defineSource<Page>({
    sourceId: "blood",
    cache: { version: "1", inputs: "context", options: { input, options } },
    async load({ read, scope }) {
      const modules = await extractBlood(read, input, options)
      return {
        records: modules.map((module) => {
          const entities = bloodEntities(module, {
            scope: options.entityScope ?? scope,
            context: options.context,
          })
          return {
            id: module.id,
            title: module.name,
            source: input,
            ...(options.context && { dimensions: options.context }),
            data: { ...module, entity: entities[0].id },
            entities,
          }
        }),
      }
    },
  })
}

// Compiler comments are untrusted text. Preserve inline code without allowing
// source comments to inject links, directives or headings into the page.
function comment(text: string, anchors: Map<string, string>) {
  return text
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .replace(/\s+/g, " ")
        .trim()
        .split(/(`[^`]+`|\[\[[\w.-]+\]\])/g)
        .map((chunk, i) => {
          if (i % 2 === 0) return chunk.replace(/[\\`*_[\]<>#{}!|~&:+-]/g, "\\$&")
          if (chunk.startsWith("`")) return inlineCode(chunk.slice(1, -1))
          const name = chunk.slice(2, -2)
          const target = anchors.get(name)
          return target ? "[" + inlineCode(name) + "](#" + target + ")" : inlineCode(name)
        })
        .join(""),
    )
    .join("\n\n")
}

export function bloodAnchors(module: BloodModule) {
  const used = new Set<string>()
  const anchors = new Map<string, string>()
  for (const { name } of module.symbols) {
    const base =
      "api-" +
      name
        .replace(/^std\./, "")
        .toLowerCase()
        .replaceAll(".", "-")
    let anchor = base
    for (let i = 2; used.has(anchor); i++) anchor = base + "-" + i
    used.add(anchor)
    anchors.set(name, anchor)
  }
  return anchors
}

function render(symbol: BloodSymbol, anchors: Map<string, string>) {
  const anchor = anchors.get(symbol.name)
  const fence = "`".repeat(
    Math.max(3, ...Array.from(symbol.sig.matchAll(/`+/g), (m) => m[0].length + 1)),
  )
  return [
    "## " + symbol.name + " [#" + anchor + "]",
    fence + "text\n" + symbol.sig + "\n" + fence,
    symbol.doc && comment(symbol.doc, anchors),
    symbol.members
      ?.map(
        (field) =>
          "- " +
          inlineCode(field.name + (field.ty ? ": " + field.ty : "")) +
          (field.doc ? " — " + comment(field.doc, anchors).replaceAll("\n", " ") : ""),
      )
      .join("\n"),
    symbol.file && inlineCode(symbol.file),
  ]
    .filter(Boolean)
    .join("\n\n")
}

const template = defineTemplate<Page>({
  id: "blood-reference",
  source: "@docs-sdk-dev/blood",
  revision: "1",
  sections: [
    {
      id: "declarations",
      required: true,
      build: ({ data }) => {
        const anchors = bloodAnchors(data)
        return {
          ...markdown(data.symbols.map((row) => render(row, anchors)).join("\n\n"), data.source),
          evidence: "extracted",
          derivedFrom: [data.entity],
        }
      },
    },
  ],
})

export function bloodTemplate() {
  return template
}

export function bloodReference({ id, scope, input, ...options }: BloodReferenceOptions) {
  const from = blood(input, options)
  return defineCollection<Page, typeof from>({ id, scope, source: input, template, from })
}

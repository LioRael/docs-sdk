import type { workbenchSettings } from "@docs-sdk-dev/node/internal/site-build"
import type { Page } from "./workbench-editor.tsx"

export type Properties = ReturnType<typeof workbenchSettings> & {
  source: string
  file: string
  revision: string
  page: Page
  views?: string[]
}
export type ComponentTarget = Properties["components"][number]
export type PageValues = Record<string, string>

const fieldNames = [
  "title",
  "description",
  "order",
  "hidden",
  "sidebar",
  "toc",
  "outlineActions",
] as const
export type PageField = (typeof fieldNames)[number]

export function componentFields(target: ComponentTarget) {
  switch (target.component) {
    case "Card":
      return ["title", "description", "href"]
    case "Callout":
      return ["type", "title"]
    case "File":
    case "Folder":
      return ["name"]
    case "Release":
      return ["version", "date"]
    default:
      return ["title"]
  }
}
export const propKey = (target: ComponentTarget, field: string) => target.offset + "." + field

export function readValues(model: Properties) {
  const values: PageValues = {}
  for (const field of fieldNames) {
    const slot = model.fields[field]
    values[field] =
      slot?.kind === "replace"
        ? field === "sidebar" && typeof slot.value === "string"
          ? "view:" + slot.value
          : String(slot.value)
        : field === "title"
          ? (model.heading?.value ?? model.page.title)
          : ""
  }
  for (const target of model.components) {
    for (const field of componentFields(target)) {
      const value = target.attributes.find((item) => item.name === field)?.value
      // A Tab may derive its label from the selection value. Add a title on
      // edit without changing that value or breaking a synchronized tab set.
      const fallback =
        target.component === "Tab"
          ? target.attributes.find((item) => item.name === "value")?.value
          : undefined
      values[propKey(target, field)] = value ?? fallback ?? ""
    }
  }
  return values
}

export type Problem = "required" | "order" | "heading" | "date" | "link" | "multiline"

export function validateValues(
  model: Properties,
  values: PageValues,
  original = readValues(model),
) {
  const errors = new Map<string, Problem>()
  if (model.fields.title && !values.title?.trim()) errors.set("title", "required")
  else if (
    model.heading &&
    values.title !== model.heading.value &&
    /[\r\n<>`]|#\s*$/.test(values.title)
  )
    errors.set("title", "heading")
  if (values.order?.trim() && !Number.isFinite(Number(values.order))) errors.set("order", "order")
  for (const field of ["order", "description"] as const) {
    const slot = model.fields[field]
    if (slot?.kind === "replace" && !slot.remove && !values[field]?.trim())
      errors.set(field, "required")
  }
  for (const item of model.components) {
    for (const name of componentFields(item)) {
      const key = propKey(item, name)
      const value = values[key] ?? ""
      // A Tab may inherit its title from Tabs.items. An unrelated edit
      // must not require a new attribute or rewrite an existing literal.
      if (value === original[key]) continue
      if (
        !value.trim() &&
        item.component !== "Callout" &&
        !(item.component === "Card" && name !== "title")
      )
        errors.set(key, "required")
      else if (/[\r\n]/.test(value)) errors.set(key, "multiline")
      else if (
        name === "date" &&
        (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) ||
          !Number.isFinite(Date.parse(value)) ||
          new Date(value).toISOString().slice(0, 10) !== value)
      )
        errors.set(key, "date")
      else if (name === "href" && /^(?!https?:|mailto:|tel:)[a-z][a-z0-9+.-]*:/i.test(value.trim()))
        errors.set(key, "link")
    }
  }
  return errors
}

// Offsets come from the host's parsed document, never from matching rendered
// strings. Accumulate siblings before inserting into the same YAML mapping.
export function arrange(model: Properties, original: PageValues, values: PageValues) {
  const eol = model.source.includes("\r\n") ? "\r\n" : "\n"
  const changes: { start: number; end: number; value: string; removeInline?: boolean }[] = []
  const groups = new Map<string, { at: number; indent: string; entries: string[] }>()
  const added = new Map<number, string>()
  const cleared = new Set<PageField>()
  const emptied = new Set<PageField>()
  for (const keys of [["hidden"], ["sidebar", "toc", "outlineActions"]] as const) {
    const removed = keys.filter(
      (key) => original[key] && !values[key] && model.fields[key]?.kind === "replace",
    )
    if (!removed.length) continue
    const slot = model.fields[removed[0]!]
    if (slot?.kind !== "replace" || slot.mapping?.size !== removed.length) continue
    if (keys.some((key) => values[key])) {
      if (slot.mapping.flow) for (const key of keys) emptied.add(key)
      continue
    }
    const [start, end] = slot.mapping.header
    changes.push({ start, end, value: "" })
    if (slot.mapping.flow) for (const key of keys) cleared.add(key)
  }
  for (const name of fieldNames) {
    const value = values[name]!
    const slot = model.fields[name]
    if (value === original[name] || !slot || cleared.has(name)) continue
    if (name === "title" && model.heading) {
      changes.push({ start: model.heading.start, end: model.heading.end, value: value.trim() })
      continue
    }
    const serialized =
      name === "order"
        ? value.trim() && Number.isFinite(Number(value))
          ? String(Number(value))
          : JSON.stringify(value)
        : name === "sidebar" && value.startsWith("view:")
          ? JSON.stringify(value.slice(5))
          : name === "title" || name === "description"
            ? JSON.stringify(value.trim())
            : value === "true"
              ? "true"
              : "false"
    if (slot.kind === "replace") {
      if (!value.trim() && slot.remove) {
        changes.push({
          start: slot.remove[0],
          end: slot.remove[1],
          value: "",
          removeInline: slot.mapping?.flow,
        })
      } else changes.push({ start: slot.start, end: slot.end, value: serialized })
    } else if (value.trim()) {
      const entry = name + ": " + serialized
      if (slot.kind === "group") {
        const parent = name === "hidden" ? "navigation" : "presentation"
        const group = groups.get(parent) ?? { at: slot.at, indent: slot.indent, entries: [] }
        group.entries.push(entry)
        groups.set(parent, group)
      } else {
        const previous = added.get(slot.at) ?? ""
        added.set(
          slot.at,
          slot.flow
            ? entry + (previous ? ", " + previous : emptied.has(name) ? "" : slot.separator)
            : previous + slot.indent + entry + eol,
        )
      }
    }
  }
  for (const [name, { at, indent, entries }] of groups) {
    added.set(at, (added.get(at) ?? "") + indent + name + ": { " + entries.join(", ") + " }" + eol)
  }
  for (const [at, fields] of added) {
    const value = model.frontmatter ? fields : "---" + eol + fields + "---" + eol + eol
    changes.push({ start: at, end: at, value })
  }
  for (const target of model.components) {
    for (const name of componentFields(target)) {
      const key = propKey(target, name)
      if (values[key] === original[key]) continue
      const value = values[key]?.trim()
      const attribute = target.attributes.find((item) => item.name === name)
      if (!value) {
        if (attribute) {
          const start = attribute.start - Number(model.source[attribute.start - 1] === " ")
          changes.push({ start, end: attribute.end, value: "" })
        }
        continue
      }
      const quote = attribute ? model.source[attribute.end - 1]! : '"'
      const encoded = value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(quote, quote === "'" ? "&apos;" : "&quot;")
      if (attribute) {
        const start = model.source.indexOf(quote, attribute.start) + 1
        changes.push({ start, end: attribute.end - 1, value: encoded })
      } else {
        const at = target.offset + 1 + target.component.length
        changes.push({ start: at, end: at, value: " " + name + '="' + encoded + '"' })
      }
    }
  }
  let result = model.source
  for (const { start, end, value, removeInline } of changes.sort(
    (a, b) => b.start - a.start || b.end - a.end,
  )) {
    let before = result.slice(0, start)
    let after = result.slice(end)
    // Remove one separator, accounting for neighboring fields already removed on the right.
    if (removeInline) {
      if (/^\s*,/.test(after)) after = after.replace(/^\s*,[ \t]*/, "")
      else before = before.replace(/,[ \t]*$/, "")
    }
    result = before + value + after
  }
  return result
}

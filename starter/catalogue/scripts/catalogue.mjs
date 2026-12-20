import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import { resolve, join } from "node:path"
import { pathToFileURL } from "node:url"
import { parse } from "yaml"
import { catalogue } from "../catalogue-model.mjs"

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const text = (value) =>
  typeof value === "string" && Boolean(value.trim()) && !/[\u0000-\u001f\u007f]/.test(value)
const markdown = (value) =>
  value
    .replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char])
    .replace(/[\\`*_{}\[\]()!~|]/g, "\\$&")

export function parseEntry(filename, raw, model = catalogue) {
  const invalid = (field) => {
    throw new Error(`${filename}: invalid or missing ${field}`)
  }
  const match = /^---\r?\n([\s\S]+?)\r?\n---(?:\r?\n|$)/.exec(raw)
  if (!match) invalid("YAML frontmatter")
  const data = parse(match[1])
  if (!data || typeof data !== "object" || Array.isArray(data)) invalid("YAML frontmatter")
  const { id, title, description, website } = data
  if (typeof id !== "string" || !slug.test(id) || filename !== `${id}.md`)
    invalid("id (must match the filename)")
  if (!text(title)) invalid("title")
  if (!text(description)) invalid("description")
  if (
    typeof website !== "string" ||
    /[\s<>()[\]\\]/.test(website) ||
    !website.startsWith("https://")
  )
    invalid("website (HTTPS URL)")
  let url
  try {
    url = new URL(website)
  } catch {
    invalid("website (HTTPS URL)")
  }
  if (url.username || url.password || url.protocol !== "https:")
    invalid("website (HTTPS URL without credentials)")
  return {
    id,
    title: title.trim(),
    description: description.trim(),
    website: url.href,
    facets: model.readFacets(data, invalid),
  }
}

export async function readCatalogue(directory) {
  const files = (await readdir(directory, { withFileTypes: true })).filter(
    (file) => file.isFile() && file.name.endsWith(".md") && file.name !== "index.md",
  )
  const entries = await Promise.all(
    files.map(async ({ name }) => parseEntry(name, await readFile(join(directory, name), "utf8"))),
  )
  const seen = new Set()
  for (const entry of entries) {
    if (seen.has(entry.website))
      throw new Error(`${entry.id}.md: duplicate website ${entry.website}`)
    seen.add(entry.website)
  }
  return catalogue.sort(entries)
}

export function renderEntries(entries, href, model = catalogue) {
  return model
    .groups(entries)
    .map((group) => {
      const rows = group.entries
        .map((entry) => {
          const tags = model.labels(entry).map(markdown).join(", ")
          return `- [${markdown(entry.title)}](${href(entry)}) — ${markdown(entry.description)}${tags ? ` (${tags})` : ""}`
        })
        .join("\n")
      return group.label ? `## ${markdown(group.label)}\n\n${rows}` : rows
    })
    .join("\n\n")
}

export function updateReadme(source, rows) {
  const start = "<!-- catalogue:start -->"
  const end = "<!-- catalogue:end -->"
  const a = source.indexOf(start),
    b = source.indexOf(end)
  if (a < 0 || b < a || a !== source.lastIndexOf(start) || b !== source.lastIndexOf(end)) {
    throw new Error("README needs exactly one pair of catalogue markers.")
  }
  return source.slice(0, a + start.length) + "\n\n" + (rows ? rows + "\n\n" : "") + source.slice(b)
}

async function main(root, mode) {
  const directory = join(root, "content/pages/resources")
  const entries = await readCatalogue(directory)
  if (mode === "--readme") {
    const path = join(root, "README.md")
    const current = await readFile(path, "utf8")
    const next = updateReadme(
      current,
      renderEntries(entries, (entry) => entry.website),
    )
    if (next !== current) await writeFile(path, next)
    return
  }
  if (mode !== "--publication") throw new Error("Use --readme or --publication.")
  await mkdir(join(root, ".docs-sdk"), { recursive: true })
  await writeFile(join(root, ".docs-sdk/registry.json"), JSON.stringify(entries))
  await writeFile(
    join(directory, "index.md"),
    "---\ntitle: Resources\ndescription: Browse the projects in this directory.\n---\n\n" +
      renderEntries(entries, (entry) => "/resources/" + entry.id) +
      "\n",
  )
  const { buildPublication } = await import("@docs-sdk-dev/next/build")
  await buildPublication(root)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main(process.cwd(), process.argv[2])
}

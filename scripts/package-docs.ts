import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, posix, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { documentMarkdown, type Document } from "@docs-sdk-dev/core"
import { localizedTitles } from "@docs-sdk-dev/core/reader"
import { documentMarkdownTitle } from "@docs-sdk-dev/core/document-reader"
import { type SdkExport } from "@docs-sdk-dev/typescript"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { capture, loadProject, pageTitles, project } from "../packages/node/src/project.ts"
import manifest from "../packages/cli/package.json" with { type: "json" }
import { apiModules } from "../apps/web/content/extensions/api-modules.js"
import signatures from "./packed-api-signatures.json" with { type: "json" }

const installedSignatures = new Map<string, readonly string[]>(Object.entries(signatures))
const apiSpecifiers = new Map(
  Object.entries(apiModules).map(([specifier, { id }]) => [id, specifier]),
)

function packageMarkdown(document: Document) {
  const specifier = apiSpecifiers.get(document.identity.id)
  if (document.identity.scope !== "reference/api" || !specifier) return documentMarkdown(document)
  // Keep names and offline anchors for the complete reference. The installed declaration is the source of full signatures.
  const signatureNames = new Set(installedSignatures.get(document.identity.id))
  const exports = document.entities?.filter((entity) => entity.type === "symbol") ?? []
  if (!exports.length) throw Error(`API module has no declarations: ${specifier}`)
  return (
    [
      documentMarkdownTitle(document),
      "## Exports",
      `Import from \`${specifier}\`. Inspect the installed entry’s TypeScript declarations for full signatures.`,
      ...exports.flatMap((entity) => {
        const data = entity.data as SdkExport
        const value = data.declaration
        const fence = "`".repeat(
          Math.max(3, ...(value.match(/`+/g) ?? []).map((ticks) => ticks.length + 1)),
        )
        return [
          `### ${data.name}`,
          data.description,
          ...(signatureNames.has(data.name)
            ? [
                `${fence}typescript
${value}
${fence}`,
              ]
            : []),
        ]
      }),
    ]
      .filter(Boolean)
      .join("\n\n") + "\n"
  )
}

/** Compile the same sources used by the website. Keep only text in the installed manual. */
export async function packagedDocs(root: string) {
  const web = resolve(root, "apps/web")
  const snapshot = await capture(web)
  const definition = await loadProject(web, snapshot)
  const documents = await project(snapshot, definition).compile()
  const paths = new Map(documents.map((doc) => [doc.route, doc.route.slice(1, -1) + ".md"]))
  const files = new Map<string, string>()
  const index = [
    `# Docs SDK guides (@docs-sdk-dev/cli ${manifest.version})`,
    "",
    "Read the guide for your task. The short CLI guide is in ../llms.txt. The official skill is in ../skills/docs-sdk/SKILL.md.",
    "",
  ]
  const titles = localizedTitles(pageTitles(snapshot), definition.editions?.defaultLocale)
  let currentGroup = ""
  for (const doc of documents) {
    const path = paths.get(doc.route)!
    const local = packageMarkdown(doc).replace(
      /\]\((\/[^\s)#]*)(#[^\s)]*)?\)/g,
      (original, route, fragment = "") => {
        const target = paths.get(route)
        return target
          ? "](" + posix.relative(posix.dirname(path), target) + fragment + ")"
          : original
      },
    )
    files.set(path, local)
    const group = doc.identity.scope.split("/")[0]!
    if (group !== currentGroup) {
      index.push("", `## ${titles?.[group] ?? group}`, "")
      currentGroup = group
    }
    index.push(`- [${doc.title}](./${path})`)
  }
  files.set("index.md", index.join("\n") + "\n")
  return files
}

async function writeText(root: string, path: string, body: string) {
  const target = join(root, path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, body)
}

export async function packageGuides(root: string) {
  const files = await packagedDocs(root)
  const cli = resolve(root, "packages/cli")
  const stage = await mkdtemp(join(tmpdir(), "docs-sdk-manual-"))
  try {
    // The embedded public export is deliberately small. Reader verifies the owner, version and bytes.
    const source = join(stage, "source")
    const installation = files.get("get-started/installation.md")
    if (!installation) throw new Error("Missing official installation guide.")
    await writeText(
      source,
      "package.json",
      JSON.stringify({ name: manifest.name, version: manifest.version }),
    )
    const portable = installation.replace(
      /\]\(([^):#\s]+)\.md(#[^)]+)?\)/g,
      (_, target, hash = "") =>
        "](" + new URL(target + "/" + hash, "https://docs-sdk.dev/get-started/").href + ")",
    )
    await writeText(source, "content/pages/get-started/installation.md", portable)
    const docs = join(stage, "docs")
    const release = await publishDocumentation({
      root: source,
      output: docs,
      exports: { installation: { scope: "get-started", id: "installation" } },
    })
    for (const [path, text] of files) await writeText(docs, path, text)
    const skills = join(stage, "skills")
    for (const entry of await readdir(join(root, "skills"), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const dir = join(root, "skills", entry.name)
      const target = join(skills, entry.name)
      await mkdir(target, { recursive: true })
      await cp(join(dir, "SKILL.md"), join(target, "SKILL.md"))
      for (const child of await readdir(dir, { withFileTypes: true })) {
        if (child.name === "references" && child.isDirectory())
          await cp(join(dir, child.name), join(target, child.name), { recursive: true })
      }
    }
    for (const dir of ["docs", "skills"]) {
      await rm(join(cli, dir), { recursive: true, force: true })
      await cp(join(stage, dir), join(cli, dir), { recursive: true })
    }
    await writeText(
      cli,
      "package.json",
      JSON.stringify(
        {
          ...manifest,
          docsSdk: {
            schemaVersion: 1,
            distribution: "embedded",
            inventoryRevision: release.inventoryRevision,
          },
        },
        null,
        2,
      ) + "\n",
    )
    return { guides: files.size - 1, inventory: release.inventoryRevision }
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(await packageGuides(fileURLToPath(new URL("../", import.meta.url))))
}

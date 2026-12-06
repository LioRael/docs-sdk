import ts from "typescript"
import { printDeclaration } from "./print-declaration.js"
import { markdownParser } from "../packages/core/src/markdown-parser.js"
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, posix, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { documentMarkdown, type Document } from "@docs-sdk-dev/core"
import { localizedTitles } from "@docs-sdk-dev/reader"
import { documentMarkdownTitle } from "@docs-sdk-dev/core"
import { type SdkExport } from "@docs-sdk-dev/typescript"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { capture, loadProject, pageTitles, project } from "../packages/node/src/project.ts"
import manifest from "../packages/cli/package.json" with { type: "json" }
import signatures from "./packed-api-signatures.json" with { type: "json" }

const installedSignatures = new Map<string, readonly string[]>(Object.entries(signatures))
function packageMarkdown(document: Document) {
  const specifier = document.meta?.moduleSpecifier
  if (document.identity.scope !== "reference/api" || typeof specifier !== "string")
    return documentMarkdown(document)
  // Keep names and offline anchors for the complete reference. The installed declaration is the source of full signatures.
  const signatureNames = new Set(installedSignatures.get(document.identity.id))
  const exports = document.entities?.filter((entity) => entity.type === "symbol") ?? []
  const chinese = document.identity.dimensions.locale === "zh-CN"
  if (!exports.length) throw Error(`API module has no declarations: ${specifier}`)
  return (
    [
      documentMarkdownTitle(document),
      chinese ? "## 导出 [#exports]" : "## Exports",
      chinese
        ? `从 \`${specifier}\` 导入。完整签名见已安装入口的 TypeScript 声明。`
        : `Import from \`${specifier}\`. Inspect the installed entry’s TypeScript declarations for full signatures.`,
      ...exports.flatMap((entity) => {
        const data = entity.data as SdkExport
        const signature = signatureNames.has(data.name)
        const value = signature
          ? printDeclaration(
              ts.createSourceFile("signature.d.ts", data.declaration, ts.ScriptTarget.Latest, true),
            ).trimEnd()
          : ""
        const fence = "`".repeat(
          Math.max(3, ...(value.match(/`+/g) ?? []).map((ticks) => ticks.length + 1)),
        )
        return [
          `### ${data.name}`,
          data.description,
          ...(signature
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

const packageGuidesByRole = {
  core: [
    "sdk/content-model",
    "sdk/identity",
    "sdk/context",
    "sdk/persistence",
    "sdk/contracts",
    "sdk/resource-generation",
  ],
  reader: ["sdk/reader", "sdk/composition", "sdk/reader-storage"],
  linker: ["sdk/linker"],
  node: [
    "sdk/sources",
    "sdk/extensions",
    "sdk/publication",
    "sdk/reader-storage",
    "sdk/sdk-validation",
  ],
  web: ["framework/application", "framework/events", "framework/surfaces", "framework/rendering"],
  solid: ["framework/hosts", "framework/rendering", "framework/vite"],
  react: ["framework/hosts", "framework/rendering"],
  next: ["framework/hosts", "framework/hosts/next-native-preview"],
  astro: ["framework/hosts/astro"],
} as const

/** Preserve GFM tables while dropping alignment padding from installed reference guides. */
export function compactReferenceTables(markdown: string) {
  if (!markdown.includes("| ---") && !markdown.includes("| :---")) return markdown
  const tables = markdownParser.parse(markdown).children.filter(({ type }) => type === "table")
  let output = markdown
  for (const { position } of tables.reverse()) {
    const start = position?.start.offset
    const end = position?.end.offset
    if (start === undefined || end === undefined) continue
    const lines = markdown.slice(start, end).split("\n")
    lines[1] = lines[1]!.replace(/-{3,}/g, "---")
    const table = lines.map((line) => line.replace(/[ \t]{2,}(?=\|)/g, " ")).join("\n")
    output = output.slice(0, start) + table + output.slice(end)
  }
  return output
}

function installedMarkdown(
  document: Document,
  path: string,
  paths: ReadonlyMap<string, string>,
  subset?: ReadonlySet<string>,
) {
  const markdown = packageMarkdown(document).replace(
    /\]\((\/[^\s)#]*)(#[^\s)]*)?\)/g,
    (original, route, fragment = "") => {
      const target = paths.get(route)
      if (target && (!subset || subset.has(target)))
        return "](" + posix.relative(posix.dirname(path), target) + fragment + ")"
      return subset ? "](https://docs-sdk.dev" + route + fragment + ")" : original
    },
  )
  return document.identity.scope === "reference" || document.identity.scope.startsWith("reference/")
    ? compactReferenceTables(markdown)
    : markdown
}

/** Compile the same sources used by the website. Keep only text in each installed manual. */
export async function packagedManuals(root: string) {
  const web = resolve(root, "apps/web")
  const snapshot = await capture(web)
  const definition = await loadProject(web, snapshot)
  const documents = await project(snapshot, definition).compile()
  const paths = new Map(documents.map((doc) => [doc.route, doc.route.slice(1, -1) + ".md"]))
  const files = new Map<string, string>()
  const index = [
    `# Docs SDK guides (@docs-sdk-dev/cli ${manifest.version})`,
    "",
    "Read the guide for your task. The command guide is in `../llms.txt`. Offline Skills are in `../skills/` under `docs-site`, `docs-framework` and `docs-sdk`.",
    "",
  ]
  const titles = localizedTitles(pageTitles(snapshot), definition.editions?.defaultLocale)
  const chineseTitles = localizedTitles(
    pageTitles(snapshot),
    "zh-CN",
    definition.editions?.defaultLocale,
  )
  const chineseIndex = [
    `# Docs SDK 简体中文手册 (@docs-sdk-dev/cli ${manifest.version})`,
    "",
    "按任务选择指南。简明命令指南见 `../../llms.txt`。三个产品的离线 Skill 位于 `../../skills/` 中。",
  ]
  let currentGroup = ""
  let currentChineseGroup = ""
  for (const doc of documents) {
    const path = paths.get(doc.route)!
    files.set(path, installedMarkdown(doc, path, paths))
    const group = doc.identity.scope.split("/")[0]!
    if (doc.identity.dimensions.locale === "zh-CN") {
      if (group !== currentChineseGroup) {
        chineseIndex.push("", `## ${chineseTitles?.[group] ?? group}`, "")
        currentChineseGroup = group
      }
      chineseIndex.push(`- [${doc.title}](./${path.slice("zh-CN/".length)})`)
    } else {
      if (group !== currentGroup) {
        index.push("", `## ${titles?.[group] ?? group}`, "")
        currentGroup = group
      }
      index.push(`- [${doc.title}](./${path})`)
    }
  }
  if (currentChineseGroup) {
    index.splice(4, 0, "[简体中文手册](./zh-CN/index.md)", "")
    files.set("zh-CN/index.md", chineseIndex.join("\n") + "\n")
  }
  files.set("index.md", index.join("\n") + "\n")
  const manuals = new Map<string, Map<string, string>>([["cli", files]])
  for (const [owner, guides] of Object.entries(packageGuidesByRole)) {
    const pkg = JSON.parse(
      await readFile(resolve(root, "packages", owner, "package.json"), "utf8"),
    ) as {
      name: string
      version: string
    }
    const selected = new Set<string>(
      guides.flatMap((guide) => [guide + ".md", "zh-CN/" + guide + ".md"]),
    )
    const manual = new Map<string, string>()
    const guideIndex = [
      `# Docs SDK guides (${pkg.name} ${pkg.version})`,
      "",
      "Read the guide for your task and verify API signatures in the installed package declarations.",
      "",
    ]
    for (const doc of documents) {
      const path = paths.get(doc.route)!
      if (!selected.has(path)) continue
      const framework =
        owner === "solid" || owner === "react" || owner === "next" ? owner : undefined
      const variant =
        framework && doc.contextVariants?.find(({ context }) => context.framework === framework)
      const edition = variant ? variant.document : doc
      manual.set(path, installedMarkdown(edition, path, paths, selected))
      guideIndex.push(`- [${edition.title}](./${path})`)
    }
    for (const guide of guides) {
      if (!manual.has(guide + ".md")) throw Error(`Missing installed guide for ${owner}: ${guide}`)
    }
    manual.set("index.md", guideIndex.join("\n") + "\n")
    manuals.set(owner, manual)
  }
  return manuals
}

async function writeText(root: string, path: string, body: string) {
  const target = join(root, path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, body)
}

export async function packageGuides(root: string) {
  const manuals = await packagedManuals(root)
  const files = manuals.get("cli")!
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
    for (const [owner, manual] of manuals) {
      if (owner === "cli") continue
      const target = resolve(root, "packages", owner, "docs")
      await rm(target, { recursive: true, force: true })
      for (const [path, text] of manual) await writeText(target, path, text)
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

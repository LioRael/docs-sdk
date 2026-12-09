import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import {
  canonicalJson,
  DocsError,
  isPackageModuleSpecifier,
  type Document,
  type ComponentFramework,
} from "@docs-sdk-dev/core"
import { islandRuntimeSource } from "./island-runtime.js"

type PublishedIsland = NonNullable<
  Document["sections"][number]["artifacts"][number]["islands"]
>[number]

function collectPackageIslands(publicDocuments: readonly Document[]) {
  const documents = publicDocuments.flatMap((document) => [
    document,
    ...(document.contextVariants?.map((variant) => variant.document) ?? []),
  ])
  const islands = new Map<string, PublishedIsland>()
  for (const document of documents)
    for (const section of document.sections)
      for (const artifact of section.artifacts)
        for (const entry of artifact.islands ?? []) {
          if (!entry.packageModule) continue
          const previous = islands.get(entry.name)
          if (
            !isPackageModuleSpecifier(entry.module) ||
            (previous && canonicalJson(previous) !== canonicalJson(entry))
          )
            throw new DocsError(
              "DOCS_COMPONENT_INVALID",
              "Use one installed public client module per component name.",
              {
                source: document.route,
                field: entry.name,
              },
            )
          islands.set(entry.name, entry)
        }
  return [...islands.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

async function writeChanged(file: string, source: string) {
  if (
    source ===
    (await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
    }))
  )
    return
  const staged = file + "." + randomUUID()
  try {
    await writeFile(staged, source, { flag: "wx" })
    await rename(staged, file)
  } finally {
    await rm(staged, { force: true })
  }
}

/** Generate literal imports only from the public Web publication prepared by this host. */
export async function writePackageIslands(root: string, publicDocuments: readonly Document[]) {
  const directory = join(root, ".docs-sdk")
  await mkdir(directory, { recursive: true })
  const entries = collectPackageIslands(publicDocuments)
  const frameworks = new Set<ComponentFramework>(
    entries.map(({ framework }) => framework ?? "solid"),
  )
  await Promise.all(
    [...frameworks].map(async (framework) =>
      writeChanged(
        join(directory, `package-island-${framework}.mjs`),
        await islandRuntimeSource(framework),
      ),
    ),
  )
  const lines = entries.map(({ name, module, framework, export: symbol }) => {
    const label = JSON.stringify(name)
    return `  [${label}]: createComponentIslandLoader(${label}, () => import(${JSON.stringify(module)}).then(module => module[${JSON.stringify(symbol ?? "default")}]), () => import("./package-island-${framework ?? "solid"}.mjs")),`
  })
  const source = entries.length
    ? [
        '"use client"',
        'import { createElement } from "react"',
        'import { createComponentIslandLoader, RegisteredIslands } from "@docs-sdk-dev/react/client"',
        "const registry = {",
        ...lines,
        "}",
        "export function PackageIslands() { return createElement(RegisteredIslands, { registry }) }",
        "",
      ].join("\n")
    : "export function PackageIslands() { return null }\n"
  await writeChanged(join(directory, "package-islands.mjs"), source)
  await writeChanged(
    join(directory, "package-islands.d.mts"),
    'export declare function PackageIslands(): import("react").ReactNode\n',
  )
}

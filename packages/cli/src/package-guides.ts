import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from "node:fs/promises"
import { join, sep } from "node:path"
import { createManifest, type Document } from "@docs-sdk-dev/core"
import {
  canonicalJson,
  decodeDocumentModule,
  documentKey,
  isPublicationPath,
  isSoftwarePackageName,
  type DocumentExport,
} from "@docs-sdk-dev/reader"
import { publishDimensions } from "@docs-sdk-dev/node/internal/publication"
import { digest } from "@docs-sdk-dev/node/internal/project"
import { writeDocumentationModule } from "./dependency-publication.js"

/**
 * Embed public Markdown in a fresh npm staging directory, without loading any project code.
 * The package.json in that directory is replaced after publishing the pinned inventory.
 */
export async function embedPackageDocs(options: {
  directory: string
  /** Named exports mapped to package-relative Markdown paths or locale-to-path maps. */
  guides?: Record<string, string | Record<string, string>>
  /** Required on each localized guide. Defaults to en. */
  defaultLocale?: string
}) {
  const root = await realpath(options.directory)
  const file = join(root, "package.json")
  if (!(await lstat(file)).isFile()) throw new Error("Expected a regular package.json.")
  const pkg: unknown = JSON.parse(await readFile(file, "utf8"))
  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg))
    throw new Error("Invalid package.json.")
  const metadata = pkg as Record<string, unknown>
  const { name, version } = metadata
  if (
    typeof name !== "string" ||
    !isSoftwarePackageName(name) ||
    typeof version !== "string" ||
    !version
  )
    throw new Error("Supply a package name and release version.")
  if (metadata.docsSdk !== undefined)
    throw new Error("Package already declares docsSdk. Use a clean staging directory.")
  if (
    metadata.files !== undefined &&
    (!Array.isArray(metadata.files) ||
      metadata.files.some((value: unknown) => typeof value !== "string"))
  )
    throw new Error("Expected a package files array.")

  const guides = options.guides ?? { setup: "README.md" }
  const defaultLocale = options.defaultLocale ?? "en"
  const documents: Document[] = []
  const content = new Map<string, string>()
  const exports: Record<string, DocumentExport> = {}
  const locales = new Set<string>()
  for (const id of Object.keys(guides).sort()) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error("Expected lowercase guide names.")
    const guide = guides[id]!
    const paths = typeof guide === "string" ? { "": guide } : guide
    if (typeof guide !== "string" && !Object.hasOwn(paths, defaultLocale))
      throw new Error(`Guide ${id} requires the default locale ${defaultLocale}.`)
    exports[id] = { scope: "package", id }
    for (const locale of Object.keys(paths).sort()) {
      if (typeof guide !== "string") {
        if (!/^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/.test(locale))
          throw new Error("Expected a locale such as en or zh-CN.")
        locales.add(locale)
      }
      const source = paths[locale]!
      if (
        !isPublicationPath(source) ||
        !/\.md$/i.test(source) ||
        source.split("/").includes("node_modules")
      )
        throw new Error("Expected a package-relative Markdown file.")
      const path = await realpath(join(root, source))
      if (!path.startsWith(root + sep) || !(await lstat(path)).isFile())
        throw new Error("Guide escapes the staging directory or is not a regular file.")
      const bytes = await readFile(path)
      const markdown = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)
      if (!markdown.trim()) throw new Error(`Empty package guide: ${source}.`)
      const dimensions: Record<string, string> = locale ? { locale } : {}
      const identity = { scope: "package", id, dimensions }
      const key = documentKey(identity)
      // Retain exact Markdown (including frontmatter and relative links) with one verified copy.
      content.set(key, markdown)
      documents.push({
        key,
        identity,
        route: `/package/${id}/${locale ? locale + "/" : ""}`,
        title: /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim() || id,
        mode: "markdown",
        provenance: [{ source, revision: digest(bytes), evidence: "declared" }],
        sections: [],
        omitted: [],
      })
    }
  }
  const module = decodeDocumentModule({ schemaVersion: 1, software: { name, version }, exports })
  const manifest = createManifest(documents, "")
  if (locales.size)
    publishDimensions(manifest, { editions: { locales: [...locales].sort(), defaultLocale } })
  const revision = digest(canonicalJson([module, manifest]))
  const docs = join(root, "docs")
  await mkdir(docs, { recursive: true })
  if (!(await lstat(docs)).isDirectory()) throw new Error("Expected a regular docs directory.")
  const release = await writeDocumentationModule(
    docs,
    module,
    manifest,
    revision,
    async (write) => {
      for (const doc of manifest.documents) await write(doc.markdown, content.get(doc.key)!)
    },
  )
  const { inventoryRevision } = release
  metadata.docsSdk = { schemaVersion: 1, distribution: "embedded", inventoryRevision }
  if (metadata.files && !metadata.files.includes("docs"))
    metadata.files.push("docs/" + inventoryRevision)
  const stage = await mkdtemp(join(root, ".docs-package-"))
  try {
    const candidate = join(stage, "package.json")
    await writeFile(candidate, JSON.stringify(pkg, null, 2) + "\n", { flag: "wx" })
    await rename(candidate, file)
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
  return release
}

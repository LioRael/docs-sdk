import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve, sep } from "node:path"
import {
  canonicalJson,
  validateDocumentExports,
  type DocumentModule,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { sealArtifacts, verifyArtifacts } from "@docs-sdk-dev/node/internal/publication"

/** Publish only complete, verified inventories and reuse an identical release on retries. */
export async function writeDocumentationModule(
  output: string,
  module: DocumentModule,
  manifest: Manifest,
  revision: string,
  publish: (write: (path: string, text: string) => Promise<void>) => Promise<void>,
) {
  manifest.buildRevision = revision
  validateDocumentExports(module, manifest)
  await mkdir(output, { recursive: true })
  const stage = await mkdtemp(join(output, ".publish-"))
  try {
    const write = async (path: string, text: string) => {
      const filename = resolve(stage, path)
      if (!filename.startsWith(stage + sep)) throw new Error("Invalid publication path.")
      await mkdir(dirname(filename), { recursive: true })
      await writeFile(filename, text, { flag: "wx" })
    }
    await publish(write)
    await write("module.json", canonicalJson(module) + "\n")
    await write("manifest.json", canonicalJson(manifest) + "\n")
    const { revision: inventoryRevision } = await sealArtifacts(stage, revision)
    const directory = join(output, inventoryRevision)
    try {
      await rename(stage, directory)
    } catch (error) {
      if (!["EEXIST", "ENOTEMPTY"].includes((error as NodeJS.ErrnoException).code ?? ""))
        throw error
      await verifyArtifacts(directory, inventoryRevision)
    }
    return { directory, software: module.software, inventoryRevision, buildRevision: revision }
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { auditReferenceCoverage } from "@docs-sdk-dev/core"
import { openApiEntities, extractOpenApi } from "@docs-sdk-dev/openapi"
import { createHelpPortal } from "./help.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")

export function readCatalog(specFile: string) {
  return extractOpenApi(async (file) => {
    const text = await readFile(file, "utf8")
    return { text, revision: digest(text) }
  }, specFile)
}

export async function auditCatalog(specFile: string, pageFile: string) {
  const spec = await readCatalog(specFile)
  const entities = openApiEntities(spec, { scope: "catalog" })
  const { index, diagnostics } = buildSemanticIndex([], { digest, entities })
  if (diagnostics.length) throw new Error(diagnostics[0]!.message)
  const portal = await createHelpPortal(pageFile, "catalog/components")
  return auditReferenceCoverage(
    createSemanticReader(index),
    entities.filter((entity) => entity.type === "api").map((entity) => entity.id),
    portal.source.getPages().map((page) => ({ route: page.url, references: page.data.references })),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(
    JSON.stringify(
      await auditCatalog(
        process.argv[2] ?? "apps/playground/content/api/components.openapi.json",
        process.argv[3] ?? "examples/fumadocs/content/components.md",
      ),
      null,
      2,
    ),
  )

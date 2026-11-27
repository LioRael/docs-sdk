import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { buildSemanticIndex, createSemanticReader } from "@docs-sdk-dev/core"
import { auditReferenceCoverage } from "@docs-sdk-dev/core/reader"
import { apiEntities, extractOpenApi } from "@docs-sdk-dev/openapi"
import { createHelpPortal } from "./help.ts"

export async function auditCatalog(specFile: string, pageFile: string) {
  const digest = (text: string) => createHash("sha256").update(text).digest("hex")
  const spec = await extractOpenApi(async file => {
    const text = await readFile(file, "utf8")
    return { text, revision: digest(text) }
  }, specFile)
  const operations = spec.operations.map(operation => apiEntities(spec, operation, { scope: "catalog" }))
  const { index, diagnostics } = buildSemanticIndex([], { digest, entities: operations.flatMap(operation => operation.entities) })
  if (diagnostics.length) throw new Error(diagnostics[0]!.message)
  const portal = await createHelpPortal(pageFile, "catalog/components")
  return auditReferenceCoverage(createSemanticReader(index), operations.map(operation => operation.id),
    portal.source.getPages().map(page => ({ route: page.url, references: page.data.references })))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await auditCatalog(process.argv[2] ?? "content/api/components.openapi.json",
    process.argv[3] ?? "examples/fumadocs/content/components.md"), null, 2))

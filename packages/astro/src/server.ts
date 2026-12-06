import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import {
  applyPrivatePublicationHeaders,
  openWebPublicationView,
} from "@docs-sdk-dev/node/publication"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

export async function openAstroDocsRequest(
  request: Request,
  options: { file: string; access: AccessDefinition; publicRevision: string },
) {
  const publication = await openWebPublicationView(
    options.file,
    options.access,
    request,
    options.publicRevision,
  )
  const reader = createCompiledPublication(publication)
  const runtime = createDocsRuntime({ reader, visibility: "protected", signal: request.signal })
  return {
    reader,
    runtime,
    applyHeaders: applyPrivatePublicationHeaders,
  }
}

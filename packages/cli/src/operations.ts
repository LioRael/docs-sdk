import type { HostOperation } from "./operations-contracts.js"
import { appendFile, mkdir } from "node:fs/promises"
import { resolve } from "node:path"
import {
  DocsError,
  executeOperation,
  type AuditRecord,
  type OperationEffect,
  type OperationRequest,
} from "@docs-sdk-dev/core"
import { digest } from "@docs-sdk-dev/node/internal/artifacts"

import { autopilotOperations } from "./operations-autopilot.js"
import { authoringWorkflowsOperations } from "./operations-authoring-workflows.js"
import { registryOperations } from "./operations-registry.js"
import { sourcesOperations } from "./operations-sources.js"
import { sourceEditingOperations } from "./operations-source-editing.js"
import { deliveryOperations } from "./operations-delivery.js"
import { publicationManagementOperations } from "./operations-publication-management.js"
import { verificationOperations } from "./operations-verification.js"
import { templatesOperations } from "./operations-templates.js"
import { readingOperations } from "./operations-reading.js"
import { semanticsOperations } from "./operations-semantics.js"
import { projectOperations as projectContextOperations } from "./operations-project.js"
import { guideOperations } from "./operations-guides.js"
import { errorOperations } from "./operations-errors.js"
import { insightOperations } from "./operations-insights.js"
import { contextOperations } from "./operations-context.js"
import { retrievalOperations } from "./operations-retrieval.js"
import { migrationOperations } from "./operations-migration.js"
import { impactOperations } from "./operations-impact.js"
import { derivationsOperations } from "./operations-derivations.js"

export { type Host, type PublicationSource } from "./operations-contracts.js"
export { buildSite } from "./operations-delivery.js"
export { published } from "./operations-publication-reader.js"

export const operations: readonly HostOperation[] = [
  ...authoringWorkflowsOperations,
  ...autopilotOperations,
  ...registryOperations,
  ...sourcesOperations,
  ...sourceEditingOperations,
  ...deliveryOperations,
  ...publicationManagementOperations,
  ...verificationOperations,
  ...templatesOperations,
  ...readingOperations,
  ...semanticsOperations,
  ...contextOperations,
  ...projectContextOperations,
  ...guideOperations,
  ...errorOperations,
  ...insightOperations,
  ...retrievalOperations,
  ...migrationOperations,
  ...impactOperations,
  ...derivationsOperations,
]

/** Append one line per state-changing operation. The log records what was requested and how it ended, not inputs. */
export async function audit(root: string, record: AuditRecord) {
  await mkdir(resolve(root, ".docs-sdk"), { recursive: true })
  await appendFile(
    resolve(root, ".docs-sdk/audit.jsonl"),
    JSON.stringify({ at: new Date().toISOString(), ...record }) + "\n",
  )
}

/** Only an explicitly trusted project may contribute executable operations. */
export async function projectOperations(
  root: string,
  includeExtensions: boolean,
  allowProjectCode: boolean,
): Promise<readonly HostOperation[]> {
  if (!includeExtensions) return operations
  if (!allowProjectCode)
    throw new DocsError(
      "DOCS_PROJECT_CODE_DENIED",
      "Discovering extension operations requires project code.",
    )
  const { capture, prepareProjectAnalysis } = await import("@docs-sdk-dev/node/internal/project")
  const { definition } = await prepareProjectAnalysis(root, await capture(root))
  const extra: readonly HostOperation[] = definition.registry?.operations ?? []
  const ids = new Set(operations.map((item) => item.id))
  for (const item of extra) {
    if (
      ids.has(item.id) ||
      (item.effect === "read" && item.changes.some((change) => change !== "host-state"))
    )
      throw new DocsError(
        "DOCS_EXTENSION_CONFLICT",
        "Conflicting operation ID or state change declaration.",
        { field: item.id },
      )
    ids.add(item.id)
  }
  return [...operations, ...extra]
}

export function execute(
  root: string,
  request: OperationRequest,
  allow: readonly OperationEffect[] = ["read", "write"],
  allowProjectCode = true,
  registry: readonly HostOperation[] = operations,
  signal?: AbortSignal,
) {
  return executeOperation(registry, request, {
    host: { root, signal },
    allow,
    allowProjectCode,
    digest,
    onAudit: (record) => audit(root, record),
  })
}

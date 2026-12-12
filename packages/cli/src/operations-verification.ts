import type { HostOperation } from "./operations-contracts.js"
import { realpath } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"
import { defineOperation } from "@docs-sdk-dev/core"
import { verifySite } from "@docs-sdk-dev/node/internal/artifacts"

import { sha256, text, none, snapshotPinInput, provenance, offset } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"
import { published } from "./operations-publication-reader.js"

export const verificationOperations: readonly HostOperation[] = [
  defineOperation({
    id: "docs.audit",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    effect: "read",
    changes: [],
    summary:
      "Audit captured documentation and optionally inspect rendered HTML from a verified Site publication.",
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        site: { type: "boolean" },
        expectedSnapshot: sha256,
        expectedInventoryRevision: sha256,
      },
    },
    output: {
      type: "object",
      required: ["status", "snapshotRevision", "diagnostics"],
      properties: {
        status: text,
        snapshotRevision: sha256,
        diagnostics: { type: "array" },
        site: { type: "object" },
      },
    },
    async run(
      input: { site?: boolean; expectedSnapshot?: string; expectedInventoryRevision?: string },
      { root }: Host,
    ) {
      const { diagnose } = await import("./diagnostics.js")
      const source = await diagnose(root, input.expectedSnapshot)
      if (!input.site && !input.expectedInventoryRevision) return source
      const receipt = await verifySite(root, { expectedRevision: input.expectedInventoryRevision })
      const publication = await published(root, receipt.buildRevision, receipt.inventoryRevision)
      const report = await (
        await import("./site-audit.js")
      ).auditSite(
        publication.manifest,
        publication.readText,
        (path) => {
          if (!("artifact" in publication)) return false
          try {
            publication.artifact(path)
            return true
          } catch {
            return false
          }
        },
        publication.readBytes,
      )
      return {
        ...source,
        status: report.findings.some((item) => item.severity === "error") ? "fail" : source.status,
        diagnostics: [...source.diagnostics, ...report.findings],
        site: {
          status: report.status,
          checked: report.checked,
          buildRevision: receipt.buildRevision,
          inventoryRevision: receipt.inventoryRevision,
          snapshotRevision: publication.manifest.snapshot?.revision,
          matchesWorkingSnapshot:
            publication.manifest.snapshot?.revision === source.snapshotRevision,
        },
      }
    },
  }),
  defineOperation({
    id: "docs.doctor",
    version: 1,
    projectCode: "none",
    reads: ["sources", "output"],
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Report project configuration, installed CLI capabilities and publication availability without loading project code.",
    input: none,
    output: {
      type: "object",
      required: ["node", "configuration", "capabilities", "published"],
      properties: {
        node: text,
        configuration: text,
        capabilities: { type: "object" },
        published: { type: "boolean" },
      },
    },
    async run(_input: unknown, { root }: Host) {
      const exists = (path: string) =>
        realpath(path).then(
          () => true,
          (error) => {
            if (error.code === "ENOENT") return false
            throw error
          },
        )
      const available = async (name: string) => {
        try {
          return await exists(fileURLToPath(import.meta.resolve(name)))
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ERR_MODULE_NOT_FOUND") return false
          throw error
        }
      }
      const [site, linker, configured, published] = await Promise.all([
        available("@docs-sdk-dev/site"),
        available("@docs-sdk-dev/linker"),
        exists(resolve(root, "docs.config.ts")),
        exists(resolve(root, "dist/site/manifest.json")),
      ])
      return {
        node: process.versions.node,
        configuration: configured ? "docs.config.ts" : "automatic",
        capabilities: { site, linker },
        published,
      }
    },
  }),
  defineOperation({
    id: "docs.diagnostics",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Locate documentation problems and their evidence, waivers and available repair previews.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: snapshotPinInput,
    output: {
      type: "object",
      required: ["snapshotRevision", "status", "diagnostics"],
      properties: {
        snapshotRevision: sha256,
        status: { enum: ["pass", "fail"] },
        diagnostics: {
          type: "array",
          items: {
            type: "object",
            required: ["domain", "code", "severity", "message", "detail"],
            properties: {
              domain: text,
              code: text,
              severity: { enum: ["error", "warning", "info"] },
              message: text,
              detail: { type: "object" },
              location: { type: "object" },
              related: provenance,
              waived: text,
              fixes: { type: "array" },
            },
          },
        },
      },
    },
    async run({ expectedSnapshot }: { expectedSnapshot?: string }, { root }: Host) {
      const { diagnose } = await import("./diagnostics.js")
      return diagnose(root, expectedSnapshot)
    },
  }),
  defineOperation({
    id: "docs.validate",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary: "Compile the project without writing output.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: snapshotPinInput,
    output: {
      type: "object",
      required: ["valid", "documents", "snapshotRevision"],
      properties: {
        valid: { enum: [true] },
        documents: offset,
        snapshotRevision: sha256,
      },
    },
    async run({ expectedSnapshot }: { expectedSnapshot?: string }, { root, signal }: Host) {
      const { captureExpected, prepareProjectAnalysis } =
        await import("@docs-sdk-dev/node/internal/project")
      const { assetFiles, checkSite, siteSettings, validateSemantics } = await import("./web.js")
      const snapshot = await captureExpected(root, expectedSnapshot)
      const { definition, model } = await prepareProjectAnalysis(root, snapshot, {
        sourceHost: { signal },
      })
      const documents = await model.compile()
      const publicFiles = assetFiles(snapshot, definition.sourceAssets)
      checkSite(documents, definition.redirects, publicFiles, definition)
      siteSettings(definition.site, publicFiles, snapshot.files.has("site/style.css"))
      const { index } = validateSemantics(documents, { ...definition, snapshot })
      const { compileProjectNavigation } = await import("@docs-sdk-dev/node/internal/publication")
      compileProjectNavigation(definition, documents, index, snapshot)
      return {
        valid: true,
        snapshotRevision: snapshot.revision,
        documents: documents.length,
        ...(definition.publishedSources && { sources: definition.publishedSources }),
      }
    },
  }),
]

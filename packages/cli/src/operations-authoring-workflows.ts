import type { HostOperation } from "./operations-contracts.js"
import {
  type DerivationPlan,
  type MaterializedResource,
  type ResourcePublisher,
  type ResourceVariant,
} from "@docs-sdk-dev/core/resources"
import { validateContext, availableContextValues } from "@docs-sdk-dev/reader"
import {
  canonicalJson,
  variantId,
  defineOperation,
  DocsError,
  type Context,
  type JsonSchema,
  type ReadSource,
} from "@docs-sdk-dev/core"
import { createSemanticLoader } from "@docs-sdk-dev/reader"
import { digest } from "@docs-sdk-dev/node/internal/artifacts"

import { text, sha256, none, context } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"
import { publicationFor } from "./operations-publication-reader.js"

const workflowInput = (
  properties: Record<string, JsonSchema>,
  required: string[] = [],
): JsonSchema => ({ type: "object", additionalProperties: false, properties, required })

const workflowOutput = (
  required: string[],
  properties: Record<string, JsonSchema>,
): JsonSchema => ({ type: "object", required, properties })

const workflowItems: JsonSchema = { type: "array" }

const workflowState: JsonSchema = { type: "string" }

const workflowRead = {
  version: 1,
  reads: ["sources", "host-state"],
  projectCode: "required",
  effect: "read",
  changes: [],
  idempotent: true,
} as const

const workflowWrite = {
  ...workflowRead,
  effect: "write",
  changes: ["sources", "host-state"],
  idempotent: false,
} as const

export const authoringWorkflowsOperations: readonly HostOperation[] = [
  defineOperation({
    ...workflowRead,
    id: "docs.explain",
    summary: "Explain observed discovery, composition and provenance of public content.",
    input: workflowInput({ target: text, expectedSnapshot: sha256 }, ["target"]),
    output: workflowOutput(["status", "target", "snapshot"], {
      status: { enum: ["exact", "ambiguous", "not-found"] },
      target: text,
      snapshot: sha256,
      route: text,
      kind: text,
      source: text,
      defaults: workflowItems,
      sourceBinding: workflowOutput(["source", "record", "declaration"], {
        source: text,
        record: text,
        declaration: text,
      }),
      context: workflowOutput(
        ["dimensions", "defaults", "requested", "effective", "applicable", "reasons"],
        {
          dimensions: { type: "object" },
          defaults: { type: "array", items: text },
          locked: { type: "array", items: text },
          requested: { type: "object" },
          effective: { type: "object" },
          applicable: { type: "boolean" },
          reasons: workflowItems,
        },
      ),
      anchor: workflowOutput(["id", "exists"], { id: text, exists: { type: "boolean" } }),
      documentValues: workflowOutput(["reads"], {
        props: { type: "object" },
        state: { type: "array", items: text },
        derivedState: { type: "array", items: text },
        named: workflowItems,
        reads: { type: "array", items: text },
      }),
    }),
    async run(input: { target: string; expectedSnapshot?: string }, { root }: Host) {
      const { explainProject } = await import("./workflow.js")
      return explainProject(root, input)
    },
  }),
  defineOperation({
    ...workflowRead,
    id: "docs.project-types",
    summary: "Generate TypeScript declarations from the captured project without a publication.",
    input: none,
    output: workflowInput({ declarations: text }, ["declarations"]),
    async run(_input: object, { root }: Host) {
      const { generateProjectDeclarations } = await import("@docs-sdk-dev/node/internal/project")
      return { declarations: await generateProjectDeclarations(root) }
    },
  }),
  defineOperation({
    ...workflowRead,
    id: "extension.skills",
    summary:
      "List version-matched Skills from enabled packages, or read a selected Skill as reference data.",
    input: workflowInput({ extension: text, read: { type: "boolean" }, expectedSnapshot: sha256 }),
    output: workflowOutput(["status", "snapshot", "skills"], {
      status: { enum: ["exact", "not-found"] },
      snapshot: sha256,
      skills: {
        type: "array",
        items: workflowOutput(["extension", "package", "version", "path", "tasks", "trust"], {
          extension: text,
          package: text,
          version: text,
          path: text,
          tasks: { type: "array", items: text },
          trust: { enum: ["third-party-reference"] },
          markdown: workflowState,
          revision: sha256,
        }),
      },
    }),
    async run(input: import("./extension-skills.js").ExtensionSkillInput, { root }: Host) {
      const { extensionSkills } = await import("./extension-skills.js")
      return extensionSkills(root, input)
    },
  }),
  ...([false, true] as const).map((apply) =>
    defineOperation({
      ...(apply ? workflowWrite : workflowRead),
      idempotent: true,
      id: "content.refactor." + (apply ? "apply" : "preview"),
      summary: apply
        ? "Apply a reviewed semantic refactor to the same project revision."
        : "Preview a semantic refactor with exact file edits, route changes and unresolved references.",
      input: workflowInput(
        {
          kind: { enum: ["document", "resource", "context", "dimension"] },
          from: text,
          to: text,
          dimension: text,
          redirect: { type: "boolean" },
          expectedSnapshot: sha256,
          ...(apply && { review: sha256 }),
        },
        ["kind", "from", "to", ...(apply ? ["review"] : [])],
      ),
      output: apply
        ? workflowOutput(["status", "review", "files"], {
            status: workflowState,
            review: sha256,
            files: workflowItems,
          })
        : workflowOutput(["snapshot", "review", "files", "routes", "findings", "redirects"], {
            snapshot: sha256,
            review: sha256,
            files: workflowItems,
            routes: workflowItems,
            findings: workflowItems,
            redirects: workflowItems,
          }),
      async run(
        input: import("./refactor.js").RefactorInput & {
          review?: string
          expectedSnapshot?: string
        },
        { root }: Host,
      ) {
        const { previewRefactor, applyRefactor } = await import("./refactor.js")
        if (apply) return applyRefactor(root, { ...input, review: input.review! })
        if (input.expectedSnapshot) {
          const { captureExpected } = await import("@docs-sdk-dev/node/internal/project")
          await captureExpected(root, input.expectedSnapshot)
        }
        const preview = await previewRefactor(root, input)
        if (input.expectedSnapshot && input.expectedSnapshot !== preview.snapshot)
          throw new DocsError("DOCS_PLAN_STALE", "The project changed during refactor preview.")
        return preview
      },
    }),
  ),
  defineOperation({
    ...workflowWrite,
    idempotent: true,
    id: "content.refactor.revert",
    summary: "Restore the exact before-bytes of a previously applied refactor.",
    input: workflowInput({ review: sha256 }, ["review"]),
    output: workflowOutput(["status", "review"], { status: workflowState, review: sha256 }),
    async run({ review }: { review: string }, { root }: Host) {
      const { revertRefactor } = await import("./refactor.js")
      return revertRefactor(root, review)
    },
  }),
  ...([false, true] as const).flatMap((apply) => {
    const contract = apply ? workflowWrite : workflowRead
    const action = apply ? "apply" : "preview"
    return [
      defineOperation({
        ...contract,
        id: "content.new." + action,
        idempotent: true,
        summary: apply
          ? "Create the reviewed document on the captured source revision."
          : "Preview the file, identity and route of a new authored document.",
        input: workflowInput(
          {
            path: text,
            title: text,
            format: { enum: ["markdown", "mdx", "json"] },
            ...(apply && { review: sha256 }),
          },
          apply ? ["path", "review"] : ["path"],
        ),
        output: {
          ...workflowOutput(
            [
              "status",
              "snapshot",
              "file",
              "source",
              "review",
              ...(apply ? ["sourceApplied"] : ["route"]),
            ],
            {
              status: { enum: apply ? ["applied", "already_current"] : ["preview"] },
              snapshot: sha256,
              file: text,
              source: text,
              route: text,
              review: sha256,
              sourceRevision: { type: "null" },
              candidateRevision: sha256,
              sourceApplied: { type: "boolean" },
            },
          ),
          ...(apply && {
            oneOf: [
              {
                properties: { status: { enum: ["applied"] }, sourceApplied: { enum: [true] } },
                required: ["route"],
              },
              {
                properties: { status: { enum: ["already_current"] } },
                required: ["sourceApplied"],
              },
            ],
          }),
        },
        async run(
          input: import("@docs-sdk-dev/node/internal/authoring").NewDocument,
          { root }: Host,
        ) {
          const { newDocument } = await import("@docs-sdk-dev/node/internal/authoring")
          return newDocument(root, input)
        },
      }),
      defineOperation({
        ...contract,
        id: "content.fix." + action,
        idempotent: true,
        summary: apply
          ? "Apply exact reviewed link repairs to one authored file."
          : "Preview safe link repairs and report outstanding diagnostics.",
        input: workflowInput(
          { file: text, ...(apply && { review: sha256 }) },
          apply ? ["review"] : [],
        ),
        output: apply
          ? workflowOutput(["status", "sourceApplied", "snapshot", "file", "edits"], {
              status: { enum: ["applied", "already_current"] },
              sourceApplied: { type: "boolean" },
              snapshot: sha256,
              file: text,
              edits: workflowItems,
            })
          : workflowOutput(["status", "snapshot", "repairs", "diagnostics"], {
              status: workflowState,
              snapshot: sha256,
              repairs: workflowItems,
              diagnostics: workflowItems,
            }),
        async run(input: import("./workflow.js").FixInput, { root }: Host) {
          const { fixProject } = await import("./workflow.js")
          return fixProject(root, input)
        },
      }),
    ]
  }),
  ...(
    [
      { id: "resources.plan", action: "plan" },
      { id: "resources.variants", action: "variants" },
      { id: "resources.coverage", action: "coverage" },
      { id: "resources.materialize", action: "materialize" },
      { id: "resources.validate", action: "validate-output" },
      { id: "docs.context.validate", action: "validate" },
      { id: "docs.context.available-values", action: "available-values" },
    ] as const
  ).map(({ id, action }) =>
    defineOperation({
      id,
      version: 1,
      reads: action === "coverage" ? ["sources", "output"] : ["sources"],
      projectCode: "required",
      effect: "read",
      changes: [],
      idempotent: true,
      summary:
        action === "validate"
          ? "Validate a choice against the project’s declared profiles and compatibility rules."
          : action === "validate-output"
            ? "Validate a staged resource against its pinned plan and target contracts without rerunning transformations."
            : action === "available-values"
              ? "List compatible values for one axis while preserving the other selections."
              : action === "plan"
                ? "Explain the derivation path from captured resource declarations without running transformations."
                : action === "coverage"
                  ? "Compare sparse requested contexts against declarations and optionally a pinned published semantic index."
                  : action === "variants"
                    ? "Read authored variants and explicitly requested publication targets."
                    : "Execute and validate one resource transformation against captured sources and return its output and provenance.",
      input: {
        type: "object",
        additionalProperties: false,
        required:
          action === "validate-output"
            ? ["provider", "id", "plan", "output"]
            : action === "validate"
              ? ["provider"]
              : ["provider", action === "available-values" ? "key" : "id"],
        properties: {
          provider: text,
          key: text,
          id: text,
          context,
          expectedSnapshot: sha256,
          ...((action === "materialize" || action === "validate-output") && {
            plan: {
              type: "object",
              required: ["provider", "requested", "generation", "schemaVersion", "steps", "path"],
              properties: {
                schemaVersion: { enum: [1] },
                provider: text,
                requested: {
                  type: "object",
                  required: ["id", "context"],
                  properties: { id: text, context },
                },
                generation: { type: "object" },
                steps: { type: "array" },
                path: { type: "object" },
              },
            },
          }),
          ...(action === "validate-output" && { output: { type: "object" } }),
          ...(action === "coverage" && {
            contexts: { type: "array", items: context },
            verify: { type: "boolean" },
            expectedInventoryRevision: sha256,
          }),
        },
      },
      output: {
        type: "object",
        required: ["status", "snapshotRevision"],
        properties: { status: text, snapshotRevision: sha256 },
      },
      async run(
        input: {
          provider: string
          id: string
          key: string
          context?: Context
          contexts?: Context[]
          plan?: DerivationPlan
          output?: MaterializedResource
          verify?: boolean
          expectedSnapshot?: string
          expectedInventoryRevision?: string
        },
        host: Host,
      ) {
        const { root } = host
        const { captureExpected, loadProject, withProjectCode } =
          await import("@docs-sdk-dev/node/internal/project")
        const { createResourceRuntime } = await import("@docs-sdk-dev/core/resources")
        const snapshot = await captureExpected(root, input.expectedSnapshot)
        const definition = await loadProject(root, snapshot, undefined, false, {
          declarationsOnly: true,
        })
        const source = definition.configuredSources?.get(input.provider) as
          ResourcePublisher | undefined
        if (!source?.resources)
          throw new DocsError("DOCS_RESOURCE_UNKNOWN", "Unknown resource source.", {
            source: input.provider,
          })
        const { resources } = source
        const pin = { snapshotRevision: snapshot.revision }
        if (action === "validate" || action === "available-values") {
          const policy = resources.policy ?? { dimensions: {} }
          const requested = input.context ?? {}
          if (action === "available-values")
            return {
              ...pin,
              status: "available",
              values: availableContextValues(policy, input.key, requested),
            }
          const validation = validateContext(policy, requested)
          return { ...pin, status: validation.valid ? "valid" : "incompatible", ...validation }
        }
        if (action === "variants")
          return {
            ...pin,
            status: "available",
            sources: resources.sources.filter((item) => item.id === input.id),
            targets: resources.targets.filter((item) => item.id === input.id),
          }
        const runtime = createResourceRuntime({
          ...resources,
          revision: {
            ...(resources.revision ?? { implementation: "1" }),
            configuration: digest(
              canonicalJson([resources.revision?.configuration, snapshot.revision]),
            ),
          },
        })
        const read: ReadSource = async (source) => {
          const file = snapshot.files.get(source)
          if (!file)
            throw new DocsError(
              "DOCS_SOURCE_MISSING",
              "Resource input is absent from the project snapshot.",
              { source },
            )
          return file
        }
        const materialize = (request: ResourceVariant) => runtime.materialize(request, read)
        if (action === "coverage") {
          const contexts =
            input.contexts ??
            [...resources.sources, ...resources.targets]
              .filter((row) => row.id === input.id)
              .map((row) => row.context)
          const unique = new Map(contexts.map((context) => [variantId(input.id, context), context]))
          const publication = input.expectedInventoryRevision
            ? await publicationFor(host, undefined, input.expectedInventoryRevision)
            : undefined
          const entity = publication?.manifest.semantic
            ? await createSemanticLoader(publication.manifest.semantic, publication.readText, {
                digest,
              }).entity(input.id)
            : undefined
          const variants = []
          for (const [, requestedContext] of [...unique].sort(([a], [b]) => a.localeCompare(b))) {
            const plan = runtime.explain({ id: input.id, context: requestedContext })
            const published = entity?.variants.find(
              (item) => "context" in plan && item.variantId === variantId(input.id, plan.context),
            )
            const verification =
              input.verify && "source" in plan
                ? await withProjectCode(definition, async () => {
                    try {
                      const output = await materialize({ id: input.id, context: requestedContext })
                      return {
                        status: "materialized",
                        sha256: digest(output.text),
                        provenance: output.provenance,
                        steps: output.steps,
                      }
                    } catch (error) {
                      return {
                        status: "failed",
                        message: error instanceof Error ? error.message : String(error),
                        ...(error instanceof DocsError && {
                          code: error.code,
                          location: error.location,
                        }),
                      }
                    }
                  })
                : undefined
            variants.push({
              requestedContext,
              plan,
              ...(verification && { verification }),
              ...(publication && {
                publication: published
                  ? {
                      status: "materialized",
                      revision: published.revision,
                      provenance: published.provenance,
                    }
                  : { status: "absent" },
              }),
            })
          }
          return {
            ...pin,
            status: "available",
            variants,
            ...(publication && {
              inventoryRevision: input.expectedInventoryRevision,
              matchesWorkingSnapshot: publication.manifest.snapshot?.revision === snapshot.revision,
            }),
          }
        }
        const request: ResourceVariant = { id: input.id, context: input.context ?? {} }
        const explanation = runtime.explain(request)
        const plan = input.plan ?? (await runtime.plan(request, read))
        if (
          plan.provider !== input.provider ||
          plan.requested.id !== request.id ||
          (input.context && canonicalJson(plan.requested.context) !== canonicalJson(input.context))
        )
          throw new DocsError(
            "DOCS_DERIVATION_STALE",
            "The reviewed plan belongs to a different provider or target.",
          )
        if (action === "plan" || (!input.plan && !("source" in explanation)))
          return { ...pin, ...explanation, plan, provenance: plan.generation.inputs }
        if (action === "validate-output")
          return {
            ...pin,
            ...(await withProjectCode(definition, () =>
              runtime.validate(plan, input.output!, read),
            )),
          }
        const record = await withProjectCode(definition, () => runtime.execute(plan, read))
        return record.status === "materialized"
          ? { ...pin, ...record.output, status: record.status, plan }
          : { ...pin, ...record }
      },
    }),
  ),
]

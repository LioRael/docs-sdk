import type { HostOperation } from "./operations-contracts.js"
import { type SourceResource } from "@docs-sdk-dev/node/internal/registry"
import { type ScaffoldInput } from "@docs-sdk-dev/node/internal/registry"
import { type RegistryLocation } from "@docs-sdk-dev/node/internal/registry"
import { type RegistryInstall } from "./registry-install.js"
import { type RegistryInput } from "@docs-sdk-dev/node/internal/registry"
import { defineOperation, type JsonSchema } from "@docs-sdk-dev/core"

import { sha256, text, documentIdentity, paths } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

/** Every Docs SDK operation the Node host offers. The CLI, SDK callers and MCP share this list. */
function registryInput(apply = false): JsonSchema {
  const common: Record<string, JsonSchema> = { mode: { enum: ["copy", "package"] } }
  if (apply) common.review = sha256
  const source: JsonSchema = {
    type: "object",
    additionalProperties: false,
    required: ["kind", "package", "export", "version"],
    properties: { kind: { enum: ["package"] }, package: text, export: text, version: text },
  }
  const inputs: Record<string, JsonSchema>[] = [
    { package: text, name: text },
    { registry: text, name: text },
    { source },
  ]
  return {
    type: "object",
    oneOf: inputs.map((fields) => {
      const properties = { ...common, ...fields }
      return {
        type: "object",
        additionalProperties: false,
        required: Object.keys(properties),
        properties,
      }
    }),
  }
}

const registryOutput: JsonSchema = {
  type: "object",
  required: ["file", "review", "pin", "status", "definition", "sections"],
  properties: {
    file: text,
    review: sha256,
    status: { enum: ["current", "new", "upgrade"] },
    sections: { type: "array", items: text },
    pin: { type: "object" },
    previous: { type: "object" },
    definition: { type: "object" },
  },
}

const scaffoldInput: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["identity", "format"],
  properties: {
    identity: documentIdentity,
    format: { enum: ["markdown", "mdx", "json", "overlay"] },
  },
}

const scaffoldOutput: JsonSchema = {
  type: "object",
  required: [
    "key",
    "file",
    "source",
    "snapshot",
    "review",
    "removedSections",
    "flattenedArtifacts",
    "losses",
  ],
  properties: {
    key: text,
    file: text,
    source: text,
    snapshot: sha256,
    review: sha256,
    losses: {
      type: "array",
      items: {
        type: "object",
        required: ["artifact", "source", "target", "severity", "kind", "message"],
        properties: {
          artifact: text,
          source: text,
          target: text,
          severity: text,
          kind: text,
          message: text,
          line: { type: "integer" },
        },
      },
    },
    removedSections: { type: "array", items: text },
    flattenedArtifacts: { type: "array", items: text },
  },
}

export const registryOperations: readonly HostOperation[] = [
  defineOperation({
    id: "content.scaffold.preview",
    version: 1,
    reads: ["sources"],
    projectCode: "required",
    effect: "read",
    changes: [],
    summary:
      "Compile and preview an authored Markdown page, native JSON document or pinned overlay for a generated edition.",
    idempotent: true,
    input: scaffoldInput,
    output: scaffoldOutput,
    run: async (input: ScaffoldInput, { root }: Host) =>
      (await import("@docs-sdk-dev/node/internal/registry")).previewScaffold(root, input),
  }),
  defineOperation({
    id: "content.scaffold.apply",
    version: 1,
    reads: ["sources"],
    projectCode: "required",
    effect: "write",
    changes: ["sources", "host-state"],
    summary: "Create a reviewed source file without overwriting an existing page.",
    idempotent: false,
    input: {
      ...scaffoldInput,
      required: [...scaffoldInput.required!, "review"],
      properties: { ...scaffoldInput.properties, review: sha256 },
    },
    output: scaffoldOutput,
    run: async (input: ScaffoldInput & { review: string }, { root }: Host) =>
      (await import("@docs-sdk-dev/node/internal/registry")).applyScaffold(root, input),
  }),
  ...(["preview", "apply"] as const).map((action) =>
    defineOperation({
      id: "registry.source." + action,
      version: 1,
      projectCode: "none",
      reads: ["sources"],
      effect: action === "preview" ? "read" : "write",
      changes: action === "preview" ? [] : ["sources", "host-state"],
      idempotent: true,
      summary:
        action === "preview"
          ? "Review source, dependencies and version of a local Site resource."
          : "Install the reviewed source without overwriting local edits.",
      input: {
        type: "object",
        additionalProperties: false,
        required: ["name", ...(action === "apply" ? ["review"] : [])],
        properties: {
          package: text,
          registry: text,
          name: text,
          ...(action === "apply" && { review: sha256 }),
        },
      },
      output: {
        type: "object",
        required: ["status", "file", "pin", "source", "dependencies", "review"],
        properties: {
          status: text,
          file: text,
          pin: { type: "object" },
          source: { type: "string" },
          dependencies: paths,
          review: sha256,
        },
      },
      async run(input: SourceResource & { review: string }, { root }: Host) {
        const { previewSourceResource, applySourceResource } =
          await import("@docs-sdk-dev/node/internal/registry")
        return action === "preview"
          ? previewSourceResource(root, input)
          : applySourceResource(root, input)
      },
    }),
  ),
  defineOperation({
    id: "registry.list",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "List templates, source resources and extension modules from an installed package or a checked-out registry.",
    input: {
      type: "object",
      additionalProperties: false,
      properties: { package: text, registry: text },
      oneOf: [{ required: ["package"] }, { required: ["registry"] }],
    },
    output: {
      type: "object",
      required: ["package", "version", "entries"],
      properties: { package: text, version: text, entries: { type: "array" } },
    },
    run: async (input: RegistryLocation, { root }: Host) =>
      (await import("@docs-sdk-dev/node/internal/registry")).listCatalog(root, input),
  }),
  ...(["preview", "apply"] as const).map((action) =>
    defineOperation({
      id: "registry." + action,
      version: 1,
      projectCode: "none",
      reads: ["sources"],
      effect: action === "preview" ? "read" : "write",
      changes: action === "preview" ? [] : ["sources", "host-state"],
      idempotent: true,
      summary:
        action === "preview"
          ? "Review a registry item before installation."
          : "Install the reviewed registry item under the project lock.",
      input: {
        type: "object",
        additionalProperties: false,
        required: ["name", ...(action === "apply" ? ["review"] : [])],
        properties: {
          package: text,
          registry: text,
          name: text,
          mode: { enum: ["copy", "package"] },
          ...(action === "apply" && { review: sha256 }),
        },
        oneOf: [{ required: ["package"] }, { required: ["registry"] }],
      },
      output: {
        type: "object",
        required: ["file", "review", "pin", "status"],
        properties: { file: text, review: sha256, pin: { type: "object" }, status: text },
      },
      run: async (input: RegistryInstall & { review?: string }, { root }: Host) =>
        (await import("./registry-install.js")).installRegistryItem(root, input, input.review),
    }),
  ),
  ...(["preview", "apply"] as const).map((action) =>
    defineOperation({
      id: "registry.migrate." + action,
      version: 1,
      projectCode: "none",
      reads: ["sources"],
      effect: action === "preview" ? "read" : "write",
      changes: action === "preview" ? [] : ["sources", "host-state"],
      idempotent: true,
      summary:
        action === "preview"
          ? "Review the conversion of a pinned Registry resource into an ordinary local file."
          : "Migrate the reviewed Registry pin without changing the resource path.",
      input: {
        type: "object",
        additionalProperties: false,
        required: ["file", ...(action === "apply" ? ["review"] : [])],
        properties: { file: text, ...(action === "apply" && { review: sha256 }) },
      },
      output: {
        type: "object",
        required: ["file", "before", "after", "review", "status"],
        properties: {
          file: text,
          before: { type: "string" },
          after: { type: "string" },
          review: sha256,
          status: { enum: ["preview", "applied", "already-current"] },
        },
      },
      run: async (input: { file: string; review?: string }, { root }: Host) =>
        (await import("@docs-sdk-dev/node/internal/registry")).migrateRegistryPin(
          root,
          input.file,
          input.review,
        ),
    }),
  ),
  defineOperation({
    id: "template.registry.list",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    summary: "List data templates declared by an installed npm package.",
    idempotent: true,
    input: {
      type: "object",
      required: ["package"],
      additionalProperties: false,
      properties: { package: text },
    },
    output: {
      type: "object",
      required: ["package", "version", "templates"],
      properties: { package: text, version: text, templates: { type: "array", items: text } },
    },
    run: async (input: { package: string }, { root }: Host) =>
      (await import("@docs-sdk-dev/node/internal/registry")).listRegistry(root, input.package),
  }),
  defineOperation({
    id: "template.registry.preview",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    summary:
      "Preview a template from an installed npm package and read its definition, version and revision.",
    idempotent: true,
    input: registryInput(),
    output: registryOutput,
    run: async (input: RegistryInput, { root }: Host) =>
      (await import("@docs-sdk-dev/node/internal/registry")).previewRegistry(root, input),
  }),
  defineOperation({
    id: "template.registry.apply",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "write",
    changes: ["sources", "host-state"],
    summary: "Install or upgrade a reviewed template in package or editable copy mode.",
    idempotent: true,
    input: registryInput(true),
    output: registryOutput,
    run: async (input: RegistryInput & { review: string }, { root }: Host) =>
      (await import("@docs-sdk-dev/node/internal/registry")).applyRegistry(root, input),
  }),
]

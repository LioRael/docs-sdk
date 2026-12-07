import type { HostOperation } from "./operations-contracts.js"
import { defineOperation } from "@docs-sdk-dev/core"

import { snapshotPinInput, sha256, text, offset } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

export const sourcesOperations: readonly HostOperation[] = [
  defineOperation({
    id: "sources.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Inspect adapter inputs, source revisions, discovery probes and shared placements for one captured project.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: snapshotPinInput,
    output: {
      type: "object",
      required: ["snapshotRevision", "sources"],
      properties: { snapshotRevision: sha256, sources: { type: "array" } },
    },
    async run({ expectedSnapshot }: { expectedSnapshot?: string }, { root, signal }: Host) {
      const { captureExpected, loadProject, project } =
        await import("@docs-sdk-dev/node/internal/project")
      const snapshot = await captureExpected(root, expectedSnapshot)
      const definition = await loadProject(root, snapshot, undefined, false, {
        inspectSources: true,
        signal,
      })
      await project(snapshot, definition).compile()
      return { snapshotRevision: snapshot.revision, sources: definition.sourceReceipts?.() ?? [] }
    },
  }),
  ...(["sync", "restore"] as const).map((action) =>
    defineOperation({
      id: "sources." + action,
      version: 1,
      reads: ["sources", "host-state", "upstream"],
      projectCode: "required",
      summary:
        action === "sync"
          ? "Resolve a registered Git or HTTP JSON source and save its revision lock."
          : "Restore a registered source cache from its tracked lock.",
      effect: "write",
      changes: action === "sync" ? ["sources", "host-state"] : ["host-state"],
      idempotent: action === "restore",
      input: {
        type: "object",
        required: ["name"],
        additionalProperties: false,
        properties: { name: text },
      },
      output: {
        type: "object",
        required: ["source", "lock", "files", "ownership"],
        properties: {
          source: text,
          lock: text,
          commit: text,
          revision: text,
          files: offset,
          ownership: { enum: ["upstream"] },
        },
      },
      run: async ({ name }: { name: string }, { root, signal }: Host) =>
        (await import("@docs-sdk-dev/node/internal/authoring")).updateGitSource(
          root,
          name,
          action,
          signal,
        ),
    }),
  ),
]

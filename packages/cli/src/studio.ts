import { basename } from "node:path"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { execute } from "./operations.js"
import { invalid, readConfig } from "./autopilot-config.js"
import { serveDev } from "./dev.js"

const operations = new Map([
  ["run", "autopilot.run"],
  ["history", "autopilot.history"],
  ["show", "autopilot.show"],
  ["references", "autopilot.references"],
  ["acknowledge", "autopilot.acknowledge"],
  ["apply", "autopilot.apply"],
  ["revert", "autopilot.revert"],
  ["init", "autopilot.init"],
  ["new-preview", "content.new.preview"],
  ["new-apply", "content.new.apply"],
  ["move-preview", "content.refactor.preview"],
  ["move-apply", "content.refactor.apply"],
  ["build", "docs.build"],
])

interface Options {
  agent?: boolean
  allowExecute?: boolean
  port?: number
  ssr?: boolean
  log?: (line: string) => void
}

// The browser can request only these operations. It cannot choose an endpoint,
// supply a program, or grant execution permissions to the running host.
export async function studioHost(root: string, options: Options) {
  const initial = await readConfig(root)
  let writing = false
  return async (action: string, input: unknown, signal: AbortSignal) => {
    if (!record(input)) invalid("Expected Studio input.")
    const { config, revision } = await readConfig(root)
    const authorized = initial.revision === revision
    const agent = authorized && options.agent === true && !!config.agent
    const checks = authorized && options.allowExecute === true
    if (action === "settings")
      return {
        project: basename(root),
        configured: revision !== null,
        mode: config.mode,
        include: config.include,
        ignore: config.ignore ?? [],
        repositories: config.repositories ?? [],
        provider: config.agent?.model ?? (config.agent?.command && "Local command"),
        checks: config.checks?.length ?? 0,
        permissions: { agent, checks },
      }
    const operation = operations.get(action)
    if (!operation) invalid("Unknown Studio operation.")
    if (action === "run") {
      if (
        Object.keys(input).some(
          (key) =>
            !["since", "request", "agent", "code", "allowExecute", "examples", "insights"].includes(
              key,
            ),
        )
      )
        invalid("Use the CLI for advanced Autopilot inputs.")
      if (input.agent && !agent)
        invalid("Review the agent settings and restart Studio with --agent.")
      if ((input.allowExecute || input.examples) && !checks)
        invalid("Review check commands and restart Studio with --allow-execute.")
      if (
        Array.isArray(input.code) &&
        input.code.some((item) => item !== "." && !config.repositories?.includes(item))
      )
        invalid("Select an enrolled repository.")
    }
    if (action.startsWith("move-") && input.kind !== "document") invalid("Studio moves pages only.")
    const write = !["history", "show", "references"].includes(action)
    if (write && writing) invalid("Wait for the current Studio operation to finish.")
    if (write) writing = true
    try {
      const response = await execute(root, { operation, input }, undefined, true, undefined, signal)
      if (response.status !== "ok")
        throw new Error(
          response.diagnostics.map((item) => item.message).join("\n") ||
            "Studio could not complete this operation.",
        )
      return response.result
    } finally {
      if (write) writing = false
    }
  }
}

export async function serveStudio(root: string, options: Options = {}) {
  const studio = await studioHost(root, options)
  const { port, ssr, log } = options
  return serveDev(root, { port, ssr, log, studio })
}

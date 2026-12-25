#!/usr/bin/env node
import { text as readText } from "node:stream/consumers"
import { resolve } from "node:path"
import type { OperationEffect, OperationRequest } from "@docs-sdk-dev/core"
import {
  commands,
  decodeInvocation,
  decodeOperationSwitches,
  decodeTypegen,
  help,
  parseCommand,
  usage,
  utilityCommands,
  workflowArgs,
} from "./commands.js"
import { formatDiagnostics, formatResult, styleFor } from "./human.js"

async function runCancellable<T>(operation: string, run: (signal?: AbortSignal) => Promise<T>) {
  if (
    ![
      "docs.build",
      "autopilot.run",
      "sources.inspect",
      "sources.sync",
      "sources.restore",
      "examples.verify",
      "guides.verify",
    ].includes(operation)
  )
    return run()
  const controller = new AbortController()
  const interrupt = () => controller.abort()
  process.once("SIGINT", interrupt)
  process.once("SIGTERM", interrupt)
  try {
    return await run(controller.signal)
  } finally {
    process.off("SIGINT", interrupt)
    process.off("SIGTERM", interrupt)
  }
}

// A save can queue a second rebuild just as an author closes Studio. Let
// the dev server release its own publication lock before the CLI exits.
async function serveUntilStopped(starting: Promise<{ close(): Promise<void> }>) {
  let stop!: (code: number) => void
  const stopped = new Promise<number>((resolve) => {
    stop = resolve
  })
  const interrupt = () => stop(130)
  const terminate = () => stop(143)
  process.once("SIGINT", interrupt)
  process.once("SIGTERM", terminate)
  try {
    const server = await starting
    process.exitCode = await stopped
    await server.close()
  } finally {
    process.off("SIGINT", interrupt)
    process.off("SIGTERM", terminate)
  }
}

const terminal = !!process.stdout.isTTY
const style = styleFor(terminal, process.env)
let root = process.cwd()
let format: "text" | "json" = terminal ? "text" : "json"
const printDiagnostics = (diagnostics: readonly Record<string, unknown>[]) =>
  format === "text"
    ? process.stderr.write(
        formatDiagnostics(diagnostics, root, styleFor(!!process.stderr.isTTY, process.env)),
      )
    : console.error(JSON.stringify({ diagnostics }))
const json = (value: string | undefined, fallback: unknown) =>
  value === undefined ? fallback : (JSON.parse(value) as unknown)

const failed = (result: unknown) =>
  !!result &&
  typeof result === "object" &&
  "status" in result &&
  ["invalid", "incomplete", "fail"].includes(String(result.status))

function allowedEffects(value: unknown, defaults: OperationEffect[]): OperationEffect[] {
  if (value === undefined) return defaults
  if (typeof value !== "string" || !/^(?:read(?:,write)?|write(?:,read)?)$/.test(value))
    throw new Error("--allow accepts read, write, or both.")
  return value.split(",") as OperationEffect[]
}

try {
  const invocation = decodeInvocation(process.argv.slice(2), terminal)
  const { command, args, explicit } = invocation
  root = resolve(invocation.root ?? process.cwd())
  format = invocation.format
  function utilityArgs(
    options: Readonly<Record<string, string>>,
    switches: readonly string[] = [],
  ) {
    return workflowArgs(
      args,
      options,
      Object.fromEntries(switches.map((option) => [option, option])),
    )
  }
  const typegen = command === "typegen" && !invocation.help ? decodeTypegen(args) : undefined
  if (command === undefined || command === "help") process.stdout.write(help)
  else if (invocation.help) {
    const variants = [...commands, ...utilityCommands].filter((item) => item.name === command)
    if (!variants.length) throw new Error("Unknown docs command " + command + ".")
    console.log(
      "Usage:\n" +
        variants
          .map((item) =>
            [
              "  docs " + command,
              item.arguments,
              "operation" in item && item.operation === "docs.context" && "[--gap-report]",
            ]
              .filter(Boolean)
              .join(" "),
          )
          .join("\n") +
        (command === "typegen"
          ? "\n  docs typegen [publication-dir [--pin <inventory-sha256>]]"
          : ""),
    )
  } else if (command === "guide") {
    const { positional, input } = utilityArgs({ topic: "topic", operation: "operation" }, [
      "advanced",
    ])
    if (positional.length || Object.keys(input).length > 1)
      throw new Error("Expected docs guide [--topic <topic> | --operation <id> | --advanced].")
    const guide =
      typeof input.topic === "string"
        ? (await import("./guide-topics.js")).topicGuide(input.topic)
        : typeof input.operation === "string"
          ? (await import("./guide.js")).operationGuide(input.operation)
          : input.advanced
            ? (await import("./guide.js")).agentGuide(true)
            : (await import("./guide-summary.js")).shortAgentGuide()
    process.stdout.write(guide)
  } else if (command === "init") {
    const { createProject, starterArgs } = await import("create-docs-sdk")
    const { target, ...options } = starterArgs(args)
    const directory = resolve(root, target ?? ".")
    const files = await createProject(directory, options)
    if (format === "text")
      console.log(`Created ${directory}. Install its dependencies, then run npm run dev.`)
    else console.log(JSON.stringify({ directory, files }, null, 2))
  } else if (command === "verify-examples") {
    const { verifyExamples } = await import("./verify-examples.js")
    const result = await runCancellable("examples.verify", (signal) =>
      verifyExamples(root, args, signal),
    )
    console.log(JSON.stringify(result, null, 2))
    if (result.status === "fail") process.exitCode = 1
  } else if (typegen?.project === false) {
    const { referenceTypes } = await import("./reference-types.js")
    process.stdout.write(
      await referenceTypes(resolve(root, typegen.directory ?? "dist/site"), typegen.pin),
    )
  } else if (command === "preview") {
    const { positional, input } = utilityArgs({ port: "port" })
    const port = input.port === undefined ? undefined : Number(input.port)
    if (
      positional.length ||
      (port !== undefined && (!/^\d+$/.test(String(input.port)) || port > 65535))
    )
      throw new Error("Expected docs preview [--port <port>].")
    const { servePreview } = await import("./dev.js")
    const preview = await servePreview(root, { port })
    process.stderr.write("Serving the existing publication at " + preview.url + "\n")
  } else if (command === "start") {
    const { positional, input } = utilityArgs({ port: "port", host: "host" })
    const port = String(input.port ?? process.env.PORT ?? "3000")
    if (positional.length)
      throw new Error("Expected docs start [--host <address>] [--port <0–65535>].")
    if (!/^\d+$/.test(port) || Number(port) > 65535)
      throw new Error("Expected a TCP port from 0 to 65535.")
    const { serveSite } = await import("./site-server.js")
    const site = await serveSite(root, {
      port: Number(port),
      host: typeof input.host === "string" ? input.host : undefined,
    })
    process.stderr.write("Serving Docs SDK with SSR at " + site.url + "\n")
  } else if (command === "studio") {
    if (args.includes("--no-project-code"))
      throw new Error("docs studio requires permission to execute project code.")
    const { positional, input } = utilityArgs({ port: "port" }, ["ssr", "allow-execute", "agent"])
    const port = input.port === undefined ? undefined : Number(input.port)
    if (
      positional.length ||
      (port !== undefined && (!/^\d+$/.test(String(input.port)) || port > 65535))
    )
      throw new Error(
        "Expected docs studio [--port <0–65535>] [--ssr] [--agent] [--allow-execute].",
      )
    const { serveStudio } = await import("./studio.js")
    await serveUntilStopped(
      serveStudio(root, {
        port,
        ssr: input.ssr === true,
        agent: input.agent === true,
        allowExecute: input["allow-execute"] === true,
      }),
    )
  } else if (command === "dev") {
    if (args.includes("--no-project-code"))
      throw new Error("docs dev requires permission to execute project code.")
    const { positional, input } = utilityArgs({ port: "port" }, ["workbench", "ssr"])
    const port = input.port === undefined ? undefined : Number(input.port)
    if (
      positional.length ||
      (port !== undefined && (!/^\d+$/.test(String(input.port)) || port > 65535))
    )
      throw new Error("Expected docs dev [--port <0–65535>] [--workbench] [--ssr].")
    const { serveDev } = await import("./dev.js")
    await serveUntilStopped(
      serveDev(root, { port, workbench: input.workbench === true, ssr: input.ssr === true }),
    )
  } else if (command === "lsp") {
    if (args.length) throw new Error("Expected docs lsp.")
    // Without --root, the editor's workspace folder names the project.
    const { serveLsp } = await import("./lsp.js")
    await serveLsp({ root: invocation.root === undefined ? undefined : root, cwd: root })
  } else if (command === "mcp") {
    const { positional, input } = utilityArgs(
      { allow: "allow", remote: "remote", pin: "pin", topic: "topic" },
      ["extensions", "advanced", "no-project-code"],
    )
    if (positional.length) throw new Error("Unexpected MCP argument.")
    const allow = allowedEffects(input.allow, ["read"])
    const topic = typeof input.topic === "string" ? input.topic : undefined
    if (topic && (input.remote || input.advanced || input.extensions))
      throw new Error(
        "docs mcp --topic cannot be combined with --remote, --advanced or --extensions.",
      )
    if (typeof input.remote === "string") {
      // A published site is always read-only and runs no project code.
      if (allow.includes("write") || input.extensions || input.advanced || input["no-project-code"])
        throw new Error("docs mcp --remote accepts a read-only publication and an optional pin.")
      const pin = typeof input.pin === "string" ? input.pin : undefined
      if (pin !== undefined && !/^[a-f0-9]{64}$/.test(pin))
        throw new Error("--pin takes an artifacts.json SHA-256.")
      const { serveRemoteMcp } = await import("./mcp.js")
      await serveRemoteMcp({ url: input.remote, pin })
    } else if (input.pin !== undefined) {
      throw new Error("--pin applies to docs mcp --remote <site-url>.")
    } else {
      const { serveMcp, serveTopicMcp } = await import("./mcp.js")
      const options = {
        root,
        extensions: input.extensions === true,
        advanced: input.advanced === true,
        allowProjectCode: input["no-project-code"] !== true,
        allow,
      }
      if (topic) await serveTopicMcp(options, topic)
      else await serveMcp(options)
    }
  } else if (command === "operations") {
    const { positional, input } = utilityArgs({}, ["extensions", "no-project-code"])
    if (positional.length) throw new Error("Unexpected operations argument.")
    const { describeOperations } = await import("@docs-sdk-dev/core")
    const { projectOperations } = await import("./operations.js")
    console.log(
      JSON.stringify(
        describeOperations(
          await projectOperations(
            root,
            input.extensions === true,
            input["no-project-code"] !== true,
          ),
        ),
        null,
        2,
      ),
    )
  } else if (command === "op") {
    const { positional, input: flags } = utilityArgs({ allow: "allow" }, [
      "extensions",
      "no-project-code",
    ])
    if (!positional.length || positional.length > 2)
      throw new Error("Expected docs op <id> [input-json|-].")
    const allow = allowedEffects(flags.allow, ["read", "write"])
    const input =
      positional[1] === "-"
        ? (JSON.parse(await readText(process.stdin)) as unknown)
        : json(positional[1], {})
    const { execute, projectOperations } = await import("./operations.js")
    const registry = await projectOperations(
      root,
      flags.extensions === true,
      flags["no-project-code"] !== true,
    )
    const response = await runCancellable(positional[0] ?? "", (signal) =>
      execute(
        root,
        { operation: positional[0] ?? "", input },
        allow,
        flags["no-project-code"] !== true,
        registry,
        signal,
      ),
    )
    if (response.status !== "ok" || failed(response.result)) process.exitCode = 1
    console.log(JSON.stringify(response, null, 2))
  } else {
    const {
      args: operationArgs,
      allowProjectCode,
      gapReport,
    } = decodeOperationSwitches(command, args)
    const parsed = parseCommand(command, operationArgs)
    if (!parsed) throw new Error(usage)
    let request: OperationRequest = parsed
    const { execute } = await import("./operations.js")
    let response = await runCancellable(request.operation, (signal) =>
      execute(root, request, undefined, allowProjectCode, undefined, signal),
    )
    if (
      command === "add" &&
      !operationArgs
        .slice(0, operationArgs.includes("--") ? operationArgs.indexOf("--") : undefined)
        .some((arg) => /^--(?:package|registry)(?:=|$)/.test(arg)) &&
      request.operation.startsWith("registry.") &&
      request.operation !== "registry.list" &&
      (request.input as { package?: string }).package === "@docs-sdk-dev/core" &&
      response.status !== "ok" &&
      response.diagnostics.some(
        ({ code, message }) =>
          code === "DOCS_REGISTRY_RESOURCE" && message === "Unknown registry entry.",
      )
    ) {
      request = {
        ...request,
        input: { ...(request.input as object), package: "@docs-sdk-dev/site" },
      }
      response = await execute(root, request, undefined, allowProjectCode)
    }
    const interactive = format === "text" && process.stdin.isTTY && process.stdout.isTTY
    if (
      command === "add" &&
      request.operation === "registry.list" &&
      interactive &&
      response.status === "ok"
    ) {
      type Catalog = { package: string; entries: { name: string; kind: string }[] }
      const primary = response.result as Catalog
      const choices = primary.entries.map((item) => ({
        ...item,
        location: request.input as object,
      }))
      if (!args.length) {
        const site = await execute(root, {
          operation: "registry.list",
          input: { package: "@docs-sdk-dev/site" },
        })
        if (site.status === "ok")
          for (const item of (site.result as Catalog).entries)
            choices.push({ ...item, location: { package: "@docs-sdk-dev/site" } })
      }
      if (choices.length) {
        const handle = (await import("node:readline/promises")).createInterface({
          input: process.stdin,
          output: process.stderr,
        })
        let choice
        try {
          for (const [index, { name, kind }] of choices.entries())
            console.log(index + 1 + ". " + name + " (" + kind + ")")
          const answer = (await handle.question("Choose a resource (Enter cancels): ")).trim()
          if (!answer) process.exit(0)
          choice = choices[Number(answer) - 1]
          if (!/^\d+$/.test(answer) || !choice) throw new Error("Choose a listed resource number.")
        } finally {
          handle.close()
        }
        request = {
          operation: "registry.preview",
          input: { ...choice.location, name: choice.name },
        }
        response = await execute(root, request, undefined, allowProjectCode)
      }
    }
    const reviewable =
      response.status === "ok" &&
      request.operation.endsWith(".preview") &&
      ["new", "move", "rename", "fix", "add", "upgrade"].includes(command ?? "") &&
      response.result &&
      typeof response.result === "object"
        ? (response.result as {
            review?: string
            findings?: unknown[]
            repairs?: Array<{ review: string }>
          })
        : undefined
    const review =
      reviewable?.review ??
      (reviewable?.repairs?.length === 1 ? reviewable.repairs[0]!.review : undefined)
    if (review && !reviewable?.findings?.length && interactive) {
      const handle = (await import("node:readline/promises")).createInterface({
        input: process.stdin,
        output: process.stderr,
      })
      try {
        const preview = response.status === "ok" ? response.result : undefined
        process.stdout.write(
          formatResult(command, preview, root, style) ?? JSON.stringify(preview, null, 2) + "\n",
        )
        if (/^y(?:es)?$/i.test(await handle.question("Apply this reviewed change? [y/N] "))) {
          response = await execute(
            root,
            {
              operation: request.operation.replace(/\.preview$/, ".apply"),
              input: { ...(request.input as object), review },
            },
            undefined,
            allowProjectCode,
          )
        } else process.exit(0)
      } finally {
        handle.close()
      }
    }
    const auditWarning =
      response.audit.persistence === "failed"
        ? [
            {
              code: "DOCS_OPERATION_AUDIT_FAILED",
              severity: "warning",
              message:
                "Could not write the audit record. Inspect the operation result before retrying.",
            },
          ]
        : []
    if (response.status !== "ok") {
      printDiagnostics([...response.diagnostics, ...auditWarning])
      process.exitCode = 1
    } else {
      if (auditWarning.length) printDiagnostics(auditWarning)
      if (failed(response.result)) process.exitCode = 1
      if (request.operation === "docs.project-types") {
        if (explicit === "json") console.log(JSON.stringify(response.result, null, 2))
        else process.stdout.write((response.result as { declarations: string }).declarations)
      } else if (gapReport) {
        const { documentationGapReport } = await import("./documentation-gaps.js")
        console.log(JSON.stringify(documentationGapReport(request.input, response.result), null, 2))
      } else if (command === "upgrade-guide" && explicit === "markdown") {
        process.stdout.write((response.result as { markdown: string }).markdown)
      } else if (command === "read" && explicit === "markdown") {
        const read = response.result as { markdown: string } | null
        if (read === null) {
          process.stderr.write("The requested document, section or heading is unavailable.\n")
          process.exitCode = 1
        } else process.stdout.write(read.markdown)
      } else if (
        command === "autopilot" &&
        (explicit === "markdown" || format === "text") &&
        ["autopilot.run", "autopilot.show"].includes(request.operation)
      ) {
        const { formatRun } = await import("./autopilot-format.js")
        process.stdout.write(
          formatRun(response.result as Parameters<typeof formatRun>[0], explicit === "markdown"),
        )
      } else if (command === "review" && explicit === "markdown") {
        const { documentationReviewMarkdown } = await import("./maintenance.js")
        process.stdout.write(
          documentationReviewMarkdown(
            response.result as Parameters<typeof documentationReviewMarkdown>[0],
          ),
        )
      } else if (command === "impact" && explicit === "markdown") {
        const { impactMarkdown } = await import("./impact.js")
        process.stdout.write(
          impactMarkdown(response.result as Parameters<typeof impactMarkdown>[0]),
        )
      } else {
        const text =
          format === "text" ? formatResult(command, response.result, root, style) : undefined
        if (text !== undefined) process.stdout.write(text)
        else console.log(JSON.stringify(response.result, null, 2))
      }
    }
  }
} catch (error) {
  const diagnostic =
    error instanceof Error && "diagnostic" in error && typeof error.diagnostic === "function"
      ? (error.diagnostic() as Record<string, unknown>)
      : undefined
  printDiagnostics([
    diagnostic ?? { code: "DOCS_COMMAND_FAILED", severity: "error", message: String(error) },
  ])
  process.exitCode = 1
}

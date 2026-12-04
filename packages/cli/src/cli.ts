#!/usr/bin/env node
import { text as readText } from "node:stream/consumers"
import { resolve } from "node:path"
import type { OperationEffect, OperationRequest } from "@docs-sdk-dev/core"
import { commands, help, parseCommand, usage, utilityCommands } from "./commands.js"
import {
  formatDiagnostics,
  formatResult,
  outputFormat,
  styleFor,
  withoutOutputFlags,
} from "./human.js"

async function runCancellable<T>(operation: string, run: (signal?: AbortSignal) => Promise<T>) {
  if (
    ![
      "docs.build",
      "sources.inspect",
      "sources.sync",
      "sources.restore",
      "examples.verify",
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

// `--root <dir>` names the project when the caller cannot set the working directory, as many MCP clients cannot.
const argv = process.argv.slice(2)
const rootFlag = argv.indexOf("--root")
const root = resolve(rootFlag === -1 ? process.cwd() : (argv[rootFlag + 1] ?? "."))
const [command, ...rawArgs] =
  rootFlag === -1 ? argv : argv.filter((_, index) => index !== rootFlag && index !== rootFlag + 1)
// A terminal gets text, a pipe gets JSON; --json or --format json|text overrides. The flags never reach the commands.
const format = outputFormat(rawArgs, !!process.stdout.isTTY)
const args = withoutOutputFlags(rawArgs)
const style = styleFor(!!process.stdout.isTTY, process.env)
const printDiagnostics = (diagnostics: readonly Record<string, unknown>[]) =>
  format === "text"
    ? process.stderr.write(
        formatDiagnostics(diagnostics, root, styleFor(!!process.stderr.isTTY, process.env)),
      )
    : console.error(JSON.stringify({ diagnostics }))
const json = (value: string | undefined, fallback: unknown) =>
  value === undefined ? fallback : JSON.parse(value)

const failed = (result: unknown) =>
  !!result &&
  typeof result === "object" &&
  "status" in result &&
  ["invalid", "incomplete", "fail"].includes(String(result.status))

try {
  if (command === "context" && args.includes("--help"))
    console.log(
      "Usage: docs context " +
        commands.find((item) => item.name === "context")!.arguments +
        " [--gap-report]",
    )
  else if (command === undefined || command === "--help" || command === "-h" || command === "help")
    process.stdout.write(help)
  else if (args.includes("--help") || args.includes("-h")) {
    const variants = [...commands, ...utilityCommands].filter((item) => item.name === command)
    if (!variants.length) throw new Error("Unknown docs command " + command + ".")
    console.log(
      "Usage:\n" +
        variants
          .map((item) => ["  docs " + command, item.arguments].filter(Boolean).join(" "))
          .join("\n") +
        (command === "typegen"
          ? "\n  docs typegen [publication-dir [--pin <inventory-sha256>]]"
          : ""),
    )
  } else if (command === "guide") {
    const guide = args.includes("--advanced")
      ? (await import("./guide.js")).agentGuide(true)
      : (await import("./guide-summary.js")).shortAgentGuide()
    process.stdout.write(guide)
  } else if (command === "init") {
    const { createProject, starterArgs } = await import("create-docs-sdk")
    const { target, framework } = starterArgs(args)
    const directory = resolve(root, target ?? ".")
    const files = await createProject(directory, { framework })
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
  } else if (command === "typegen" && !args.includes("--project")) {
    const [directory, flag, pin] = args
    if (
      args.length > 3 ||
      directory?.startsWith("--") ||
      (args.length > 1 && (flag !== "--pin" || !pin))
    )
      throw new Error("Expected docs typegen [publication-dir [--pin <inventory-sha256>]].")
    const { referenceTypes } = await import("./reference-types.js")
    process.stdout.write(await referenceTypes(resolve(root, directory ?? "dist/site"), pin))
  } else if (command === "preview" && (!args.length || args[0] === "--port")) {
    const port = args.length ? Number(args[1]) : undefined
    if (args.length && (args.length !== 2 || !Number.isInteger(port) || port! < 0 || port! > 65535))
      throw new Error("Expected docs preview [--port <port>].")
    const { servePreview } = await import("./dev.js")
    const preview = await servePreview(root, { port })
    process.stderr.write("Serving the existing publication at " + preview.url + "\n")
  } else if (command === "start") {
    const { parseArgs } = await import("node:util")
    const { values } = parseArgs({
      args,
      options: { port: { type: "string" }, host: { type: "string" } },
    })
    const port = values.port ?? process.env.PORT ?? "3000"
    if (!/^\d+$/.test(port) || Number(port) > 65535)
      throw new Error("Expected a TCP port from 0 to 65535.")
    if (rootFlag !== -1 && (!argv[rootFlag + 1] || argv[rootFlag + 1]!.startsWith("--")))
      throw new Error("--root takes a project directory.")
    const { serveSite } = await import("./site-server.js")
    const site = await serveSite(root, { port: Number(port), host: values.host })
    process.stderr.write("Serving Docs SDK with SSR at " + site.url + "\n")
  } else if (command === "dev") {
    if (args.includes("--no-project-code"))
      throw new Error("docs dev requires permission to execute project code.")
    const portFlag = args.indexOf("--port")
    const port = portFlag === -1 ? undefined : Number(args[portFlag + 1])
    if (port !== undefined && !(Number.isInteger(port) && port >= 0 && port < 65536))
      throw new Error("--port takes a port number, such as 4173.")
    const { serveDev } = await import("./dev.js")
    await serveDev(root, { port, workbench: args.includes("--workbench") })
  } else if (command === "lsp") {
    // Without --root, the editor's workspace folder names the project.
    const { serveLsp } = await import("./lsp.js")
    await serveLsp({ root: rootFlag === -1 ? undefined : root, cwd: root })
  } else if (command === "mcp") {
    // Read-only unless the caller opts in: an agent should not get write tools by default.
    const allowFlag = args.indexOf("--allow")
    const remoteFlag = args.indexOf("--remote")
    const pinFlag = args.indexOf("--pin")
    if (remoteFlag !== -1) {
      // A published site is always read-only and runs no project code.
      const url = args[remoteFlag + 1]
      if (!url || url.startsWith("--"))
        throw new Error(
          "--remote takes the URL the site is served from, such as https://example.com/docs/.",
        )
      if (allowFlag !== -1 && (args[allowFlag + 1] ?? "").split(",").includes("write"))
        throw new Error("docs mcp --remote is read-only; it cannot allow write.")
      const pin = pinFlag === -1 ? undefined : args[pinFlag + 1]
      if (pinFlag !== -1 && !pin) throw new Error("--pin takes an artifacts.json SHA-256.")
      const { serveRemoteMcp } = await import("./mcp.js")
      await serveRemoteMcp({ url, ...(pin !== undefined && { pin }) })
    } else if (pinFlag !== -1) throw new Error("--pin applies to docs mcp --remote <site-url>.")
    else {
      const { serveMcp } = await import("./mcp.js")
      await serveMcp({
        root,
        extensions: args.includes("--extensions"),
        advanced: args.includes("--advanced"),
        allowProjectCode: !args.includes("--no-project-code"),
        allow: (allowFlag === -1 ? "read" : (args[allowFlag + 1] ?? "")).split(
          ",",
        ) as OperationEffect[],
      })
    }
  } else if (command === "operations") {
    const { describeOperations } = await import("@docs-sdk-dev/core")
    const { projectOperations } = await import("./operations.js")
    console.log(
      JSON.stringify(
        describeOperations(
          await projectOperations(
            root,
            args.includes("--extensions"),
            !args.includes("--no-project-code"),
          ),
        ),
        null,
        2,
      ),
    )
  } else if (command === "op") {
    const allowFlag = args.indexOf("--allow")
    const allow = (allowFlag === -1 ? "read,write" : (args[allowFlag + 1] ?? "")).split(
      ",",
    ) as OperationEffect[]
    const positional = args.filter(
      (arg, index) =>
        arg !== "--no-project-code" &&
        arg !== "--extensions" &&
        (allowFlag === -1 || (index !== allowFlag && index !== allowFlag + 1)),
    )
    const input =
      positional[1] === "-" ? JSON.parse(await readText(process.stdin)) : json(positional[1], {})
    const { execute, projectOperations } = await import("./operations.js")
    const registry = await projectOperations(
      root,
      args.includes("--extensions"),
      !args.includes("--no-project-code"),
    )
    const response = await runCancellable(positional[0] ?? "", (signal) =>
      execute(
        root,
        { operation: positional[0] ?? "", input },
        allow,
        !args.includes("--no-project-code"),
        registry,
        signal,
      ),
    )
    if (response.status !== "ok" || failed(response.result)) process.exitCode = 1
    console.log(JSON.stringify(response, null, 2))
  } else {
    const allowProjectCode = !args.includes("--no-project-code")
    const gapReport = command === "context" && args.includes("--gap-report")
    const parsed = parseCommand(
      command,
      args.filter((arg) => arg !== "--no-project-code" && !(gapReport && arg === "--gap-report")),
    )
    if (!parsed) throw new Error(usage)
    let request: OperationRequest = parsed
    const { execute } = await import("./operations.js")
    let response = await runCancellable(request.operation, (signal) =>
      execute(root, request, undefined, allowProjectCode, undefined, signal),
    )
    if (
      command === "add" &&
      !args.includes("--package") &&
      !args.includes("--registry") &&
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
    if (
      response.status !== "ok" &&
      command === "inspect" &&
      args[0] !== "template" &&
      request.operation === "template.inspect" &&
      response.diagnostics.some(({ code }) => code === "DOCS_TEMPLATE_UNKNOWN")
    ) {
      const { binding, ...query } = request.input as { binding: string; expectedSnapshot?: string }
      response = await execute(
        root,
        { operation: "docs.explain", input: { ...query, target: binding } },
        undefined,
        allowProjectCode,
      )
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
    if (response.status !== "ok") {
      printDiagnostics(response.diagnostics)
      process.exitCode = 1
    } else {
      if (failed(response.result)) process.exitCode = 1
      if (request.operation === "docs.project-types") {
        if (
          rawArgs.includes("--json") ||
          (rawArgs[rawArgs.indexOf("--format") + 1] === "json" && rawArgs.includes("--format"))
        )
          console.log(JSON.stringify(response.result, null, 2))
        else process.stdout.write((response.result as { declarations: string }).declarations)
      } else if (gapReport) {
        const { documentationGapReport } = await import("./documentation-gaps.js")
        console.log(JSON.stringify(documentationGapReport(request.input, response.result), null, 2))
      } else if (
        command === "review" &&
        args.includes("--format") &&
        args[args.indexOf("--format") + 1] === "markdown"
      ) {
        const { documentationReviewMarkdown } = await import("./maintenance.js")
        process.stdout.write(
          documentationReviewMarkdown(
            response.result as Parameters<typeof documentationReviewMarkdown>[0],
          ),
        )
      } else if (
        command === "impact" &&
        args.includes("--format") &&
        args[args.indexOf("--format") + 1] === "markdown"
      ) {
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

import { createRequire } from "node:module"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import {
  DocsError,
  executeOperation,
  isSourceAssetPath,
  pageBodyOffset,
  validateSchema,
  type JsonSchema,
} from "@docs-sdk-dev/core"
import { inspectMarkdownBlocks } from "@docs-sdk-dev/core/edit"
import { digest, projectPath } from "@docs-sdk-dev/node/internal/project"
import { type Host } from "./operations-contracts.js"
import { interactionSchema, type Interaction } from "./guide-interactions.js"
import { buildSite } from "./operations-delivery.js"
import { published } from "./operations-publication-reader.js"
import { verificationOperations } from "./operations-verification.js"
import { text } from "./operations-schemas.js"

export interface GuideRequest {
  source: string
  expectedDigest?: string
  allowExecute?: boolean
}

type Assertion = { file: string; contains: string }
type Scenario = { example: string; actions: Interaction[] }
type Step = { line: number } & (
  | { kind: "write"; file: string; body: string }
  | { kind: "validate" | "build" }
  | ({ kind: "expect" } & Assertion)
  | ({ kind: "interact" } & Scenario)
)

function parseGuide(source: string, markdown: string): Step[] {
  const body = markdown.slice(pageBodyOffset(markdown, source))
  const steps: Step[] = []
  let built = false
  let asserted = false
  for (const block of inspectMarkdownBlocks(body)) {
    if (block.type !== "code" || block.path.length !== 1) continue
    const lines = body.slice(block.start, block.end).split(/\r?\n/)
    const header = lines.shift()!.trim()
    const opening = /^(`{3,}|~{3,})(\w+)\s+(.+)$/.exec(header)
    if (!opening || !/(?:^|\s)docs-/.test(opening[3]!)) continue
    const [, fence, language, meta] = opening
    const line = markdown.slice(0, markdown.length - body.length + block.start).split("\n").length
    const invalid = (message: string): never => {
      throw new DocsError("DOCS_OPERATION_INPUT", message, { source, line })
    }
    const closing = lines.pop()?.trim() ?? ""
    if (!closing.startsWith(fence!) || !/^(?:`+|~+)$/.test(closing))
      invalid("Close the executable code fence.")
    const code = lines.join("\n")
    const parse = <T>(schema: JsonSchema): T => {
      let value: unknown
      try {
        value = JSON.parse(code)
      } catch {
        invalid("Expected a JSON object in the guide check.")
      }
      const [issue] = validateSchema(schema, value, "step")
      if (issue) invalid(issue.path + " " + issue.message)
      return value as T
    }
    const write = /^title="([^"]+)"\s+docs-write$/.exec(meta!)
    if (language === "md" && write) {
      const file = write[1]!
      if (!isSourceAssetPath(file) || !/^content\/(?:[\w@=-]+\/)*[\w-]+\.md$/.test(file))
        invalid("Use a Markdown page under content/ for docs-write.")
      steps.push({ line, kind: "write", file, body: code + "\n" })
      built = false
      asserted = false
    } else if (language === "sh" && meta === "docs-run") {
      if (code === "docs validate") steps.push({ line, kind: "validate" })
      else if (code === "docs build") {
        steps.push({ line, kind: "build" })
        built = true
        asserted = false
      } else invalid("Use only docs validate or docs build in a docs-run fence.")
    } else if (language === "json" && meta === "docs-expect") {
      const check = parse<Assertion>({
        type: "object",
        additionalProperties: false,
        required: ["file", "contains"],
        properties: { file: text, contains: text },
      })
      if (!built) invalid("Run docs build after your last write before checking an artifact.")
      if (!isSourceAssetPath(check.file) || !/\.(?:html|md|json)$/.test(check.file))
        invalid("Check a relative HTML, Markdown or JSON artifact path.")
      steps.push({ line, kind: "expect", ...check })
      asserted = true
    } else if (language === "json" && meta === "docs-interact") {
      const scenario = parse<Scenario>({
        type: "object",
        additionalProperties: false,
        required: ["example", "actions"],
        properties: { example: text, actions: { type: "array", items: interactionSchema } },
      })
      if (!scenario.actions.some(({ action }) => ["visible", "focused", "text"].includes(action)))
        invalid("Include a visible, focused or text assertion.")
      steps.push({ line, kind: "interact", ...scenario })
    } else invalid("Unknown guide step. Check its language and docs- marker.")
  }
  if (!steps.length || (!asserted && steps.some(({ kind }) => kind !== "interact")))
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Include a docs-expect after the final build, or a docs-interact scenario.",
      { source },
    )
  return steps
}

export async function verifyGuide(input: GuideRequest, { root, signal }: Host) {
  if (input.allowExecute !== true)
    throw new DocsError(
      "DOCS_EXAMPLE_PERMISSION",
      "Verifying a trusted guide requires --allow-execute.",
    )
  signal?.throwIfAborted()
  const source = input.source
  const readGuide = async () => readFile(await projectPath(root, source, ".md"))
  const bytes = await readGuide()
  const revision = digest(bytes)
  if (input.expectedDigest !== undefined && input.expectedDigest !== revision)
    throw new DocsError(
      "DOCS_EXAMPLE_INPUT_CHANGED",
      "Review the updated guide before running it.",
      { source },
    )
  const steps = parseGuide(source, bytes.toString("utf8"))
  const base = join(await realpath(root), ".docs-sdk")
  await mkdir(base, { recursive: true })
  if ((await realpath(base)) !== base)
    throw new DocsError("DOCS_RUN_DIRECTORY", "Expected a local private build directory.")
  const stage = await mkdtemp(join(base, "guide-"))
  const environment = {
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    cli: createRequire(import.meta.url)("../package.json").version as string,
  }
  let publication: Awaited<ReturnType<typeof published>> | undefined
  async function run(step: Step) {
    switch (step.kind) {
      case "write": {
        const path = join(stage, step.file)
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, step.body)
        publication = undefined
        return { file: step.file, digest: digest(step.body) }
      }
      case "validate": {
        const result = await executeOperation(
          verificationOperations,
          { operation: "docs.validate", input: {} },
          { host: { root: stage, signal }, digest, allow: ["read"], allowProjectCode: true },
        )
        if (result.status !== "ok")
          throw new Error(result.diagnostics.map((d) => d.message).join("\n"))
        return {
          snapshotRevision: (result.result as { snapshotRevision: string }).snapshotRevision,
        }
      }
      case "build": {
        const { snapshotRevision, buildRevision, inventoryRevision } = await buildSite(
          stage,
          undefined,
          undefined,
          {},
          { signal },
        )
        publication = await published(stage, buildRevision, inventoryRevision)
        return { snapshotRevision, buildRevision, inventoryRevision }
      }
      case "expect": {
        if (!publication) throw new Error("Missing guide publication.")
        const content = await publication.readText(step.file)
        if (!content.includes(step.contains))
          throw new Error(`Expected ${JSON.stringify(step.contains)} in ${step.file}.`)
        return { file: step.file, digest: digest(content) }
      }
      case "interact": {
        const { verifyDeclaredExamples } = await import("./verify-examples.js")
        const report = await verifyDeclaredExamples(
          root,
          {
            example: step.example,
            interactions: step.actions,
            allowExecute: true,
          },
          signal,
        )
        return {
          status: report.status === "pass" ? "passed" : "failed",
          snapshotRevision: report.snapshotRevision,
          buildRevision: report.buildRevision,
          example: step.example,
          variants: report.examples,
        }
      }
    }
  }
  try {
    const results = []
    let failed = false
    for (const step of steps) {
      signal?.throwIfAborted()
      const header = { line: step.line, kind: step.kind }
      if (failed) {
        results.push({ ...header, status: "skipped" })
        continue
      }
      try {
        const result = { ...header, status: "passed", ...(await run(step)) }
        results.push(result)
        failed = result.status !== "passed"
      } catch (error) {
        failed = true
        const detail = error instanceof Error ? error.message : String(error)
        results.push({ ...header, status: "failed", detail: detail.replaceAll(stage, "<guide>") })
      }
    }
    signal?.throwIfAborted()
    if (digest(await readGuide()) !== revision)
      throw new DocsError(
        "DOCS_EXAMPLE_INPUT_CHANGED",
        "Guide changed during verification. Run it again.",
        { source },
      )
    return {
      schemaVersion: 1,
      status: failed ? "fail" : "pass",
      source,
      digest: revision,
      environment,
      steps: results,
    }
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

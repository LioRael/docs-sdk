import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as pause } from "node:timers/promises"
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import { validateSchema } from "@docs-sdk-dev/core"
import { inspectMarkdownBlocks } from "@docs-sdk-dev/core/edit"
import { capture } from "@docs-sdk-dev/node/internal/project"
import { servePreview } from "@docs-sdk-dev/site/dev"
import {
  interactionSchema,
  replayInteractions,
  type Interaction,
} from "../../../packages/cli/src/guide-interactions.js"

if (process.argv.length !== 3 || process.argv[2] !== "--allow-execute")
  throw new Error("Run this trusted example with --allow-execute.")

const root = fileURLToPath(new URL("../", import.meta.url))
const project = await capture(root)
const manifest = JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")) as {
  snapshot: { revision: string }
}
if (manifest.snapshot.revision !== project.revision)
  throw new Error("Rebuild the example before recording.")

const guide = project.files.get("behavior.md")!.text
const scenarios = inspectMarkdownBlocks(guide)
  .filter((block) => block.type === "code" && block.path.length === 1)
  .map((block) => guide.slice(block.start, block.end).replaceAll("\r\n", "\n"))
  .filter((body) => body.startsWith("```json docs-interact\n") && body.endsWith("\n```"))
if (scenarios.length !== 1)
  throw new Error("Expected one shared docs-interact scenario in behavior.md.")
const scenario: unknown = JSON.parse(scenarios[0]!.split("\n").slice(1, -1).join("\n"))
const issues = validateSchema(
  {
    type: "object",
    required: ["example", "actions"],
    additionalProperties: false,
    properties: {
      example: { enum: ["audience-tabs"] },
      actions: { type: "array", items: interactionSchema },
    },
  },
  scenario,
)
if (issues.length) throw new Error(JSON.stringify(issues))
const { actions } = scenario as { actions: Interaction[] }
if (!actions.some((step) => step.action === "text"))
  throw new Error("Include a panel text assertion.")

const viewport = { width: 1280, height: 720 }
const base = join(root, ".docs-sdk")
await mkdir(base, { recursive: true })
const output = await mkdtemp(join(base, "recording-"))
const preview = await servePreview(root, { port: 0 })
try {
  for (const framework of ["solid", "react"]) {
    const browser = await chromium.launch({
      channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined,
      args: process.env.PLAYWRIGHT_SINGLE_PROCESS
        ? ["--single-process", "--disable-crash-reporter"]
        : [],
    })
    try {
      const page = await browser.newPage({
        viewport,
        serviceWorkers: "block",
        colorScheme: "light",
      })
      page.setDefaultTimeout(25000)
      const url = new URL("guide/tabs/?ctx.framework=" + framework, preview.url)
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort(),
      )
      const response = await page.goto(url.href)
      if (!response?.ok()) throw new Error("Could not open the example route.")
      const host = page.locator(
        `[data-docs-example-variant-context][data-docs-example-name="audience-tabs"][data-docs-example="site/audience.${framework}.tsx"]`,
      )
      await host.scrollIntoViewIfNeeded()
      const content = host.locator(
        framework === "solid" ? ".example-body" : "[data-docs-mounted] [data-docs-component-root]",
      )
      await content.getByRole("tab", { name: "Reader" }).waitFor()
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      await page.screencast.start({
        path: join(output, framework + ".webm"),
        size: viewport,
        fps: 25,
        quality: 95,
      })
      try {
        const title = framework === "solid" ? "Solid" : "React"
        await page.screencast.showOverlay(
          `<div style="position:fixed;bottom:28px;left:32px;font:600 18px system-ui;background:white;color:#222;padding:8px 16px;border:1px solid #ddd;border-radius:10px">${title}</div>`,
        )
        await page.screencast.showActions({
          duration: 600,
          style: { point: "width:12px;height:12px;border-radius:50%;background:#1117" },
        })
        await pause(700)
        for (const action of actions) {
          if (action.action === "press" && ["ArrowRight", "Enter"].includes(action.value))
            await page.screencast.showOverlay(
              `<kbd style="position:fixed;bottom:28px;left:50%;transform:translateX(-50%);background:#202020;color:white;padding:9px 20px;font:500 18px system-ui;border-radius:10px">${action.value === "ArrowRight" ? "→" : "Enter"}</kbd>`,
              { duration: 1100 },
            )
          await replayInteractions(content, [action])
          if (["click", "press", "fill"].includes(action.action)) await pause(1250)
        }
        await pause(1100)
      } finally {
        await page.screencast.stop()
      }
    } finally {
      await browser.close()
    }
  }
  if ((await capture(root)).revision !== project.revision)
    throw new Error("Example changed during recording.")
  console.log(output)
} catch (error) {
  await rm(output, { recursive: true, force: true })
  throw error
} finally {
  await preview.close()
}

import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { promisify } from "node:util"
import { gzipSync } from "node:zlib"
import { chromium, expect } from "@playwright/test"
import { startNodeSite } from "../tests/fixtures/astro-site.js"

const cli = resolve("packages/cli/dist/cli.js")
const run = promisify(execFile)
const work = resolve(".docs-sdk")
await mkdir(work, { recursive: true })
const scratch = await mkdtemp(join(work, "bench-theme-resources-"))
const browser = await chromium.launch()
try {
  for (const framework of ["solid", "react"]) {
    const native = "@docs-sdk-dev/" + framework
    const themes = {
      default: undefined,
      tokens: 'export default { tokens: { colors: { accent: "#7354de" } } }',
      staticSlot: `
        import { defineTheme, staticRegion } from "${native}/theme"
        export default defineTheme({
          slots: { "header.end": staticRegion(({ children }) => <span><a href="/guide/next/">Release notes</a>{children}</span>) },
        })
      `,
      interactiveSlot: `
        import { pageActionsTheme } from "${native}/page-actions"
        import "${native}/page-actions.css"
        export default pageActionsTheme({
          placement: "outline",
          targets: ["copy"],
          labels: { en: { copyPage: "Copy Markdown" } },
        })
      `,
      layout: `
        import { defineTheme } from "${native}/theme"
        export default defineTheme({
          Layout: ({ regions }) => <div data-benchmark-layout="">
            {regions.header()}{regions.navigation()}{regions.article()}{regions.outline()}{regions.footer()}
          </div>,
        })
      `,
    }
    let baselineScripts: { requests: number; gzip: number } | undefined
    for (const [mode, theme] of Object.entries(themes)) {
      const root = join(scratch, framework + "-" + mode)
      await mkdir(join(root, "content/guide"), { recursive: true })
      await writeFile(
        join(root, "content/guide/start.md"),
        "# Start\n\n## Setup\n\nConnect the receiver. [Continue](./next.md).\n",
      )
      await writeFile(join(root, "content/guide/next.md"), "# Next\n\nCheck the indicator.\n")
      await writeFile(
        join(root, "docs.config.ts"),
        `export default { site: { renderer: "${framework}" } }`,
      )
      if (theme) {
        await mkdir(join(root, "site"))
        await writeFile(join(root, "site/theme.tsx"), theme)
      }
      await run(process.execPath, [cli, "build", "--root", root])
      const host = await startNodeSite(root, "preview")
      const context = await browser.newContext()
      const page = await context.newPage()
      try {
        await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: host.url })
        const resources = new Map<string, Promise<{ type: string; gzip: number }>>()
        page.on("response", (response) => {
          const type = response.request().resourceType()
          if (response.ok() && ["document", "stylesheet", "script"].includes(type))
            resources.set(
              response.url(),
              response.body().then((body) => ({ type, gzip: gzipSync(body).length })),
            )
        })
        await page.goto(new URL("guide/start/", host.url).href)
        await page.getByRole("heading", { name: "Start", exact: true }).waitFor()
        await page.waitForLoadState("networkidle")
        const startupPaths = [...resources.keys()].map((url) => new URL(url).pathname)
        const startup = await Promise.all(resources.values())
        const bytes = (type: string) =>
          startup
            .filter((resource) => resource.type === type)
            .reduce((n, resource) => n + resource.gzip, 0)
        const scripts = {
          requests: startup.filter(({ type }) => type === "script").length,
          gzip: bytes("script"),
        }
        if (mode === "default") baselineScripts = scripts
        if (mode === "tokens") {
          assert.deepEqual(scripts, baselineScripts, framework + " token overrides")
          assert.equal(
            await page
              .locator("html")
              .evaluate((node) =>
                getComputedStyle(node).getPropertyValue("--docs-color-accent").trim(),
              ),
            "#7354de",
          )
        }
        if (mode === "staticSlot") {
          assert.deepEqual(scripts, baselineScripts, framework + " passive slots")
          await page.getByRole("link", { name: "Release notes" }).waitFor()
          await page.getByRole("button", { name: /^Search( the docs)?$/ }).waitFor()
        }
        if (mode === "layout") await page.locator("[data-benchmark-layout]").waitFor()
        if (mode === "interactiveSlot") {
          await page.getByRole("button", { name: "Copy Markdown" }).click()
          await expect
            .poll(() => page.evaluate(() => navigator.clipboard.readText()))
            .toMatch(/Connect the receiver/)
        }
        await page.evaluate(() => Reflect.set(window, "retainedBenchmarkWindow", true))
        await page.getByRole("link", { name: "Continue", exact: true }).click()
        await page.getByRole("heading", { name: "Next", exact: true }).waitFor()
        const softNavigation = await page.evaluate(() =>
          Reflect.has(window, "retainedBenchmarkWindow"),
        )
        await page.waitForLoadState("networkidle")
        await Promise.all(resources.values())
        console.log(
          JSON.stringify({
            framework,
            mode,
            initialRequests: startup.length,
            initialHtmlGzip: bytes("document"),
            initialCssGzip: bytes("stylesheet"),
            initialJsGzip: bytes("script"),
            startupPaths,
            requestsAfterActions: resources.size,
            softNavigation,
          }),
        )
      } finally {
        await context.close()
        await host.close()
      }
    }
  }
} finally {
  await browser.close()
  await rm(scratch, { recursive: true, force: true })
}

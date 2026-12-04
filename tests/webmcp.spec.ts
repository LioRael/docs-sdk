import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { servePreview } from "../packages/cli/src/dev.ts"

test.use({
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE,
    args: [
      "--enable-blink-features=WebMCP",
      ...(process.env.PLAYWRIGHT_SINGLE_PROCESS
        ? ["--single-process", "--disable-crash-reporter"]
        : []),
    ],
  },
})

test("only the experimental tool page registers a read-only published Markdown tool", async ({
  browser,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/webmcp-"))
  const context = await browser.newContext()
  try {
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await writeFile(
      resolve(root, "content/pages/guide/start.md"),
      "# Getting started\n\nRead the handbook.\n",
    )
    await buildSite(root)
    const ordinary = await servePreview(root, { port: 0 })
    try {
      expect(
        (await context.request.get(ordinary.url + "delivery/webmcp/index.html")).status(),
      ).toBe(404)
    } finally {
      await ordinary.close()
    }
    await writeFile(
      resolve(root, "docs.config.ts"),
      'import { publish } from "@docs-sdk-dev/node/config"\nexport default { publication: { targets: [publish.web(), publish.webMcp()] } }',
    )
    await buildSite(root)
    const preview = await servePreview(root, { port: 0 })
    try {
      const page = await context.newPage()
      const requested: string[] = []
      page.on("request", (request) => requested.push(new URL(request.url()).pathname))
      await page.goto(preview.url + "guide/start/")
      await expect(page.getByRole("heading", { name: "Getting started" })).toBeVisible()
      expect(requested.some((path) => path.includes("/webmcp/"))).toBe(false)
      await page.addInitScript(() =>
        Object.defineProperty(document, "modelContext", { value: undefined }),
      )
      await page.goto(preview.url + "delivery/webmcp/index.html")
      await page.getByText("Full Markdown").click()
      await expect(page.locator("body")).toContainText("Read the handbook")
      expect(requested.some((path) => path.endsWith("/tools.js"))).toBe(false)
      const supported = await context.newPage()
      await supported.goto(preview.url + "delivery/webmcp/index.html")
      await expect(supported.locator("#status")).toHaveText("Documentation tools are available.")
      const result = await supported.evaluate(async () => {
        interface Tool {
          name: string
          annotations: { readOnlyHint: boolean }
        }
        const model = (
          document as unknown as {
            modelContext: {
              getTools(): Promise<Tool[]>
              executeTool(tool: Tool, input: { key?: string }): Promise<string>
            }
          }
        ).modelContext
        const tool = (await model.getTools()).find((item) => item.name === "read_documentation")!
        const [doc] = JSON.parse(await model.executeTool(tool, {}))
        return [tool.annotations.readOnlyHint, await model.executeTool(tool, { key: doc.key })]
      })
      expect(result[0]).toBe(true)
      expect(result[1]).toContain("Read the handbook")
    } finally {
      await preview.close()
    }
  } finally {
    await context.close()
    await rm(root, { recursive: true, force: true })
  }
})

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
  let preview: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await writeFile(
      resolve(root, "content/pages/guide/start.md"),
      "# Getting started\n\nRead the handbook.\n",
    )
    await test.step("Build the publication with WebMCP disabled", () => buildSite(root))
    const ordinary = await servePreview(root, { port: 0 })
    try {
      expect(
        (
          await context.request.get(ordinary.url + "delivery/webmcp/index.html", {
            headers: { connection: "close" },
          })
        ).status(),
      ).toBe(404)
    } finally {
      await ordinary.close()
    }
    await writeFile(
      resolve(root, "docs.config.ts"),
      'import { publish } from "@docs-sdk-dev/node/config"\nexport default { publication: { targets: [publish.web(), publish.webMcp()] } }',
    )
    await test.step("Build the publication with WebMCP enabled", () => buildSite(root))
    preview = await servePreview(root, { port: 0 })
    const { url } = preview
    await test.step("Read the ordinary page and the fallback Markdown", async () => {
      const page = await context.newPage()
      const requested: string[] = []
      page.on("request", (request) => requested.push(new URL(request.url()).pathname))
      await page.goto(url + "guide/start/")
      await expect(page.getByRole("heading", { name: "Getting started" })).toBeVisible()
      expect(requested.some((path) => path.includes("/webmcp/"))).toBe(false)
      await page.addInitScript(() =>
        Object.defineProperty(document, "modelContext", { value: undefined }),
      )
      await page.goto(url + "delivery/webmcp/index.html")
      await page.getByText("Full Markdown").click()
      await expect(page.locator("body")).toContainText("Read the handbook")
      expect(requested.some((path) => path.endsWith("/tools.js"))).toBe(false)
    })
    await test.step("Register and execute the native read-only tool", async () => {
      const supported = await context.newPage()
      await supported.goto(url + "delivery/webmcp/index.html")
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
        const [doc] = JSON.parse(await model.executeTool(tool, {})) as { key: string }[]
        return [tool.annotations.readOnlyHint, await model.executeTool(tool, { key: doc.key })]
      })
      expect(result[0]).toBe(true)
      expect(result[1]).toContain("Read the handbook")
    })
  } finally {
    try {
      await context.close()
    } finally {
      await preview?.close()
      await rm(root, { recursive: true, force: true })
    }
  }
})

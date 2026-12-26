import { test, expect } from "@playwright/test"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

/** A local API: /orders answers with CORS and echoes the request, /blocked answers without CORS headers. */
function fixtureApi() {
  return createServer((request: IncomingMessage, response: ServerResponse) => {
    const url = new URL(request.url ?? "/", "http://api.test")
    const cors = url.pathname.startsWith("/orders/")
    if (cors) response.setHeader("Access-Control-Allow-Origin", "*")
    if (request.method === "OPTIONS") {
      if (cors) {
        response.setHeader("Access-Control-Allow-Methods", "PATCH")
        response.setHeader("Access-Control-Allow-Headers", "authorization, content-type, x-trace")
      }
      response.writeHead(204).end()
      return
    }
    let body = ""
    request.on("data", (chunk) => {
      body += chunk
    })
    request.on("end", () => {
      response.setHeader("Access-Control-Expose-Headers", "X-Request-Id")
      response.setHeader("X-Request-Id", "req-7")
      response.writeHead(cors ? 200 : 403, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          method: request.method,
          path: url.pathname,
          dryRun: url.searchParams.get("dryRun"),
          authorization: request.headers.authorization ?? null,
          trace: request.headers["x-trace"] ?? null,
          body: body ? (JSON.parse(body) as unknown) : null,
        }),
      )
    })
  })
}

test("readers send an API request from a reference page and read the response", async ({
  page,
}) => {
  // A full, uncached site build runs first; on a busy CI runner it alone can approach the default 30 seconds.
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/try-it-"))
  const api = fixtureApi()
  let site: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await new Promise<void>((done) => api.listen(0, "127.0.0.1", done))
    const server = `http://127.0.0.1:${(api.address() as { port: number }).port}`
    await mkdir(resolve(root, "content/api"), { recursive: true })
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await writeFile(resolve(root, "package.json"), '{"type":"module"}')
    await writeFile(
      resolve(root, "content/pages/guide/start.md"),
      "# Start\n\nRead the [API](/reference/update-order/).\n",
    )
    await writeFile(
      resolve(root, "content/pages/guide/reading.mdx"),
      `# Reading

<Tabs>
<Tab title="Summary">
The first panel remains readable.
</Tab>
<Tab title="Details">

## Linked detail

The second panel can be linked to directly.
</Tab>
</Tabs>
`,
    )
    await writeFile(
      resolve(root, "content/api/shop.json"),
      JSON.stringify(
        {
          openapi: "3.1.0",
          info: { title: "Shop", version: "1" },
          servers: [{ url: server }],
          components: { securitySchemes: { token: { type: "http", scheme: "bearer" } } },
          paths: {
            "/orders/{id}": {
              patch: {
                operationId: "updateOrder",
                summary: "Update an order",
                description: "Change an order.",
                security: [{ token: [] }],
                parameters: [
                  {
                    name: "id",
                    in: "path",
                    required: true,
                    description: "Order ID.",
                    schema: { type: "string" },
                    example: "o-1",
                  },
                  {
                    name: "dryRun",
                    in: "query",
                    required: true,
                    description: "Validate only.",
                    schema: { type: "boolean" },
                  },
                  {
                    name: "X-Trace",
                    in: "header",
                    description: "Trace ID.",
                    schema: { type: "string" },
                  },
                ],
                requestBody: {
                  required: true,
                  content: {
                    "application/json": { schema: { type: "object" }, example: { paid: true } },
                  },
                },
                responses: { "200": { description: "Updated." } },
              },
            },
            "/blocked": {
              get: {
                operationId: "blocked",
                summary: "Blocked call",
                description: "No CORS.",
                responses: { "200": { description: "Never read." } },
              },
            },
          },
        },
        null,
        2,
      ),
    )
    await writeFile(
      resolve(root, "docs.config.ts"),
      `import { defineConfig } from "@docs-sdk-dev/site/config"
import { apiReference } from "@docs-sdk-dev/openapi"
export default defineConfig({ site: { title: "Shop" },
  collections: [apiReference({ id: "api", scope: "reference", spec: "content/api/shop.json" })] })
`,
    )
    site = await serveDev(root, { port: 0, log() {} })
    const origin = new URL(site.url).origin

    const markdown = await (await fetch(`${origin}/content/reference/update-order/index.md`)).text()
    expect(markdown).toContain("PATCH /orders/{id}")
    expect(markdown).not.toMatch(/Try it|Send request|CORS/)

    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    const scripts: string[] = []
    page.on("request", (request) => {
      if (request.resourceType() === "script") scripts.push(request.url())
    })
    await page.goto(`${origin}/guide/start/`)
    await expect(page.locator("h1")).toHaveText("Start")
    expect(scripts.some((url) => url.includes("api-request"))).toBe(false)

    // The search trigger enables after the Site mounts its router.
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeEnabled()
    await page.evaluate(() => {
      ;(window as unknown as { kept: boolean }).kept = true
    })
    await page.locator(".prose").getByRole("link", { name: "API", exact: true }).click()
    await expect(page.locator("h1")).toHaveText("Update an order")
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)
    const trigger = page.getByRole("button", { name: "Try it" })
    await trigger.focus()
    await page.keyboard.press("Enter")
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    const panel = page.locator(".api-request")
    await expect(panel.locator("form")).toHaveCSS("display", "grid")
    await expect(panel).toContainText(`Requests go from your browser to ${server}`)
    await expect(panel.getByLabel("id")).toHaveValue("o-1")
    const body = panel.getByLabel("Body application/json")
    await expect(body).toHaveValue('{\n  "paid": true\n}')

    const status = panel.getByRole("status")
    const send = panel.getByRole("button", { name: "PATCH Send request" })
    await panel.getByLabel("dryRun").fill("true")
    await body.fill("{")
    await send.click()
    await expect(status).toHaveText("The body is not valid JSON.")
    await expect(body).toBeFocused()

    await body.fill('{"paid": false}')
    await panel.getByLabel("X-Trace").fill("t-1")
    await panel.getByLabel("Bearer token (token)").fill("s3cret")
    await panel.getByLabel("Bearer token (token)").press("Enter")
    await expect(status).toHaveText(/^200 OK · \d+ ms$/)
    const output = panel.getByLabel("Response body")
    await expect(output).toContainText('"authorization": "Bearer s3cret"')
    await expect(output).toContainText('"dryRun": "true"')
    await expect(output).toContainText('"trace": "t-1"')
    await expect(output).toContainText('"paid": false')
    await panel.getByText("Response headers").click()
    await expect(panel.locator(".api-request-headers")).toContainText("req-7")
    const headers = panel.locator(".api-request-headers > summary")
    await expect(headers).toHaveCSS("list-style-type", "none")
    await headers.press("Enter")
    await expect(panel.locator(".api-request-headers dl")).toBeHidden()
    await headers.press("Space")
    await expect(panel.locator(".api-request-headers dl")).toBeVisible()
    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]),
    )
    expect(stored).not.toContain("s3cret")

    await page.goto(`${origin}/reference/blocked/`)
    await page.getByRole("button", { name: "Try it" }).click()
    await page.getByRole("button", { name: "GET Send request" }).click()
    await expect(page.locator(".api-request").getByRole("status")).toHaveText(/The request failed/)
    await page.goto(`${origin}/guide/reading/#linked-detail`)
    await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await expect(
      page.getByRole("tabpanel", { name: "Details" }).locator("h2#linked-detail"),
    ).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await site?.close()
    await new Promise<void>((done) => api.close(() => done()))
    await rm(root, { recursive: true, force: true })
  }
})

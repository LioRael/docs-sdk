import { test, expect } from "@playwright/test"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fork } from "node:child_process"
import { once } from "node:events"
import { handbook } from "../examples/fumadocs/src/server.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"

test("the host routes authored help and provider-backed reference pages through one Fumadocs tree", async ({
  page,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "handbook-"))
  try {
    const faq = join(dir, "faq.mdx")
    const prose =
      '# Licensing\n\n<SupportNote title="Renewal">\n\nKeep your **receipt**.\n\n</SupportNote>'
    await writeFile(faq, prose)
    const spec = JSON.parse(
      await readFile("apps/playground/content/api/components.openapi.json", "utf8"),
    ) as { paths: Record<string, { get?: { summary?: string } }> }
    const file = join(dir, "registry.json")
    await writeFile(file, JSON.stringify(spec))
    let live = await handbook(faq, file)
    const server = createFetchServer("http://localhost", (request) => live(request))
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    try {
      const address = server.address()
      if (!address || typeof address === "string") throw new Error("Missing handbook listener")
      const origin = "http://127.0.0.1:" + address.port
      await page.goto(origin + "/handbook")
      const menu = page.getByRole("navigation", { name: "Handbook" })
      await menu.getByRole("link", { name: "Licensing" }).click()
      await expect(page.getByRole("article").getByText("receipt", { exact: true })).toBeVisible()
      await expect(page.getByRole("article")).toContainText("Contact the support team")
      const alternate = page.getByRole("link", { name: "Read as Markdown" })
      const target = new URL((await alternate.getAttribute("href"))!, page.url()).href
      const markdown = await page.request.get(target)
      expect(markdown.status()).toBe(200)
      expect(markdown.headers()["content-type"]).toBe("text/markdown; charset=utf-8")
      const text = await markdown.text()
      expect(text).toMatch(/^# Licensing\n/)
      expect(text).toContain("**receipt**")
      expect(text).toContain("Contact the support team")
      expect(text).not.toContain("<SupportNote")
      const markdownHead = await page.request.head(target)
      expect(markdownHead.headers()["content-type"]).toBe(markdown.headers()["content-type"])
      expect(await markdownHead.text()).toBe("")
      await menu.getByRole("link", { name: "Get a component" }).click()
      await expect(page).toHaveURL(origin + "/handbook/api/getComponent")
      await expect(page.locator("main code")).toHaveText("GET /components/{id}")
      await expect(page.getByRole("main")).toContainText("No component has this ID.")
      expect((await page.request.get(page.url() + "?format=markdown")).status()).toBe(406)
      delete spec.paths["/components/{id}"].get
      spec.paths["/components"].get!.summary = "Browse registry"
      await writeFile(file, JSON.stringify(spec))
      expect(await readFile(faq, "utf8")).toBe(prose)
      await writeFile(faq, prose.replace("receipt", "invoice"))
      live = await handbook(faq, file)
      expect(await (await page.request.get(target)).text()).toContain("**invoice**")
      expect((await page.request.get(page.url() + "?format=markdown")).status()).toBe(404)
      expect((await page.reload())?.status()).toBe(404)
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible()
      const head = await page.request.head(origin + "/handbook/support/licensing")
      expect(head.status()).toBe(200)
      expect(await head.text()).toBe("")
      await page.goto(origin + "/handbook")
      await expect(menu.getByRole("link", { name: "Get a component" })).toHaveCount(0)
      await menu.getByRole("link", { name: "Browse registry" }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Browse registry")
      await menu.getByRole("link", { name: "Licensing" }).click()
      await expect(
        page.getByRole("article").locator("strong").filter({ hasText: "invoice" }),
      ).toBeVisible()
    } finally {
      await new Promise<void>((done) => server.close(() => done()))
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("compiled host disclosures work even when a page has no portable projection", async ({
  page,
}) => {
  const host = fork("src/generated.mjs", ["--serve"], {
    cwd: resolve("examples/fumadocs"),
    execArgv: ["--import", "tsx", "--import", "./src/register-mdx.mjs"],
    env: { ...process.env, PORT: "0" },
  })
  const exited = once(host, "exit")
  try {
    const origin = await Promise.race([
      once(host, "message").then(([value]) => String(value)),
      exited.then(([code]) => {
        throw new Error("Fumadocs host exited with " + code)
      }),
    ])
    await page.goto(origin + "/support/licensing")
    const summary = page.locator("summary")
    const receipt = page.getByText("receipt", { exact: true })
    await expect(receipt).toBeHidden()
    await summary.focus()
    await page.keyboard.press("Enter")
    await expect(receipt).toBeVisible()
    await summary.click()
    await expect(receipt).toBeHidden()
    const alternate = page.getByRole("link", { name: "Read as Markdown" })
    await expect(alternate).toHaveAttribute("href", "?format=markdown")
    const portable = await page.request.get(
      new URL((await alternate.getAttribute("href"))!, page.url()).href,
    )
    expect(portable.status()).toBe(200)
    expect(await portable.text()).toContain("Keep your **receipt**")
    await page.goto(origin + "/support/terms")
    await summary.click()
    await expect(page.getByText("Renew within 14 days of expiration.")).toBeVisible()
    await expect(alternate).toHaveCount(0)
    const missing = await page.request.get(page.url() + "?format=markdown")
    expect(missing.status()).toBe(406)
    expect(await missing.json()).toMatchObject({
      code: "DOCS_PROJECTION_MISSING",
      source: "terms.mdx",
      line: 7,
    })
  } finally {
    host.kill()
    await exited
  }
})

test("an explicitly adapted executable Fumadocs page keeps its portable projection and opens on demand in an isolated frame", async ({
  page,
}) => {
  const { execFileSync } = await import("node:child_process")
  const { mkdir, symlink } = await import("node:fs/promises")
  const { serveDev } = await import("../packages/cli/dist/dev.js")
  const project = await mkdtemp(resolve(".docs-sdk/legacy-page-"))
  await mkdir(join(project, "public"))
  await symlink(resolve("node_modules"), join(project, "node_modules"), "dir")
  const host = resolve("examples/fumadocs")
  const rendered = JSON.parse(
    execFileSync(
      process.execPath,
      ["--import", "tsx", "--import", "./src/register-mdx.mjs", "./src/generated.mjs"],
      { cwd: host, encoding: "utf8" },
    ),
  ) as { url: string; html: string }[]
  const terms = rendered.find((item: { url: string }) => item.url === "/support/terms")!
  await writeFile(join(project, "public/legacy.html"), terms.html)
  await writeFile(
    join(project, "legacy.mdx"),
    await readFile(join(host, "content/support/terms.mdx")),
  )
  await writeFile(join(project, "portable.md"), "Renew within fourteen days of expiration.")
  await writeFile(
    join(project, "docs.config.ts"),
    `import { hostedPages } from "@docs-sdk-dev/core/sources"
    export default { sources: [hostedPages({ id: "handbook", pages: [{ id: "terms", title: "Terms", source: "legacy.mdx", url: "/legacy.html", projection: "portable.md" }] })] }`,
  )
  const server = await serveDev(project, { port: 0, log() {} })
  try {
    const requests: string[] = []
    page.on("request", (request) => requests.push(request.url()))
    await page.goto(new URL("/handbook/terms/", server.url).href)
    await expect(page.getByText("Renew within fourteen days of expiration.")).toBeVisible()
    await expect(page.locator("iframe")).toHaveCount(0)
    expect(requests.some((url) => url.endsWith("/legacy.html"))).toBe(false)
    await page.getByRole("button", { name: "Open interactive page" }).press("Enter")
    await expect(page.locator("iframe")).toHaveAttribute("sandbox", "")
    const frame = page.frameLocator("iframe")
    await frame.locator("summary").click()
    await expect(frame.getByText("Renew within 14 days of expiration.")).toBeVisible()
    await page.getByRole("button", { name: "Close interactive page" }).click()
    await expect(page.locator("iframe")).toHaveCount(0)
    expect(
      await readFile(join(project, "dist/site/content/handbook/terms/index.md"), "utf8"),
    ).toContain("fourteen days")
  } finally {
    await server.close()
    await rm(project, { recursive: true, force: true })
  }
})

import { expect, test, type Locator, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { servePreview } from "../packages/site/src/dev.js"

let site: Awaited<ReturnType<typeof servePreview>>
test.beforeAll(async () => {
  site = await servePreview(resolve("apps/web"), { host: "127.0.0.1", port: 0 })
})
test.afterAll(async () => site?.close())

async function chooseManifest(panel: Locator, manifest: unknown) {
  await panel.locator('input[type="file"]').setInputFiles({
    name: "package.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(manifest)),
  })
}

async function chooseHost(page: Page, panel: Locator, label: string) {
  await panel.getByRole("combobox").click()
  await page.getByRole("option", { name: label, exact: true }).click()
}

const manifest = {
  name: "internal-manifest-only",
  scripts: { prepare: "never-run-this" },
  packageManager: "pnpm@10",
  dependencies: {
    next: "16.5.1",
    react: "19.3.1",
    "react-dom": "19.3.1",
    typescript: "6.0.3",
    hidden: "https://token@internal-registry-only",
  },
}
test("a local manifest selects a guide without sending inputs, and only an explicit click changes the live document", async ({
  page,
  context,
}) => {
  const requests: string[] = []
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")))
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await page.goto(new URL("framework/hosts/#match-project", site.url).href)
  const panel = page.getByRole("region", { name: "Match a project" })
  await expect(panel).toBeVisible()
  await chooseManifest(panel, manifest)
  await expect(panel.getByText("Choose a Next.js router", { exact: false })).toBeVisible()
  await expect(panel.getByRole("radio", { name: "pnpm" })).toBeChecked()
  await chooseHost(page, panel, "Next.js · App Router")
  const link = panel.getByRole("link", { name: "Connect the Next.js App Router" })
  await expect(link).toHaveAttribute(
    "href",
    /next-existing\/\?pm=pnpm&ctx\.framework=react&ctx\.integration=next&ctx\.language=typescript&ctx\.router=app/,
  )
  const command = panel.locator("code")
  await expect(command).toHaveText(/^pnpm add @docs-sdk-dev\/next@/)
  await panel.getByRole("radio", { name: "bun" }).click()
  await expect(command).toHaveText(/^bun add @docs-sdk-dev\/next@/)
  await panel.getByRole("button", { name: "Copy install command" }).click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(await command.innerText())
  await expect(page.locator("main")).toContainText("--framework solid")
  await panel.getByRole("button", { name: "Apply to examples" }).click()
  await expect(panel).toContainText("Reading preferences updated.")
  await expect(page.locator("main")).toContainText("--framework next")
  await expect(page.locator("main")).not.toContainText("--framework solid")
  const url = new URL(page.url())
  expect(url.searchParams.get("pm")).toBe("bun")
  expect(url.searchParams.get("ctx.integration")).toBe("next")
  await link.click()
  await expect(page).toHaveURL(/\/framework\/hosts\/next-existing\//)
  await expect(
    page.getByRole("heading", { name: "Add docs to an existing Next.js App Router" }),
  ).toBeVisible()
  await page.goBack()
  await expect(panel).toBeVisible()
  await expect(panel.getByRole("link")).toHaveCount(0)
  await expect(panel.getByRole("button", { name: "Reset" })).toHaveCount(0)
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  expect(stored + requests.join(" ") + page.url()).not.toMatch(
    /internal-manifest-only|never-run-this|internal-registry-only|16\.5\.1|19\.3\.1/,
  )
})

test("a narrow localized guide supports conflict recovery, switching routers and clearing a file", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 785 })
  await page.emulateMedia({ colorScheme: "dark" })
  await page.goto(new URL("zh-CN/framework/hosts/#match-project", site.url).href)
  const panel = page.getByRole("region", { name: "匹配项目指南" })
  await expect(panel).toBeVisible()
  await chooseManifest(panel, {
    ...manifest,
    dependencies: { ...manifest.dependencies, next: "14.1.0" },
  })
  await chooseHost(page, panel, "Next.js · App Router")
  await expect(panel.locator("summary")).toContainText("版本不兼容")
  await expect(panel).toContainText("14.1.0")
  await expect(panel.getByRole("link", { name: "查看升级步骤" })).toHaveAttribute(
    "href",
    /^\/zh-CN\/sdk\/upgrade-guide\//,
  )
  await expect(panel.locator("code")).toHaveCount(0)
  expect(
    await panel.evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBeLessThanOrEqual(1)
  await chooseHost(page, panel, "Next.js · Pages Router")
  await expect(panel.getByRole("link", { name: "在 Pages Router 中使用 Reader" })).toHaveAttribute(
    "href",
    /^\/zh-CN\/sdk\/reader\//,
  )
  await expect(panel.locator("code")).toHaveText(/^pnpm add @docs-sdk-dev\/reader@/)
  await expect(panel.getByRole("button", { name: "应用到本页示例" })).toHaveCount(0)
  await panel.getByRole("button", { name: "清除" }).click()
  await expect(panel.getByRole("link")).toHaveCount(0)
  await chooseManifest(panel, [])
  await expect(panel.getByRole("alert")).toContainText("package.json")
  await chooseManifest(panel, { dependencies: { react: "19", "solid-js": "2" } })
  await expect(panel).toContainText("未识别出唯一宿主")
})

test("no-script readers get the command and a usable static guide", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  try {
    await page.goto(new URL("framework/hosts/", site.url).href)
    await expect(page.locator("main")).toContainText("docs connect --adapt")
    await expect(page.locator("main")).toContainText("--framework solid")
    await expect(
      page.locator("main").getByRole("link", { name: "match a guide to your project" }),
    ).toHaveAttribute("href", /\/sdk\/project-context\//)
  } finally {
    await page.close()
  }
})

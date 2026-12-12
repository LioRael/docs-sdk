import { test, expect } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { extname, resolve } from "node:path"

test.beforeEach(async ({ page }) => {
  await page.route("http://localhost/**", async (request) => {
    const { pathname } = new URL(request.request().url())
    const file = resolve(
      "apps/web/dist/site",
      "." + pathname,
      pathname.endsWith("/") ? "index.html" : "",
    )
    const types: Record<string, string> = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
    }
    try {
      await request.fulfill({ body: await readFile(file), contentType: types[extname(file)] })
    } catch {
      await request.fulfill({ status: 404 })
    }
  })
})

test("Quick Start selects the task for each product and copies the displayed prompt", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://localhost",
  })
  const checkPrompt = async (skill: string, task: string, copy = false) => {
    const code = page.locator("main pre:visible")
    await expect(code).toHaveCount(1)
    await expect(code.locator("code")).toContainText(task)
    const text = (await code.locator("code").innerText()).trimEnd()
    expect(text).toContain("npx skills@latest add LioRael/docs-sdk --skill " + skill)
    expect(text).toContain("<!-- " + skill + ":start -->")
    expect(text).toContain("<!-- " + skill + ":end -->")
    // Selecting a tab updates the visible task before a static host has
    // finished loading the corresponding Markdown and section links.
    await expect
      .poll(async () => {
        return page.evaluate(async () => {
          const path = document.querySelector<HTMLElement>("main")?.dataset.docsMarkdown
          if (
            !path ||
            document.querySelector("[data-docs-open-markdown]")?.getAttribute("href") !== path ||
            document
              .querySelector('link[rel="alternate"][type="text/markdown"]')
              ?.getAttribute("href") !== path
          )
            return ""
          const response = await fetch(path)
          return response.ok ? response.text() : ""
        })
      })
      .toContain(text)
    if (copy) {
      await page.getByRole("button", { name: /^(Copy( code)?|复制)$/i }).click()
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(text)
    }
    return text
  }
  await page.goto("http://localhost/get-started/quick-start/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quick Start")
  await expect(
    page.locator('[data-docs-switcher="goal"], [data-docs-switcher="project"]'),
  ).toHaveCount(0)
  for (const [layer, skill, task] of [
    ["Site (static)", "product-docs", "npm run build"],
    ["Site (SSR)", "product-docs", "docs build --ssr"],
    ["Framework", "docs-framework", "@docs-sdk-dev/solid/document"],
    ["SDK (read)", "docs-sdk", "openDocs"],
    ["SDK (compile and publish)", "docs-sdk", "createCompiler"],
  ] as const) {
    await page.getByRole("tab", { name: layer, exact: true }).click()
    for (const kind of ["Existing project", "New project"] as const) {
      await page.getByRole("tab", { name: kind, exact: true }).click()
      const text = await checkPrompt(skill, task, true)
      if (kind === "Existing project") expect(text).toContain("Inspect the existing manifest")
      if (layer === "SDK (compile and publish)" && kind === "Existing project") {
        const shared = new URL(page.url())
        expect(shared.searchParams.get("ctx.goal")).toBe("sdk-publish")
        expect(shared.searchParams.get("ctx.project")).toBe("existing")
        await page.reload()
        await expect(page.getByRole("tab", { name: kind, exact: true })).toHaveAttribute(
          "aria-selected",
          "true",
        )
        expect(await checkPrompt(skill, task)).toBe(text)
      }
      if (kind === "New project" && skill === "product-docs")
        expect(text).toContain("npm create docs-sdk@latest handbook")
    }
  }
  await page.getByRole("main").getByRole("link", { name: "Installation", exact: true }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Installation")

  await page.goto("http://localhost/framework/agent-quick-start/")
  const selector = page.getByRole("combobox", { name: "Framework", exact: true })
  for (const [name, task] of [
    ["React", "@docs-sdk-dev/react/server"],
    ["Next.js", "@docs-sdk-dev/next/server"],
    ["SolidJS", "@docs-sdk-dev/solid/document"],
  ] as const) {
    const control =
      name === "Next.js"
        ? page.getByRole("combobox", { name: "Integration", exact: true })
        : selector
    await control.click()
    await page.getByRole("option", { name, exact: true }).click()
    await checkPrompt("docs-framework", task)
  }

  await page.goto("http://localhost/site/agent-quick-start/")
  await page.getByRole("tab", { name: "Site (SSR)", exact: true }).click()
  await checkPrompt("product-docs", "docs start")
  await page.goto("http://localhost/zh-CN/sdk/agent-quick-start/")
  await page.getByRole("tab", { name: "SDK（编译与发布）", exact: true }).click()
  await checkPrompt("docs-sdk", "用代码编译和发布", true)
})

test("the English and Chinese Skill guides recommend the shipped product Skill", async ({
  page,
}) => {
  for (const prefix of ["", "/zh-CN"]) {
    await page.goto("http://localhost" + prefix + "/agent/skills/")
    await expect(page.getByRole("row").nth(1)).toContainText("product-docs")
    await expect(page.getByRole("main")).toContainText(
      "npx skills@latest add LioRael/docs-sdk --skill product-docs",
    )
  }
  const instructions = await page.evaluate(async () => {
    const response = await fetch("/.well-known/agent-skills/product-docs/SKILL.md")
    return response.ok ? response.text() : ""
  })
  expect(instructions).toBe(await readFile("skills/product-docs/SKILL.md", "utf8"))
})

test("the mobile product navigation opens the correct section and retires historical addresses", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("http://localhost/get-started/introduction/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Introduction")
  const header = page.getByRole("banner")
  await header.getByRole("combobox", { name: "Docs Site product" }).click()
  const products = header.locator(".docs-product-brand").getByRole("option")
  await expect(products.locator("strong")).toHaveText(["Docs Site", "Docs Framework", "Docs SDK"])
  await products.filter({ hasText: "Docs Framework" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Docs Framework")
  const navigation = page.getByRole("navigation", { name: "Documentation", exact: true })
  await navigation.getByRole("button", { name: "Menu", exact: true }).click()
  const sections = navigation.getByRole("navigation", { name: "Documentation sections" })
  await expect(sections.getByRole("link")).toHaveText([
    "Overview",
    "Components",
    "Primitives",
    "Behaviors",
    "Guides",
  ])
  await sections.getByRole("link", { name: "Components" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Components")

  for (const old of ["/guide/", "/guide/start/", "/cli/", "/releases/", "/components/callout/"])
    expect((await page.goto("http://localhost" + old))?.status()).toBe(404)
})

test("the mobile menu uncovers the article when keyboard focus leaves the drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("http://localhost/get-started/quick-start/")
  const menu = page.getByRole("button", { name: "Menu", exact: true })
  await menu.press("Enter")
  const last = page.locator(".nav-mobile").getByRole("button", { name: "Appearance", exact: true })
  await last.press("Tab")
  await expect(menu).toHaveAttribute("aria-expanded", "false")
  await expect(page.locator(".docs-mobile-menu-panel")).toBeHidden()
  await expect(page.getByRole("main").getByRole("link").first()).toBeFocused()

  await menu.press("Enter")
  await page.keyboard.press("Shift+Tab")
  await expect(menu).toHaveAttribute("aria-expanded", "false")

  await menu.press("Enter")
  await page.keyboard.press("Tab")
  await expect(menu).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("Escape")
  await expect(menu).toBeFocused()
  await expect(menu).toHaveAttribute("aria-expanded", "false")

  await menu.press("Enter")
  await expect(menu).toHaveAttribute("aria-expanded", "true")
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(page.locator(".docs-mobile-menu-trigger")).toHaveAttribute("aria-expanded", "false")
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(menu).toHaveAttribute("aria-expanded", "false")
})

test("the published manual links to the generated API declarations and installed CLI catalog", async ({
  page,
}) => {
  await page.goto("http://localhost/reference/api/")
  await page.getByRole("main").getByRole("link", { name: "Portable Reader" }).click()
  await expect(page).toHaveURL(/\/reference\/api\/reader\/$/)
  await expect(page.getByRole("heading", { name: "createReader", exact: true })).toBeVisible()
  await expect(
    page.locator("main pre").filter({ hasText: "function createReader" }).first(),
  ).toContainText("createReader")

  await page.goto("http://localhost/reference/cli/")
  await page.getByRole("link", { name: "Open the complete command catalog" }).click()
  await expect(page).toHaveURL(/\/reference\/cli\/commands\/$/)
  await expect(page.getByRole("cell", { name: /docs start \[--host/ })).toBeVisible()
  await expect(page.getByRole("cell", { name: /docs build --isolated/ })).toBeVisible()
})

test("the official rendering guide preloads the calculator on keyboard intent and mounts on activation", async ({
  page,
}) => {
  await page.goto("http://localhost/framework/rendering/")
  const calculator = page.locator('[data-docs-component="StorageEstimate"]')
  await expect(calculator).toContainText("For seven daily backups, allocate 56 GB.")
  const open = calculator.getByRole("button")
  await expect(open).toBeEnabled()
  const requested = page.waitForRequest((request) =>
    /storage-estimate[^/]*\.js(?:\?|$)/.test(request.url()),
  )
  await open.focus()
  await requested
  await expect(calculator.getByRole("spinbutton")).toHaveCount(0)
  await open.press("Enter")
  const days = calculator.getByRole("spinbutton", { name: /Days to retain/ })
  await expect(days).toBeFocused()
  await days.fill("3")
  await expect(calculator.locator("output")).toHaveText("24 GB")
})

test("code annotation styles follow the document during soft navigation", async ({ page }) => {
  await page.goto("http://localhost/get-started/introduction/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Introduction")
  const styles = page.locator('link[data-docs-page-style="twoslash"]')
  await expect(styles).toHaveCount(0)
  await expect(page.getByRole("button", { name: /^Search/ })).toBeEnabled()
  await page.locator("main").evaluate((main) => {
    main.dataset.navigationProbe = "ready"
    const link = document.createElement("a")
    link.href = "/site/appearance/"
    link.textContent = "Open annotated page"
    main.prepend(link)
    document.documentElement.dataset.navigationProbe = "ready"
  })
  await page.getByRole("link", { name: "Open annotated page" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-navigation-probe", "ready")
  await expect(styles).toHaveCount(1)
  await expect(page.locator("pre[data-docs-twoslash] [data-docs-type]").first()).toHaveCSS(
    "cursor",
    "help",
  )
  await page.goBack()
  await expect(page.locator("html")).toHaveAttribute("data-navigation-probe", "ready")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Introduction")
  await expect(styles).toHaveCount(0)
})

import { test, expect } from "@playwright/test"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"
import { createProject } from "create-docs-sdk"

const run = promisify(execFile)

test("the React starter switches published products and scopes search in a mounted locale", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000)
  const root = await mkdtemp(join(tmpdir(), "docs-react-products-"))
  try {
    await createProject(root, { framework: "react" })
    await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
    const put = async (relative: string, contents: string) => {
      const path = join(root, relative)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, contents)
    }
    await put(
      "docs.config.ts",
      `import { fromNavigation } from "@docs-sdk-dev/core"
export default {
  site: { url: "https://docs.example/manual", persistenceId: "react-products" },
  dimensions: {
    locale: { values: ["en", "fr"], default: "en" },
    product: { kind: "preference", values: fromNavigation("products", { role: "product" }), persistence: "local", url: false },
  },
  urls: { editions: "values", omitDefaults: true },
}`,
    )
    await put(
      "content/navigation/products.navigation.ts",
      `import { defineNavigation, nav } from "@docs-sdk-dev/core"
const section = (title, name, page) =>
  nav.group(title, [nav.group("Documents", [nav.document(page)])], { id: name, role: "section" })
export default defineNavigation([
  nav.group("Guide", [
    section({ en: "Learn", fr: "Apprendre" }, "learn", "guide/introduction"),
    section({ en: "Write", fr: "Écrire" }, "write", "guide/writing"),
  ], { id: "guide", role: "product" }),
  nav.group({ en: "Reference", fr: "Référence" }, [
    section({ en: "Help", fr: "Aide" }, "help", "reference/help"),
  ], { id: "reference", role: "product" }),
])`,
    )
    await put(
      "content/guide/@locale=fr/introduction.md",
      "# Guide français\n\nConfigurer la console.",
    )
    await put("content/guide/@locale=fr/writing.md", "# Écrire une page\n\nRédiger du contenu.")
    await put(
      "content/reference/help.md",
      "---\ndimensions: { locale: en }\n---\n# Help\n\nUse the console.",
    )
    await put("content/reference/@locale=fr/help.md", "# Aide française\n\nConfigurer la console.")
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", PORT: "0" }
    await run(process.execPath, [resolve("packages/cli/dist/cli.js"), "prepare-web"], {
      cwd: root,
      env,
    })
    await run(process.execPath, ["build.mjs"], { cwd: root, env })
    const server = spawn(process.execPath, ["server.mjs"], {
      cwd: root,
      env,
      stdio: ["ignore", "pipe", "inherit"],
    })
    const stopped = once(server, "exit")
    try {
      const lines = createInterface({ input: server.stdout })
      const [line] = await Promise.race([
        once(lines, "line") as Promise<[string]>,
        stopped.then(([code]) => {
          throw new Error(`React starter exited with ${code}.`)
        }),
      ])
      lines.close()
      const origin = /http:\/\/localhost:\d+/.exec(line)?.[0]
      expect(origin).toBeTruthy()
      const mount = origin! + "/manual"
      const guide = "/fr/guide/introduction/"
      const reference = "/fr/reference/help/"
      const staticContext = await browser.newContext({ javaScriptEnabled: false })
      try {
        const staticPage = await staticContext.newPage()
        await staticPage.goto(mount + guide)
        await staticPage.locator(".bar [data-docs-products-fallback] summary").click()
        const nativeLink = staticPage.getByRole("link", { name: "Référence" })
        await expect(nativeLink).toHaveAttribute("href", "/manual" + reference)
        await nativeLink.click()
        await expect(staticPage.getByRole("heading", { name: "Aide française" })).toBeVisible()
      } finally {
        await staticContext.close()
      }

      await page.goto(mount + guide)
      const sections = page.getByRole("navigation", { name: "Sections de la documentation" })
      await expect(sections.getByRole("link", { name: "Apprendre" })).toHaveAttribute(
        "aria-current",
        "page",
      )
      await expect(sections.getByRole("link", { name: "Écrire" })).toHaveAttribute(
        "href",
        "/manual/fr/guide/writing/",
      )
      await expect(
        page
          .getByRole("navigation", { name: "Documentation" })
          .getByRole("link", { name: "Aide française" }),
      ).toHaveCount(0)

      const search = page.getByRole("button", { name: "Rechercher dans la documentation" })
      await expect(search).toBeVisible()
      await expect(page.locator(".bar button[data-slot=navigation-menu-trigger]")).toBeVisible()
      await page.keyboard.press("ControlOrMeta+k")
      const dialog = page.getByRole("dialog", { name: "Rechercher dans la documentation" })
      const filter = dialog.getByRole("button", { name: "Guide" })
      await expect(filter).toHaveAttribute("aria-pressed", "true")
      await dialog.getByRole("combobox").fill("console")
      await expect(dialog.getByRole("option", { name: /Guide français/ })).toBeVisible()
      await expect(dialog.getByRole("option", { name: /Aide française/ })).toHaveCount(0)
      await filter.click()
      await expect(filter).toHaveAttribute("aria-pressed", "false")
      await expect(dialog.getByRole("option", { name: /Aide française/ })).toBeVisible()
      await expect(dialog.getByRole("option", { name: /^Help/ })).toHaveCount(0)
      await page.keyboard.press("Escape")

      const switcher = page.getByRole("button", { name: "Produit Guide" })
      await switcher.press("ArrowDown")
      await page.getByRole("link", { name: "Référence" }).click()
      await expect(page).toHaveURL(mount + reference)
      await expect(
        page
          .getByRole("navigation", { name: "Sections de la documentation" })
          .getByRole("link", { name: "Aide" }),
      ).toHaveAttribute("aria-current", "page")
      await expect
        .poll(() => page.evaluate(() => JSON.stringify({ ...localStorage })))
        .toContain("products/reference")
      await page.goto(mount + guide)
      await expect(page.locator("[data-docs-mobile-resume-product]")).toHaveAttribute(
        "href",
        "/manual" + reference,
      )

      await page.setViewportSize({ width: 460, height: 760 })
      await page.locator(".nav-mobile > summary").click()
      const mobile = page.locator(".nav-mobile")
      await expect(
        mobile
          .getByRole("navigation", { name: "Sections de la documentation" })
          .getByRole("link", { name: "Écrire" }),
      ).toBeVisible()
      await mobile.getByRole("button", { name: "Produit Guide" }).click()
      await expect(mobile.getByRole("link", { name: "Référence" })).toBeVisible()
    } finally {
      server.kill()
      await stopped
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

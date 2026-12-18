import { expect, test } from "@playwright/test"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { promisify } from "node:util"
import { createProject } from "../packages/create/src/index.ts"
import { servePreview } from "../packages/site/src/dev.ts"

for (const renderer of ["solid", "react"] as const) {
  test(`the generated ${renderer} Site ships a customizable static home`, async ({ page }) => {
    test.setTimeout(150_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/landing-site-"))
    let preview: Awaited<ReturnType<typeof servePreview>> | undefined
    try {
      await createProject(root, { renderer })
      await symlink(resolve("node_modules"), resolve(root, "node_modules"), "dir")
      const home = resolve(root, "content/pages/index.tsx")
      const source = await readFile(home, "utf8")
      expect(source).not.toContain("previews:")
      for (const layout of ["poster", "index"]) {
        await writeFile(
          resolve(root, `content/pages/${layout}-design.tsx`),
          source
            .replace('layout: "mark"', `layout: "${layout}"`)
            .replace('id: "landing"', `id: "${layout}-home"`)
            .replace('route: "/"', `route: "/${layout}-design/"`)
            .replaceAll('href: "./guide/', 'href: "/guide/')
            .replace("  actions:", '  height: 680, visual: "none",\n  actions:'),
        )
      }
      await writeFile(
        home,
        source.replace(
          /return (<div data-docs-islands-landing=.*\/>)/,
          "return <>$1<section><h2>Community</h2></section></>",
        ),
      )
      const withPreviews = source
        .replace('layout: "mark",', "")
        .replaceAll('href: "./guide/', 'href: "/guide/')
        .replace(
          "  actions:",
          `  previews: {
        desktop: { src: "/desktop.svg", alt: "Desktop preview" },
        mobile: { src: "/mobile.svg", alt: "Mobile preview" },
      },
      actions:`,
        )
      for (const [route, entrance] of [
        ["custom", true],
        ["still", false],
      ] as const) {
        await writeFile(
          resolve(root, `content/pages/${route}.tsx`),
          withPreviews
            .replace('id: "landing"', `id: "${route}-home"`)
            .replace('route: "/"', `route: "/${route}/"`)
            .replace("  actions:", `  entrance: ${entrance},\n  actions:`),
        )
      }
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="green"/></svg>'
      await mkdir(resolve(root, "public"))
      await Promise.all(
        ["desktop", "mobile"].map((name) => writeFile(resolve(root, "public", name + ".svg"), svg)),
      )
      await promisify(execFile)(process.execPath, [
        resolve("packages/cli/dist/cli.js"),
        "build",
        "--root",
        root,
      ])
      const published = resolve(root, "dist/site")
      const homeHtml = await readFile(resolve(published, "index.html"), "utf8")
      expect(homeHtml).toContain('data-layout="mark"')
      expect(homeHtml).not.toContain("data-landing-entering")
      const stillHtml = await readFile(resolve(published, "still/index.html"), "utf8")
      expect(stillHtml).not.toContain("data-landing-entering")
      const guide = await readFile(resolve(published, "guide/introduction/index.html"), "utf8")
      expect(guide).not.toContain("data-docs-islands-landing")
      preview = await servePreview(root, { port: 0 })
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.emulateMedia({ reducedMotion: "no-preference" })
      for (const layout of ["mark", "poster", "index"]) {
        await page.goto(
          new URL(layout === "mark" ? "/" : "/" + layout + "-design/", preview.url).href,
        )
        const region = page.locator(".landing-composition")
        await expect(region).toHaveAttribute("data-layout", layout)
        await expect(region.getByRole("heading", { level: 1 })).toBeVisible()
        await expect(region.getByRole("link")).toHaveCount(3)
        await expect(region.locator("canvas")).toHaveCount(layout === "mark" ? 1 : 0)
        if (layout === "mark") {
          const extra = page.getByRole("heading", { name: "Community" })
          await expect(extra).not.toBeInViewport()
          await extra.scrollIntoViewIfNeeded()
          await expect(extra).toBeInViewport()
        }
        if (layout !== "mark") await expect(region).toHaveCSS("min-height", "680px")
        if (layout === "index") {
          const row = region.getByRole("link", { name: /Project structure/ })
          await expect(row).toContainText("Find your pages and assets.")
          await row.focus()
          await page.keyboard.press("Enter")
          await expect(page).toHaveURL(
            new URL("/guide/introduction/#project-structure", preview.url).href,
          )
        }
      }
      await page.goto(new URL("/still/", preview.url).href)
      await expect(page.locator(".landing-stage-desktop")).toHaveCSS("animation-name", "none")
      await page.addInitScript(() => {
        document.addEventListener("animationstart", (event) => {
          if (event.animationName === "landing-island-entrance") {
            document.documentElement.dataset.landingPlayed = ""
          }
        })
      })
      await page.goto("about:blank")
      await page.goto(new URL("/custom/", preview.url).href)
      const hero = page.getByRole("region", { name: "Documentation" })
      await expect(page.locator("html")).toHaveAttribute("data-landing-played", "")
      await page.reload()
      await expect(page.locator("html")).toHaveAttribute("data-landing-played", "")
      await expect(hero.getByRole("heading", { level: 1 })).toBeVisible()
      await expect(hero.getByRole("img")).toHaveCount(2)
      const desktop = hero.getByRole("img", { name: "Desktop preview" })
      const mobile = hero.getByRole("img", { name: "Mobile preview" })
      await expect(desktop).toHaveCSS("background-image", /desktop\.svg/)
      await expect(desktop).toBeVisible()
      await expect(mobile).toBeVisible()
      await page.setViewportSize({ width: 900, height: 900 })
      await expect(desktop).toBeVisible()
      await expect(mobile).toHaveCount(0)
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(desktop).toHaveCount(0)
      await expect(mobile).toBeVisible()
      await page.reload()
      await expect(hero.locator(".landing-intro")).toHaveCSS("animation-name", "none")
      await expect(page.locator("html")).not.toHaveAttribute("data-landing-played")
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
      await hero.getByRole("link", { name: "Introduction" }).click()
      await expect(page).toHaveURL(new URL("/guide/introduction/", preview.url).href)
    } finally {
      await preview?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}

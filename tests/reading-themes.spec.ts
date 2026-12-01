import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

const article = `---
description: "Install and test the sample site."
---
# Getting started

Read and build the sample documentation.

## Set up with an agent

\`\`\`text title="Prompt for your agent"
Set up Docs SDK for this project's documentation.
Use Node 22.12 or later.
\`\`\`

${"Create the documentation project before running the commands.\n\n".repeat(18)}
## Start locally

\`\`\`sh title="Install and run"
bun install --frozen-lockfile
bun run dev
\`\`\`

${"Start the server and open the generated documentation.\n\n".repeat(18)}
## Verify

${"Verify the artifact exists and the site is reachable.\n\n".repeat(18)}
`

async function preview(preset: "archive" | "scrub", work: (url: string) => Promise<void>) {
  const root = await mkdtemp(resolve(".docs-sdk/reading-theme-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await writeFile(resolve(root, "content/pages/guide/start.md"), article)
    await writeFile(resolve(root, "content/pages/guide/reference.md"), "# Reference\n\nReference material.\n")
    if (preset === "archive") {
      const headings = Array.from({ length: 14 }, (_, index) => `## Authoring section ${index + 1}\n\nEdit the page and review the output.`)
      const command = 'Run `docs mdx-inspect \'{"file":"content/pages/guide/authoring.mdx","limit":20}\'`.'
      await writeFile(resolve(root, "content/pages/guide/authoring.md"), `# Authoring\n\nRead the authoring guide. ${command}\n\n${headings.join("\n\n")}\n`)
      await writeFile(resolve(root, "content/pages/guide/versions.md"), "# Versions and languages\n\nVersions and languages.\n")
    }
    await writeFile(resolve(root, "docs.config.ts"),
      `export default { site: { title: "Docs SDK", theme: { preset: "${preset}" } } }`)
    server = await serveDev(root, { port: 0, log() {} })
    await work(server.url)
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
}

test("Archive connects real folder tabs, article outline and code caption", async ({ page, context, browser }) => {
  await preview("archive", async url => {
    try {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(url).origin })
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(new URL("guide/start/", url).href)
      const drawer = page.locator(".archive-drawer")
      await expect(drawer.getByRole("link", { name: "Getting started" })).toHaveAttribute("aria-current", "page")
      const index = page.locator(".archive-front [data-reading-index]")
      const pull = index.locator("summary")
      await pull.press("Enter")
      await expect(index).toHaveAttribute("open")
      await pull.press("Escape")
      await expect(index).not.toHaveAttribute("open")
      const chapters = page.getByRole("navigation", { name: "On this page" })
      await chapters.getByRole("link", { name: "Start locally" }).click()
      await expect(chapters.getByRole("link", { name: "Start locally" })).toHaveAttribute("aria-current", "location")
      const code = page.locator("figure").filter({ hasText: "Prompt for your agent" })
      await expect(code.locator("figcaption")).toHaveCSS("border-bottom-width", "1px")
      await code.getByRole("button", { name: "Copy" }).press("Enter")
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe("Set up Docs SDK for this project's documentation.\nUse Node 22.12 or later.\n")
      await page.evaluate(() => { document.body.dataset.readingSession = "preserved" })
      await drawer.getByRole("link", { name: "Reference" }).click()
      await expect(page.getByRole("heading", { name: "Reference", exact: true })).toBeVisible()
      await expect(page.locator("body")).toHaveAttribute("data-reading-session", "preserved")
      await expect(drawer.getByRole("link", { name: "Reference" })).toHaveAttribute("aria-current", "page")
      await page.setViewportSize({ width: 545, height: 795 })
      await page.goto(new URL("guide/authoring/", url).href)
      const heading = page.getByRole("heading", { name: "Authoring", level: 1 })
      const mobileOutline = page.locator(".archive-contents")
      await expect(heading).toBeVisible()
      expect((await heading.boundingBox())!.y).toBeLessThan(300)
      await expect(mobileOutline).not.toHaveAttribute("open")
      expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBe(545)
      const selectedHeight = (await drawer.locator(".archive-folders [aria-current=page]").boundingBox())!.height
      for (const tab of await drawer.locator(".archive-folders a:not([aria-current])").all())
        expect((await tab.boundingBox())!.height).toBeLessThan(selectedHeight)
      await mobileOutline.locator("summary").press("Enter")
      await expect(mobileOutline.getByRole("link")).toHaveCount(14)
      await mobileOutline.getByRole("link", { name: "Authoring section 14", exact: true }).click()
      await expect(page).toHaveURL(/#authoring-section-14$/)
      await expect(mobileOutline).not.toHaveAttribute("open")
      await page.emulateMedia({ colorScheme: "dark" })
      await expect(page.locator(".layout")).toHaveCSS("--docs-color-canvas", "#25292e")
      const staticContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
      try {
        const mobile = await staticContext.newPage()
        await mobile.goto(new URL("guide/start/", url).href)
        await mobile.locator(".archive-contents summary").press("Enter")
        await expect(mobile.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Start locally" })).toBeVisible()
        await mobile.locator(".archive-drawer").getByRole("link", { name: "Reference" }).press("Enter")
        await expect(mobile.getByRole("heading", { name: "Reference", exact: true })).toBeVisible()
        expect(await mobile.locator("html").evaluate(element => element.scrollWidth)).toBe(390)
        await mobile.setViewportSize({ width: 320, height: 720 })
        expect(await mobile.locator("html").evaluate(element => element.scrollWidth)).toBe(320)
      } finally {
        await staticContext.close()
      }
    } finally {
      await context.close()
    }
  })
})

test("Scrub previews real code while moving the handle and commits chapter navigation", async ({ page, context, browser }) => {
  await preview("scrub", async url => {
    try {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(new URL("guide/start/?agent=1", url).href)
      const track = page.locator(".scrub-index")
      const chapters = track.getByRole("navigation", { name: "On this page" })
      expect(await chapters.getByRole("link").allTextContents()).toEqual(["Set up with an agent", "Start locally", "Verify"])
      await expect(chapters.getByRole("link", { name: "Set up with an agent" })).toHaveAttribute("aria-current", "location")
      const slider = track.getByRole("slider", { name: "On this page" })
      await expect(slider).toBeVisible()
      const handle = track.locator('[data-slot="slider-thumb"]')
      const rail = track.locator('[data-slot="slider-track"]')
      const start = (await handle.boundingBox())!
      const positions = (await rail.boundingBox())!
      await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
      await page.mouse.down()
      await page.mouse.move(positions.x + positions.width / 2, start.y + start.height / 2, { steps: 5 })
      await expect(track.locator(".scrub-excerpt")).toContainText("bun install --frozen-lockfile")
      await expect(page).not.toHaveURL(/#start-locally$/)
      await page.mouse.up()
      await expect(page).toHaveURL(/#start-locally$/)
      await expect(chapters.getByRole("link", { name: "Start locally" })).toHaveAttribute("aria-current", "location")
      await slider.press("ArrowRight")
      await expect(page).toHaveURL(/#verify$/)
      await expect(slider).toHaveAttribute("aria-valuetext", "Verify")
      const result = await page.evaluate(() => (window as unknown as {
        docsAgent: { act(input: unknown): Promise<{ ok: boolean }> }
      }).docsAgent.act({ steps: [{ ref: "On this page", action: "setValue", args: [0] }] }))
      expect(result.ok).toBe(true)
      await expect(page).toHaveURL(/#set-up-with-an-agent$/)
      await track.locator("nav").getByRole("link", { name: "Start locally" }).click()
      await expect(page).toHaveURL(/#start-locally$/)
      await page.locator(".bar [data-reading-index] > summary").click()
      await page.getByRole("link", { name: "Reference", exact: true }).click()
      await expect(page.getByRole("heading", { name: "Reference", exact: true })).toBeVisible()
      await expect(track.getByRole("slider")).toHaveCount(0)
      await page.goBack()
      await expect(slider).toHaveAttribute("aria-valuetext", "Start locally")
      await page.setViewportSize({ width: 390, height: 844 })
      expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBe(390)
      await page.setViewportSize({ width: 320, height: 720 })
      expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBe(320)
      const staticContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
      try {
        const mobile = await staticContext.newPage()
        await mobile.goto(new URL("guide/start/", url).href)
        await mobile.getByRole("link", { name: "Start locally" }).press("Enter")
        await expect(mobile).toHaveURL(/#start-locally$/)
      } finally {
        await staticContext.close()
      }
    } finally {
      await context.close()
    }
  })
})

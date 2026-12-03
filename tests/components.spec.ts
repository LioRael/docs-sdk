import { test, expect } from "@playwright/test"
import { cp, mkdtemp, readFile, rm } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

test("project components read as their projection without scripts and mount as islands with them", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  const root = await mkdtemp(resolve(".docs-sdk/components-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  const staticContext = await browser.newContext({ javaScriptEnabled: false })
  try {
    await cp(resolve("tests/fixtures/components-site"), root, { recursive: true })
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
    const markdown = await readFile(resolve(root, "dist/site/content/guide/start/index.md"), "utf8")
    expect(markdown).toContain("## Retry window *Since 0.4*")
    expect(markdown).toContain("Each click counts one **retry**.\n\nRetries: 3.")
    expect(markdown).not.toContain("<Counter")
    expect(await readFile(resolve(root, "dist/site/llms-full.txt"), "utf8")).toContain(
      "Retries: 3.",
    )
    server = await serveDev(root, { port: 0, log() {} })
    const url = new URL("/guide/start/", server.url).href

    const staticPage = await staticContext.newPage()
    await staticPage.goto(url)
    await expect(staticPage.locator('[data-docs-component="Since"]')).toHaveText("Since 0.4")
    await expect(staticPage.locator('[data-docs-component="Counter"]')).toContainText("Retries: 3.")
    await expect(staticPage.locator('[data-server-preview="counter"]')).toContainText("Retries: 3.")
    await expect(staticPage.locator('[data-server-preview="toggle"]')).toContainText(
      "Networks drop requests.",
    )
    for (const slot of await staticPage.locator("[data-docs-children]").all())
      await expect(slot).toBeHidden()
    await expect(staticPage.locator('[data-docs-component="Toggle"]')).toContainText(
      "Networks drop requests.",
    )
    expect(markdown).toContain("**Why retry?**\n\nNetworks **drop** requests.")
    await expect(staticPage.locator('[data-docs-component="Tally"]')).toContainText("Votes: 2.")
    await expect(staticPage.locator('[data-docs-component="Reveal"]')).toContainText(
      "Votes shape the roadmap.",
    )
    expect(markdown).toContain("Each vote counts one **voice**.\n\nVotes: 2.")
    expect(markdown).toContain("**Why vote?**\n\nVotes **shape** the roadmap.")

    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.goto(url)
    const activate = page.getByRole("button", { name: "Open Counter" })
    await expect(page.getByRole("button", { name: "Retries: 3" })).toHaveCount(0)
    await activate.focus()
    await activate.press("Enter")
    const button = page.getByRole("button", { name: "Retries: 3" })
    await expect(button).toBeFocused()
    await expect(page.locator("[data-server-preview]")).toHaveCount(0)
    await expect(page.locator(".counter-note")).toHaveText("Each click counts one retry.")
    await expect(page.locator(".counter-note strong")).toHaveText("retry")
    await button.click()
    await expect(page.getByRole("button", { name: "Retries: 4" })).toBeVisible()
    await expect(page.locator('[data-docs-component="Since"]')).toHaveText("Since 0.4")
    // A React island on the same page, with a local JSX module it imports compiled for React too.
    const toggle = page.getByRole("button", { name: "Why retry?" })
    await expect(toggle).toHaveAttribute("aria-expanded", "false")
    await expect(page.locator(".toggle-label")).toHaveText("Why retry?")
    await toggle.click()
    await expect(page.locator(".toggle-body")).toHaveText("Networks drop requests.")
    await expect(page.locator(".toggle-body strong")).toHaveText("drop")
    // A Vue single-file component, with a local component it imports, and its children in the default slot.
    const votes = page.getByRole("button", { name: "Votes: 2" })
    await expect(votes).toBeVisible()
    await expect(page.locator(".tally-label")).toHaveText("Votes")
    await expect(page.locator(".tally-note strong")).toHaveText("voice")
    await votes.click()
    await expect(page.getByRole("button", { name: "Votes: 3" })).toBeVisible()
    // A Svelte 5 component, rendering its children snippet, which survives closing and reopening.
    const reveal = page.getByRole("button", { name: "Why vote?" })
    await expect(reveal).toHaveAttribute("aria-expanded", "false")
    await reveal.click()
    await expect(page.locator(".reveal-body")).toHaveText("Votes shape the roadmap.")
    await reveal.click()
    await expect(page.locator(".reveal-body")).toHaveCount(0)
    await reveal.click()
    await expect(page.locator(".reveal-body strong")).toHaveText("shape")
    await page.goto(url + "?agent=1")
    await page.waitForFunction(() => "docsAgent" in window)
    await expect(page.getByRole("button", { name: "Open Counter" })).toBeVisible()
    const denied = await page.evaluate(() =>
      (
        window as unknown as { docsAgent: { act(request: unknown): Promise<{ ok: boolean }> } }
      ).docsAgent.act({
        steps: [{ ref: "Open Counter", action: "press" }],
      }),
    )
    expect(denied.ok).toBe(false)
    const navigation = await page.evaluate(() => {
      const bridge = (
        window as unknown as {
          docsAgent: {
            navigation: {
              list(): { href: string }[]
              open(href: string): { ok: boolean }
            }
          }
        }
      ).docsAgent.navigation
      return { targets: bridge.list(), unknown: bridge.open("https://unavailable.invalid/") }
    })
    expect(navigation.targets.length).toBeGreaterThan(0)
    expect(navigation.unknown.ok).toBe(false)
    await expect(page.getByRole("button", { name: "Open Counter" })).toBeVisible()
    await activate.click()
    const settings = page.getByRole("button", { name: "Counter settings" })
    await expect(settings).toHaveAttribute("aria-expanded", "false")
    const custom = await page.evaluate(() => {
      const bridge = (
        window as unknown as {
          docsAgent: ReturnType<typeof import("@ui-sdk/solid/agent").createAgent>
        }
      ).docsAgent
      const settings = bridge.snapshot().find((item) => item.label === "Counter settings")!
      return bridge.act({ steps: [{ ref: settings.ref, action: "setOpen", args: [true] }] })
    })
    expect(custom.ok).toBe(false)
    await expect(settings).toHaveAttribute("aria-expanded", "false")
    await settings.click()
    await expect(settings).toHaveAttribute("aria-expanded", "true")
    await page.evaluate(() =>
      window.addEventListener("counter-disposed", () => {
        document.documentElement.dataset.counterDisposed = "true"
      }),
    )
    await page.locator('#body a[href="/guide/next/"]').click()
    await expect(page).toHaveURL(/\/guide\/next\//)
    await expect(page.locator("html")).toHaveAttribute("data-counter-disposed", "true")
    await expect(page.locator("[data-docs-component-root]")).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await staticContext.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

import { test, expect, type Page } from "@playwright/test"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { execFileSync } from "node:child_process"
import { serveStudio } from "../packages/cli/dist/studio.js"
import { buildClient } from "../packages/site/src/workbench-compile.ts"

const source =
  "# Start\n\nInstall the SDK.\n\n```sh\nnpm install orchard@1.0.0\n```\n\nUse `Query.from` to choose a collection.\n"
const config = 'export default {site:{title:"Orchard"}}\n'
async function fixture(page: Page, permissions = false, markdown = source) {
  test.setTimeout(120_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/studio-"))
  const file = join(root, "content/pages/guide/start.md")
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Studio",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root },
    )
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(file, markdown)
  await writeFile(join(root, "docs.config.ts"), config)
  await writeFile(join(root, "package.json"), '{"name":"orchard","version":"1.0.0"}')
  await writeFile(join(root, "api.ts"), "export interface Query { from:string }")
  git("init", "-q")
  git("add", ".")
  git("commit", "-qm", "original")
  await writeFile(join(root, "package.json"), '{"name":"orchard","version":"1.1.0"}')
  await writeFile(join(root, "api.ts"), "export interface Query { collection:string }")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  if (permissions) {
    const command = [process.execPath, "-e", "process.exit(17)"]
    await writeFile(
      join(root, "docs.autopilot.json"),
      JSON.stringify({
        schemaVersion: 1,
        mode: "sdk",
        include: ["content"],
        agent: { command },
        checks: [command],
      }),
    )
  }
  const server = await serveStudio(root, {
    port: 0,
    agent: permissions,
    allowExecute: permissions,
    log() {},
  })
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  return {
    root,
    file,
    server,
    url: new URL("/__docs/studio", server.url).href,
    async close() {
      await page.close()
      await server.close()
      await rm(root, { recursive: true, force: true })
      expect(errors).toEqual([])
    },
  }
}

test("Studio asks for agent and command permissions again after dismissing a review", async ({
  page,
}) => {
  const { url, close } = await fixture(page, true)
  try {
    await page.goto(url)
    const open = page.getByRole("button", { name: "New run" })
    await open.click()
    const dialog = page.getByRole("dialog")
    const boxes = dialog.getByRole("checkbox")
    await expect(boxes).toHaveCount(3)
    for (const box of await boxes.all()) {
      await expect(box).not.toBeChecked()
      await box.click()
      await expect(box).toBeChecked()
    }
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await open.click()
    await expect(boxes).toHaveCount(3)
    for (const box of await boxes.all()) await expect(box).not.toBeChecked()
    const request = page.waitForRequest(
      (req) =>
        req.url().endsWith("/__docs/workbench/studio") && req.postDataJSON().action === "run",
    )
    await dialog.getByRole("button", { name: "Start review" }).click()
    expect((await request).postDataJSON()).toEqual({ action: "run", params: {} })
    await expect(page.getByRole("alert")).toContainText("A check failed")
    await page.getByRole("button", { name: "Overview", exact: true }).click()
    await expect(page.getByText("Project checks", { exact: true })).toBeVisible()
    await expect(page.getByText("skipped", { exact: true })).toBeVisible()
  } finally {
    await close()
  }
})

test("Studio reviews tracked code, applies and undoes a checked draft, and keeps local capabilities behind the host", async ({
  page,
}) => {
  const { server, url, file, close } = await fixture(page)
  try {
    const origin = new URL(server.url).origin
    const api = origin + "/__docs/workbench/studio"
    const post = (action: string, params: unknown, from = origin) =>
      page.request.post(api, { headers: { origin: from }, data: { action, params } })
    expect((await post("run", {}, "https://untrusted.example")).status()).toBe(403)
    for (const input of [
      { agent: true },
      { allowExecute: true },
      { proposal: {} },
      { code: ["../other"] },
    ]) {
      expect((await post("run", input)).status()).toBe(400)
    }
    expect((await post("docs.build", {})).status()).toBe(400)
    const response = await page.goto(url)
    expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'")
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
    await page.getByRole("button", { name: "New run" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("textbox", { name: "Request" }).fill("Review the release")
    await dialog.getByRole("textbox", { name: "Git baseline" }).fill("HEAD")
    await dialog.getByRole("button", { name: "Start review" }).click()
    await expect(page.getByRole("heading", { name: "Changes" })).toBeVisible({ timeout: 20_000 })
    await expect(page.locator(".diff mark")).toHaveText([
      "npm install orchard@1.0.0",
      "npm install orchard@1.1.0",
    ])
    expect(await readFile(file, "utf8")).toBe(source)
    await page.getByRole("button", { name: "View findings" }).click()
    await expect(page.getByText(/No mention of Query.collection/)).toBeVisible()
    await expect(page.getByText(/Review Query.from/)).toBeVisible()
    await page.getByText(/Query.from · .*api.ts/).click()
    await expect(page.locator(".evidence pre").first()).toContainText("from: string")
    await expect(page.getByRole("button", { name: "Inbox 1" })).toBeVisible()
    await page.getByRole("combobox", { name: "Severity" }).click()
    await page.getByRole("option", { name: "Warnings (1)" }).click()
    await expect(page.getByText(/No mention of Query.collection/)).toHaveCount(0)
    await page.getByRole("button", { name: "Open page", exact: true }).click()
    const editor = page.getByRole("textbox", { name: "Page source" })
    await expect(editor).toBeFocused()
    await expect
      .poll(() =>
        editor.evaluate((node: HTMLTextAreaElement) =>
          node.value.slice(node.selectionStart, node.selectionEnd),
        ),
      )
      .toBe("Use `Query.from` to choose a collection.")
    await expect(editor).toHaveValue(source)
    await page.getByRole("button", { name: "Overview", exact: true }).click()
    await page.getByRole("button", { name: "Browse errors and warnings · 1" }).click()
    await page.getByRole("button", { name: "Review changes" }).click()
    await page.getByRole("button", { name: "Apply changes" }).click()
    await page.getByRole("button", { name: "Cancel" }).click()
    expect(await readFile(file, "utf8")).toBe(source)
    await page.getByRole("button", { name: "Apply changes" }).click()
    await page.getByRole("button", { name: "Write files" }).click()
    await expect(page.getByRole("status")).toContainText("Saved reviewed files")
    expect(await readFile(file, "utf8")).toBe(source.replace("1.0.0", "1.1.0"))
    await page.getByRole("button", { name: "Revert changes" }).click()
    await page.getByRole("button", { name: "Restore originals" }).click()
    await expect(page.getByRole("status")).toContainText("Restored original files")
    expect(await readFile(file, "utf8")).toBe(source)
    await page.getByRole("button", { name: "Runs", exact: true }).click()
    await expect(page.getByText("reverted", { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByText("Review the release")).toBeVisible()
    await page.setViewportSize({ width: 375, height: 780 })
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
    await expect(page.getByRole("combobox", { name: "Studio view" })).toBeVisible()
    expect(
      await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth),
    ).toBe(true)
  } finally {
    await close()
  }
})

test("opening a finding reveals its wrapped source line in a long page", async ({ page }) => {
  const paragraph = "这是需要换行的段落。".repeat(20) + "\r\n\r\n"
  const target = "Use `Query.from` to choose a collection."
  const markdown =
    "# Start\r\n\r\n" + paragraph.repeat(18) + target + "\r\n\r\n" + paragraph.repeat(18)
  const { url, file, close } = await fixture(page, false, markdown)
  try {
    await page.goto(url)
    await page.getByRole("button", { name: "New run" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("textbox", { name: "Git baseline" }).fill("HEAD")
    await dialog.getByRole("button", { name: "Start review" }).click()
    await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole("button", { name: "Review changes" })).toHaveCount(0)
    await page.getByRole("button", { name: "Open page", exact: true }).click()
    const editor = page.getByRole("textbox", { name: "Page source" })
    await expect(editor).toBeFocused()
    const result = await editor.evaluate((node: HTMLTextAreaElement) => ({
      selected: node.value.slice(node.selectionStart, node.selectionEnd),
      center: node.scrollTop + node.clientHeight / 2,
      height: node.scrollHeight,
      viewport: node.clientHeight,
    }))
    expect(result.selected).toBe(target)
    expect(result.height).toBeGreaterThan(3 * result.viewport)
    expect(Math.abs(result.center - result.height / 2)).toBeLessThan(result.viewport / 3)
    expect(await readFile(file, "utf8")).toBe(markdown)
  } finally {
    await close()
  }
})

test("Studio saves reviewed source, creates and moves a page, then builds native files without Studio assets", async ({
  page,
}) => {
  const { url, root, file, close } = await fixture(page)
  try {
    await page.goto(url + "#pages")
    const editor = page.getByRole("textbox", { name: "Page source" })
    await expect(editor).toHaveValue(source)
    const changed = source.replace("Install", "Set up")
    await editor.fill(changed)
    await page.getByRole("button", { name: "Visual editor" }).click()
    await expect(page.getByRole("alert")).toContainText("Save or discard")
    await page.getByRole("button", { name: "Dismiss" }).click()
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByText("Preview ready.")).toBeVisible()
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    await expect(page.getByText("Saved content/pages/guide/start.md")).toBeVisible()
    expect(await readFile(file, "utf8")).toBe(changed)
    await page.getByRole("button", { name: "New page" }).click()
    await page.getByRole("textbox", { name: "Page path" }).fill("guide/next")
    await page.getByRole("textbox", { name: "Page title" }).fill("Next steps")
    await page.getByRole("button", { name: "Review files" }).click()
    await page.getByRole("button", { name: "Create page" }).click()
    await expect(editor).toHaveValue("# Next steps\n")
    const next = join(root, "content/pages/guide/next.md")
    await page.getByRole("button", { name: "Archive page", exact: true }).click()
    await expect(page.getByText("/guide/next/", { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Archive reviewed page" }).click()
    await page.getByRole("button", { name: "Remove source" }).click()
    await expect(editor).toHaveValue(changed)
    await expect(readFile(next, "utf8")).rejects.toThrow(/ENOENT/)
    await page.reload()
    await expect(editor).toHaveValue(changed)
    await page.getByRole("button", { name: "Archived pages" }).click()
    await page.getByRole("button", { name: "Restore page" }).click()
    await page.getByRole("button", { name: "Restore file" }).click()
    await expect(editor).toHaveValue("# Next steps\n")
    expect(await readFile(next, "utf8")).toBe("# Next steps\n")
    await page.getByRole("button", { name: "Move page" }).click()
    await page.getByRole("textbox", { name: "Page path" }).fill("guide/advanced")
    await page.getByRole("button", { name: "Review files" }).click()
    await page.getByRole("button", { name: "Apply move" }).click({ timeout: 8000 })
    await expect(editor).toHaveValue(/Next steps/)
    const moved = join(root, "content/pages/guide/advanced.md")
    await expect.poll(() => readFile(moved, "utf8").catch(() => "")).toContain("Next steps")
    await page.getByRole("button", { name: "Build site" }).click()
    await page.getByRole("button", { name: "Build locally" }).click()
    await expect(page.getByText(/Built 2 documents/)).toBeVisible({ timeout: 20_000 })
    const html = await readFile(join(root, "dist/site/guide/start/index.html"), "utf8")
    expect(html).toContain("Set up the SDK.")
    expect(html).not.toContain("/__docs/studio")
    expect(html).not.toContain("/__docs/workbench")
  } finally {
    await close()
  }
})

test("Studio drives the existing live theme and layout tools on three viewport widths", async ({
  page,
}) => {
  const { root, url, server, close } = await fixture(page)
  try {
    await page.goto(url + "#preview")
    const preview = page.frameLocator("iframe")
    await expect(preview.getByRole("heading", { name: "Start", exact: true })).toBeVisible()
    for (const [name, width] of [
      ["Desktop", 1280],
      ["Tablet", 820],
      ["Phone", 390],
    ] as const) {
      await page.getByRole("radio", { name }).click()
      await expect(page.locator("iframe")).toHaveCSS("width", width + "px")
      expect(await preview.locator("html").evaluate((element) => element.clientWidth)).toBe(width)
    }
    await page.getByRole("button", { name: "Theme", exact: true }).click()
    const panel = preview.getByRole("dialog", { name: "Theme" })
    const font = panel.getByRole("textbox", { name: "Body font" })
    await font.fill("Georgia,serif")
    await expect(panel.getByRole("button", { name: "Save" })).toBeEnabled()
    const path = join(root, "docs.config.ts")
    expect(await readFile(path, "utf8")).toBe(config)
    await page.getByRole("button", { name: "Pages", exact: true }).click()
    await expect(page.getByRole("alert")).toContainText("Save or discard")
    const built = server.next()
    await panel.getByRole("button", { name: "Save" }).click()
    expect((await built).type).toBe("built")
    expect(await readFile(path, "utf8")).toContain("Georgia,serif")
    await page.getByRole("radio", { name: "Fit" }).click()
    await page.getByRole("button", { name: "Layout" }).click()
    await expect(preview.getByRole("dialog", { name: "Config", exact: true })).toBeVisible()
    await expect(preview.getByRole("tablist", { name: "Configuration editor" })).toBeVisible()
    await page.getByRole("button", { name: "Config source" }).click()
    await expect(preview.getByRole("textbox", { name: "docs.config.ts" })).toHaveValue(
      /Georgia,serif/,
    )
  } finally {
    await close()
  }
})

test("the UI SDK agent can find Studio controls and needs approval for a build", async ({
  page,
}) => {
  const { url, root, close } = await fixture(page)
  try {
    const entry = join(root, ".docs-sdk/entry.ts")
    await writeFile(
      entry,
      'import {createAgent} from "@ui-sdk/solid/agent"; import ' +
        JSON.stringify(resolve("packages/site/assets/studio.tsx")) +
        "; window.studioAgent=createAgent()",
    )
    const body = await buildClient(entry, root)
    await page.route("**/workbench/studio.js", (route) =>
      route.fulfill({ body, contentType: "text/javascript" }),
    )
    await page.goto(url)
    await expect(page.getByRole("button", { name: "Check now" })).toBeEnabled()
    const agent = () =>
      page.evaluate(() => {
        const instance = (
          window as unknown as {
            studioAgent: { snapshot(): { component: string; label: string; offPage?: boolean }[] }
          }
        ).studioAgent
        return instance
          .snapshot()
          .filter((entry) => !entry.offPage && entry.component !== "more")
          .map((item) => item.label)
      })
    const labels = await agent()
    expect(labels).toEqual(
      expect.arrayContaining(["Check now", "New run", "Build site", "Design", "Overview"]),
    )
    expect(labels.every(Boolean), JSON.stringify(labels)).toBe(true)
    const result = await page.evaluate(async () => {
      const instance = (
        window as unknown as { studioAgent: { act(input: unknown): Promise<{ ok: boolean }> } }
      ).studioAgent
      return await instance.act({
        steps: [
          { ref: "Build site", action: "press" },
          { ref: "Build locally", action: "press" },
        ],
      })
    })
    expect(result.ok).toBe(false)
    await expect(page.getByText(/Built .* documents/)).toHaveCount(0)
  } finally {
    await close()
  }
})

import { test, expect, type TestInfo } from "@playwright/test"
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { execFileSync } from "node:child_process"
import { serveSite } from "@docs-sdk-dev/site/server"
import { build as buildVite } from "vite"
import { serveDev, servePreview } from "../packages/cli/dist/dev.js"

async function startWorkbench(root: string, info: TestInfo) {
  const startup = 120_000
  const remaining = info.timeout
  const started = performance.now()
  info.setTimeout(remaining + startup)
  const server = await test.step(
    "Build and start the development site",
    () => serveDev(root, { port: 0, workbench: true, log() {} }),
    { timeout: startup },
  )
  info.setTimeout(remaining + Math.ceil(performance.now() - started))
  return server
}

function workbenchDocumentReload(page: import("@playwright/test").Page) {
  return page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() })
}

test("DevTools keeps Workbench available when Editor exports are incomplete", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/workbench-editor-exports-"))
  const content = join(root, "content/pages")
  const editor = join(root, "node_modules/@docs-sdk-dev/editor")
  await mkdir(content, { recursive: true })
  await mkdir(editor, { recursive: true })
  await writeFile(join(content, "start.md"), "# Start\n\nThe first page.\n")
  await writeFile(
    join(editor, "package.json"),
    JSON.stringify({ exports: { "./browser": "./browser.ts" } }),
  )
  await writeFile(join(editor, "browser.ts"), 'throw new Error("Incomplete Editor was loaded")\n')
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/start/", server.url).href)
    await page.getByRole("button", { name: "Open Docs DevTools" }).click()
    await expect(page.getByRole("button", { name: "Config", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "Edit page", exact: true })).toHaveCount(0)
    for (const file of ["editor.js", "editor.css"]) {
      const response = await fetch(new URL("/__docs/workbench/" + file, server.url))
      expect(response.status).toBe(404)
    }
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("Workbench reviews, writes, restores and detects concurrent source edits", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/workbench-"))
  const directory = join(root, "content/pages/guides")
  const file = join(directory, "start.md")
  await mkdir(directory, { recursive: true })
  const original = "# Start\n\nFirst version.\n"
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/__docs/workbench", server.url).href)
    const editor = page.getByRole("textbox", { name: "Page source" })
    await expect(editor).toHaveValue(original)
    const updated = original.replace("First", "Second")
    await editor.fill(updated)
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    expect(await readFile(file, "utf8")).toBe(original)
    const applied = page.waitForResponse((response) =>
      response.url().endsWith("/__docs/workbench/apply"),
    )
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    const saved = await applied
    expect(saved.ok()).toBe(true)
    const replay = await page.request.post(saved.url(), {
      headers: { origin: new URL(saved.url()).origin },
      data: saved.request().postDataJSON() as unknown,
    })
    expect(replay.ok()).toBe(true)
    expect((await replay.json()).status).toBe("already-current")
    await expect(page.getByRole("status")).toContainText("Saved")
    expect(await readFile(file, "utf8")).toBe(updated)
    await page.getByRole("button", { name: "Restore previous text" }).click()
    await expect(editor).toHaveValue(original)
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    await writeFile(file, "# Concurrent edit\n")
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    await expect(page.getByRole("status")).toContainText("changed")
    expect(await readFile(file, "utf8")).toBe("# Concurrent edit\n")
    const foreign = await fetch(new URL("/__docs/workbench/source", server.url), {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://example.test" },
      body: JSON.stringify({ file: "content/pages/guides/start.md" }),
    })
    expect(foreign.status).toBe(403)
    expect(await readFile(join(root, "dist/site/guides/start/index.html"), "utf8")).not.toContain(
      "/__docs/workbench",
    )
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("Workbench edits typed template fields, reorders sections and scaffolds a generated document", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/workbench-schema-"))
  const directory = join(root, "content/pages/guide")
  const template = join(root, "content/templates")
  await mkdir(directory, { recursive: true })
  await mkdir(template, { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(template, "topic.template.json"),
    JSON.stringify({
      id: "topic",
      sections: [
        { id: "lead", field: "summary", required: true },
        { id: "footer", markdown: "Footer" },
      ],
    }),
  )
  const file = join(directory, "topic.doc.json")
  await writeFile(
    file,
    JSON.stringify({
      kind: "template",
      template: "topic",
      title: "Authored topic",
      data: { summary: "Original" },
    }),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"
export default { collections: [{ id: "auto",
    from: defineSource({ load: () => ({ records: [{ id: "news", title: "Generated news", data: {} }] }) }), template: {
      id: "article", source: "docs.config.ts", sections: [{ id: "body", build: () => ({ markdown: "News item" }) }] } }] }`,
  )
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/__docs/workbench", server.url).href)
    const documents = page.getByRole("navigation", { name: "Documents" })
    await expect(documents.locator('[aria-current="page"]')).toBeEnabled()
    const topic = documents.getByRole("button", { name: /Authored topic/ })
    if (!(await topic.isVisible()))
      await documents
        .locator("summary")
        .filter({ hasText: /^guide$/ })
        .click()
    await topic.press("Enter")
    await page.getByLabel("summary", { exact: true }).fill("Edited from the schema form")
    await page.getByRole("button", { name: "Move footer earlier" }).click()
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    const requestsAfterReview: string[] = []
    page.on("request", (request) => requestsAfterReview.push(new URL(request.url()).pathname))
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    await expect(page.getByRole("status")).toContainText("Saved")
    expect(requestsAfterReview).not.toContain("/__docs/workbench/source")
    const edited = JSON.parse(await readFile(file, "utf8")) as {
      data: { summary: string }
      sectionOrder: string[]
    }
    expect(edited.data.summary).toBe("Edited from the schema form")
    expect(edited.sectionOrder).toEqual(["footer", "lead"])
    const generated = documents.getByRole("button", { name: /Generated news/ })
    if (!(await generated.isVisible()))
      await documents
        .locator("summary")
        .filter({ hasText: /^auto$/ })
        .click()
    await generated.press("Enter")
    await expect(generated).toHaveAttribute("aria-current", "page")
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    requestsAfterReview.length = 0
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    await expect(page.getByRole("status")).toContainText("Saved")
    expect(requestsAfterReview).not.toContain("/__docs/workbench/source")
    const overlay = JSON.parse(
      await readFile(join(root, "content/pages/auto/news.doc.json"), "utf8"),
    ) as { kind: string; upstreamRevision: string }
    expect(overlay.kind).toBe("overlay")
    expect(overlay.upstreamRevision).toMatch(/^[0-9a-f]{64}$/)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools previews the selected theme and header in place until Save", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/workbench-toolbar-"))
  const content = join(root, "content/pages/guide")
  const config = join(root, "docs.config.ts")
  const original =
    'export default { site: { title: "Toolbar trial", theme: { navigationPreset: "sidebar", chrome: { footer: "fixed", mobileFooter: "fixed" } } } }\n'
  await mkdir(content, { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(content, "start.md"),
    [
      "# Toolbar trial",
      "The published document.",
      "## A section",
      ...Array.from({ length: 28 }, () => "A paragraph of reading content."),
      "## [Reference](https://example.com/)",
      "Details.",
    ].join("\n\n"),
  )
  await writeFile(join(content, "next.md"), "# Next document\n\nA neighboring document.\n")
  await writeFile(config, original)
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/guide/start/", server.url).href)
    const pane = page.locator("main")
    const compactOutline = page.locator("[data-docs-compact-outline]")
    const sidebar = page.locator(".nav-desktop")
    for (const width of [1440, 1000, 390]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(pane).toHaveCSS("overflow-y", "auto")
      const dock = page.locator(".docs-dev-dock")
      await expect(dock).toHaveCSS("border-radius", "14px")
      const footer = page.locator("body > .site-footer")
      await expect
        .poll(async () => {
          const [dockBox, footerBox] = await Promise.all([dock.boundingBox(), footer.boundingBox()])
          return (
            !!dockBox &&
            !!footerBox &&
            dockBox.y >= footerBox.y &&
            dockBox.y + dockBox.height <= footerBox.y + footerBox.height
          )
        })
        .toBe(true)
      await expect
        .poll(async () => {
          const box = await footer.boundingBox()
          return box ? Math.round(box.y + box.height) : 0
        })
        .toBe(794)
      if (width <= 1120) await expect(compactOutline).toBeVisible()
      else await expect(compactOutline).toBeHidden()
      if (width > 760) await expect(sidebar).toBeVisible()
      else await expect(sidebar).toBeHidden()
    }
    await compactOutline.locator("summary").click()
    await expect(compactOutline.getByRole("link", { name: "Open as Markdown" })).toBeVisible()
    await compactOutline.locator("summary").click()
    await page.setViewportSize({ width: 1440, height: 800 })
    const appearance = page.locator('[data-docs-appearance-preset="default"]')
    await expect(appearance).toBeVisible()
    const appearanceTrigger = appearance.getByRole("combobox", { name: "Appearance" })
    await expect(appearanceTrigger).toHaveCSS("box-shadow", "none")
    await appearanceTrigger.press("ArrowDown")
    await page.getByRole("option", { name: "Dark", exact: true }).click()
    await expect(appearanceTrigger).toHaveText("Dark")
    await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
    const appearanceIcon = appearanceTrigger.locator("[data-docs-appearance-icon]")
    await expect(appearanceIcon.locator('path[opacity="1"]')).toHaveCount(1)
    await expect(appearanceIcon.locator('path[opacity="1"]')).toHaveCSS("opacity", "1")
    await expect(appearanceIcon.locator('path[opacity="0"]').first()).toHaveCSS("opacity", "0")
    await expect(pane.getByRole("heading", { level: 1 }).getByRole("link")).toHaveCount(0)
    const permalink = pane.getByRole("heading", { name: "A section" }).getByRole("link")
    await expect(permalink).toHaveAttribute("href", "#a-section")
    const ref = pane.getByRole("heading", { name: /Reference/ })
    await expect(ref.getByRole("link", { name: "Reference", exact: true })).toHaveAttribute(
      "href",
      "https://example.com/",
    )
    await expect(ref.locator("[data-docs-heading-permalink]")).toHaveAttribute("href", "#reference")
    await permalink.hover()
    await expect(permalink).toHaveCSS("text-decoration-line", "none")
    await permalink.click()
    await expect(page).toHaveURL(/#a-section$/)
    await page.goto(new URL("/guide/start/", server.url).href)
    await page.locator("body").evaluate((body) => body.setAttribute("data-workbench-probe", "live"))
    await page.getByRole("button", { name: "Open Docs DevTools" }).click()
    const toolbar = page.getByRole("toolbar", { name: "Docs DevTools" })
    await expect(toolbar).toBeVisible()

    const bottomNavigation = pane.locator("[data-docs-article-bottom-navigation]")
    const bottomArrow = bottomNavigation.locator(".pager-arrow")
    await expect(bottomArrow).toBeVisible()
    const theme = page.getByRole("combobox", { name: "Switch theme" })
    await expect(theme).toHaveCSS("width", "30px")
    await expect(theme).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(theme.locator("svg")).toBeVisible()
    await expect(theme.locator('[data-slot="select-value"]')).toBeHidden()
    await theme.click()
    await page.mouse.move(0, 0)
    await expect(theme).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(page.getByRole("option", { name: "Islands", selected: true })).toBeVisible()
    await expect(page.getByRole("option", { name: "Fumadocs", exact: true })).toHaveCount(0)
    await page.getByRole("option", { name: "UISDK", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-docs-preset", "uisdk")
    await expect(pane).not.toHaveCSS("overflow-y", "auto")
    await expect(bottomArrow).toBeHidden()
    await expect(page.locator('[data-docs-appearance-preset="default"]')).toBeHidden()
    await theme.click()
    await page.getByRole("option", { name: "Islands", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-docs-preset", "default")
    await expect(bottomArrow).toBeVisible()
    await page.mouse.move(0, 0)
    await expect(theme).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")

    await toolbar.getByRole("button", { name: "Config" }).click()
    const dialog = page.getByRole("dialog", { name: "Config" })
    const settingsPanel = dialog.getByRole("tabpanel", { name: "Settings" })
    await expect(settingsPanel).toHaveCSS("border-top-width", "0px")
    await expect(settingsPanel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(settingsPanel).toHaveCSS("font-size", "13px")
    const dialogWidth = await dialog.evaluate((node) => (node as HTMLElement).offsetWidth)
    await expect(settingsPanel).toHaveCSS("width", `${dialogWidth}px`)
    const footer = page.locator(".site-footer")
    const footerSettings = dialog.getByRole("region", { name: "Footer", exact: true })
    const agentResources = footerSettings.getByRole("combobox", { name: "Agent resources" })
    const desktopFooter = footerSettings.getByRole("combobox", { name: "Desktop footer" })
    await expect(footer.getByRole("combobox", { name: "Appearance" })).toBeVisible()
    await expect(agentResources).toHaveText("Hidden")
    await expect(footer.locator(".footer-agent-menu")).toBeHidden()
    await agentResources.click()
    await page.getByRole("option", { name: "Show", exact: true }).click()
    await expect(footer.locator(".footer-agent-menu")).toBeVisible()
    await desktopFooter.click()
    await page.getByRole("option", { name: "After scrolling", exact: true }).click()
    await expect(
      page.locator('[data-docs-appearance-location="outline"]').getByRole("combobox", {
        name: "Appearance",
      }),
    ).toBeVisible()
    await desktopFooter.click()
    await page.getByRole("option", { name: "Always visible", exact: true }).click()
    await expect(footer.getByRole("combobox", { name: "Appearance" })).toHaveText("Dark")
    const titleNavigation = pane.locator("[data-docs-article-title-navigation]")
    await expect(titleNavigation).toBeVisible()
    await expect(bottomNavigation).toBeVisible()
    const fieldRequest = "**/__docs/workbench/config-field"
    let releaseField = () => {}
    const fieldWait = new Promise<void>((resolve) => {
      releaseField = resolve
    })
    await page.route(fieldRequest, async (route) => {
      await fieldWait
      await route.fallback()
    })
    try {
      await dialog.getByRole("combobox", { name: "Navigation beside title" }).click()
      await page.getByRole("option", { name: "Hide", exact: true }).click()
      await expect(titleNavigation).toBeHidden()
      expect(await readFile(config, "utf8")).toBe(original)
    } finally {
      releaseField()
      await page.unroute(fieldRequest)
    }
    await expect(bottomNavigation).toBeVisible()
    await dialog.getByRole("combobox", { name: "Navigation after article" }).click()
    await page.getByRole("option", { name: "Hide", exact: true }).click()
    await expect(bottomNavigation).toBeHidden()
    await toolbar.getByRole("button", { name: "Theme", exact: true }).click()
    const editor = page.getByRole("dialog", { name: "Theme", exact: true })
    const palette = editor.getByRole("combobox", { name: "Palette" })
    await expect(palette).toHaveText("Slate")
    await palette.click()
    await page.getByRole("option", { name: "Green", exact: true }).click()
    await expect(page.locator("html")).toHaveCSS("--docs-color-accent", "#c5d9c8")
    await editor.getByRole("textbox", { name: "Canvas · dark" }).fill("#151321")
    await expect(page.locator("html")).toHaveCSS("--docs-color-canvas", "#151321")
    const downloaded = page.waitForEvent("download")
    await editor.getByRole("button", { name: "Export" }).click()
    const file = await downloaded
    expect(file.suggestedFilename()).toBe("docs.config.ts")
    const exported = await readFile(await file.path(), "utf8")
    expect(exported).toContain('"dark": "#151321"')
    expect(exported).toContain('"palette": "green"')
    expect(exported).not.toContain("Toolbar trial")
    expect(await readFile(config, "utf8")).toBe(original)
    await editor.getByRole("combobox", { name: "Appearance control" }).click()
    await page.getByRole("option", { name: "Header", exact: true }).click()
    const headerAppearance = page
      .locator('[data-docs-appearance-location="header"]')
      .getByRole("combobox", { name: "Appearance" })
    await expect(headerAppearance).toBeVisible()
    await expect(headerAppearance).toHaveText("Dark")
    await toolbar.getByRole("button", { name: "Config", exact: true }).click()
    await dialog.getByRole("combobox", { name: "Section permalinks" }).click()
    await page.getByRole("option", { name: "Hide", exact: true }).click()
    await expect(pane.getByRole("heading", { name: "A section" }).getByRole("link")).toHaveCount(0)
    await dialog.getByRole("combobox", { name: "Open as Markdown" }).click()
    await page.getByRole("option", { name: "Hide", exact: true }).click()
    await expect(page.locator(".outline [data-docs-open-markdown]")).toBeHidden()
    await dialog.getByRole("combobox", { name: "Scroll to top" }).click()
    await page.getByRole("option", { name: "Always visible", exact: true }).click()
    await expect(page.locator(".outline [data-docs-scroll-top-action]")).toHaveCSS("opacity", "1")
    await expect(page.locator(".outline [data-docs-scroll-top-action]")).not.toHaveAttribute(
      "inert",
    )
    await dialog.getByRole("combobox", { name: "Page outline", exact: true }).click()
    await page.getByRole("option", { name: "Dock after scrolling", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-docs-mobile-outline", "header")
    await dialog.getByRole("combobox", { name: "Header", exact: true }).click()
    await page.getByRole("option", { name: "Hidden", exact: true }).click()
    await expect(page.locator(".ui-sidebar-rail > .docs-docked")).toBeVisible()
    await dialog.getByRole("combobox", { name: "Header", exact: true }).click()
    await page.getByRole("option", { name: "Full width", exact: true }).click()
    await expect(page.locator(".docs-docked, .docs-mobile-bar-space")).toHaveCount(0)
    await expect(page.locator("html")).toHaveAttribute("data-docs-header", "top")
    await expect(page.locator("body")).toHaveAttribute("data-workbench-probe", "live")
    expect(await readFile(config, "utf8")).toBe(original)

    const rebuilt = server.next()
    await dialog.getByRole("button", { name: "Save" }).click()
    await expect.poll(() => readFile(config, "utf8")).toContain('header: "top"')
    const persisted = await readFile(config, "utf8")
    expect(persisted).toContain('headingAnchors: "off"')
    expect(persisted).toContain('openAsMarkdown: "off"')
    expect(persisted).toContain('scrollToTop: "on"')
    expect(persisted).toContain('mobileOutline: "header"')
    expect(persisted).toContain('titleNavigation: "off"')
    expect(persisted).toContain('bottomNavigation: "off"')
    expect(persisted).toContain('appearance: "header"')
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled()
    await dialog.getByRole("button", { name: "Close DevTools settings" }).click()
    await toolbar.getByRole("button", { name: "Inspect this page" }).click()
    const inspector = page.getByRole("dialog", { name: "Inspect this page" })
    await expect(inspector.getByRole("heading", { name: "Reading context" })).toBeVisible()
    await expect(page).toHaveURL(new URL("/guide/start/", server.url).href)
    await inspector.getByRole("button", { name: "Close page inspector" }).click()
    expect((await rebuilt).type).toBe("built")
    await page.setViewportSize({ width: 390, height: 795 })
    await page.reload()
    await expect(titleNavigation).toBeHidden()
    await expect(bottomNavigation).toBeHidden()
    await expect(headerAppearance).toBeVisible()
    const headerOutline = page.locator("[data-docs-header-outline]")
    await expect(compactOutline.locator("summary")).toBeVisible()
    await expect(headerOutline).toBeHidden()
    await pane.evaluate((element) => {
      element.scrollTop = 260
    })
    await expect(headerOutline).toBeVisible()
    await expect(compactOutline.locator("summary")).toBeHidden()
    await headerOutline.press("Enter")
    await expect(headerOutline).toHaveAttribute("aria-expanded", "true")
    await expect(compactOutline.getByRole("link", { name: "A section" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(headerOutline).toBeFocused()
    await expect(headerOutline).toHaveAttribute("aria-expanded", "false")
    await headerOutline.click()
    const outlinePanel = compactOutline.locator("nav")
    await expect(outlinePanel).toBeVisible()
    await expect(outlinePanel).not.toHaveAttribute("data-animating", "")
    const motion = await headerOutline.evaluate(async (trigger) => {
      const layout = document.querySelector<HTMLElement>("[data-docs-layout]")!
      const panel = document.querySelector<HTMLElement>("[data-docs-compact-outline] > nav")!
      trigger.dispatchEvent(new MouseEvent("click", { cancelable: true, detail: 1 }))
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      return {
        panelEnd: (panel.getAnimations()[0]?.effect as KeyframeEffect | undefined)
          ?.getKeyframes()
          .at(-1)?.paddingBlockStart,
        gap: layout
          .getAnimations()
          .some((animation) => (animation as CSSTransition).transitionProperty === "row-gap"),
      }
    })
    expect(motion).toEqual({ panelEnd: "0px", gap: true })
    await expect(outlinePanel).toBeHidden()
    await pane.evaluate((element) => {
      element.scrollTop = 0
    })
    await expect(compactOutline.locator("summary")).toBeVisible()
    await expect(headerOutline).toBeHidden()

    await toolbar.getByRole("button", { name: "Theme", exact: true }).click()
    const themeDialog = page.getByRole("dialog", { name: "Theme", exact: true })
    await themeDialog.getByRole("combobox", { name: "Appearance control" }).click()
    await page.getByRole("option", { name: "Sidebar", exact: true }).click()
    await expect(headerAppearance).toBeHidden()
    const sidebarSaved = server.next()
    await themeDialog.getByRole("button", { name: "Save" }).click()
    expect((await sidebarSaved).type).toBe("built")
    await page.reload()
    await page.getByRole("button", { name: "Menu", exact: true }).click()
    const drawerAppearance = page
      .locator('[data-docs-appearance-location="drawer"]')
      .getByRole("combobox", { name: "Appearance" })
    await drawerAppearance.press("ArrowDown")
    await page.getByRole("option", { name: "Light", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "light")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools page editing saves source spans, rebuilds outline and keeps a stale draft", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/dev-page-edit-"))
  const dir = join(root, "content/pages")
  const file = join(dir, "start.md")
  const original =
    '---\r\n# Keep this comment 🏀\r\ntitle: "First page" # inline note\r\ndescription: Original intro\r\n---\r\n\r\nA [**bold**](/start/) word.\r\n\r\n## Old section\r\n\r\nFirst paragraph.\r\n\r\nAdjacent paragraph.\r\n\r\n## Second section\r\n\r\nMore prose.\r\n'
  await mkdir(dir, { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const headingFile = join(dir, "heading.mdx")
  const originalHeading =
    "# A heading ##\n\nOriginal copy.\n\n<Callout>\n\n## Read-only heading\n\nRead-only note.\n\n</Callout>\n"
  await writeFile(headingFile, originalHeading)
  const server = await startWorkbench(root, info)
  const editorRequests: string[] = []
  page.on("request", (request) => {
    if (/\/__docs\/workbench\/editor\.(?:js|css)$/.test(request.url()))
      editorRequests.push(new URL(request.url()).pathname)
  })
  async function openEditor() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    if (await launch.isVisible()) await launch.click()
    await page.getByRole("button", { name: "Edit page", exact: true }).click()
  }
  try {
    // Keep the same fallback font while measuring the layout before and after editing.
    await page.route("**/*.woff2", (route) => route.abort())
    await page.goto(new URL("/start/", server.url).href)
    await page.getByRole("button", { name: "Open Docs DevTools" }).click()
    await expect(page.getByRole("button", { name: "Edit page", exact: true })).toBeVisible()
    expect(editorRequests).toEqual([])
    const geometry = () =>
      page.evaluate(() => {
        const main = document.querySelector("#main")!
        const section = Array.from(main.querySelectorAll("p")).find(
          (paragraph) => paragraph.textContent === "First paragraph.",
        )!
        const rects = [main, main.querySelector("h1")!, section].map((node) => {
          const { x, width } = node.getBoundingClientRect()
          return { x, width }
        })
        const scroll = (node: Element | null): number[] =>
          node ? [node.scrollTop, ...scroll(node.parentElement)] : []
        return { rects, scroll: scroll(section) }
      })
    const beforeEdit = await geometry()
    await openEditor()
    await expect(page.locator('[data-docs-editor-field="title"]')).toBeVisible()
    const articleAdd = page.locator('#main [data-layout-region="article"]')
    await expect(articleAdd).toHaveCSS("block-size", "32px")
    expect(editorRequests.sort()).toEqual([
      "/__docs/workbench/editor.css",
      "/__docs/workbench/editor.js",
    ])
    const title = page.locator('[data-docs-editor-field="title"]')
    const description = page.locator('[data-docs-editor-field="description"]')
    const heading = page.locator('#main [data-docs-editor-field="heading"]').first()
    const tocLabel = page.locator('[data-docs-toc] a[href="#old-section"]').first()
    await expect(page.locator(".docs-dev-page-editor textarea")).toHaveCount(0)
    await expect(page.locator(".prose p", { hasText: "A bold word." })).toHaveAttribute(
      "contenteditable",
      "false",
    )
    await expect(page.locator('#main [contenteditable="true"]')).toHaveCount(0)
    await expect(page.getByRole("textbox", { name: "Edit document" })).toHaveCount(1)
    await expect(title).toHaveText("First page")
    await expect(description).toHaveText("Original intro")
    expect(await geometry()).toEqual(beforeEdit)
    await expect(page.getByRole("button", { name: "Exit Edit mode", exact: true })).toBeFocused()
    const paragraphAtStart = page.locator(".prose p", { hasText: "First paragraph." })
    const paragraphPoint = () =>
      paragraphAtStart.evaluate((node) => {
        const range = document.createRange()
        range.setStart(node.firstChild!, 6)
        range.setEnd(node.firstChild!, 7)
        const { x, y, width, height } = range.getBoundingClientRect()
        return { x: x + width * 0.25, y: y + height / 2 }
      })
    let point = await paragraphPoint()
    await page.mouse.click(point.x, point.y)
    expect(
      await paragraphAtStart.evaluate((node) => {
        const selection = getSelection()
        return {
          focused: document.activeElement === node.closest("#main"),
          native: selection?.isCollapsed && selection.anchorNode === node.firstChild,
          offset: selection?.anchorOffset,
        }
      }),
    ).toEqual({ focused: true, native: true, offset: 6 })
    const caretCue = page.locator(".docs-dev-caret-cue")
    await expect(caretCue).toBeVisible()
    await expect(caretCue).toHaveCSS("pointer-events", "none")
    await expect(page.locator("#main")).toHaveAttribute("data-docs-editor-ink", "caret")
    await expect(page.locator("#main")).toHaveCSS("caret-color", "rgba(0, 0, 0, 0)")
    expect(await page.evaluate(() => getSelection()?.anchorOffset)).toBe(6)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await expect(caretCue).toBeHidden()
    expect(await page.evaluate(() => getSelection()?.anchorOffset)).toBe(6)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    // Switching motion preferences can start the Add item reveal again.
    await expect(articleAdd).toHaveCSS("block-size", "32px")
    point = await paragraphPoint()
    // A native selection can span an opaque Markdown node, but an edit cannot
    // remove or rewrite it. Neither endpoint is relocated to a different form.
    await page.evaluate(() => {
      const before = document.querySelector('[data-docs-editor-field="description"]')!
      const next = document.querySelector('[data-docs-editor-field="heading"]')!
      const range = document.createRange()
      range.setStart(before.firstChild!, 2)
      range.setEnd(next.firstChild!, 2)
      const selection = getSelection()!
      selection.removeAllRanges()
      selection.addRange(range)
    })
    await page.keyboard.press("Backspace")
    await expect(page.getByRole("status")).toContainText("protected document content")
    await expect(page.locator(".prose p strong")).toHaveText("bold")
    await page.mouse.click(point.x, point.y)
    async function replace(node: typeof title, value: string) {
      await node.selectText()
      await page.keyboard.insertText(value)
    }
    await page.keyboard.press("Enter")
    await expect(page.locator(".prose > :is(p, div)", { hasText: /^First\s*$/ })).toBeVisible()
    await expect(page.locator(".prose > :is(p, div)", { hasText: /^paragraph\.$/ })).toBeVisible()
    await page.keyboard.press("ControlOrMeta+z")
    await expect(paragraphAtStart).toHaveText("First paragraph.")
    const adjacent = page.locator(".prose p", { hasText: "Adjacent paragraph." })
    await adjacent.click()
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home")
    await page.keyboard.press("Backspace")
    await expect(
      page.locator(".prose p", { hasText: "First paragraph.Adjacent paragraph." }),
    ).toBeVisible()
    await page.keyboard.press("ControlOrMeta+z")
    await expect(adjacent).toHaveText("Adjacent paragraph.")
    const dragEnd = await adjacent.evaluate((node) => {
      const paragraph = node as HTMLElement
      paragraph.style.color = "rgb(120, 42, 21)"
      const range = document.createRange()
      range.setStart(node.firstChild!, 3)
      range.setEnd(node.firstChild!, 4)
      const { x, y, width, height } = range.getBoundingClientRect()
      return { x: x + width * 0.25, y: y + height / 2 }
    })
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.mouse.move(dragEnd.x, dragEnd.y, { steps: 8 })
    await page.mouse.up()
    expect(await page.evaluate(() => getSelection()?.toString())).toMatch(/^paragraph\.\s+Adj$/)
    await page.keyboard.insertText("middle")
    await expect(
      page.locator(".prose p", { hasText: "First middleacent paragraph." }),
    ).toBeVisible()
    await page.keyboard.press("ControlOrMeta+z")
    await expect(paragraphAtStart).toHaveText("First paragraph.")
    // Keep one native cross-paragraph replacement in the saved source, not
    // just the live DOM. Chromium can wrap the surviving tail to preserve paint.
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.mouse.move(dragEnd.x, dragEnd.y, { steps: 8 })
    await page.mouse.up()
    await page.keyboard.insertText("middle")
    await page.mouse.click(point.x, point.y)
    await page.keyboard.press("Enter")
    await replace(title, "Revised page")
    await replace(description, "Revised intro")
    const revisedHeading = "研发与测试 / R&D"
    const finalHeading = revisedHeading + " 指南"
    await expect(heading.locator("a")).toHaveCount(0)
    await expect(heading).toHaveAttribute("data-docs-editor-heading-link", "")
    const iconPlacement = () =>
      heading.evaluate((node) => {
        const terminal = node.lastChild!
        const length = terminal.textContent!.trimEnd().length
        const glyph = document.createRange()
        glyph.setStart(terminal, length - 1)
        glyph.setEnd(terminal, length)
        const letter = glyph.getBoundingClientRect()
        const icon = document.querySelector(".docs-dev-heading-link-indicator")
        if (!icon || !icon.getClientRects().length) return undefined
        const rect = icon.getBoundingClientRect()
        return {
          gap: Math.round(rect.left - letter.right),
          centerOffset: Math.round((rect.top + rect.bottom - letter.top - letter.bottom) / 2),
        }
      })
    await heading.hover()
    await expect.poll(iconPlacement).toEqual({ gap: 5, centerOffset: 0 })
    await heading.selectText()
    const ime = await page.context().newCDPSession(page)
    try {
      await ime.send("Input.imeSetComposition", { text: "yan", selectionStart: 3, selectionEnd: 3 })
      await expect(heading).toHaveText("yan")
      await expect(caretCue).toBeHidden()
      await expect(page.locator("#main")).not.toHaveAttribute("data-docs-editor-ink")
      await expect(tocLabel).toHaveText("Old section")
      await ime.send("Input.insertText", { text: revisedHeading })
    } finally {
      await ime.detach()
    }
    await expect(tocLabel).toHaveText(revisedHeading)
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End")
    await page.keyboard.insertText(" 指南")
    await expect(heading).toHaveText(finalHeading)
    await expect(tocLabel).toHaveText(finalHeading)
    await heading.evaluate((node) => {
      const element = node as HTMLElement
      element.style.maxInlineSize = "5.2em"
    })
    await heading.hover()
    expect(
      await heading.evaluate((node) => {
        const all = document.createRange()
        all.selectNodeContents(node)
        return new Set(Array.from(all.getClientRects(), (rect) => Math.round(rect.top))).size
      }),
    ).toBeGreaterThan(1)
    await expect.poll(iconPlacement).toEqual({ gap: 5, centerOffset: 0 })
    await heading.evaluate((node) => {
      const element = node as HTMLElement
      element.style.removeProperty("max-inline-size")
    })
    expect(await readFile(file, "utf8")).toBe(original)
    const reload = workbenchDocumentReload(page)
    await page.keyboard.press("Meta+s")
    await reload
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    await expect(page.getByRole("heading", { name: "Revised page" })).toBeVisible({
      timeout: 20_000,
    })
    const savedHeading = page.getByRole("heading", { name: finalHeading, exact: true })
    await expect(savedHeading).toBeVisible()
    const headingId = await savedHeading.getAttribute("id")
    expect(headingId).toBeTruthy()
    const savedOutline = page
      .locator("[data-docs-toc]")
      .getByRole("link", { name: finalHeading, exact: true })
      .first()
    await expect(savedOutline).toHaveAttribute("href", "#" + encodeURIComponent(headingId!))
    const updated = original
      .replace("First page", "Revised page")
      .replace("Original intro", '"Revised intro"')
      .replace("Old section", finalHeading)
      .replace("First paragraph.\r\n\r\nAdjacent paragraph.", "First\r\n\r\nmiddleacent paragraph.")
    expect(await readFile(file, "utf8")).toBe(updated)
    await openEditor()
    const reopenedHeading = page.getByRole("heading", { name: finalHeading, exact: true })
    await expect(reopenedHeading).toHaveAttribute("data-docs-editor-field", "heading")
    await replace(reopenedHeading, "研发与测试 / R&D 进阶")
    await expect(
      page.locator("[data-docs-toc]").getByRole("link", { name: "研发与测试 / R&D 进阶" }).first(),
    ).toBeVisible()
    await replace(description, "Keep this draft")
    await expect(page.getByRole("button", { name: "Save page" })).toBeEnabled()
    await writeFile(file, updated.replace("middleacent paragraph.", "Third-party update."))
    await page.getByRole("button", { name: "Save page" }).click()
    await expect(page.getByRole("status")).toContainText("source changed")
    await expect(description).toHaveText("Keep this draft")
    await expect(page.getByRole("button", { name: "Discard" })).toBeVisible()
    expect(await readFile(file, "utf8")).toContain("Third-party update.")
    const foreign = await page.request.post(
      new URL("/__docs/workbench/inline-source", server.url).href,
      {
        headers: { origin: "https://untrusted.example" },
        data: { route: "/start/" },
      },
    )
    expect(foreign.status()).toBe(403)
    await expect(page.getByRole("button", { name: "Writing tools" })).toHaveCount(0)
    const writing = new URL("/__docs/workbench/writing-tools", server.url)
    for (const [origin, expected] of [
      ["https://untrusted.example", 403],
      [writing.origin, 404],
    ] as const) {
      const reply = await page.request.post(writing.href, { headers: { origin }, data: {} })
      expect(reply.status()).toBe(expected)
    }
    const published = await readFile(join(root, "dist/site/start/index.html"), "utf8")
    expect(published).not.toContain("/__docs/workbench")
    expect(published).not.toContain("data-docs-editor-field")
    expect(published).not.toContain('contenteditable="plaintext-only"')
    await page.getByRole("button", { name: "Discard" }).click()
    await page.goto(new URL("/heading/", server.url).href)
    await openEditor()
    await expect(title).toHaveText("A heading")
    await expect(page.getByText("Read-only note.")).not.toHaveAttribute("contenteditable")
    await expect(page.getByRole("heading", { name: "Read-only heading" })).not.toHaveAttribute(
      "contenteditable",
    )
    await replace(title, "A revised heading")
    const paragraph = page.locator(".prose p", { hasText: "Original copy." })
    await replace(paragraph, "Updated copy.")
    await page.keyboard.press("Control+s")
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    await expect(page.getByRole("heading", { name: "A revised heading" })).toBeVisible({
      timeout: 20_000,
    })
    expect(await readFile(headingFile, "utf8")).toBe(
      originalHeading
        .replace("A heading", "A revised heading")
        .replace("Original copy.", "Updated copy."),
    )
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools edits only the selected copy of repeated source text", async ({ page }, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-repeat-"))
  const file = join(root, "content/pages/start.md")
  const original = [
    "# Repeated text",
    "",
    "## First section",
    "",
    "重复文案。",
    "",
    "[**重复文案。**](/start/)",
    "",
    "重复文案。",
    "",
    "## Second section",
    "",
    "重复文案。",
    "",
  ].join("\n")
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const url = new URL("/start/", server.url).href
  const edited = "选中的段落。"
  const copies = () => page.locator("#main .prose > p").filter({ hasText: /^重复文案。$/ })
  const open = async () => {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
  }
  try {
    await page.goto(url)
    await open()
    await expect(copies()).toHaveCount(4)
    const first = copies().nth(0)
    const protectedCopy = copies().nth(1)
    const selected = copies().nth(2)
    const later = copies().nth(3)
    await expect(first).toHaveAttribute("data-docs-editor-block")
    await expect(protectedCopy).toHaveAttribute("contenteditable", "false")
    await expect(selected).toHaveAttribute("data-docs-editor-block")
    await expect(later).toHaveAttribute("data-docs-editor-block")
    expect(await selected.getAttribute("data-docs-editor-block")).not.toBe(
      await first.getAttribute("data-docs-editor-block"),
    )
    await page.evaluate(() => {
      const [before, , after] = document.querySelectorAll("#main .prose > p")
      const range = document.createRange()
      range.setStart(before!.firstChild!, 1)
      range.setEnd(after!.firstChild!, 1)
      const selection = getSelection()!
      selection.removeAllRanges()
      selection.addRange(range)
    })
    await page.keyboard.press("Backspace")
    await expect(page.getByRole("status")).toContainText("protected document content")
    // Use a stable locator even after the selected copy's text has changed.
    const paragraph = page.locator("#main .prose > p").nth(2)
    await paragraph.click()
    const caret = await paragraph.evaluate((node) => getSelection()?.anchorNode === node.firstChild)
    expect(caret).toBe(true)
    await paragraph.selectText()
    await page.keyboard.insertText(edited)
    await expect(paragraph).toHaveText(edited)
    await page.keyboard.press("ControlOrMeta+z")
    await expect(paragraph).toHaveText("重复文案。")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(paragraph).toHaveText(edited)
    await page.getByRole("button", { name: "Save page" }).click()
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    await expect(paragraph).toHaveText(edited)
    expect(await readFile(file, "utf8")).toBe(
      original.replace(
        "[**重复文案。**](/start/)\n\n重复文案。",
        "[**重复文案。**](/start/)\n\n" + edited,
      ),
    )
    await page.goto(url)
    await open()
    await expect(paragraph).toHaveAttribute("data-docs-editor-block")
    await expect(paragraph).toHaveText(edited)
    await expect(copies()).toHaveCount(3)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools preserves editable literal punctuation after a cross-paragraph paste and save", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-literal-"))
  const file = join(root, "content/pages/start.md")
  const original =
    "# Start\r\n\r\nFirst paragraph.\r\n\r\nSecond paragraph.\r\n\r\nAlready &amp; still exact.\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const paragraphs = page.locator("#main .prose > p")
  async function openEditor() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    await openEditor()
    await expect(paragraphs.first()).toHaveAttribute("data-docs-editor-block")
    await paragraphs.first().click()
    await page.evaluate(() => {
      const [first, second] = document.querySelectorAll("#main .prose > p")
      getSelection()!.setBaseAndExtent(first!.firstChild!, 6, second!.firstChild!, 7)
      const clipboardData = new DataTransfer()
      clipboardData.setData("text/plain", "*中文*\r\n---\r\n{literal} ")
      first!.dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }),
      )
    })
    await expect(paragraphs.first()).toHaveText("First *中文*")
    await expect(paragraphs.nth(1)).toHaveText("---")
    await expect(paragraphs.nth(2)).toHaveText("{literal} paragraph.")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(paragraphs.nth(1)).toHaveText("Second paragraph.")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(paragraphs.nth(1)).toHaveText("---")
    await expect(paragraphs.nth(2)).toHaveText("{literal} paragraph.")
    const save = page.getByRole("button", { name: "Save page" })
    const reload = workbenchDocumentReload(page)
    await save.click()
    await reload
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    const saved = original.replace(
      "First paragraph.\r\n\r\nSecond paragraph.",
      "First \\*中文\\*\r\n\r\n\\---\r\n\r\n\\{literal\\} paragraph.",
    )
    expect(await readFile(file, "utf8")).toBe(saved)
    await expect(paragraphs.first()).toHaveText("First *中文*")
    await expect(paragraphs.nth(1)).toHaveText("---")
    await expect(page.locator("#main .prose > hr")).toHaveCount(0)
    await openEditor()
    for (const paragraph of await paragraphs.all())
      await expect(paragraph).toHaveAttribute("data-docs-editor-block")
    await paragraphs.nth(2).selectText()
    await page.keyboard.insertText("修订后的第二段。")
    await save.click()
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    expect(await readFile(file, "utf8")).toBe(
      saved.replace("\\{literal\\} paragraph.", "修订后的第二段。"),
    )
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools inserts and reopens a native line break in a Markdown paragraph", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-hard-break-"))
  const file = join(root, "content/pages/start.md")
  const original =
    "# Start\r\n\r\nFirst lineSecond line.\r\n\r\nAuthored  \r\nbreak.\r\n\r\nSoft source\r\nwrap.\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const prose = page.locator("#main .prose > p")
  const first = prose.first()
  async function edit() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(first).toHaveAttribute("data-docs-editor-block")
  }
  async function save() {
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    await edit()
    await expect(prose.nth(1)).toHaveAttribute("data-docs-editor-block")
    await expect(prose.nth(2)).toHaveAttribute("data-docs-editor-block")
    await first.click()
    await first.evaluate((p) => getSelection()!.setPosition(p.firstChild!, "First line".length))
    await page.keyboard.press("Shift+Enter")
    await expect(first.locator("br")).toHaveCount(1)
    await expect(prose).toHaveCount(3)
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first.locator("br")).toHaveCount(0)
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(first.locator("br")).toHaveCount(1)
    await save()
    const saved = original.replace("First lineSecond", "First line\\\r\nSecond")
    expect(await readFile(file, "utf8")).toBe(saved)
    await expect(first.locator("br")).toHaveCount(1)
    await edit()
    await first.evaluate((p) => getSelection()!.setPosition(p.firstChild!, "First line".length))
    await page.keyboard.press("Delete")
    await expect(first.locator("br")).toHaveCount(0)
    await expect(first).toHaveText("First lineSecond line.")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first.locator("br")).toHaveCount(1)
    await first.locator("br").evaluate((br) => {
      const next = br.nextSibling!
      getSelection()!.setPosition(next, next.textContent?.startsWith("\n") ? 1 : 0)
    })
    await page.keyboard.press("Backspace")
    await expect(first.locator("br")).toHaveCount(0)
    await expect(first).toHaveText("First lineSecond line.")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first.locator("br")).toHaveCount(1)
    await first.evaluate((p) => getSelection()!.setPosition(p.firstChild!, "First line".length))
    await page.keyboard.insertText(" revised")
    await save()
    expect(await readFile(file, "utf8")).toBe(saved.replace("First line", "First line revised"))
    await edit()
    await first.evaluate((p) =>
      getSelection()!.setPosition(p.firstChild!, "First line revised".length),
    )
    await page.keyboard.press("Delete")
    await expect(first.locator("br")).toHaveCount(0)
    await save()
    expect(await readFile(file, "utf8")).toBe(original.replace("First line", "First line revised"))
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools edits inline emphasis in place and joins the next paragraph", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-marks-"))
  const file = join(root, "content/pages/start.md")
  const original =
    "# Start\r\n\r\nKeep **bold** and _italic_ here.\r\n\r\nSecond paragraph.\r\n\r\n[Leave this link alone][ref].\r\n\r\n[ref]: /start/\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const paragraphs = page.locator("#main .prose > p")
  const first = paragraphs.first()
  const bold = first.locator("strong")
  const italic = first.locator("em")
  async function openEditor() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(first).toHaveAttribute("data-docs-editor-block")
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    await openEditor()
    await expect(paragraphs.nth(2)).toHaveAttribute("contenteditable", "false")
    await bold.click()
    expect(await bold.evaluate((node) => node.contains(getSelection()?.anchorNode ?? null))).toBe(
      true,
    )
    await bold.selectText()
    await page.keyboard.insertText("粗体")
    await expect(bold).toHaveText("粗体")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(bold).toHaveText("bold")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(bold).toHaveText("粗体")
    await expect(italic).toHaveText("italic")
    await page.evaluate(() => {
      const [first, second] = document.querySelectorAll("#main .prose > p")
      getSelection()!.setBaseAndExtent(first!.lastChild!, 1, second!.firstChild!, 7)
    })
    await page.keyboard.insertText("new ")
    await expect(first).toHaveText("Keep 粗体 and italic new paragraph.")
    await expect(paragraphs).toHaveCount(2)
    const save = page.getByRole("button", { name: "Save page" })
    const reload = workbenchDocumentReload(page)
    await save.click()
    await reload
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    const saved = original.replace(
      "**bold** and _italic_ here.\r\n\r\nSecond",
      "**粗体** and _italic_ new",
    )
    expect(await readFile(file, "utf8")).toBe(saved)
    await expect(first).toHaveText("Keep 粗体 and italic new paragraph.")
    await openEditor()
    await italic.selectText()
    await page.keyboard.insertText("斜体")
    await expect(italic).toHaveText("斜体")
    await save.click()
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    expect(await readFile(file, "utf8")).toBe(saved.replace("_italic_", "*斜体*"))
    await expect(italic).toHaveText("斜体")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools shares keyboard formatting and rich paragraph edits in one undo history", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-keyboard-style-"))
  const file = join(root, "content/pages/start.md")
  const original = "# Start\r\n\r\nSet bold words and tilted text.\r\n\r\nKeep this.\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const lines = page.locator("#main .prose > p")
  const lead = lines.first()
  const boldControl = page.getByRole("button", { name: "Bold", exact: true })
  const italicControl = page.getByRole("button", { name: "Italic", exact: true })
  try {
    await page.goto(new URL("/start/", server.url).href)
    await page.getByRole("button", { name: "Open Docs DevTools" }).click()
    await page.getByRole("button", { name: "Edit page", exact: true }).click()
    await expect(lead).toHaveAttribute("data-docs-editor-block")
    await lines.nth(1).click()
    await page.evaluate(() => {
      const text = document.querySelectorAll("#main .prose > p")[1]!.firstChild!
      getSelection()!.collapse(text, text.textContent!.length)
    })
    await page.keyboard.press("Control+b")
    await expect(boldControl).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("button", { name: "Save page" })).toBeDisabled()
    await page.keyboard.insertText(" bold")
    await expect(lines.nth(1).locator("b, strong")).toHaveText("bold")
    await page.keyboard.press("Control+b")
    await lead.click()
    await page.evaluate(() => {
      const t = document.querySelector("#main .prose > p")!.firstChild!
      getSelection()!.setBaseAndExtent(t, 4, t, 14)
    })
    await expect(boldControl).toBeEnabled()
    await boldControl.click()
    await expect(page.getByRole("textbox", { name: "Edit document" })).toBeFocused()
    await expect(boldControl).toHaveAttribute("aria-pressed", "true")
    await expect(lead.locator("b, strong")).toHaveText("bold words")
    await lead.locator("b, strong").selectText()
    await page.keyboard.press("Meta+i")
    await expect(page.getByRole("status")).toContainText("Select plain text")
    await expect(lead.locator("b, strong").locator("em, i")).toHaveCount(0)
    await page.evaluate(() => {
      const t = document.querySelector("#main .prose > p")!.lastChild!
      getSelection()!.setBaseAndExtent(t, 5, t, 16)
    })
    await expect(italicControl).toBeEnabled()
    await italicControl.focus()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("textbox", { name: "Edit document" })).toBeFocused()
    await expect(italicControl).toHaveAttribute("aria-pressed", "true")
    await expect(lead.locator("i, em")).toHaveText("tilted text")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(lead.locator("i, em")).toHaveCount(0)
    await expect(lead.locator("b, strong")).toHaveText("bold words")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(lead.locator("i, em")).toHaveText("tilted text")
    await page.evaluate(() => {
      const text = document.querySelector("#main .prose > p :is(b,strong)")!.firstChild!
      getSelection()!.setPosition(text, 5)
    })
    await page.keyboard.press("Enter")
    await expect(lines).toHaveCount(3)
    await expect(lead.locator("b, strong")).toHaveText("bold")
    await expect(lines.nth(1).locator("b, strong")).toHaveText("words")
    await page.keyboard.press("Backspace")
    await expect(lines).toHaveCount(2)
    await expect(lead).toHaveText("Set bold words and tilted text.")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(lines).toHaveCount(3)
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    expect(await readFile(file, "utf8")).toBe(
      "# Start\r\n\r\nSet **bold**\r\n\r\n**words** and *tilted text*.\r\n\r\nKeep this. **bold**\r\n",
    )
    await expect(lead.locator("strong")).toHaveText("bold")
    await expect(lines.nth(1).locator("em")).toHaveText("tilted text")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools formats adjacent paragraphs and exposes a mixed state", async ({ page }, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-mixed-style-"))
  const file = join(root, "content/pages/start.md")
  const original =
    "# Start\r\n\r\nRead **this bit**.\r\n\r\nContinue here.\r\n\r\n## Keep the heading\r\n\r\nLeave this.\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const lines = page.locator("#main .prose > p")
  const bold = page.getByRole("button", { name: "Bold", exact: true })
  try {
    await page.goto(new URL("/start/", server.url).href)
    await page.getByRole("button", { name: "Open Docs DevTools" }).click()
    await page.getByRole("button", { name: "Edit page", exact: true }).click()
    await expect(lines.first()).toHaveAttribute("data-docs-editor-block")
    await lines.first().click()
    await page.evaluate(() => {
      const [first, , third] = document.querySelectorAll("#main .prose > p")
      getSelection()!.setBaseAndExtent(first!.firstChild!, 0, third!.firstChild!, 5)
    })
    await expect(bold).toBeDisabled()
    await page.keyboard.press("Control+b")
    await expect(page.getByRole("status")).toContainText("adjacent editable paragraphs")
    await page.evaluate(() => {
      const [first, second] = document.querySelectorAll("#main .prose > p")
      getSelection()!.setBaseAndExtent(second!.firstChild!, 8, first!.firstChild!, 0)
    })
    await expect(bold).toHaveAttribute("aria-pressed", "mixed")
    await expectCenteredTools(page)
    await bold.click()
    await expect(page.getByRole("textbox", { name: "Edit document" })).toBeFocused()
    await expect(bold).toHaveAttribute("aria-pressed", "true")
    await expect(lines.first().locator("b,strong").first()).toContainText("Read")
    await expect(lines.nth(1).locator("b,strong")).toHaveText("Continue")
    await page.keyboard.press("Control+b")
    await expect(bold).toHaveAttribute("aria-pressed", "false")
    await expect(lines.first().locator("b,strong")).toHaveCount(0)
    await expect(lines.nth(1).locator("b,strong")).toHaveCount(0)
    await page.keyboard.press("ControlOrMeta+z")
    await expect(bold).toHaveAttribute("aria-pressed", "true")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(lines.first().locator("strong")).toHaveText("this bit")
    await expect(lines.nth(1).locator("b,strong")).toHaveCount(0)
    await page.keyboard.press("ControlOrMeta+Shift+z")
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    expect(await readFile(file, "utf8")).toBe(
      original.replace(
        "Read **this bit**.\r\n\r\nContinue",
        "**Read this bit.**\r\n\r\n**Continue**",
      ),
    )
    await expect(lines.nth(1).locator("strong")).toHaveText("Continue")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools edits literal link labels without changing their destination", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-link-label-"))
  const file = join(root, "content/pages/start.md")
  const original =
    '# Start\r\n\r\nSee [old guide](/target/?mode=full#details "Open guide") and **keep**.\r\n\r\nKeep [this reference][ref].\r\n\r\n[ref]: /start/\r\n'
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await writeFile(
    join(root, "content/pages/target.md"),
    "# Target\n\n## Details\n\nTarget summary.\n",
  )
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const route = new URL("/start/", server.url).href
  const prose = page.locator("#main .prose > p")
  const link = prose.first().locator("a")
  try {
    await page.goto(route)
    await page.getByRole("button", { name: "Open Docs DevTools" }).click()
    await page.getByRole("button", { name: "Edit page", exact: true }).click()
    await expect(link).toHaveAttribute("data-docs-editor-inline-link")
    await expect(prose.nth(1)).toHaveAttribute("contenteditable", "false")
    await expect(link).not.toHaveAttribute("href")
    await link.click()
    await expect(page).toHaveURL(route)
    expect(await link.evaluate((el) => el.contains(getSelection()?.anchorNode ?? null))).toBe(true)
    await page.evaluate(() => {
      const paragraph = document.querySelector("#main .prose > p")!
      const anchor = paragraph.querySelector("a")!
      getSelection()!.setBaseAndExtent(paragraph.firstChild!, 1, anchor.firstChild!, 3)
    })
    await page.keyboard.insertText("unwanted")
    await expect(page.getByRole("status")).toContainText("Edit inside the link text")
    await expect(link).toHaveText("old guide")
    await expect(prose.first()).toHaveText("See old guide and keep.")
    await link.selectText()
    await page.keyboard.insertText("Guide [v2]")
    await expect(link).toHaveText("Guide [v2]")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(link).toHaveText("old guide")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(link).toHaveText("Guide [v2]")
    const reload = page.waitForEvent("framenavigated", {
      predicate: (frame) => frame === page.mainFrame(),
    })
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    await expect(link).toHaveText("Guide [v2]")
    await expect(link).toHaveAttribute("href", "/target/?mode=full#details")
    expect(await readFile(file, "utf8")).toBe(original.replace("[old guide]", "[Guide \\[v2\\]]"))
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools edits continuously from a section heading into prose", async ({ page }, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-heading-prose-"))
  const file = join(root, "content/pages/start.md")
  const original = "# Start\r\n\r\n## Section title\r\n\r\nFirst paragraph.\r\n\r\nKeep this.\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const heading = page.locator("#main h2")
  const prose = page.locator("#main .prose > p")
  async function openEditor() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(heading).toHaveAttribute("data-docs-editor-block")
  }
  async function saveAndWaitForReload() {
    const navigation = page.waitForEvent("framenavigated", {
      predicate: (frame) => frame === page.mainFrame(),
    })
    await page.getByRole("button", { name: "Save page" }).click()
    await navigation
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0)
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    await openEditor()
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const articleAdd = page.locator('#main [data-layout-region="article"]')
    await expect(articleAdd).toHaveCSS("block-size", "32px")
    const caret = page.locator(".docs-dev-caret-cue")
    const points = await page.evaluate(() => {
      const position = (selector: string, offset: number) => {
        const text = document.querySelector(selector)!.firstChild!
        const range = document.createRange()
        range.setStart(text, offset)
        range.collapse(true)
        const rect = range.getBoundingClientRect()
        return { x: rect.x + 1, y: rect.y + rect.height / 2 }
      }
      return [position("#main h2", 5), position("#main .prose > p", 5)]
    })
    await page.mouse.click(points[0]!.x, points[0]!.y)
    await expect(caret).toBeVisible()
    const sample = await caret.evaluate(async (el) => {
      const frame = () => new Promise(requestAnimationFrame)
      const target = document.querySelector("#main .prose > p")!.firstChild!
      const selection = getSelection()!
      const first = el.getBoundingClientRect()
      selection.collapse(target, 5)
      let before = first
      for (let i = 0; i < 12; i++) {
        await frame()
        before = el.getBoundingClientRect()
        if (before.y > first.y + 1) break
      }
      selection.modify("move", "backward", "character")
      let after = before
      for (let i = 0; i < 4; i++) {
        await frame()
        after = el.getBoundingClientRect()
        if (after.y > before.y) break
      }
      return { descent: before.y - first.y, carried: after.y - before.y }
    })
    expect(sample.descent).toBeGreaterThan(1)
    expect(sample.carried).toBeGreaterThan(0)
    expect(
      await prose.first().evaluate((el) => el.contains(getSelection()?.anchorNode ?? null)),
    ).toBe(true)
    await articleAdd.evaluate((node: HTMLElement) => {
      node.style.blockSize = "16px"
    })
    await expect
      .poll(() =>
        caret.evaluate((el) => {
          const target = getSelection()!.getRangeAt(0).getBoundingClientRect()
          const drawn = el.getBoundingClientRect()
          return Math.abs(drawn.x + drawn.width / 2 - target.x) + Math.abs(drawn.y - target.y)
        }),
      )
      .toBeLessThan(0.5)
    await articleAdd.evaluate((node: HTMLElement) => node.style.removeProperty("block-size"))
    await page.emulateMedia({ reducedMotion: "reduce" })
    await heading.click()
    await expect(caret).toBeHidden()
    await expect(page.locator("#main")).not.toHaveAttribute("data-docs-editor-ink")
    expect(await caret.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await heading.click()
    await page.evaluate(() => {
      const title = document.querySelector("#main h2")!.firstChild!
      const paragraph = document.querySelector("#main .prose > p")!.firstChild!
      getSelection()!.setBaseAndExtent(title, 8, paragraph, 6)
    })
    await page.keyboard.insertText("joined ")
    await expect(heading).toHaveText("Section joined paragraph.")
    await expect(prose).toHaveText(["Keep this."])
    await page.keyboard.press("ControlOrMeta+z")
    await expect(heading).toHaveText("Section title")
    await expect(prose).toHaveText(["First paragraph.", "Keep this."])
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(heading).toHaveText("Section joined paragraph.")
    await saveAndWaitForReload()
    await expect(heading).toHaveAttribute("id", "section-joined-paragraph")
    expect(await readFile(file, "utf8")).toBe(
      original.replace("Section title\r\n\r\nFirst paragraph.", "Section joined paragraph."),
    )
    await openEditor()
    await expect(heading).toHaveText("Section joined paragraph.")
    await expect(prose).toHaveText(["Keep this."])
    await heading.click()
    await page.evaluate(() => {
      const title = document.querySelector("#main h2")!.firstChild!
      getSelection()!.setPosition(title, 7)
    })
    await page.keyboard.press("Enter")
    await expect(heading.first()).toHaveText("Section")
    await expect(page.locator("#main")).toContainText("joined paragraph.")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(heading).toHaveText("Section joined paragraph.")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(heading.first()).toHaveText("Section")
    await saveAndWaitForReload()
    expect(await readFile(file, "utf8")).toBe(
      original.replace("Section title\r\n\r\nFirst paragraph.", "Section\r\n\r\njoined paragraph."),
    )
    await expect(prose).toHaveText(["joined paragraph.", "Keep this."])
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

async function expectCenteredTools(page: import("@playwright/test").Page) {
  const controls = page.getByRole("group", { name: "Format selection" })
  await expect(controls).toBeVisible()
  await expect
    .poll(() =>
      controls.evaluate((bar) => {
        const selected = getSelection()!.getRangeAt(0).getBoundingClientRect()
        const tools = bar.getBoundingClientRect()
        return Math.abs(tools.left + tools.width / 2 - selected.left - selected.width / 2)
      }),
    )
    .toBeLessThan(1)
}

async function openWritingSurface(page: import("@playwright/test").Page, url: string) {
  await page.goto(new URL("/start/", url).href)
  const launch = page.getByRole("button", { name: "Open Docs DevTools" })
  const edit = page.getByRole("button", { name: "Edit page", exact: true })
  await expect(launch.or(edit).first()).toBeVisible()
  if (await launch.isVisible()) await launch.click()
  await edit.click()
}

async function writingFixture(
  page: import("@playwright/test").Page,
  info: TestInfo,
  body: string,
  run: (
    prose: import("@playwright/test").Locator,
    save: () => Promise<string>,
    open: () => Promise<void>,
  ) => Promise<void>,
) {
  const root = await mkdtemp(resolve(".docs-sdk/editor-writing-"))
  const file = join(root, "content/pages/start.md")
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, "# Start\r\n\r\n" + body + "\r\n")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    const prose = page.locator("#main .prose").first()
    const open = async () => {
      await openWritingSurface(page, server.url)
      await expect(prose.locator("[data-docs-editor-block]").first()).toBeVisible()
    }
    const save = async () => {
      const navigation = workbenchDocumentReload(page)
      await page.getByRole("button", { name: "Save page" }).click()
      await navigation
      return readFile(file, "utf8")
    }
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await open()
    await run(prose, save, open)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
}

test("the DevTools dock morphs into page editing controls and back", async ({ page }, info) => {
  await writingFixture(page, info, "Start here.", async () => {
    const dock = page.locator(".docs-dev-dock")
    const editor = dock.getByRole("region", { name: "Edit page" })
    const close = editor.getByRole("button", { name: "Exit Edit mode", exact: true })
    const grip = dock.getByRole("button", { name: "Move toolbar with arrow keys or drag" })
    await expect(dock).toHaveAttribute("data-editing", "")
    await expect(dock).toHaveAttribute("data-dock", "4")
    await expect(dock).toHaveCSS("border-radius", "16px")
    const save = editor.getByRole("button", { name: "Save page" })
    await expect(save).toBeInViewport()
    await expect(save).toBeDisabled()
    await expect(page.getByRole("toolbar", { name: "Docs DevTools", exact: true })).toBeHidden()

    const dockResize = async () => {
      await dock.evaluate((frame) => {
        frame.removeAttribute("data-test-handoff")
        const detect = (event: Event) => {
          const { propertyName } = event as TransitionEvent
          if (event.target !== frame || !["inline-size", "width"].includes(propertyName)) return
          frame.removeEventListener("transitionrun", detect)
          const tools = frame.querySelector(".docs-dev-expanded")!
          const editor = frame.querySelector(".docs-dev-editor-host")!
          requestAnimationFrame(() => {
            const opacity =
              Number(getComputedStyle(tools).opacity) + Number(getComputedStyle(editor).opacity)
            const offset = Math.abs(
              tools.getBoundingClientRect().left - editor.getBoundingClientRect().left,
            )
            frame.setAttribute("data-test-handoff", `${opacity} ${offset}`)
          })
        }
        frame.addEventListener("transitionrun", detect)
      })
      return async () => {
        await expect(dock).toHaveAttribute("data-test-handoff", /.+/)
        const [opacity, offset] = (await dock.getAttribute("data-test-handoff"))!
          .split(" ")
          .map(Number)
        expect(opacity).toBeCloseTo(1, 2)
        expect(offset).toBeLessThan(1)
      }
    }
    const edit = dock.getByRole("button", { name: "Edit page", exact: true })
    const currentAppearance = (button: typeof edit) =>
      button.evaluate(async (node) => {
        await Promise.allSettled(node.getAnimations().map((animation) => animation.finished))
        const { backgroundColor, borderRadius, boxShadow } = getComputedStyle(node)
        return { backgroundColor, borderRadius, boxShadow }
      })

    const exitMotion = await dockResize()
    await close.click()
    await exitMotion()
    await expect(edit).toBeFocused()
    await expect(editor).toBeHidden()
    await expect(page.getByRole("textbox", { name: "Edit document" })).toHaveCount(0)
    let release!: () => void
    const delayed = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(
      "**/__docs/workbench/inline-source",
      async (request) => {
        await delayed
        await request.continue()
      },
      { times: 1 },
    )
    const requested = page.waitForRequest("**/__docs/workbench/inline-source")
    let enterMotion
    try {
      await edit.click()
      await requested
      await expect(dock).not.toHaveAttribute("data-editing", "")
      enterMotion = await dockResize()
    } finally {
      release()
    }
    await enterMotion()
    await expect(editor).toBeVisible()
    await expect(close).toBeFocused()
    await expect(close).toHaveAttribute("data-active", "")

    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.evaluate(() => document.fonts.ready)
    let desktopToolbarWidth = 0
    for (const width of [1440, 390, 320, 280]) {
      await page.setViewportSize({ width, height: 800 })
      await close.click()
      const expanded = dock.locator(".docs-dev-expanded")
      await expect(edit).toHaveCSS("border-radius", "10px")
      let currentStyle: Awaited<ReturnType<typeof currentAppearance>> | undefined
      await expect(edit).toBeFocused()
      await expect
        .poll(() =>
          expanded.evaluate((panel) => {
            const frame = panel.parentElement!.getBoundingClientRect()
            const viewport = document.documentElement.clientWidth
            return (
              frame.left >= 0 &&
              frame.right <= viewport &&
              Array.from(panel.querySelectorAll("button")).every((button) => {
                const rect = button.getBoundingClientRect()
                return (
                  rect.left >= frame.left &&
                  rect.right <= frame.right &&
                  rect.top >= frame.top &&
                  rect.bottom <= frame.bottom
                )
              })
            )
          }),
        )
        .toBe(true)
      const toolbarWidth = (await expanded.boundingBox())!.width
      if (width === 1440) desktopToolbarWidth = toolbarWidth
      else if (width >= 320) expect(Math.abs(toolbarWidth - desktopToolbarWidth)).toBeLessThan(1)
      const config = expanded.getByRole("button", { name: "Config", exact: true })
      await expect(config).toHaveCSS("width", "30px")
      await expect(config.locator("svg")).toBeVisible()
      if (width === 320) {
        const themeSettings = expanded.getByRole("button", { name: "Theme", exact: true })
        await config.hover()
        const configHint = page.getByRole("tooltip").filter({ hasText: "Site configuration" })
        await expect(configHint).toBeVisible()
        const configBox = (await config.boundingBox())!
        const themeBox = (await themeSettings.boundingBox())!
        await page.mouse.move(
          (configBox.x + configBox.width + themeBox.x) / 2,
          configBox.y + configBox.height / 2,
        )
        await themeSettings.hover()
        const adjacentHint = page.getByRole("tooltip").filter({ hasText: "Theme settings" })
        await expect(adjacentHint).toHaveAttribute("data-instant", "")
        await expect(configHint).toBeHidden()
        await themeSettings.click()
        await expect(themeSettings).toHaveAttribute("data-current", "")
        await expect(page.getByRole("dialog", { name: "Theme", exact: true })).toHaveCSS(
          "border-radius",
          "14px",
        )
        currentStyle = await currentAppearance(themeSettings)
        await page.getByRole("button", { name: "Close DevTools settings" }).click()

        await expanded.getByRole("button", { name: "Toolbar preferences" }).click()
        const preferences = page.locator(".docs-dev-preferences")
        await expect(preferences).toHaveCSS("border-radius", "15px")
        await expect(
          preferences.getByRole("menuitemcheckbox", { name: "Always show toolbar" }),
        ).toHaveCSS("border-radius", "10px")
        await page.keyboard.press("Escape")

        const theme = expanded.getByRole("combobox", { name: "Switch theme" })
        await expect(theme).toHaveCSS("width", "30px")
        await expect(theme.locator("svg")).toBeVisible()
        await theme.hover()
        const hint = page.getByRole("tooltip").filter({ hasText: "Switch theme preset" })
        await expect(hint).toBeVisible()
        await expect(hint).toContainText("Islands")
        await expect(hint).toBeInViewport({ ratio: 1 })
        await theme.click()
        await expect(hint).toBeHidden()
        await expect(page.getByRole("option", { name: "Islands", exact: true })).toBeVisible()
        await page.keyboard.press("Escape")
      }
      await edit.click()
      await expect
        .poll(async () => {
          const [editorBox, dockBox] = await Promise.all([editor.boundingBox(), dock.boundingBox()])
          return (
            !!editorBox &&
            !!dockBox &&
            dockBox.x >= 0 &&
            dockBox.x + dockBox.width <= width &&
            editorBox.x >= dockBox.x - 1 &&
            editorBox.x + editorBox.width <= dockBox.x + dockBox.width + 1
          )
        })
        .toBe(true)
      await expect(editor.getByRole("button", { name: "Save page" })).toBeInViewport()
      if (width === 320) {
        const cjk = editor.getByRole("button", { name: "CJK typography" })
        await expect(close).toBeFocused()
        await cjk.focus()
        await cjk.hover()
        const hint = page.getByRole("tooltip").filter({ hasText: "Full-width punctuation" })
        await expect(hint).toBeVisible()
        await expect(hint).toBeInViewport({ ratio: 1 })
        await expect(cjk).toHaveAccessibleDescription(/Full-width punctuation/)
        await page.keyboard.press("Escape")
        await expect(hint).toBeHidden()
        await expect(cjk).toBeFocused()
        await cjk.press("Space")
        await expect(cjk).toHaveAttribute("aria-pressed", "true")
        expect(await currentAppearance(cjk)).toEqual(currentStyle)
      }
      const original = (await dock.boundingBox())!
      await grip.press("ArrowUp")
      await expect(dock).toHaveAttribute("data-dock", "1")
      await expect.poll(async () => (await editor.boundingBox())!.y).toBeLessThan(original.y)
      await grip.press("ArrowDown")
      await expect(dock).toHaveAttribute("data-dock", "4")
    }
    await close.click()
    await expect(editor).toBeHidden()
    await expect(dock.getByRole("button", { name: "Edit page", exact: true })).toBeFocused()
    await grip.press("ArrowRight")
    await expect(dock).toHaveAttribute("data-dock", "5")
    await page.reload()
    await expect(dock).toHaveAttribute("data-dock", "5")
    await dock.getByRole("button", { name: "Toolbar preferences" }).click()
    await page.getByRole("menuitem", { name: "Reset position" }).click()
    await expect(dock).toHaveAttribute("data-dock", "4")
  })
})

test("DevTools adds and moves chrome and orders actions below the outline", async ({
  page,
}, info) => {
  test.setTimeout(240_000)
  const root = await mkdtemp(resolve(".docs-sdk/dev-layout-"))
  const content = join(root, "content/pages")
  const config = join(root, "docs.config.ts")
  await mkdir(content, { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(content, "start.md"),
    "# Start\n\nFirst paragraph.\n\n## Setup\n\n## Usage\n",
  )
  await writeFile(join(content, "reference.md"), "# Reference\n")
  await writeFile(
    config,
    `export default {
  dimensions: { platform: { kind: "preference", values: ["Desktop", "Tablet"], default: "Desktop", persistence: "local" } },
  site: { title: "Layout trial", url: "https://docs.example.org", theme: { navigationPreset: "sidebar" } },
}
`,
  )
  const server = await startWorkbench(root, info)
  const headerTools = page.getByRole("button", { name: "Add to Header tools", exact: true })
  const panel = page.getByRole("dialog", { name: /^Add to / })
  const sidebar = page.locator(".nav-desktop")
  async function addIn(name: string) {
    const button = page.getByRole("button", { name: "Add to " + name, exact: true })
    await button.focus()
    await button.click()
    await expect(panel).toBeVisible()
  }
  async function select(name: string, option: string) {
    await panel.getByRole("combobox", { name, exact: true }).click()
    await page.getByRole("option", { name: option, exact: true }).click()
  }
  async function publish(action: () => Promise<void>) {
    const navigation = page.waitForEvent("framenavigated", {
      predicate: (frame) => frame === page.mainFrame(),
      timeout: 90_000,
    })
    const write = page.waitForResponse(
      (response) =>
        response.url().endsWith("/chrome-layout") &&
        response.request().postData()?.includes('"changes"') === true,
      { timeout: 90_000 },
    )
    await Promise.all([
      action(),
      navigation,
      write.then(async (result) => {
        if (!result.ok()) throw Error(await result.text())
      }),
    ])
    await expect(headerTools).toBeVisible({ timeout: 15000 })
  }
  async function drag(
    from: import("@playwright/test").Locator,
    to: import("@playwright/test").Locator,
    top = false,
  ) {
    await from.click({ trial: true })
    await to.click({ trial: true })
    const start = (await from.boundingBox())!
    const end = (await to.boundingBox())!
    const y = end.y + (top ? 4 : end.height / 2)
    await page.mouse.move(start.x + 16, start.y + start.height / 2)
    await page.mouse.down()
    await page.mouse.move(start.x + 31, start.y + start.height / 2, { steps: 4 })
    await page.mouse.move(end.x + end.width / 2, y, { steps: 12 })
    await page.mouse.move(end.x + end.width / 2, y + 1)
    await expect(page.locator(".docs-dev-navigation-insertion[data-visible]")).toBeVisible()
    await page.mouse.up()
  }
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openWritingSurface(page, server.url)
    await expect(page.getByRole("button", { name: "Edit layout", exact: true })).toHaveCount(0)
    await expect(headerTools).toBeVisible()
    await addIn("Header tools")
    await expect(panel.getByRole("button", { name: "Add item" })).toBeDisabled()
    await select("Placement", "Brand")
    await expect(panel).toHaveAccessibleName("Add to Brand")
    await panel.getByRole("button", { name: "Cancel" }).click()
    await expect(panel).toBeHidden()
    await expect(headerTools).toBeFocused()
    await addIn("Header tools")
    await panel.getByRole("textbox", { name: "Link label" }).fill("Header reference")
    await panel.getByRole("textbox", { name: "Link address" }).fill("/reference/")
    await publish(() => panel.getByRole("button", { name: "Add item" }).click())
    await expect(page.locator(".bar").getByRole("link", { name: "Header reference" })).toBeVisible()
    const brand = page.locator(".bar .brand")
    const [brandBox, toolBox] = await Promise.all([brand.boundingBox(), headerTools.boundingBox()])
    expect(toolBox!.x).toBeGreaterThan(brandBox!.x)
    expect(
      Math.abs(toolBox!.y + toolBox!.height / 2 - brandBox!.y - brandBox!.height / 2),
    ).toBeLessThan(2)
    const startLink = sidebar.getByRole("link", { name: "Start", exact: true })
    const startMenu = sidebar.getByRole("button", { name: "Actions for Start", exact: true })
    await expect(startMenu).toBeVisible()
    await expect
      .poll(async () => {
        const [link, menu] = await Promise.all([startLink.boundingBox(), startMenu.boundingBox()])
        return (
          link &&
          menu &&
          Math.abs(menu.width - menu.height) < 1 &&
          Math.abs(link.y + link.height / 2 - menu.y - menu.height / 2) < 1
        )
      })
      .toBe(true)
    const aboveOutline = page.getByRole("button", {
      name: "Add to Above table of contents",
      exact: true,
    })
    const outlineHeading = page.locator(".outline [data-docs-toc] > p")
    await expect(aboveOutline).toBeVisible()
    await expect(
      aboveOutline.locator("xpath=ancestor::*[@data-layout-region='outline'][1]"),
    ).toHaveCSS("block-size", "32px")
    const [above, heading] = await Promise.all([
      aboveOutline.boundingBox(),
      outlineHeading.boundingBox(),
    ])
    expect(heading!.y - (above!.y + above!.height)).toBeGreaterThanOrEqual(8)
    await addIn("Below sidebar navigation")
    await panel.getByRole("textbox", { name: "Link label" }).fill("Reference index")
    await panel.getByRole("textbox", { name: "Link address" }).fill("/reference/")
    await publish(() => panel.getByRole("button", { name: "Add item" }).click())
    await expect(
      sidebar.locator('[data-region="after"]').getByRole("link", { name: "Reference index" }),
    ).toHaveAttribute("href", "/reference/")

    await addIn("Above sidebar navigation")
    await select("Item type", "Dimension selector")
    await select("Available items", "platform")
    await select("Presentation", "Segmented control")
    await publish(() => panel.getByRole("button", { name: "Add item" }).click())
    const upper = sidebar.locator('[data-region="before"]')
    await expect(upper.locator('[data-presentation="segmented"]')).toContainText("Tablet")

    const search = page.locator(".bar [data-docs-search]:not([data-docs-search-delegated])")
    const target = page.getByRole("button", {
      name: "Add to Above sidebar navigation",
      exact: true,
    })
    await expect(search).toHaveAttribute("draggable", "true")
    await publish(() => drag(search, target))
    const movedSearch = upper.locator("[data-docs-search-proxy]")
    await expect(movedSearch).toBeVisible()
    await expect(page.locator(".bar [data-docs-search]")).toHaveAttribute(
      "data-docs-search-delegated",
      "",
    )
    await expect(page.locator(".bar [data-docs-search-delegated] > button")).toBeHidden()
    await movedSearch.getByRole("button", { name: "Search", exact: true }).click()
    const closeSearch = page.getByRole("button", { name: "Close search", exact: true }).first()
    await expect(closeSearch).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(closeSearch).toBeHidden()
    await expect(page.locator(".bar [data-docs-search-delegated] > button")).toBeHidden()

    const actions = page.locator(".outline .outline-actions")
    const addAction = actions.getByRole("button", { name: "Add to TOC Actions" })
    const markdown = actions.getByRole("link", { name: "Open as Markdown" })
    await expect(addAction).toHaveText("Add item")
    await expect(addAction).toHaveCSS("border-top-style", "dashed")
    await expect(addAction).toHaveCSS("box-shadow", "none")
    await expect(actions).toHaveCSS("border-top-width", "1px")
    const mount = addAction.locator("xpath=ancestor::*[@data-layout-region='outlineActions'][1]")
    await page.emulateMedia({ reducedMotion: "reduce" })
    await expect(mount).toHaveCSS("animation-name", "none")
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await expect(mount).toHaveCSS("animation-name", "docs-dev-layout-slot-reveal")
    const heights = await mount.evaluate((node: HTMLElement) => {
      node.style.animation = "none"
      node.getBoundingClientRect()
      node.style.removeProperty("animation")
      const animation = node.getAnimations()[0]
      if (!animation) return []
      animation.pause()
      const frames = [0, 120, 240].map((time) => {
        animation.currentTime = time
        return node.getBoundingClientRect().height
      })
      animation.finish()
      return frames
    })
    expect(heights[0]).toBe(0)
    expect(heights[1]).toBeGreaterThan(0)
    expect(heights[1]).toBeLessThan(32)
    expect(heights[2]).toBe(32)
    await expect(mount).toHaveCSS("block-size", "32px")
    const addedRow = (await addAction.boundingBox())!
    const markdownRow = (await markdown.locator("..").boundingBox())!
    const outlineMenu = actions.getByRole("button", {
      name: "Actions for Open as Markdown",
      exact: true,
    })
    await expect(async () => {
      const [iconBox, menuBox] = await Promise.all([
        markdown.locator("svg").boundingBox(),
        outlineMenu.boundingBox(),
      ])
      expect(menuBox!.x - iconBox!.x - iconBox!.width).toBeGreaterThanOrEqual(4)
      expect(
        Math.abs(menuBox!.y + menuBox!.height / 2 - iconBox!.y - iconBox!.height / 2),
      ).toBeLessThan(1)
    }).toPass({ timeout: 1500 })
    expect(Math.abs(addedRow.width - markdownRow.width)).toBeLessThan(1)
    expect(addedRow.y).toBeGreaterThan(markdownRow.y)
    await addIn("TOC Actions")
    await expect(panel.getByRole("combobox", { name: "Placement" })).toHaveCount(0)
    await expect(panel.locator(".docs-preference-group > .docs-preference-row")).toHaveCount(3)
    await select("Item type", "Built-in action")
    await select("Available items", "Copy page")
    await publish(() => panel.getByRole("button", { name: "Add item" }).click())
    const copy = actions.getByRole("button", { name: "Copy page", exact: true })
    await expect(copy).toBeVisible()
    await publish(() => drag(copy, markdown, true))
    await expect(actions.locator("[data-docs-chrome-index]")).toHaveText([
      "Copy page",
      "Open as Markdown",
      "Scroll to top",
    ])

    await copy.click({ button: "right" })
    await publish(() => page.getByRole("menuitem", { name: "Remove item", exact: true }).click())
    await expect(copy).toHaveCount(0)
    await expect(addAction).toBeVisible()

    const reference = sidebar
      .locator('[data-region="after"]')
      .getByRole("link", { name: "Reference index" })
    await reference.hover()
    await sidebar.getByRole("button", { name: "Actions for Reference index", exact: true }).click()
    const moveTo = page.getByRole("menuitem", { name: "Move to", exact: true })
    const earlier = page.getByRole("menuitem", { name: "Move earlier", exact: true })
    await expect(moveTo).toBeVisible()
    expect(await moveTo.evaluate((node) => getComputedStyle(node).paddingInlineStart)).toBe(
      await earlier.evaluate((node) => getComputedStyle(node).paddingInlineStart),
    )
    await moveTo.hover()
    const destination = page.getByRole("menuitem", {
      name: "Above sidebar navigation",
      exact: true,
    })
    await expect(destination).toBeVisible()
    await publish(() => destination.click())
    await expect(upper.getByRole("link", { name: "Reference index" })).toBeVisible()
    await expect(sidebar.locator('[data-region="after"]')).toHaveCount(0)
    expect(await readFile(config, "utf8")).toMatch(/"presentation":\s*"segmented"/)
    await expect(page).toHaveURL(new URL("/start/", server.url).href)
    await expect(mount).toHaveCSS("block-size", "32px")
    await mount.evaluate((node) => {
      const sample = () => {
        const height = node.getBoundingClientRect().height
        if (height > 0 && height < 31)
          document.documentElement.dataset.testLayoutClosingHeight = String(height)
        else if (node.isConnected) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    await page.getByRole("button", { name: "Exit Edit mode", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-test-layout-closing-height", /.+/)
    await expect(page.locator(".docs-dev-layout-mount")).toHaveCount(0)
    await expect(markdown).toBeVisible()
    await expect(markdown).not.toHaveAttribute("draggable")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools selects the whole document with the platform shortcut", async ({ page }, info) => {
  await writingFixture(
    page,
    info,
    "First paragraph.\r\n\r\n## Section\r\n\r\nLast paragraph.",
    async (prose) => {
      await prose.locator("p").first().click()
      await page.keyboard.press("ControlOrMeta+a")
      const selected = await page.evaluate(() => {
        const selection = getSelection()!
        const range = selection.getRangeAt(0)
        return {
          text: selection.toString().trim().replace(/\s+/g, " "),
          chrome: range.intersectsNode(document.querySelector(".bar")!),
        }
      })
      expect(selected).toEqual({
        text: "Start First paragraph. Section Last paragraph.",
        chrome: false,
      })
      await page.keyboard.press("ArrowRight")
      expect(await page.evaluate(() => getSelection()?.isCollapsed)).toBe(true)
    },
  )
})

test("DevTools glides the caret across typing, line breaks, and joins", async ({ page }, info) => {
  await writingFixture(page, info, "Type here first.\r\n\r\nA second paragraph.", async (prose) => {
    const surface = page.getByRole("textbox", { name: "Edit document" })
    const cue = page.locator(".docs-dev-caret-cue")
    await prose.locator("p").first().click()
    await expect(cue).toBeVisible()
    await cue.evaluate((element) => {
      const observer = new MutationObserver(() => {
        const matrix = new DOMMatrixReadOnly((element as HTMLElement).style.transform)
        const path = JSON.parse(element.getAttribute("data-test-caret-path") ?? "[]") as number[][]
        path.push([matrix.m41, matrix.m42])
        element.setAttribute("data-test-caret-path", JSON.stringify(path))
      })
      observer.observe(element, { attributes: true, attributeFilter: ["style"] })
    })
    const measure = async (move: () => Promise<void>, axis: 0 | 1, direction: number) => {
      const before = await cue.evaluate(async (element) => {
        const position = () => {
          const transform = (element as HTMLElement).style.transform
          const { m41, m42 } = new DOMMatrixReadOnly(transform)
          return [m41, m42]
        }
        let prior = position()
        for (let still = 0; still < 3;) {
          await new Promise(requestAnimationFrame)
          const next = position()
          still = next[0] === prior[0] && next[1] === prior[1] ? still + 1 : 0
          prior = next
        }
        element.removeAttribute("data-test-caret-path")
        return prior
      })
      await move()
      await expect
        .poll(async () => {
          const path = JSON.parse(
            (await cue.getAttribute("data-test-caret-path")) ?? "[]",
          ) as number[][]
          return path.filter((point) => direction * (point[axis]! - before[axis]!) > 1).length
        })
        .toBeGreaterThan(2)
    }

    await measure(() => page.keyboard.type("X"), 0, 1)
    await expect(prose).toContainText("X")
    await measure(() => page.keyboard.press("Enter"), 1, 1)
    expect(await surface.evaluate(() => getSelection()?.focusOffset)).toBe(0)
    await measure(() => page.keyboard.press("Backspace"), 1, -1)
    await expect(prose.locator("p")).toHaveCount(2)

    await page.emulateMedia({ reducedMotion: "reduce" })
    await expect(cue).toBeHidden()
    await page.keyboard.type("Y")
    await expect(prose).toContainText("XY")
    await expect(cue).toBeHidden()
  })
})

test("DevTools keeps painting the caret as its target changes every frame", async ({
  page,
}, info) => {
  await writingFixture(page, info, "abcdefghijklmnopqrstuv", async (prose) => {
    const paragraph = prose.locator("p").first()
    await paragraph.click()
    await expect(page.locator(".docs-dev-caret-cue")).toBeVisible()
    const result = await paragraph.evaluate(async (node) => {
      const cue = document.querySelector(".docs-dev-caret-cue")!
      const selection = getSelection()!
      const frame = () => new Promise(requestAnimationFrame)
      const x = () => cue.getBoundingClientRect().left
      selection.collapse(node.firstChild, 0)
      for (let i = 0; i < 24; i++) await frame()

      const samples = [x()]
      let restarts = 0
      for (let i = 1; i <= 18; i++) {
        selection.collapse(node.firstChild, i)
        await frame()
        samples.push(x())
        restarts += cue.getAnimations().length
      }
      const turn = x()
      selection.collapse(node.firstChild, 2)
      const reverse: number[] = []
      for (let i = 0; i < 24; i++) {
        await frame()
        reverse.push(x())
      }
      return {
        advances: samples.slice(2).filter((position, i) => position > samples[i + 1]!).length,
        restarts,
        turn,
        reverseSteps: reverse.slice(1).filter((position, i) => position < reverse[i]!).length,
        last: reverse.at(-1)!,
      }
    })
    expect(result.advances).toBeGreaterThanOrEqual(15)
    expect(result.restarts).toBe(0)
    expect(result.reverseSteps).toBeGreaterThan(2)
    expect(result.last).toBeLessThan(result.turn - 30)
  })
})

test("DevTools keeps caret motion through a small pointer movement and an empty selection endpoint", async ({
  page,
}, info) => {
  await writingFixture(page, info, "First text line.\r\n\r\nSecond text line.", async (prose) => {
    const first = prose.locator("p").first()
    const surface = page.getByRole("textbox", { name: "Edit document" })
    await first.click({ position: { x: 5, y: 10 } })
    const cue = page.locator(".docs-dev-caret-cue")
    await expect(cue).toBeVisible()
    const position = await first.evaluate((node) => {
      const range = document.createRange()
      range.setStart(node.firstChild!, node.textContent!.length)
      range.collapse(true)
      const rect = range.getBoundingClientRect()
      return { x: rect.x, y: rect.y + rect.height / 2 }
    })
    await cue.evaluate((node) => {
      let count = 0
      new MutationObserver(() => node.setAttribute("data-test-frames", String(++count))).observe(
        node,
        { attributes: true, attributeFilter: ["style"] },
      )
    })
    await page.mouse.move(position.x, position.y)
    await page.mouse.down()
    await page.mouse.move(position.x, position.y + 1)
    await page.mouse.up()
    await expect
      .poll(async () => Number(await cue.getAttribute("data-test-frames")))
      .toBeGreaterThan(2)

    await first.evaluate((node) =>
      getSelection()!.collapse(node.firstChild, node.textContent!.length),
    )
    await page.keyboard.press("Enter")
    const empty = prose.locator("p").nth(1)
    await expect(empty).toHaveText("")
    await empty.evaluate((node) => {
      const previous = node.previousElementSibling!.firstChild!
      getSelection()!.setBaseAndExtent(node, 0, previous, previous.textContent!.length - 4)
    })
    await expect(surface).toHaveAttribute("data-docs-editor-ink", "selection")
    await expect(cue).toBeVisible()
    await page.keyboard.press("ArrowRight")
    await expect(surface).toHaveAttribute("data-docs-editor-ink", "caret")
  })
})

test("DevTools suggests Markdown closers and accepts them with Tab", async ({ page }, info) => {
  await writingFixture(page, info, "Start here.\r\n\r\nNext paragraph.", async (prose, save) => {
    const line = prose.locator("p").first()
    await line.click()
    await line.evaluate((node) =>
      getSelection()!.collapse(node.firstChild, node.textContent!.length),
    )
    const guide = page.locator(".docs-dev-inline-guide")
    await page.keyboard.type(" *")
    await expect(guide).toBeHidden()
    await page.keyboard.type("one")
    await expect(guide).toHaveText("*Tab")
    await expect(line.locator("em")).toHaveCount(0)
    await page.keyboard.press("Tab")
    await expect(line.locator("em")).toHaveText("one")
    await expect(guide).toHaveText("Shift Tab")
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.type("s")
    await expect(line.locator("em")).toHaveText("ones")
    await page.keyboard.press("Tab")
    await page.keyboard.type(" **bold")
    await expect(guide).toHaveText("**Tab")
    await page.keyboard.press("Tab")
    await expect(line.locator("strong")).toHaveText("bold")
    await page.keyboard.type(" ~~old")
    await expect(guide).toHaveText("~~Tab")
    await page.keyboard.press("Tab")
    await expect(line.locator("del")).toHaveText("old")
    await page.keyboard.insertText(" `code")
    await expect(guide).toHaveText("`Tab")
    await page.keyboard.press("Tab")
    await expect(line.locator("code")).toHaveText("code")
    await page.keyboard.type(" (x")
    await expect(guide).toHaveText("Tab")
    await page.keyboard.press("Tab")
    await page.keyboard.type(".")
    expect((await line.textContent())?.replaceAll("\u200b", "").replaceAll("\u00a0", " ")).toBe(
      "Start here. ones bold old code (x).",
    )
    expect(await save()).toBe(
      "# Start\r\n\r\nStart here. *ones* **bold** ~~old~~ `code` (x).\r\n\r\nNext paragraph.\r\n",
    )
  })
})

test("DevTools closes inline marks immediately and formats a selection in place", async ({
  page,
}, info) => {
  await writingFixture(page, info, "Start here\r\n\r\nNext paragraph", async (prose, save) => {
    const first = prose.locator("p").first()
    await first.click()
    await first.evaluate((node) =>
      getSelection()!.collapse(node.firstChild, node.textContent!.length),
    )
    await page.keyboard.type(" **bold**")
    await expect(first.locator("strong")).toHaveText("bold")
    await expect(page.locator(".docs-dev-caret-cue")).toBeVisible()
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first).toHaveText("Start here **bold**")
    expect(await first.evaluate(() => getSelection()?.isCollapsed)).toBe(true)
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await page.keyboard.type("! *word* ~~old~~ `snake_case`.")
    await expect(first.locator("strong")).toHaveText("bold")
    await expect(first.locator("em")).toHaveText("word")
    await expect(first.locator("del")).toHaveText("old")
    await expect(first.locator("code")).toHaveText("snake_case")
    const second = prose.locator("p").last()
    await second.evaluate((node) =>
      getSelection()!.setBaseAndExtent(node.firstChild!, 4, node.firstChild!, 0),
    )
    const tools = page.getByRole("group", { name: "Format selection" })
    await expect(tools).toBeVisible()
    await tools.getByRole("button", { name: "Strike through selection" }).click()
    await expect(second.locator("strike, s, del")).toHaveText("Next")
    await page.keyboard.press("Escape")
    await expect(tools).toBeHidden()
    expect(await second.evaluate(() => getSelection()?.toString())).toBe("Next")
    expect(await save()).toBe(
      "# Start\r\n\r\nStart here **bold**! *word* ~~old~~ `snake_case`.\r\n\r\n~~Next~~ paragraph\r\n",
    )
    await expect(second.locator("del")).toHaveText("Next")
  })
})

test("DevTools continues from a quote through a divider and a typed code fence", async ({
  page,
}, info) => {
  await writingFixture(page, info, "Keep this\r\n\r\nAfter", async (prose, save, open) => {
    const first = prose.locator("p").first()
    await first.click()
    await first.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
    await page.keyboard.type("> ")
    await expect(prose.locator("blockquote")).toHaveText("Keep this")
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End")
    await page.keyboard.press("Enter")
    await page.keyboard.type("---")
    await page.keyboard.press("Enter")
    await expect(prose.locator("hr")).toHaveCount(1)
    await page.keyboard.type("```ts")
    await page.keyboard.press("Enter")
    await page.keyboard.type("const x = 1")
    await page.keyboard.press("Enter")
    await page.keyboard.insertText("```")
    await page.keyboard.press("ControlOrMeta+Enter")
    await page.keyboard.type("Exit")
    const result =
      "# Start\r\n\r\n> Keep this\r\n\r\n---\r\n\r\n````ts\r\nconst x = 1\r\n```\r\n````\r\n\r\nExit\r\n\r\nAfter\r\n"
    expect(await save()).toBe(result)
    await open()
    const quote = prose.locator("blockquote")
    await expect(quote).toHaveAttribute("data-docs-editor-field", "quote")
    await quote.click()
    await quote.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
    await page.keyboard.press("Backspace")
    await expect(prose.locator("blockquote")).toHaveCount(0)
    expect(await save()).toBe(result.replace("> Keep", "Keep"))
  })
})

for (const [language, source, keyword] of [
  ["ts", "const answer = 42", "const"],
  ["java", "public class Example {}", "public"],
] as const) {
  test(`DevTools highlights a newly typed ${language} fence before saving`, async ({
    page,
  }, info) => {
    await writingFixture(page, info, "Before\r\n\r\nAfter", async (prose) => {
      const paragraph = prose.locator("p").first()
      await paragraph.click()
      await paragraph.evaluate((node) =>
        getSelection()!.collapse(node.firstChild, node.textContent.length),
      )
      await page.keyboard.press("Enter")
      await page.keyboard.type("```" + language)
      await page.keyboard.press("Enter")
      await page.keyboard.insertText(source)
      const fence = prose.locator("pre[data-docs-editor-fence]")
      await expect(fence).toHaveText(source)
      await expect
        .poll(() =>
          fence.evaluate(
            (node, word) =>
              [...CSS.highlights.entries()].some(
                ([name, ink]) =>
                  name.startsWith("docs-dev-code-") &&
                  [...ink].some(
                    (range) =>
                      node.contains(range.startContainer) &&
                      range.toString().split(/\s+/).includes(word),
                  ),
              ),
            keyword,
          ),
        )
        .toBe(true)
      await expect(page.getByRole("button", { name: "Save page" })).toBeEnabled()
    })
  })
}

test("DevTools exits a newly inserted list with Backspace at the first item", async ({
  page,
}, info) => {
  await writingFixture(page, info, "Keep this.\r\n\r\nAfter.", async (prose, save) => {
    const first = prose.locator(":scope > :first-child")
    await first.click()
    await first.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
    await page.keyboard.type("- ")
    await expect(first).toHaveJSProperty("localName", "ul")
    await page.keyboard.press("Backspace")
    await expect(prose.locator("ul")).toHaveCount(0)
    await expect(first).toHaveText(/^-?Keep this\.$/)
    await expect(
      page.getByText("This selection crosses protected document content.", { exact: false }),
    ).toHaveCount(0)
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(prose.locator("ul li")).toHaveText("Keep this.")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first).toHaveText(/^-?Keep this\.$/)
    await first.evaluate((node) => {
      getSelection()!.collapse(node.firstChild, node.textContent!.startsWith("-") ? 1 : 0)
    })
    if ((await first.textContent())?.startsWith("-")) await page.keyboard.press("Backspace")
    await page.keyboard.insertText("Try ")
    await expect(first).toHaveText("Try Keep this.")
    expect(await save()).toBe("# Start\r\n\r\nTry Keep this.\r\n\r\nAfter.\r\n")
  })
})

test("DevTools clears a bare list marker with one Backspace", async ({ page }, info) => {
  await writingFixture(page, info, "Before.\r\n\r\nAfter.", async (prose, save) => {
    const before = prose.getByText("Before.", { exact: true })
    await before.click()
    await before.evaluate((node) =>
      getSelection()!.collapse(node.firstChild, node.firstChild!.textContent!.length),
    )
    await page.keyboard.press("Enter")
    await page.keyboard.type("- ")
    const list = prose.locator(":scope > ul")
    await expect(list.locator("li")).toHaveText([""])
    await page.keyboard.press("Backspace")
    await expect(list).toHaveCount(0)
    await expect(prose).not.toContainText("-")
    await page.keyboard.insertText("Plain paragraph.")
    expect(await save()).toBe("# Start\r\n\r\nBefore.\r\n\r\nPlain paragraph.\r\n\r\nAfter.\r\n")
  })
})

for (const [tag, marker] of [
  ["ul", "-"],
  ["ol", "1."],
] as const) {
  test(`DevTools removes an emptied draft list one item at a time (${tag})`, async ({
    page,
  }, info) => {
    await writingFixture(page, info, "Before.\r\n\r\nAfter.", async (prose, save) => {
      const before = prose.getByText("Before.", { exact: true })
      await before.click()
      await before.evaluate((node) =>
        getSelection()!.collapse(node.firstChild, node.firstChild!.textContent!.length),
      )
      await page.keyboard.press("Enter")
      await page.keyboard.type(marker + " A")
      await page.keyboard.press("Enter")
      await page.keyboard.type("B")
      await page.keyboard.press("Enter")
      await page.keyboard.type("C")
      const list = prose.locator(":scope > " + tag)
      await expect(list.locator("li")).toHaveText(["A", "B", "C"])
      for (const items of [["A", "B", ""], ["A", "B"], ["A", ""], ["A"], [""], []]) {
        await page.keyboard.press("Backspace")
        await expect(list.locator("li")).toHaveText(items)
      }
      await expect(list).toHaveCount(0)
      await expect(
        page.getByText("This selection crosses protected document content.", { exact: false }),
      ).toHaveCount(0)
      await page.keyboard.insertText("Replacement.")
      expect(await save()).toBe("# Start\r\n\r\nBefore.\r\n\r\nReplacement.\r\n\r\nAfter.\r\n")
    })
  })
}

test("DevTools indents and toggles tasks across native undo and a reload", async ({
  page,
}, info) => {
  await writingFixture(page, info, "Plan\r\n\r\nAfter", async (prose, save, open) => {
    const first = prose.locator("p").first()
    await first.click()
    await first.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
    await page.keyboard.type("- [ ] ")
    const boxes = prose.getByRole("checkbox")
    await expect(boxes.first()).not.toBeChecked()
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End")
    await page.keyboard.press("ControlOrMeta+Enter")
    await expect(boxes.first()).toBeChecked()
    await page.keyboard.press("Enter")
    await page.keyboard.type("[x] Write")
    await page.keyboard.press("Tab")
    await expect(prose.locator("ul ul li")).toHaveText("Write")
    await page.keyboard.press("Shift+Tab")
    await expect(prose.locator("ul ul")).toHaveCount(0)
    await page.keyboard.press("Tab")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(prose.locator("ul ul")).toHaveCount(0)
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(prose.locator("ul ul li")).toHaveText("Write")
    const result = "# Start\r\n\r\n- [x] Plan\r\n  - [x] Write\r\n\r\nAfter\r\n"
    expect(await save()).toBe(result)
    await open()
    await expect(boxes.last()).toBeEnabled()
    await boxes.last().click()
    await expect(boxes.last()).not.toBeChecked()
    expect(await save()).toBe(result.replace("[x] Write", "[ ] Write"))
  })
})

test("DevTools animates paragraph and heading conversions @editor", async ({
  page,
  browserName,
}, info) => {
  test.skip(browserName === "firefox", "Firefox inserts an extra paragraph during conversion.")
  await writingFixture(
    page,
    info,
    "First section\r\n\r\nKeep this.\r\n\r\n## Second\r\n\r\n## Third",
    async (prose, save) => {
      const first = prose.locator(":scope > :first-child")
      const draftLinks = page.locator('[data-docs-toc] a[href^="#docs-draft-heading-"]')
      await first.click()
      await first.evaluate((node) => {
        getSelection()!.collapse(node.firstChild, 0)
        const parent = node.parentElement!
        const surface = node.closest("[data-docs-editor-surface]")!
        surface.addEventListener("input", () => {
          const line = parent.firstElementChild!
          const animation = line
            .getAnimations()
            .find((item) =>
              (item.effect as KeyframeEffect).getKeyframes().some((frame) => "fontSize" in frame),
            )
          if (!animation) return
          animation.pause()
          const sizeAt = (time: number) => {
            animation.currentTime = time
            const style = getComputedStyle(line)
            return [
              parseFloat(style.fontSize),
              parseFloat(style.marginBlockStart),
              line.nextElementSibling!.getBoundingClientRect().top,
            ]
          }
          const start = sizeAt(0)
          const middle = sizeAt(50)
          const end = sizeAt(Number(animation.effect!.getTiming().duration))
          animation.finish()
          const interpolated = middle.every((value, i) =>
            line.matches("h2")
              ? start[i]! < value && value < end[i]!
              : start[i]! > value && value > end[i]!,
          )
          if (interpolated) parent.setAttribute("data-test-animated", line.localName)
        })
      })
      await page.keyboard.type("# ")
      await expect(prose).toHaveAttribute("data-test-animated", "h2")
      await expect(draftLinks).toHaveText(["First section", "First section"])
      await expect(page.locator("[data-docs-toc] a").first()).toHaveText("First section")
      await page.keyboard.press("Backspace")
      await expect(prose).toHaveAttribute("data-test-animated", "p")
      await expect(draftLinks).toHaveCount(0)
      await page.keyboard.type("# ")
      expect(await save()).toContain("## First section")
      await expect(page.locator('[data-docs-toc] a[href="#first-section"]')).toHaveText([
        "First section",
        "First section",
      ])
    },
  )
})

test("DevTools carries heading motion through reversals and closes a multi-paragraph gap", async ({
  page,
}, info) => {
  await writingFixture(
    page,
    info,
    "Alpha 中文 👩‍💻\r\n\r\nBeta\r\n\r\nGamma\r\n\r\nDelta",
    async (prose) => {
      const first = prose.locator(":scope > :first-child")
      await first.click()
      const originalTop = await first.evaluate((node) => {
        getSelection()!.collapse(node.firstChild, 0)
        const parent = node.parentElement!
        let seen: Animation | undefined
        const surface = node.closest("[data-docs-editor-surface]")!
        function inspect() {
          const line = parent.firstElementChild!
          const motion = line.getAnimations()[0]
          if (!motion || seen === motion) return
          seen = motion
          motion.pause()
          const size = (time: number) => {
            motion.currentTime = time
            return parseFloat(getComputedStyle(line).fontSize)
          }
          if (line.matches("h2")) {
            parent.setAttribute("data-test-turn", String(size(34)))
          } else {
            observer.disconnect()
            surface.removeEventListener("input", inspect)
            const atTurn = size(0)
            const nextFrame = size(1000 / 120)
            motion.finish()
            const final = parseFloat(getComputedStyle(line).fontSize)
            parent.setAttribute(
              "data-test-continuous",
              String(
                Math.abs(atTurn - Number(parent.getAttribute("data-test-turn"))) < 0.05 &&
                  nextFrame > atTurn &&
                  final < atTurn,
              ),
            )
          }
        }
        const observer = new MutationObserver(inspect)
        observer.observe(parent, { childList: true })
        surface.addEventListener("input", inspect)
        return parent.lastElementChild!.getBoundingClientRect().top
      })
      await page.keyboard.type("# ")
      await expect(prose).toHaveAttribute("data-test-turn")
      await page.keyboard.press("Backspace")
      await expect(prose).toHaveAttribute("data-test-continuous", "true")
      await prose.evaluate((node) => {
        const lines = [...node.querySelectorAll("p")].filter((line) => line.textContent)
        getSelection()!.setBaseAndExtent(lines[0]!.firstChild!, 3, lines[2]!.firstChild!, 2)
        const after = lines[3]!
        node.closest("[data-docs-editor-surface]")!.addEventListener(
          "input",
          () => {
            const motion = node.firstElementChild!.getAnimations()[0]
            if (!motion) return
            motion.pause()
            motion.currentTime = 0
            node.setAttribute("data-test-before", String(after.getBoundingClientRect().top))
            motion.currentTime = 42
            node.setAttribute("data-test-mid", String(after.getBoundingClientRect().top))
            motion.finish()
          },
          { once: true },
        )
      })
      await page.keyboard.press("Backspace")
      await expect(first).toHaveText("Alpmma")
      await expect(prose).toHaveAttribute("data-test-mid")
      const before = Number(await prose.getAttribute("data-test-before"))
      const mid = Number(await prose.getAttribute("data-test-mid"))
      expect(Math.abs(before - originalTop)).toBeLessThan(1)
      expect(mid).toBeLessThan(before)
      expect(
        await prose
          .locator("p")
          .last()
          .evaluate((node) => node.getBoundingClientRect().top),
      ).toBeLessThan(mid)
      await page.keyboard.press("ControlOrMeta+z")
      await expect(first).toHaveText("Alpha 中文 👩‍💻")
      expect(await first.evaluate((node) => node.getAnimations().length)).toBe(0)
    },
  )
})

test("DevTools keeps typing in sync and resizes Markdown headings in the reading flow", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-heading-input-"))
  const file = join(root, "content/pages/start.md")
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, "# Start\r\n\r\nFirst section\r\n\r\nKeep this.\r\n")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await openWritingSurface(page, server.url)
    const first = page.locator("#main .prose > :first-child")
    await expect(first).toHaveAttribute("data-docs-editor-block")
    await first.click()
    await first.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
    await page.keyboard.type("#")
    expect(await first.evaluate(() => getSelection()?.focusOffset)).toBe(1)
    await expect
      .poll(() =>
        page.locator(".docs-dev-caret-cue").evaluate((cue) => {
          const native = getSelection()!.getRangeAt(0).getBoundingClientRect()
          const rect = cue.getBoundingClientRect()
          return Math.abs(rect.x + rect.width / 2 - native.x) + Math.abs(rect.y - native.y)
        }),
      )
      .toBeLessThan(0.5)
    await first.evaluate((node) => {
      const parent = node.parentElement!
      const watcher = new MutationObserver(() => {
        const heading = parent.firstElementChild!
        const motion = heading.getAnimations()[0]
        if (!motion || heading.localName !== "h2") return
        watcher.disconnect()
        motion.pause()
        motion.currentTime = 0
        const measure = () => [
          parseFloat(getComputedStyle(heading).fontSize),
          parseFloat(getComputedStyle(heading).fontWeight),
          parseFloat(getComputedStyle(heading).lineHeight),
          heading.nextElementSibling!.getBoundingClientRect().y,
        ]
        const start = measure()
        motion.currentTime = 50
        const middle = measure()
        motion.finish()
        const end = measure()
        parent.setAttribute(
          "data-test-resized",
          String(middle.every((value, i) => value > start[i]! && value < end[i]!)),
        )
      })
      watcher.observe(parent, { childList: true })
    })
    await page.keyboard.press("Space")
    await expect(page.locator("#main .prose")).toHaveAttribute("data-test-resized", "true")
    await expect(page.locator("#main h2")).toHaveText("First section")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first).toHaveText("#First section")
    expect(await first.evaluate(() => getSelection()?.isCollapsed)).toBe(true)
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(page.locator("#main h2")).toHaveText("First section")
    await first.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
    await page.keyboard.press("Backspace")
    await expect(page.locator("#main .prose > p")).toHaveText(["First section", "Keep this."])
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.keyboard.type("### ")
    await expect(page.locator("#main h3")).toHaveText("First section")
    expect(await first.evaluate((node) => node.getAnimations().length)).toBe(0)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await first.evaluate((node) => {
      getSelection()!.collapse(node.firstChild, node.textContent!.length)
      node.closest("[data-docs-editor-surface]")!.addEventListener(
        "input",
        () => {
          const line = node.nextElementSibling!
          const motion = line.getAnimations()[0]
          if (!motion) return
          motion.pause()
          motion.currentTime = 0
          const start = line.getBoundingClientRect().top
          const style = getComputedStyle(line)
          const inkFits = parseFloat(style.lineHeight) >= parseFloat(style.fontSize)
          motion.currentTime = 30
          const middle = line.getBoundingClientRect().top
          motion.finish()
          node.setAttribute(
            "data-test-enter",
            String(inkFits && start < middle && middle < line.getBoundingClientRect().top),
          )
        },
        { once: true },
      )
    })
    await page.keyboard.press("Enter")
    await expect(first).toHaveAttribute("data-test-enter", "true")
    await page.keyboard.type("## ")
    await page.keyboard.insertText("第二节")
    await expect(page.locator("#main .prose > h2")).toHaveText("第二节")
    const navigation = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await navigation
    expect(await readFile(file, "utf8")).toBe(
      "# Start\r\n\r\n### First section\r\n\r\n## 第二节\r\n\r\nKeep this.\r\n",
    )
    await expect(page.locator("#main h3")).toHaveText("First section")
    await expect(page.locator("#main h2")).toHaveText("第二节")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools animates new list rows and saves consecutive inline shortcuts", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-markdown-input-"))
  const file = join(root, "content/pages/start.md")
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, "# Start\r\n\r\nFirst step\r\n\r\nKeep this.\r\n")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await openWritingSurface(page, server.url)
    const first = page.locator("#main .prose > :first-child")
    await expect(first).toHaveAttribute("data-docs-editor-block")
    await first.click()
    await first.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
    await page.keyboard.type("3) ")
    const list = page.locator("#main .prose > ol")
    await expect(list).toHaveAttribute("start", "3")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first).toHaveText("3)First step")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(list).toHaveText("First step")
    await list.evaluate((node) => {
      const item = node.firstElementChild!
      getSelection()!.collapse(item.firstChild, item.textContent!.length)
      // Native editing can deliver mutations before the input event. Sample
      // after the editor has scheduled motion, before the first paint.
      const surface = node.closest("[data-docs-editor-surface]")!
      surface.addEventListener(
        "input",
        () => {
          const motion = node.lastElementChild!.getAnimations()[0]
          if (!motion) return
          motion.pause()
          const top = () => node.nextElementSibling!.getBoundingClientRect().top
          motion.currentTime = 0
          const start = top()
          motion.currentTime = 45
          const middle = top()
          motion.finish()
          node.setAttribute("data-test-flow", String(start < middle && middle < top()))
        },
        { once: true },
      )
    })
    await page.keyboard.press("Enter")
    await expect(list.locator("li")).toHaveCount(2)
    const flowed = await list.getAttribute("data-test-flow")
    await page.keyboard.type("Second step")
    await page.keyboard.press("Enter")
    await page.keyboard.press("Enter")
    const prose = page.locator("#main .prose > ol + p")
    await expect(prose).toHaveText("")
    const sentence = "Use **bold** and *italic* and `docs dev` again."
    await page.keyboard.type(sentence)
    await expect(prose.locator("strong")).toHaveText("bold")
    await expect(prose.locator("em")).toHaveText("italic")
    await expect(prose.locator("code")).toHaveText("docs dev")
    await expect(prose).toHaveText("Use bold and italic and docs dev again.")
    expect.soft(flowed).toBe("true")
    const markup = await page.locator("#main .prose").first().innerHTML()
    const failure = page.locator(".docs-dev-page-editor [role=status]").filter({ hasNotText: /…$/ })
    const navigation = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await Promise.race([
      navigation,
      failure.waitFor().then(async () => {
        throw new Error((await failure.textContent()) + "\n" + markup)
      }),
    ])
    expect(await readFile(file, "utf8")).toBe(
      `# Start\r\n\r\n3) First step\r\n4) Second step\r\n\r\n${sentence}\r\n\r\nKeep this.\r\n`,
    )
    await expect(list.locator("li")).toHaveText(["First step", "Second step"])
    await expect(prose.locator("code")).toHaveText("docs dev")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools expands and restores text selections and pairs punctuation in one edit history", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-pairs-"))
  const file = join(root, "content/pages/start.md")
  await mkdir(join(root, "content/pages"), { recursive: true })
  const original = "# Start\r\n\r\nWrite clearly. Keep going.\r\n\r\nKeep `code` literal.\r\n"
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await openWritingSurface(page, server.url)
    const line = page.locator("#main .prose > p").first()
    await expect(line).toHaveAttribute("data-docs-editor-block")
    await line.click()
    const focus = (a: number, b = a) =>
      line.evaluate(
        (node, [anchor, head]) => {
          getSelection()!.setBaseAndExtent(node.firstChild!, anchor, node.firstChild!, head)
        },
        [a, b] as const,
      )
    const selection = () => page.evaluate(() => getSelection()!.toString())
    const grow = "ControlOrMeta+Alt+Shift+ArrowRight"
    const shrink = "ControlOrMeta+Alt+Shift+ArrowLeft"
    await focus(6)
    for (const expected of ["clearly", "Write clearly.", "Write clearly. Keep going."]) {
      await page.keyboard.press(grow)
      expect(await selection()).toBe(expected)
    }
    for (const expected of ["Write clearly.", "clearly", ""]) {
      await page.keyboard.press(shrink)
      expect(await selection()).toBe(expected)
    }
    expect(await page.evaluate(() => getSelection()!.focusOffset)).toBe(6)
    await focus(13, 6)
    await page.keyboard.press(grow)
    await page.keyboard.press(shrink)
    await page.keyboard.type("(")
    await expect(line).toHaveText("Write (clearly). Keep going.")
    expect(await selection()).toBe("clearly")
    expect(await page.evaluate(() => getSelection()!.focusOffset)).toBe(7)
    await page.keyboard.press("ControlOrMeta+z")
    await expect(line).toHaveText("Write clearly. Keep going.")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await line.evaluate((node) =>
      getSelection()!.collapse(node.firstChild, node.textContent!.length),
    )
    await page.keyboard.type(" (")
    await expect(line).toHaveText("Write (clearly). Keep going. ()")
    await page.keyboard.type("test) [")
    await page.keyboard.press("Backspace")
    await page.keyboard.insertText("（")
    await page.keyboard.insertText("中文")
    await page.keyboard.insertText("）")
    const expected = "Write (clearly). Keep going. (test) （中文）"
    await expect(line).toHaveText(expected)
    const navigation = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await navigation
    expect(await readFile(file, "utf8")).toBe(
      original.replace("Write clearly. Keep going.", expected),
    )
    await expect(line).toHaveText(expected)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools expands nested pairs and previews a deliberate unwrap without editing the draft", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-unwrap-"))
  const file = join(root, "content/pages/start.md")
  await mkdir(join(root, "content/pages"), { recursive: true })
  const original = "Choose 【one (two words) three】."
  await writeFile(file, "# Start\n\n" + original + "\n\nNext 「中文」.\n")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await openWritingSurface(page, server.url)
    const lines = page.locator("#main .prose > p")
    const line = lines.first()
    await expect(line).toHaveAttribute("data-docs-editor-block")
    await line.click()
    const place = (offset: number) =>
      line.evaluate((node, at) => getSelection()!.collapse(node.firstChild, at), offset)
    const preview = () =>
      page.evaluate(() =>
        Array.from(CSS.highlights.get("docs-editor-pair") ?? [], (range) => range.toString()).join(
          "",
        ),
      )
    const grow = "ControlOrMeta+Alt+Shift+ArrowRight"
    const shrink = "ControlOrMeta+Alt+Shift+ArrowLeft"
    await place(original.indexOf("two") + 1)
    const scopes = [
      "two",
      "two words",
      "(two words)",
      "one (two words) three",
      "【one (two words) three】",
    ]
    for (const expected of scopes) {
      await page.keyboard.press(grow)
      expect(await page.evaluate(() => getSelection()!.toString())).toBe(expected)
    }
    for (const expected of [...scopes.slice(0, -1).reverse(), ""]) {
      await page.keyboard.press(shrink)
      expect(await page.evaluate(() => getSelection()!.toString())).toBe(expected)
    }
    await place(original.indexOf(")") + 1)
    await page.keyboard.down("Backspace")
    await page.keyboard.down("Backspace")
    await page.keyboard.up("Backspace")
    expect(await preview()).toBe("()")
    await expect(line).toHaveText(original)
    await expect(page.getByRole("button", { name: "Save page" })).toBeDisabled()
    await page.keyboard.press("ArrowLeft")
    expect(await preview()).toBe("")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Backspace")
    expect(await preview()).toBe("()")
    await page.keyboard.press("Backspace")
    expect(await preview()).toBe("")
    await expect(line).toHaveText("Choose 【one two words three】.")
    expect(await page.evaluate(() => getSelection()!.focusOffset)).toBe(original.indexOf(")") - 1)
    await page.keyboard.press("ControlOrMeta+z")
    await expect(line).toHaveText(original)
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(true)
    expect(await page.evaluate(() => getSelection()!.focusOffset)).toBe(original.indexOf(")") + 1)
    await lines.last().evaluate((node) => getSelection()!.collapse(node.firstChild, 5))
    await page.keyboard.press("Delete")
    expect(await preview()).toBe("「」")
    await page.keyboard.press("Delete")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(lines.last()).toHaveText("Next 「中文」.")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await page.keyboard.insertText("按")
    await expect(lines.last()).toHaveText("Next 按中文.")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools keeps CJK spacing visual and limits full-width punctuation to typed prose", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-cjk-"))
  const file = join(root, "content/pages/start.md")
  await mkdir(join(root, "content/pages"), { recursive: true })
  const original = "# Start\r\n\r\n今天用Go写代码\r\n\r\nKeep `示例` literal.\r\n"
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await openWritingSurface(page, server.url)
    const line = page.locator("#main .prose > p").first()
    const toggle = page.getByRole("button", { name: "CJK typography" })
    await expect(toggle).toHaveAttribute("aria-pressed", "false")
    await line.click()
    await line.evaluate((node) =>
      getSelection()!.collapse(node.firstChild, node.textContent!.length),
    )
    await page.keyboard.type(",")
    await expect(line).toHaveText("今天用Go写代码,")
    await page.keyboard.press("Backspace")
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    await expect(line).toHaveCSS("text-autospace", "normal")
    await page.keyboard.type(",")
    const ime = await page.context().newCDPSession(page)
    try {
      await ime.send("Input.imeSetComposition", { text: "hen", selectionStart: 3, selectionEnd: 3 })
      await expect(line).toHaveText("今天用Go写代码，hen")
      await ime.send("Input.insertText", { text: "很开心" })
    } finally {
      await ime.detach()
    }
    await page.keyboard.type(".")
    await expect(line).toHaveText("今天用Go写代码，很开心。")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(line).toHaveText("今天用Go写代码，很开心.")
    expect(await line.evaluate(() => getSelection()?.isCollapsed)).toBe(true)
    await page.keyboard.press("Backspace")
    await page.keyboard.type(':"')
    await page.keyboard.insertText("你好")
    await page.keyboard.type('". 3.14 12:30')
    await line.evaluate((node) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData("text/plain", " 原样,粘贴.")
      node.dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }),
      )
    })
    const expected = "今天用Go写代码，很开心：“你好”。 3.14 12:30 原样,粘贴."
    await expect(line).toHaveText(expected)
    const code = page.locator("#main .prose > p code")
    await code.evaluate((node) => getSelection()!.collapse(node.firstChild, 1))
    await page.keyboard.type("?")
    await expect(code).toHaveText("示?例")
    const navigation = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await navigation
    expect(await readFile(file, "utf8")).toBe(
      original.replace("今天用Go写代码", expected).replace("示例", "示?例"),
    )
    await expect(line).toHaveText(expected)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools moves the caret layer with the reading pane and yields to manual scroll", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-viewport-"))
  const file = join(root, "content/pages/start.md")
  await mkdir(join(root, "content/pages"), { recursive: true })
  const paragraphs = Array.from({ length: 48 }, (_, i) => "Paragraph number " + i)
  await writeFile(file, ["# Start", ...paragraphs].join("\n\n") + "\n")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await page.setViewportSize({ width: 1300, height: 700 })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.goto(new URL("/start/", server.url).href)
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    const surface = page.locator("[data-docs-editor-surface]")
    await expect(surface.locator('[data-layout-region="article"]')).toHaveCSS("block-size", "32px")
    await surface.evaluate(async (node) => {
      await document.fonts.ready
      const pane = node.closest<HTMLElement>("[data-docs-layout] > main")!
      const text = node.querySelectorAll(".prose > p")[20]!.firstChild!
      node.focus({ preventScroll: true })
      const selection = getSelection()!
      selection.collapse(text, 4)
      const rect = selection.getRangeAt(0).getBoundingClientRect()
      const gap = pane.getBoundingClientRect().bottom - rect.bottom
      pane.scrollTop += 3 * rect.height - gap
    })
    await expect(surface).toHaveAttribute("data-docs-editor-ink", "caret")
    await surface.evaluate((node) => {
      const pane = node.closest<HTMLElement>("[data-docs-layout] > main")!
      const plane = document.querySelector<HTMLElement>(".docs-dev-caret-cue")!.parentElement!
      const start = pane.scrollTop
      const sample = () => {
        if (pane.scrollTop <= start) return
        pane.removeEventListener("scroll", sample)
        const offset = new DOMMatrixReadOnly(getComputedStyle(plane).transform).m42
        node.setAttribute("data-test-aligned", String(Math.abs(offset + pane.scrollTop) < 0.5))
        pane.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: -50 }))
        pane.scrollTop -= 50
        const stopped = pane.scrollTop
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            node.setAttribute("data-test-stopped", String(pane.scrollTop === stopped))
          }),
        )
      }
      pane.addEventListener("scroll", sample)
    })
    await page.keyboard.press("ArrowDown")
    await expect(surface).toHaveAttribute("data-test-aligned", "true")
    await expect(surface).toHaveAttribute("data-test-stopped", "true")

    await expect
      .poll(() =>
        surface.evaluate(async (node) => {
          const pane = node.closest<HTMLElement>("[data-docs-layout] > main")!
          const cue = document.querySelector<HTMLElement>(".docs-dev-caret-cue")!
          const caret = getSelection()!.getRangeAt(0).getBoundingClientRect()
          pane.scrollTop += caret.bottom - pane.getBoundingClientRect().top + 8
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          )
          const bounds = getSelection()!.getRangeAt(0).getBoundingClientRect()
          const painted = cue.getBoundingClientRect()
          return (
            painted.bottom < pane.getBoundingClientRect().top &&
            Math.abs(painted.y - bounds.y) < 1 &&
            Math.abs(painted.x - bounds.x + 1) < 1
          )
        }),
      )
      .toBe(true)

    const typewriter = page.getByRole("button", { name: "Typewriter mode" })
    const pane = page.locator("[data-docs-layout] > main")
    const distance = () =>
      pane.evaluate((node) => {
        const bounds = node.getBoundingClientRect()
        const line = getSelection()!.getRangeAt(0).getBoundingClientRect()
        return Math.abs(line.y + line.height / 2 - bounds.y - bounds.height / 2)
      })
    await expect(typewriter).toHaveAttribute("aria-pressed", "false")
    await surface.evaluate((node) => {
      node.querySelector("h1")!.scrollIntoView({ block: "start" })
      getSelection()!.collapse(node.querySelector("h1")!.firstChild, 1)
    })
    await typewriter.click()
    await expect(typewriter).toHaveAttribute("aria-pressed", "true")
    await expect.poll(distance).toBeLessThan(1)
    expect(
      await pane.evaluate(async (node) => {
        node.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 64 }))
        node.scrollTop += 64
        const stopped = node.scrollTop
        node.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
        return node.scrollTop === stopped
      }),
    ).toBe(true)
    expect(await distance()).toBeGreaterThan(60)
    await typewriter.click()
    await expect(pane).not.toHaveAttribute("data-docs-editor-typewriter")
    expect(await pane.evaluate((node) => node.scrollTop)).toBe(0)
    await surface.evaluate((node) => {
      const last = node.querySelectorAll(".prose > p")[47]!
      last.scrollIntoView({ block: "end" })
      getSelection()!.collapse(last.firstChild, 4)
    })
    await typewriter.click()
    await expect.poll(distance).toBeLessThan(1)
    await page.setViewportSize({ width: 1300, height: 800 })
    await expect.poll(distance).toBeLessThan(1)
    await page.keyboard.press("ArrowUp")
    await expect.poll(distance).toBeLessThan(1)
    await expect(page.getByRole("button", { name: "Save page" })).toBeDisabled()
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End")
    await surface.evaluate((node) => {
      const last = node.querySelector(".prose > p:last-child")!
      node.addEventListener(
        "input",
        () => {
          const line = last.previousElementSibling!
          const motion = line.getAnimations()[0]!
          motion.pause()
          motion.currentTime = 0
          const start = last.getBoundingClientRect().top
          motion.currentTime = 50
          const middle = last.getBoundingClientRect().top
          const height = line.getBoundingClientRect().height
          motion.finish()
          node.setAttribute(
            "data-test-flow",
            String(
              start < middle &&
                middle < last.getBoundingClientRect().top &&
                height > 0 &&
                height < line.getBoundingClientRect().height,
            ),
          )
        },
        { once: true },
      )
    })
    await page.keyboard.press("Enter")
    await expect(surface).toHaveAttribute("data-test-flow", "true")
    await page.keyboard.insertText("Another line")
    await expect.poll(distance).toBeLessThan(1)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await expect(typewriter).toHaveCount(0)
    await expect(pane).not.toHaveAttribute("data-docs-editor-typewriter")
    await expect(surface).not.toHaveAttribute("data-docs-editor-ink")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools keeps the authored Markdown title and body in one edit history", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-h1-prose-"))
  const file = join(root, "content/pages/start.md")
  const original = "# Document title ###\r\n\r\nFirst paragraph.\r\n\r\nKeep this.\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const title = page.locator("#main h1")
  const prose = page.locator("#main .prose > p")
  async function openEditor() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(title).toHaveAttribute("data-docs-editor-block")
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    await openEditor()
    await expect(page.locator('#main [data-layout-region="article"]')).toHaveCSS(
      "block-size",
      "32px",
    )
    const [headingPoint, proseStart, prosePoint] = await page.evaluate(async () => {
      await document.fonts.ready
      function point(selector: string, offset: number) {
        const text = document.querySelector(selector)!.firstChild!
        const range = document.createRange()
        range.setStart(text, offset)
        range.collapse(true)
        const rect = range.getBoundingClientRect()
        return { x: rect.left + 0.8, y: rect.top + rect.height / 2 }
      }
      return [point("#main h1", 9), point("#main .prose > p", 0), point("#main .prose > p", 6)]
    })
    await page.mouse.click(proseStart!.x, proseStart!.y)
    await page.keyboard.press("Shift+ArrowLeft")
    await page.keyboard.press("Shift+ArrowLeft")
    expect(await page.evaluate(() => getSelection()?.toString().trim())).toBe("e")
    await expect(page.locator(".docs-dev-selection > div")).toHaveCount(1)
    await page.mouse.move(prosePoint!.x, prosePoint!.y)
    await page.mouse.down()
    await page.mouse.move(headingPoint!.x, headingPoint!.y, { steps: 16 })
    await page.mouse.up()
    expect(
      await page.evaluate(() => {
        const selection = getSelection()!
        return [
          selection.anchorNode?.parentElement?.tagName,
          selection.focusNode?.parentElement?.tagName,
          selection.toString().replace(/\s+/g, " ").trim(),
        ]
      }),
    ).toEqual(["P", "H1", "title First"])
    await expect(page.locator(".docs-dev-selection > div")).toHaveCount(2)
    await page.keyboard.insertText("edited ")
    await expect(page.locator(".docs-dev-selection > div")).toHaveCount(0)
    await expect(title).toHaveText("Document edited paragraph.")
    await expect(prose).toHaveText(["Keep this."])
    await page.keyboard.press("ControlOrMeta+z")
    await expect(title).toHaveText("Document title")
    await expect(prose).toHaveText(["First paragraph.", "Keep this."])
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(title).toHaveText("Document edited paragraph.")
    const navigation = page.waitForEvent("framenavigated", {
      predicate: (frame) => frame === page.mainFrame(),
    })
    await page.getByRole("button", { name: "Save page" }).click()
    await navigation
    await expect(title).toHaveText("Document edited paragraph.")
    await expect(prose).toHaveText(["Keep this."])
    expect(await readFile(file, "utf8")).toBe(
      "# Document edited paragraph. ###\r\n\r\nKeep this.\r\n",
    )
    await openEditor()
    await title.click()
    await page.evaluate(() => {
      const title = document.querySelector("#main h1")!.firstChild!
      getSelection()!.setPosition(title, 8)
    })
    await page.keyboard.press("Enter")
    await expect(title.first()).toHaveText("Document")
    await page.keyboard.press("Backspace")
    await expect(title).toHaveText("Document edited paragraph.")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(title.first()).toHaveText("Document")
    const splitNavigation = page.waitForEvent("framenavigated", {
      predicate: (frame) => frame === page.mainFrame(),
    })
    await page.getByRole("button", { name: "Save page" }).click()
    await splitNavigation
    await expect(title).toHaveText("Document")
    await expect(prose).toHaveText(["edited paragraph.", "Keep this."])
    expect(await readFile(file, "utf8")).toBe(
      "# Document ###\r\n\r\nedited paragraph.\r\n\r\nKeep this.\r\n",
    )
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools edits literal list labels without renumbering or restructuring the list", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-literal-list-"))
  const file = join(root, "content/pages/start.md")
  const original =
    "# Start\r\n\r\n* First label\r\n\r\n* Second label\r\n\r\n7)   Seventh label\r\n\r\n9) Next label\r\n\r\n- [ ] Task item\r\n- Parent item\r\n  - Nested item\r\n\r\nKeep custom numbering.\r\n\r\n3. Third label\r\n9. Another label\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const bullet = page.locator("#main .prose > ul").first().locator(":scope > li > p").nth(1)
  const numbered = page.locator("#main .prose > ol > li > p").first()
  async function openEditor() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(bullet).toHaveAttribute("data-docs-editor-field", "list-item")
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    await openEditor()
    await expect(numbered).toHaveAttribute("data-docs-editor-field", "list-item")
    await expect(page.locator("#main .prose > ul").last()).toHaveAttribute(
      "contenteditable",
      "false",
    )
    const irregular = page.locator("#main .prose > ol").last().locator(":scope > li")
    await expect(irregular.first()).toHaveAttribute("data-docs-editor-field", "list-item")
    await irregular.first().click()
    await irregular.first().evaluate((item) => getSelection()!.setPosition(item.firstChild!, 5))
    await page.keyboard.press("Enter")
    await expect(irregular).toHaveText(["Third label", "Another label"])
    await bullet.click()
    await page.evaluate(() => {
      const [first, second] = document.querySelectorAll("#main .prose > ul:first-of-type > li > p")
      getSelection()!.setBaseAndExtent(first!.firstChild!, 3, second!.firstChild!, 3)
    })
    await page.keyboard.insertText("Unwanted merge")
    await expect(page.getByRole("status")).toContainText("protected document content")
    await expect(bullet).toHaveText("Second label")
    await bullet.evaluate((item) => getSelection()!.collapse(item.firstChild!, 0))
    await page.keyboard.press("Backspace")
    await expect(bullet).toHaveText("Second label")
    await page.keyboard.press("Enter")
    await expect(page.locator("#main .prose > ul").first().locator(":scope > li")).toHaveCount(2)
    await bullet.selectText()
    await page.keyboard.insertText("新的条目")
    await expect(bullet).toHaveText("新的条目")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(bullet).toHaveText("Second label")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(bullet).toHaveText("新的条目")
    await numbered.click()
    await numbered.selectText()
    await page.keyboard.insertText("Renamed [7]")
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    expect(await readFile(file, "utf8")).toBe(
      original.replace("Second label", "新的条目").replace("Seventh label", "Renamed \\[7\\]"),
    )
    await expect(page.locator("#main .prose > ol").first()).toHaveAttribute("start", "7")
    await openEditor()
    await expect(numbered).toHaveText("Renamed [7]")
    await expect(numbered).toHaveAttribute("data-docs-editor-field", "list-item")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

for (const { markers, expected, tag, name, start } of [
  { markers: ["+", "+"], expected: ["+", "+", "+"], tag: "ul", name: "bullet" },
  {
    markers: ["7)", "7)"],
    expected: ["7)", "7)", "7)"],
    tag: "ol",
    name: "uniform ordered",
    start: "7",
  },
  {
    markers: ["9)", "10)"],
    expected: ["9)", "10)", "11)"],
    tag: "ol",
    name: "sequential ordered",
    start: "9",
  },
])
  test(`DevTools splits and rejoins a literal ${name} list with native history`, async ({
    page,
  }, info) => {
    const root = await mkdtemp(resolve(".docs-sdk/editor-native-list-"))
    const file = join(root, "content/pages/start.md")
    const original = `# Start\r\n\r\nLead paragraph.\r\n\r\n${markers[0]} First part Second part\r\n${markers[1]} Leave this item.\r\n\r\nFollowing paragraph.\r\n`
    await mkdir(join(root, "content/pages"), { recursive: true })
    await writeFile(file, original)
    await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
    const server = await startWorkbench(root, info)
    const list = page.locator(`#main .prose > ${tag}`)
    const items = list.locator(":scope > li")
    async function openEditor() {
      const launch = page.getByRole("button", { name: "Open Docs DevTools" })
      const edit = page.getByRole("button", { name: "Edit page", exact: true })
      await expect(launch.or(edit).first()).toBeVisible()
      if (await launch.isVisible()) await launch.click()
      await edit.click()
      await expect(items.first()).toHaveAttribute("data-docs-editor-field", "list-item")
    }
    try {
      await page.goto(new URL("/start/", server.url).href)
      await openEditor()
      await items.first().click()
      await items.first().evaluate((item) => getSelection()!.setPosition(item.firstChild!, 0))
      await page.keyboard.press("Backspace")
      await expect(list).toBeVisible()
      await expect(items).toHaveCount(2)
      if (start) await expect(list).toHaveAttribute("start", start)
      await items.first().evaluate((item) => getSelection()!.setPosition(item.firstChild!, 11))
      await page.keyboard.press("Enter")
      await expect(items).toHaveText(["First part", "Second part", "Leave this item."])
      expect(
        await items.nth(1).evaluate((item) => item.contains(getSelection()?.anchorNode ?? null)),
      ).toBe(true)
      await page.keyboard.press("Backspace")
      await expect(items).toHaveText(["First part Second part", "Leave this item."])
      await page.keyboard.press("ControlOrMeta+z")
      await expect(items).toHaveText(["First part", "Second part", "Leave this item."])
      await page.keyboard.press("ControlOrMeta+Shift+z")
      await expect(items).toHaveCount(2)
      await page.keyboard.press("ControlOrMeta+z")
      await expect(items).toHaveCount(3)
      await items.nth(1).click()
      await items.nth(1).evaluate((item) => getSelection()!.setPosition(item.firstChild!, 0))
      await page.keyboard.insertText("New ")
      await expect(items.nth(1)).toHaveText("New Second part")
      const exit = page.locator(`#main .prose > ${tag} + :is(div, p)`).first()
      await items
        .last()
        .evaluate((item) => getSelection()!.setPosition(item.firstChild!, item.textContent!.length))
      await page.keyboard.press("Enter")
      await expect(items).toHaveCount(4)
      await page.keyboard.press("Enter")
      await expect(items).toHaveCount(3)
      await expect(exit).toHaveText("")
      await page.keyboard.press("ControlOrMeta+z")
      await expect(items).toHaveText(["First part", "New Second part", "Leave this item."])
      await expect(exit).toHaveText("Following paragraph.")
      await page.keyboard.press("ControlOrMeta+Shift+z")
      await expect(items).toHaveCount(3)
      await expect(exit).toHaveText("")
      await page.keyboard.insertText("New paragraph.")
      await expect(exit).toHaveText("New paragraph.")
      const nextProse = page.locator(`#main .prose > ${tag} + :is(div, p) + :is(div, p)`).first()
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
      await page.evaluate(() => navigator.clipboard.writeText("\nAnother new paragraph."))
      await page.keyboard.press("ControlOrMeta+v")
      await expect(nextProse).toHaveText("Another new paragraph.")
      await page.keyboard.press("ControlOrMeta+z")
      await expect(nextProse).toHaveText("Following paragraph.")
      await page.keyboard.press("ControlOrMeta+Shift+z")
      await expect(nextProse).toHaveText("Another new paragraph.")
      await nextProse.evaluate((paragraph) => {
        const following = paragraph.nextElementSibling!
        getSelection()!.setBaseAndExtent(paragraph.firstChild!, 0, following.firstChild!, 2)
      })
      await page.keyboard.press("ControlOrMeta+v")
      await expect(nextProse).toHaveText("Another new paragraph.")
      await expect(page.getByText("Following paragraph.", { exact: true })).toBeVisible()
      await expect(page.getByText(/selection crosses protected document content/)).toBeVisible()
      await nextProse.evaluate((paragraph) =>
        getSelection()!.setPosition(paragraph.firstChild!, paragraph.textContent!.length),
      )
      await page.keyboard.press("Delete")
      await expect(nextProse).toHaveText("Another new paragraph.")
      await expect(page.getByText("Following paragraph.", { exact: true })).toBeVisible()
      await nextProse.evaluate((paragraph) => getSelection()!.setPosition(paragraph.firstChild!, 0))
      await page.keyboard.press("Backspace")
      await expect(exit).toHaveText("New paragraph.Another new paragraph.")
      await page.keyboard.press("ControlOrMeta+z")
      await expect(nextProse).toHaveText("Another new paragraph.")
      await exit.evaluate((paragraph) => {
        getSelection()!.setBaseAndExtent(
          paragraph.firstChild!,
          3,
          paragraph.nextElementSibling!.firstChild!,
          7,
        )
      })
      await page.keyboard.insertText(" combined")
      await expect(exit).toHaveText("New combined new paragraph.")
      await page.keyboard.press("ControlOrMeta+z")
      await expect(exit).toHaveText("New paragraph.")
      await expect(nextProse).toHaveText("Another new paragraph.")
      await page.keyboard.press("ControlOrMeta+Shift+z")
      await expect(exit).toHaveText("New combined new paragraph.")
      const reload = workbenchDocumentReload(page)
      await page.getByRole("button", { name: "Save page" }).click()
      await reload
      expect(await readFile(file, "utf8")).toBe(
        original
          .replace(
            `${markers[0]} First part Second part\r\n${markers[1]} Leave this item.`,
            `${expected[0]} First part\r\n${expected[1]} New Second part\r\n${expected[2]} Leave this item.`,
          )
          .replace(
            "Following paragraph.",
            "New combined new paragraph.\r\n\r\nFollowing paragraph.",
          ),
      )
      await openEditor()
      await expect(exit).toHaveText("New combined new paragraph.")
      await expect(nextProse).toHaveText("Following paragraph.")
      await expect(items.nth(1)).toHaveAttribute("data-docs-editor-field", "list-item")
      await expect(items.nth(1)).toHaveText("New Second part")
      if (start) await expect(list).toHaveAttribute("start", start)
    } finally {
      await server.close()
      await rm(root, { recursive: true, force: true })
    }
  })

test("DevTools manages pages from the sidebar while keeping edit mode active", async ({
  page,
}, info) => {
  test.setTimeout(90_000)
  const root = await mkdtemp(resolve(".docs-sdk/dev-sidebar-"))
  const dir = join(root, "content/pages/guides")
  const file = join(dir, "start.md")
  const sibling = join(dir, "walkthrough.md")
  const original =
    "---\r\ndescription: The first guide. # Keep this comment.\r\n---\r\n\r\n# `Start`\r\n\r\nStart here.\r\n"
  await mkdir(dir, { recursive: true })
  await writeFile(file, original)
  await writeFile(
    join(root, "docs.config.ts"),
    `import { nav } from "@docs-sdk-dev/core"
export default { site: { navigation: { views: { sidebar: [nav.directory("guides")] } } } }`,
  )
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const origin = new URL(server.url).origin
  const request = (operation: string, data: unknown, requestOrigin = origin) =>
    page.request.post(origin + "/__docs/workbench/sidebar-create-" + operation, {
      headers: { origin: requestOrigin },
      data,
    })
  const payload = { route: "/guides/start/", title: "Walkthrough", slug: "walkthrough" }
  const open = async () => {
    await expect(
      page.locator('[data-docs-nav="sidebar"] a[aria-current="page"]').first(),
    ).toBeVisible()
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
  }
  try {
    expect((await request("preview", { ...payload, slug: "../outside" })).status()).toBe(400)
    expect((await request("apply", payload)).status()).toBe(400)
    expect((await request("preview", payload, "https://example.test")).status()).toBe(403)
    await page.goto(origin + payload.route)
    await open()
    const sidebar = page.locator('[data-docs-nav="sidebar"]').first()
    const startLink = sidebar.getByRole("link", { name: "Start", exact: true })
    await expect(sidebar.getByRole("button", { name: "Actions for Start" })).toBeVisible()
    await startLink.click({ button: "right" })
    await page.getByRole("menuitem", { name: "New page" }).click()
    const creation = sidebar.getByRole("form", { name: "New page in this group" })
    await creation.getByRole("textbox", { name: "Page title" }).fill(payload.title)
    await expect(creation.getByRole("textbox", { name: "URL name" })).toHaveValue(payload.slug)
    await expect(readFile(sibling, "utf8")).rejects.toMatchObject({ code: "ENOENT" })
    await creation.getByRole("button", { name: "Create page", exact: true }).click()
    await expect(page).toHaveURL(origin + "/guides/walkthrough/", { timeout: 20_000 })
    expect(await readFile(sibling, "utf8")).toBe("# Walkthrough\n")
    const duplicate = await request("preview", payload)
    expect(duplicate.status()).toBe(400)
    expect((await duplicate.json()).error).toContain("already exists")

    await expect(page.getByRole("textbox", { name: "Edit document" })).toBeVisible()
    await sidebar.getByRole("button", { name: "Actions for Walkthrough" }).press("Enter")
    await page.getByRole("menuitem", { name: "Rename" }).click()
    const rename = sidebar.getByRole("form", { name: "Rename page" })
    await expect(rename.getByRole("textbox")).toBeFocused()
    await rename.getByRole("textbox").press("Escape")
    await expect(sidebar.getByRole("button", { name: "Actions for Walkthrough" })).toBeFocused()
    await sidebar.getByRole("button", { name: "Actions for Walkthrough" }).press("Enter")
    await page.getByRole("menuitem", { name: "Rename" }).click()
    await rename
      .getByRole("textbox", { name: "Page title", exact: true })
      .fill("First_walkthrough [v2]")
    await rename.getByRole("button", { name: "Save title" }).click()
    await expect(sidebar.getByRole("link", { name: "First_walkthrough [v2]" })).toBeVisible({
      timeout: 20_000,
    })
    await expect(page).toHaveURL(origin + "/guides/walkthrough/")
    await expect(page.getByRole("textbox", { name: "Edit document" })).toBeVisible()
    const title = page.locator('[data-docs-editor-field="title"]')
    await title.click()
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End")
    await page.keyboard.press("Enter")
    await page.keyboard.insertText("First paragraph.")
    await page.keyboard.press("Enter")
    await page.keyboard.insertText("Second paragraph.")
    const paragraphs = page.locator("#main .prose > p")
    await expect(paragraphs).toHaveText(["First paragraph.", "Second paragraph."])
    await page.keyboard.press("ControlOrMeta+z")
    await expect(page.locator("#main .prose")).not.toContainText("Second paragraph.")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    const previous = page.locator('[data-docs-nav="sidebar"] a[href="/guides/start/"]').first()
    await previous.click()
    await expect(page.locator(".docs-dev-page-editor [role=status]")).toContainText(
      "Save or discard",
    )
    await expect(page).toHaveURL(origin + "/guides/walkthrough/")
    await expect(paragraphs.last()).toHaveText("Second paragraph.")
    expect(await readFile(sibling, "utf8")).toBe("# First_walkthrough [v2]\n")
    await page.getByRole("button", { name: "Save page" }).click()
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0, { timeout: 20_000 })
    await expect(page.getByRole("heading", { name: "First_walkthrough [v2]" })).toBeVisible({
      timeout: 20_000,
    })
    await expect(page).toHaveURL(origin + "/guides/walkthrough/")
    expect(await readFile(sibling, "utf8")).toBe(
      "# First_walkthrough [v2]\n\nFirst paragraph.\n\nSecond paragraph.\n",
    )
    await open()
    await expect(paragraphs.first()).toHaveAttribute("data-docs-editor-block")
    await expect(
      sidebar.getByRole("button", { name: "Actions for Start", exact: true }),
    ).toBeVisible()
    await startLink.press("Shift+F10")
    await page.getByRole("menuitem", { name: "Rename" }).click()
    await rename.getByRole("textbox", { name: "Page title", exact: true }).fill("Getting started")
    await rename.getByRole("button", { name: "Save title" }).click()
    const renamedStart = sidebar.getByRole("link", { name: "Getting started", exact: true })
    await expect(renamedStart).toHaveAttribute("href", payload.route, { timeout: 20_000 })
    const renamedSource = original.replace("\r\n---", '\r\ntitle: "Getting started"\r\n---')
    expect(await readFile(file, "utf8")).toBe(renamedSource)
    await expect(sidebar.getByRole("button", { name: "Actions for Getting started" })).toBeVisible()
    await renamedStart.press("Shift+F10")
    await page.getByRole("menuitem", { name: "Hide from navigation" }).click()
    const removal = sidebar.getByRole("form", { name: "Remove from automatic navigation" })
    await expect(removal.getByText("The page and its URL stay available.")).toBeVisible()
    await removal.getByRole("button", { name: "Hide link", exact: true }).click()
    await expect(renamedStart).toHaveCount(0, { timeout: 20_000 })
    await expect(page.getByRole("textbox", { name: "Edit document" })).toBeVisible()
    expect(await readFile(file, "utf8")).toBe(
      renamedSource.replace("\r\n---", "\r\nnavigation: { hidden: true }\r\n---"),
    )
    expect((await page.request.get(origin + payload.route)).status()).toBe(200)
    const published = await readFile(join(root, "dist/site/guides/walkthrough/index.html"), "utf8")
    expect(published).not.toContain("docs-dev-sidebar-trigger")
    expect(published).not.toContain("/__docs/workbench")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools organizes groups and moves pages without moving their source", async ({
  page,
}, info) => {
  test.setTimeout(120_000)
  const root = await mkdtemp(resolve(".docs-sdk/sidebar-organization-"))
  const content = join(root, "content/pages")
  const guide = join(content, "guides/start.md")
  const reference = join(content, "reference/shortcuts.md")
  await mkdir(join(content, "guides"), { recursive: true })
  await mkdir(join(content, "reference"), { recursive: true })
  await writeFile(guide, "# Start\n")
  await writeFile(reference, "# Shortcuts\n")
  await writeFile(
    join(root, "docs.config.ts"),
    `import { nav } from "@docs-sdk-dev/core"
export default { site: { navigation: { views: { sidebar: [nav.directory("guides"), nav.directory("reference")] } } } }`,
  )
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const origin = new URL(server.url).origin
  const organizer = page.getByRole("region", { name: "Navigation" })
  const toast = page.locator(".docs-dev-navigation-toast")
  const update = async (action: () => Promise<void>, message = "Navigation updated") => {
    const [saved] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith("/sidebar-organize") &&
          response.request().postData()?.includes('"revision"') === true,
      ),
      action(),
    ])
    expect(saved.ok()).toBe(true)
    await expect(organizer).not.toHaveAttribute("aria-busy", "true")
    await expect(toast.getByText(message, { exact: true })).toBeVisible()
  }
  try {
    await page.goto(origin + "/guides/start/")
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    await launch.click()
    const sidebar = page.locator('[data-docs-nav="sidebar"]').first()
    const readingLink = sidebar.getByRole("link", { name: "Start", exact: true })
    const groupToggle = sidebar.getByRole("button", { name: "Reference", exact: true })
    await expect(readingLink).toBeVisible()
    await expect(groupToggle).toHaveAttribute("aria-expanded", "false")
    const readingNode = await readingLink.elementHandle()
    await page.getByRole("button", { name: "Edit page", exact: true }).click()
    const referenceActions = sidebar.getByRole("button", {
      name: "Actions for Reference",
      exact: true,
    })
    await expect(referenceActions).toBeVisible()
    await expect(
      page.locator('.nav-desktop .docs-dev-layout-mount[data-layout-region="before"]'),
    ).toHaveCSS("block-size", "32px")
    const before = await readingLink.boundingBox()
    await expect(organizer.getByRole("button", { name: "Add to sidebar" })).toHaveCount(0)
    await expect(organizer.locator("[data-docs-root-drop]")).toHaveCount(0)
    await sidebar.getByRole("button", { name: "Actions for Start", exact: true }).click()
    await expect(page.getByRole("menuitem", { name: "New group at top level" })).toBeVisible()
    await expect(page.getByRole("menuitem", { name: "Reorder navigation" })).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(groupToggle).toHaveAttribute("aria-expanded", "false")
    expect(await readingNode.evaluate((node) => node.isConnected)).toBe(true)
    expect(await readingLink.boundingBox()).toEqual(before)
    await sidebar.getByRole("button", { name: "Actions for Guides", exact: true }).click()
    await page.getByRole("menuitem", { name: "Move", exact: true }).click()
    const orderPicker = page.getByRole("dialog", { name: "Move to group" })
    await update(() => orderPicker.getByRole("button", { name: "Move down", exact: true }).click())
    await expect
      .poll(() =>
        sidebar
          .getByRole("button", { name: /^Actions for (Guides|Reference)$/ })
          .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label"))),
      )
      .toEqual(["Actions for Reference", "Actions for Guides"])
    await update(
      () => toast.getByRole("button", { name: "Undo", exact: true }).click(),
      "Navigation change undone",
    )
    await referenceActions.click()
    const createSubgroup = page.getByRole("menuitem", { name: "New subgroup", exact: true })
    await createSubgroup.hover()
    await expect(
      page.getByRole("menu").locator(".islands-hover-indicator[data-visible]"),
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await update(() => readingLink.dragTo(groupToggle, { targetPosition: { x: 60, y: 16 } }))
    await expect(groupToggle).toHaveAttribute("aria-expanded", "false")
    const parentLabel = () =>
      readingNode.evaluate(
        (node) => node.closest("ul")?.closest("li")?.querySelector("button")?.textContent ?? null,
      )
    expect(await parentLabel()).toBe("Reference")
    await groupToggle.click()
    await expect(readingLink).toBeVisible()

    const from = (await readingLink.boundingBox())!
    await update(async () => {
      await page.mouse.move(from.x + 35, from.y + 16)
      await page.mouse.down()
      await page.mouse.move(from.x + 45, from.y + 14, { steps: 4 })
      const lane = organizer.locator("[data-docs-root-drop]")
      await expect(lane).toBeVisible()
      await expect(lane).toBeEmpty()
      const to = (await lane.boundingBox())!
      await page.mouse.move(to.x + 30, to.y + 16, { steps: 15 })
      await expect(page.locator(".docs-dev-navigation-insertion[data-visible]")).toBeVisible()
      await page.mouse.up()
      await expect(lane).toHaveCount(0)
    })
    expect(await parentLabel()).toBeNull()
    await update(
      () => toast.getByRole("button", { name: "Undo", exact: true }).click(),
      "Navigation change undone",
    )
    expect(await parentLabel()).toBe("Reference")

    const guides = sidebar.getByRole("button", { name: "Guides", exact: true })
    await update(() => readingLink.dragTo(guides, { targetPosition: { x: 60, y: 16 } }))
    expect(await parentLabel()).toBe("Guides")
    await groupToggle.click()
    await expect(readingLink).toBeVisible()
    await expect.poll(() => readingLink.boundingBox()).toEqual(before)
    await referenceActions.click()
    await page.getByRole("menuitem", { name: "New group at top level", exact: true }).click()
    const newGroup = page.getByRole("dialog", { name: "New group" })
    const groupName = newGroup.getByRole("textbox", { name: "Group name" })
    await expect(groupName).toBeFocused()
    await groupName.fill("Writing")
    await update(() => newGroup.getByRole("button", { name: "Apply", exact: true }).click())

    const writing = sidebar.getByRole("button", { name: "Actions for Writing", exact: true })
    await expect(writing).toBeVisible()
    await writing.click()
    await page.getByRole("menuitem", { name: "Rename group" }).click()
    const renameGroup = page.getByRole("dialog", { name: "Rename group" })
    await renameGroup.getByRole("textbox", { name: "Group name" }).fill("Authoring")
    await update(() => renameGroup.getByRole("button", { name: "Apply", exact: true }).click())
    await expect(sidebar.getByRole("button", { name: "Actions for Authoring" })).toBeVisible()
    expect(await readFile(guide, "utf8")).toBe("# Start\n")
    expect(await readFile(reference, "utf8")).toBe("# Shortcuts\n")
    expect(await readFile(join(content, "navigation.json"), "utf8")).toContain(
      '"label": "Authoring"',
    )
    await expect(page).toHaveURL(origin + "/guides/start/")
    await expect(organizer.getByRole("list", { name: "Navigation order" })).toHaveCount(0)
    await sidebar.getByRole("button", { name: "New page in Authoring", exact: true }).click()
    const create = page.getByRole("dialog", { name: "New page", exact: true })
    await create.getByRole("textbox", { name: "Page title" }).fill("First article")
    await create.getByRole("button", { name: "Create page", exact: true }).click()
    await expect(page).toHaveURL(origin + "/first-article/", { timeout: 20_000 })
    expect(await readFile(join(content, "first-article.md"), "utf8")).toBe("# First article\n")
    const newLink = sidebar.getByRole("link", { name: "First article", exact: true })
    await expect(newLink).toBeVisible()
    expect(
      await newLink.evaluate(
        (node) => node.closest(".nav-folder")?.querySelector("button")?.textContent,
      ),
    ).toBe("Authoring")

    await sidebar.getByRole("button", { name: "Reference", exact: true }).click()
    await sidebar.getByRole("link", { name: "Shortcuts", exact: true }).click({ button: "right" })
    await page.getByRole("menuitem", { name: "Move", exact: true }).click()
    const move = page.getByRole("dialog", { name: "Move to group" })
    await move.getByRole("textbox", { name: "Search groups" }).fill("Auth")
    await expect(move.getByRole("button", { name: "Authoring", exact: true })).toBeVisible()
    await expect(move.getByRole("button", { name: "Reference", exact: true })).toHaveCount(0)
    await update(() => move.getByRole("button", { name: "Authoring", exact: true }).click())
    await sidebar.getByRole("button", { name: "Guides", exact: true }).click()
    await sidebar.getByRole("button", { name: "Actions for Start", exact: true }).click()
    await page.getByRole("menuitem", { name: "Hide from navigation", exact: true }).click()
    await sidebar.getByRole("button", { name: "Hide link", exact: true }).click()
    await expect(sidebar.getByRole("link", { name: "Start", exact: true })).toHaveCount(0, {
      timeout: 20_000,
    })
    await expect(page.getByRole("textbox", { name: "Edit document" })).toBeVisible()
    expect((await page.request.get(origin + "/guides/start/")).status()).toBe(200)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("production Site builds and servers do not include local editing code", async () => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  for (const ssr of [false, true]) {
    const root = await mkdtemp(resolve(".docs-sdk/editor-boundary-"))
    try {
      await mkdir(join(root, "content/pages"), { recursive: true })
      await writeFile(join(root, "content/pages/start.md"), "# Start\n\nProduction reading.\n")
      await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
      execFileSync(process.execPath, [
        resolve("packages/cli/dist/cli.js"),
        "build",
        "--root",
        root,
        ...(ssr ? ["--ssr"] : []),
      ])
      const output = join(root, "dist")
      const files = await readdir(output, { recursive: true })
      for (const file of files.filter((path) => /\.(?:html|css|m?js)$/.test(path))) {
        const contents = await readFile(join(output, file), "utf8")
        if (file.endsWith(".html")) expect(contents, file).not.toContain('id="docs-dev-toolbar"')
        expect(contents, file).not.toMatch(
          /__docs\/workbench|docs-dev-page-editor|docs-dev-sidebar-edit|docs-dev-caret-cue|data-docs-editor-source|docs:before-page-change|docs:before-dev-update-commit|Loading local source|inline-source/,
        )
      }
      const server = ssr
        ? await serveSite(root, { host: "127.0.0.1", port: 0 })
        : await servePreview(root, { port: 0 })
      try {
        const page = await fetch(new URL("/start/", server.url))
        expect(page.ok).toBe(true)
        expect(await page.text()).toContain("Production reading.")
        for (const route of [
          "/__docs/workbench/toolbar.js",
          "/__docs/workbench/editor.js",
          "/__docs/workbench/editor.css",
          "/__docs/workbench/math.js",
        ]) {
          expect((await fetch(new URL(route, server.url))).status).toBe(404)
        }
        const authority = new URL(server.url).origin
        const write = await fetch(new URL("/__docs/workbench/apply", server.url), {
          method: "POST",
          headers: { origin: authority, "content-type": "application/json" },
          body: "{}",
        })
        expect([404, 405]).toContain(write.status)
      } finally {
        await server.close()
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  }
})

test("React Site DevTools edits and saves the rendered Markdown document in place", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/react-site-workbench-"))
  const file = join(root, "content/pages/start.md")
  const original =
    "# Start\r\n\r\n## Read this\r\n\r\nFirst lineSecond line.\r\n\r\nKeep [the link](https://example.test/docs?q=1).\r\n\r\n```text\r\nOriginal code\r\n```\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await writeFile(join(root, "docs.config.ts"), 'export default { site: { renderer: "react" } }')
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/start/", server.url).href)
    const heading = page.getByRole("heading", { name: "Read this", exact: true })
    const first = page.locator("#main .prose > p").first()
    const code = page.locator("#main pre").first()
    await expect(heading).toBeVisible()
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0)
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(page.locator("#main > article")).toHaveAttribute("data-docs-editor-surface")
    await expect(page.locator("#main")).not.toHaveAttribute("contenteditable")
    await expect(heading).toHaveAttribute("data-docs-editor-block")
    await expect(page.getByRole("textbox", { name: "Edit document", exact: true })).toHaveCount(1)
    await expect(first).toHaveAttribute("data-docs-editor-block")
    await expect(code).toHaveAttribute("data-docs-editor-field", "code")
    await code.locator("code").selectText()
    await page.keyboard.insertText("Updated code")
    await expect(code).toHaveText("Updated code")
    await heading.click()
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End")
    await page.keyboard.insertText(" first")
    await expect(page.getByRole("heading", { name: "Read this first" })).toBeVisible()
    await first.click()
    await first.evaluate((p) => getSelection()!.setPosition(p.firstChild!, "First line".length))
    await page.keyboard.press("Shift+Enter")
    await expect(first.locator("br")).toHaveCount(1)
    await page.keyboard.press("ControlOrMeta+z")
    await expect(first.locator("br")).toHaveCount(0)
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(first.locator("br")).toHaveCount(1)
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    await expect(page.locator("[data-docs-editor-surface]")).toHaveCount(0)
    await expect(first.locator("br")).toHaveCount(1)
    await expect(page.getByRole("link", { name: "the link", exact: true })).toHaveAttribute(
      "href",
      "https://example.test/docs?q=1",
    )
    await expect(code).toHaveText("Updated code")
    expect(await readFile(file, "utf8")).toBe(
      original
        .replace("Original code", "Updated code")
        .replace("## Read this", "## Read this first")
        .replace("First lineSecond", "First line\\\r\nSecond"),
    )
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("the React adapter uses the same opt-in native document surface", async ({ page }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const fixture = await mkdtemp(resolve(".docs-sdk/react-document-editor-"))
  try {
    const entry = join(fixture, "adapter.ts")
    await writeFile(
      entry,
      String.raw`
import { createElement as h, StrictMode, useState } from "react"
import { createRoot } from "react-dom/client"
import { useDocumentSurface } from "@docs-sdk-dev/editor/internal/react"

const first = "First paragraph."
const second = "Second paragraph."
const source = {
  file: "sandbox.md", revision: "fixture", source: first + "\n\n" + second + "\n",
  bodySections: ["body"],
  prose: [
    { line:1, range:[0,first.length], blockRange:[0,first.length], value:first },
    { line:3, range:[first.length+2,first.length+2+second.length], blockRange:[first.length+2,first.length+2+second.length], value:second },
  ],
}
const article = document.querySelector("main")
function Controls() {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const surface = useDocumentSurface(article, editing ? source : undefined, {
    busy: () => false, change() {}, notice(message) { setDraft(message) },
  })
  return h("div", null,
    h("button", { onClick: () => setEditing(!editing) }, editing ? "Close editor" : "Open editor"),
    h("button", { disabled: !surface.active, onClick: () => setDraft(surface.draft() || "") }, "Read draft"),
    h("output", { role:"status" }, draft),
  )
}
createRoot(document.querySelector("#controls")).render(h(StrictMode, null, h(Controls)))
`,
    )
    const compiled = await buildVite({
      configFile: false,
      logLevel: "silent",
      define: { "process.env.NODE_ENV": JSON.stringify("development") },
      build: {
        write: false,
        lib: { entry, formats: ["es"], fileName: "adapter" },
        rolldownOptions: { output: { codeSplitting: false } },
      },
    })
    const bundle = (Array.isArray(compiled) ? compiled : [compiled])
      .flatMap((item) => ("output" in item ? item.output : []))
      .find((item) => item.type === "chunk" && item.isEntry)
    if (!bundle || bundle.type !== "chunk") throw new Error("React editor bundle is missing")
    await page.route("https://react-editor.test/**", async (route) => {
      if (new URL(route.request().url()).pathname === "/adapter.js") {
        await route.fulfill({ contentType: "text/javascript", body: bundle.code })
        return
      }
      await route.fulfill({
        contentType: "text/html",
        body: '<main><section id="body"><div class="prose"><p data-docs-editor-source="fixture:1">First paragraph.</p><p data-docs-editor-source="fixture:3">Second paragraph.</p></div></section></main><div id="controls"></div><script type="module" src="/adapter.js"></script>',
      })
    })
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.goto("https://react-editor.test/")
    await expect
      .poll(
        async () =>
          errors[0] ??
          ((await page.getByRole("button", { name: "Open editor" }).count()) ? "ready" : "loading"),
      )
      .toBe("ready")
    await expect(page.locator("main")).not.toHaveAttribute("contenteditable")
    await page.getByRole("button", { name: "Open editor" }).click()
    await expect(page.getByRole("textbox", { name: "Edit document", exact: true })).toHaveCount(1)
    const first = page.getByText("First paragraph.", { exact: true })
    await first.click()
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End")
    await page.keyboard.insertText(" Added.")
    await page.getByRole("button", { name: "Read draft" }).click()
    await expect(page.getByRole("status")).toHaveText("First paragraph. Added. Second paragraph.")
    const paragraph = page.locator("main .prose p").first()
    await paragraph.click()
    await paragraph.evaluate((p) => getSelection()!.setPosition(p.firstChild!, 9))
    await page.keyboard.press("Shift+Enter")
    await expect(paragraph.locator("br")).toHaveCount(1)
    await page.getByRole("button", { name: "Read draft" }).click()
    expect(await page.getByRole("status").textContent()).toBe(
      "First par\\\nagraph. Added.\n\nSecond paragraph.\n",
    )
    await page.getByRole("button", { name: "Close editor" }).click()
    await expect(page.locator("main")).not.toHaveAttribute("contenteditable")
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test("DevTools keeps keyboard copy and cut in one native document surface", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-native-cut-"))
  const file = join(root, "content/pages/start.md")
  const original =
    "# Native editing\r\n\r\nFirst Alpha\r\n\r\nBeta stays\r\n\r\n```js\r\nconst protectedValue = 1\r\n```\r\n\r\nAfter code.\r\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const prose = page.locator("#main .prose > p")
  try {
    await page.goto(new URL("/start/", server.url).href)
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(prose.first()).toHaveAttribute("data-docs-editor-block")
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
    await prose.nth(1).click()
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home")
    for (let i = 0; i < 6; i++) await page.keyboard.press("Shift+ArrowLeft")
    expect(await page.evaluate(() => getSelection()?.toString().trim())).toBe("Alpha")
    await page.keyboard.press("ControlOrMeta+c")
    expect((await clipboard()).trim()).toBe("Alpha")
    await page.evaluate(() => navigator.clipboard.writeText("clipboard sentinel"))
    await page.keyboard.press("ControlOrMeta+x")
    await expect(prose.first()).toHaveText("First Beta stays")
    expect((await clipboard()).trim()).toBe("Alpha")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(prose.first()).toHaveText("First Alpha")
    await expect(prose.nth(1)).toHaveText("Beta stays")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(prose.first()).toHaveText("First Beta stays")

    const code = page.locator("#main .prose pre").first()
    await expect(code).toContainText("protectedValue")
    await prose.last().click()
    await prose.last().evaluate((after) => {
      const before = after.parentElement!.querySelector("p")!
      getSelection()!.setBaseAndExtent(after.firstChild!, 2, before.firstChild!, 6)
    })
    await page.keyboard.press("ControlOrMeta+c")
    expect(await clipboard()).toContain("protectedValue")
    await page.keyboard.press("ControlOrMeta+x")
    await expect(page.getByRole("status")).toContainText("protected document content")
    await expect(code).toContainText("protectedValue")
    await expect(prose.last()).toHaveText("After code.")
    await expect(prose.first()).toHaveText("First Beta stays")

    const reloaded = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reloaded
    expect(await readFile(file, "utf8")).toBe(
      original.replace("First Alpha\r\n\r\nBeta stays", "First Beta stays"),
    )
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("an in-flight dev refresh cannot replace a newly opened document draft", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-refresh-race-"))
  const file = join(root, "content/pages/start.md")
  const original = "# Original title\n\nOriginal paragraph.\n"
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const url = new URL("/start/", server.url).href
  let resume!: () => void
  const release = new Promise<void>((resolve) => {
    resume = resolve
  })
  let started!: () => void
  const requestStarted = new Promise<void>((resolve) => {
    started = resolve
  })
  const prose = page.locator("#main .prose > p")
  try {
    await page.goto(url)
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    await expect(launch).toBeVisible()
    await page.route(url, async (route) => {
      if (route.request().resourceType() !== "fetch") return route.continue()
      started()
      await release
      await route.continue()
    })
    const result = page.evaluate(
      () =>
        new Promise<boolean>((resolve, reject) => {
          const handled = !window.dispatchEvent(
            new CustomEvent("docs:dev-update", {
              cancelable: true,
              detail: {
                done(work: Promise<unknown>) {
                  work.then(() => resolve(true), reject)
                },
              },
            }),
          )
          if (!handled) resolve(false)
        }),
    )
    await Promise.race([
      requestStarted,
      result.then(() => {
        throw new Error("Refresh did not fetch the page")
      }),
    ])
    await launch.click()
    await page.getByRole("button", { name: "Edit page", exact: true }).click()
    await expect(prose).toHaveAttribute("data-docs-editor-block")
    await prose.selectText()
    await page.keyboard.insertText("Unsaved draft.")
    await expect(prose).toHaveText("Unsaved draft.")
    resume()
    expect(await result).toBe(true)
    await expect(prose).toHaveText("Unsaved draft.")
    expect(await readFile(file, "utf8")).toBe(original)
    await Promise.all([
      workbenchDocumentReload(page),
      page.getByRole("button", { name: "Discard" }).click(),
    ])
    await expect(prose).toHaveText("Original paragraph.")
  } finally {
    resume()
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools edits source-wrapped prose and inline code without losing Markdown delimiters", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-inline-code-"))
  const file = join(root, "content/pages/start.md")
  const original = [
    "# Start",
    "",
    "Run `example({x})` and keep `` literal ``.",
    "",
    "Wrap this line",
    "and **keep** this [guide](/start/).",
    "",
    "Only `one` span here.",
    "",
    "After code.",
    "",
    "A literal `{{context.locale}}` example.",
    "",
    "Keep [**mixed**](/start/) protected.",
    "",
  ].join("\r\n")
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const paragraphs = page.locator("#main .prose > p")
  const code = paragraphs.first().locator("code").first()
  async function open() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(paragraphs.first()).toHaveAttribute("data-docs-editor-block")
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    await open()
    await expect(paragraphs.nth(1)).toHaveAttribute("data-docs-editor-block")
    await expect(paragraphs.nth(4)).toHaveAttribute("data-docs-editor-block")
    await expect(paragraphs.last()).toHaveAttribute("contenteditable", "false")
    await paragraphs.first().selectText()
    await expect(page.locator(".docs-dev-selection > div")).toHaveCount(1)
    await code.selectText()
    await expect(page.getByRole("button", { name: "Bold", exact: true })).toBeDisabled()
    await page.keyboard.insertText("`a` & <b>")
    await expect(code).toHaveText("`a` & <b>")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(code).toHaveText("example({x})")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(code).toHaveText("`a` & <b>")
    await paragraphs
      .nth(1)
      .evaluate((p) => getSelection()!.setBaseAndExtent(p.firstChild!, 0, p.firstChild!, 4))
    await page.keyboard.insertText("Change")
    await paragraphs
      .nth(2)
      .locator("code")
      .evaluate((code) => getSelection()!.collapse(code.firstChild!, 1))
    await page.keyboard.insertText("ffli")
    await expect(paragraphs.nth(2).locator("code")).toHaveText("offline")
    await paragraphs.nth(3).evaluate((p) => getSelection()!.collapse(p.firstChild!, 0))
    await page.keyboard.press("Backspace")
    await expect(paragraphs.nth(2)).toHaveText("Only offline span here.After code.")
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    expect(await readFile(file, "utf8")).toBe(
      original
        .replace("`example({x})`", "`` `a` & <b> ``")
        .replace("Wrap this", "Change this")
        .replace("one` span here.\r\n\r\n", "offline` span here."),
    )
    await open()
    await expect(code).toHaveText("`a` & <b>")
    await expect(paragraphs.nth(2).locator("code")).toHaveText("offline")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools opens a line between code brackets in one undo step and carries indentation", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-code-lines-"))
  const file = join(root, "content/pages/start.md")
  const original = [
    "# Start",
    "",
    "```ts",
    "function lines() {",
    "  return []",
    "}",
    "```",
    "",
  ].join("\r\n")
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/start/", server.url).href)
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    const code = page.locator('pre[data-docs-editor-field="code"] > code')
    await code.click()
    async function between() {
      await code.evaluate((node) => {
        const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
        for (let leaf = walk.nextNode(); leaf; leaf = walk.nextNode()) {
          const start = leaf.textContent!.indexOf("[")
          if (start >= 0) return getSelection()!.collapse(leaf, start + 1)
        }
        throw Error("Missing opening bracket")
      })
    }
    await between()
    const before = await code.textContent()
    await page.keyboard.press("Enter")
    expect(await code.textContent()).toContain("[\n    \n  ]")
    await page.keyboard.press("ControlOrMeta+z")
    expect(await code.textContent()).toBe(before)
    await between()
    await page.keyboard.press("Enter")
    await page.keyboard.insertText("1,")
    await page.keyboard.press("Enter")
    await page.keyboard.insertText("2")
    expect(await code.textContent()).toContain("[\n    1,\n    2\n  ]")
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    expect(await readFile(file, "utf8")).toBe(original.replace("[]", "[\r\n    1,\r\n    2\r\n  ]"))
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("DevTools edits a highlighted fence in place and keeps pasted fences inside the example", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/editor-fence-"))
  const file = join(root, "content/pages/start.mdx")
  const original = [
    "# Start",
    "",
    "Use `example({x})` or [read this](/start/).",
    "",
    '```ts title="example.ts"',
    "const count = 1",
    "const next = 2",
    "```",
    "",
    "<Callout>",
    "",
    "Keep this untouched.",
    "",
    "</Callout>",
    "",
    "~~~text",
    "const count = 1",
    "const next = 2",
    "~~~",
    "",
  ].join("\r\n")
  await mkdir(join(root, "content/pages"), { recursive: true })
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  const blocks = page.locator("#main .prose pre")
  const code = blocks.first().locator("code")
  const caption = page.locator("#main figcaption").first()
  async function open() {
    const launch = page.getByRole("button", { name: "Open Docs DevTools" })
    const edit = page.getByRole("button", { name: "Edit page", exact: true })
    await expect(launch.or(edit).first()).toBeVisible()
    if (await launch.isVisible()) await launch.click()
    await edit.click()
    await expect(blocks.first()).toHaveAttribute("data-docs-editor-field", "code")
  }
  try {
    await page.goto(new URL("/start/", server.url).href)
    const before = await code.innerHTML()
    await open()
    await expect(caption).toHaveAttribute("contenteditable", "false")
    await expect(page.locator("#main .prose > p").first()).toHaveAttribute("data-docs-editor-block")
    await expect(blocks).toHaveCount(2)
    await expect(code.locator("[data-docs-token]").first()).toBeVisible()
    await page
      .locator(".docs-dev-page-editor")
      .getByRole("button", { name: "Exit Edit mode", exact: true })
      .click()
    await expect(blocks.first()).not.toHaveAttribute("data-docs-editor-field")
    expect(await code.innerHTML()).toBe(before)
    await open()
    await code.click()
    await code.evaluate((node) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      let at = "const count = 1".length
      for (let leaf = walker.nextNode(); leaf; leaf = walker.nextNode()) {
        const size = leaf.textContent!.length
        if (at <= size) {
          getSelection()!.collapse(leaf, at)
          return
        }
        at -= size
      }
      throw Error("Missing code")
    })
    await page.keyboard.press("Enter")
    await page.keyboard.insertText("  // 注释")
    await expect(code).toContainText("// 注释")
    await page.keyboard.press("ControlOrMeta+z")
    await expect(code).not.toContainText("// 注释")
    await page.keyboard.press("ControlOrMeta+Shift+z")
    await expect(code).toContainText("// 注释")
    await code.evaluate((node) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData("text/plain", "\n```\n  <div>not markup</div>")
      node.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
      )
    })
    await expect(code).toContainText("<div>not markup</div>")
    await expect(code.locator("div")).toHaveCount(0)
    const reload = workbenchDocumentReload(page)
    await page.getByRole("button", { name: "Save page" }).click()
    await reload
    expect(await readFile(file, "utf8")).toBe(
      original
        .replace("```ts", "````ts")
        .replace(
          "1\r\nconst next = 2\r\n```",
          "1\r\n  // 注释\r\n```\r\n  <div>not markup</div>\r\nconst next = 2\r\n````",
        ),
    )
    await expect(blocks).toHaveCount(2)
    await expect(caption).toContainText("example.ts")
    await open()
    await expect(code).toContainText("<div>not markup</div>")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test(
  "DevTools keeps selection tools and task controls usable across engines",
  { tag: "@editor" },
  async ({ page }, info) => {
    await writingFixture(
      page,
      info,
      "## Plan\r\n\r\nWrite here\r\n\r\n- [ ] Check this",
      async (prose, save) => {
        await expect(
          page.locator("#main").getByRole("button", { name: "Add to Article header", exact: true }),
        ).toBeVisible()
        const first = prose.locator("p").first()
        await first.click()
        await first.evaluate((node) =>
          getSelection()!.setBaseAndExtent(node.firstChild!, 5, node.firstChild!, 0),
        )
        const controls = page.getByRole("group", { name: "Format selection" })
        await expectCenteredTools(page)
        const bold = controls.getByRole("button", { name: "Bold selection" })
        await expect(bold.locator("svg")).toBeVisible()
        await page.keyboard.press("Alt+F10")
        await expect(bold).toBeFocused()
        await page.keyboard.press("Escape")
        await expect(controls).toBeHidden()
        expect(await first.evaluate(() => getSelection()?.toString())).toBe("Write")
        await page.keyboard.press("ControlOrMeta+b")
        await expect(first.locator("b,strong")).toHaveText("Write")
        await page.emulateMedia({ reducedMotion: "reduce" })
        const task = prose.getByRole("checkbox")
        await task.click()
        await expect(task).toBeChecked()
        expect(await task.evaluate((el) => getComputedStyle(el, "::after").animationName)).toBe(
          "none",
        )
        await expect(controls).toBeHidden()
        expect(await save()).toBe(
          "# Start\r\n\r\n## Plan\r\n\r\n**Write** here\r\n\r\n- [x] Check this\r\n",
        )
      },
    )
  },
)

test(
  "DevTools edits individual table cells without rewriting adjacent Markdown",
  { tag: "@editor" },
  async ({ page }, info) => {
    const original =
      "Plan\r\n\r\nItem   | Name | Cost\r\n:---- | :-: | -----:\r\n**Tea** | A\\|B |  4\r\nCoffee |    | 5"
    await writingFixture(page, info, original, async (prose, save) => {
      const cells = prose.locator("td")
      await expect(cells.first()).toHaveAttribute("contenteditable", "false")
      await cells.nth(1).click()
      await cells
        .nth(1)
        .evaluate((node) => getSelection()!.collapse(node.firstChild!, node.textContent!.length))
      await page.keyboard.insertText(" | C")
      await page.keyboard.press("Tab")
      await page.keyboard.type("2")
      await page.keyboard.press("Enter")
      await page.keyboard.press("Shift+Tab")
      await page.keyboard.type("Oat")
      await expect(cells.nth(4)).toHaveText("Oat")
      await cells
        .nth(3)
        .evaluate((node) =>
          getSelection()!.setBaseAndExtent(
            node.firstChild!,
            0,
            node.nextElementSibling!.firstChild!,
            2,
          ),
        )
      await page.keyboard.press("Backspace")
      await expect(cells.nth(3)).toHaveText("Coffee")
      expect(await save()).toBe(
        "# Start\r\n\r\n" +
          original.replace("B |  4", "B \\| C |  42").replace("Coffee |    |", "Coffee | Oat   |") +
          "\r\n",
      )
    })
  },
)

test(
  "DevTools keeps table navigation, row history and column alignment together",
  { tag: "@editor" },
  async ({ page }, info) => {
    await writingFixture(
      page,
      info,
      "Plan\r\n\r\n| Item | Count |\r\n| :--- | ---: |\r\n| One | 1 |",
      async (prose, save, open) => {
        const rows = prose.locator("tr")
        await prose.locator("td").last().click()
        await expect(prose.locator("td").last()).toHaveAttribute("data-docs-active-cell", "")
        await page.keyboard.press("Tab")
        await expect(rows).toHaveCount(3)
        expect(
          await rows
            .last()
            .locator("td")
            .first()
            .evaluate((el) => el.contains(getSelection()?.focusNode ?? null)),
        ).toBe(true)
        await page.keyboard.press("ControlOrMeta+z")
        await expect(rows).toHaveCount(2)
        await prose.locator("td").first().click()
        const tools = page.getByRole("toolbar", { name: "Edit table" })
        await expect(prose.locator("td").first()).toBeEditable()
        await tools.getByRole("button", { name: "Insert row below" }).click()
        await expect(rows).toHaveCount(3)
        await page.keyboard.type("Two")
        await page.keyboard.press("Tab")
        await page.keyboard.type("2")
        await tools.getByRole("button", { name: "Insert column after" }).click()
        await expect(rows.last().locator("td")).toHaveCount(3)
        await page.keyboard.type("New")
        await expect(rows.last().locator("td").last()).toHaveText("New")
        await tools.getByRole("button", { name: "Change column alignment" }).click()
        await expect(rows.last().locator("td").last()).toHaveAttribute("align", "center")
        await page.keyboard.press("Alt+Shift+ArrowLeft")
        await expect(rows.last().locator("td").nth(1)).toHaveText("New")
        expect(await save()).toBe(
          "# Start\r\n\r\nPlan\r\n\r\n| Item |  | Count |\r\n| :--- | :---: | ---: |\r\n| One |  | 1 |\r\n| Two | New | 2 |\r\n",
        )
        await open()
        await expect(rows.last().locator("td").nth(1)).toHaveAttribute("align", "center")
        await expect(rows.last().locator("td").nth(1)).toHaveCSS("text-align", "center")
        await expect(rows.last().locator("td").nth(1)).toBeEditable()
      },
    )
  },
)

test(
  "DevTools preserves an image destination and the last valid formula preview",
  { tag: "@editor" },
  async ({ page }, info) => {
    const url = "https://example.test/image.svg?x=1&y=2"
    await page.route("https://example.test/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40"/></svg>',
      }),
    )
    const body = "Intro\r\n\r\n![Map](" + url + ' "Photo")\r\n\r\n~~~math\r\nx^2\r\n~~~'
    await writingFixture(page, info, body, async (prose, save, open) => {
      const formula = prose.locator(".katex")
      const tex = page.getByRole("textbox", { name: "Formula (TeX)" })
      const alt = page.getByRole("textbox", { name: "Alt text" })
      const image = prose.locator("img")
      const annotation = formula.locator("annotation")
      await image.click()
      await expect(alt).toBeFocused()
      await alt.fill("New [map]")
      await expect(alt).toHaveValue("New [map]")
      await page.getByRole("textbox", { name: "Image title" }).fill('A "title"')
      await page.keyboard.press("Escape")
      await expect(image).toBeFocused()
      await formula.click()
      await expect(tex).toBeFocused()
      await page.keyboard.press("ControlOrMeta+a")
      await page.keyboard.type("x^3")
      await expect(annotation).toHaveText("x^3")
      await expect(tex).toHaveValue("x^3")
      await tex.fill("x^{")
      await expect(tex).toHaveAttribute("aria-invalid", "true")
      await expect(annotation).toHaveText("x^3")
      await expect(tex).toHaveValue("x^{")
      await tex.fill("x^{10}")
      await expect(annotation).toHaveText("x^{10}")
      expect(await save()).toBe(
        "# Start\r\n\r\nIntro\r\n\r\n![New \\[map\\]](" +
          url +
          ' "A \\"title\\"")\r\n\r\n~~~math\r\nx^{10}\r\n~~~\r\n',
      )
      await open()
      await expect(annotation).toHaveText("x^{10}")
      await expect(image).toHaveAttribute("alt", "New [map]")
      await expect(image).toHaveAttribute("title", 'A "title"')
      await expect(image).toHaveAttribute("data-docs-editor-media", "")
    })
  },
)

import { test, expect } from "@playwright/test"
import { createServer, type ViteDevServer } from "vite"
import { readFile } from "node:fs/promises"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import {
  composeView,
  projectContent,
  parseContentMarkdown,
  parseContentMdx,
} from "@docs-sdk-dev/core/content"
import { platform } from "node:os"
import { resolve } from "node:path"

type DraftState = {
  epoch: string
  version: number
  content: { blocks: { losses?: unknown }[] }
}
type PublishedGuide = {
  view: Parameters<typeof composeView>[0]
  index: Parameters<typeof createSemanticReader>[0]
  release: { revision: string; documents: Record<string, string> }
}

const endOfLine = platform() === "darwin" ? "Meta+ArrowRight" : "End"

let server: ViteDevServer
let url: string
test.beforeAll(async () => {
  server = await createServer({
    root: resolve("examples/editor"),
    configFile: resolve("examples/editor/vite.config.ts"),
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  await server.listen()
  url = server.resolvedUrls!.local[0]!
})
test.afterAll(async () => {
  await server?.close()
})

test("move, duplicate and remove article blocks through the draft and publication", async ({
  page,
}) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  const up = page.getByRole("button", { name: "Move block up" })
  const duplicate = page.getByRole("button", { name: "Duplicate block" })
  const title = editor.locator('[data-block-id="title"]')
  await title.click()
  await expect(up).toBeDisabled()
  await editor.locator('[data-block-id="welcome"]').click()
  await up.click()
  await expect(editor.locator(":scope > :first-child")).toHaveAttribute("data-block-id", "welcome")
  await expect(up).toBeDisabled()
  await page.getByRole("button", { name: "Move block down" }).click()
  await expect(title).toHaveJSProperty("previousElementSibling", null)
  await duplicate.focus()
  await page.keyboard.press("Enter")
  const paragraphs = editor.locator(":scope > p")
  await expect(paragraphs).toHaveCount(2)
  await expect(editor.locator('[data-block-id="welcome"]')).toHaveCount(1)
  await expect(paragraphs.nth(1).locator("strong")).toHaveText("garden")
  await expect(page.locator('#preview p a[href="/map"]')).toHaveCount(2)
  await page.getByRole("button", { name: "Delete block" }).click()
  await expect(paragraphs).toHaveCount(1)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(paragraphs).toHaveCount(2)
  await editor.getByText("fragment:hours").click()
  await duplicate.click()
  await expect(editor.getByText("fragment:hours")).toHaveCount(2)
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published" }).click()
  await expect(page.locator("#preview").getByText(/Open Monday/)).toHaveCount(2)
  await expect(page.locator("#kiosk").getByText(/Open Monday/)).toHaveCount(1)
})

test("author text, detach shared hours, edit a semantic note and compare draft with publication", async ({
  page,
}) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  const preview = page.locator("#preview")
  await expect(preview).toContainText("Open Monday")
  await editor.locator('[data-block-id="welcome"]').click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.type(" Please sign in.")
  await expect(preview).toContainText("Please sign in.")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await editor.getByText("fragment:hours").click()
  await page.getByRole("button", { name: "Detach selected fragment" }).click()
  await expect(editor.getByText("fragment:hours")).toHaveCount(0)
  await expect(editor).toContainText("Open Monday")
  await editor.getByText("editor.note").click()
  await page.locator("#note-text").fill("Bring your ticket.")
  await page.getByRole("button", { name: "Apply note" }).click()
  await expect(preview).toContainText("Bring your ticket.")
  await page.getByRole("button", { name: "Save draft" }).click()
  await expect(page.getByRole("status")).toHaveText("Draft saved")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  await expect(preview).toContainText("Bring a water bottle.")
  await expect(preview).toContainText("Please sign in.")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Draft", exact: true }).click()
  await expect(preview).toContainText("Bring your ticket.")
})

test("undo restores text in the preview and selection changes do not dirty the saved draft", async ({
  page,
}) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  await editor.locator('[data-block-id="welcome"]').click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.type(" Added")
  await expect(page.locator("#preview")).toContainText(" Added")
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.locator("#preview")).not.toContainText(" Added")
  await page.getByRole("button", { name: "Save draft" }).click()
  await editor.getByText("fragment:hours").click()
  await expect(page.getByRole("status")).toHaveText("Draft saved")
})

test("editing, splitting and undo preserve one address for the original paragraph", async ({
  page,
}) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  const original = editor.locator('[data-block-id="welcome"]')
  await original.click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.type(" Today.")
  await expect(original).toContainText("Today.")
  await page.keyboard.press("Enter")
  await page.keyboard.type("New paragraph")
  await expect(editor.locator(":scope > p")).toHaveCount(2)
  await expect(original).toHaveCount(1)
  await expect(original).toContainText("Today.")
  await expect(page.locator("#preview")).toContainText("New paragraph")
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.locator("#preview")).not.toContainText("New paragraph")
  await expect(original).toHaveCount(1)
  await page.getByRole("button", { name: "Save draft" }).click()
  await expect(page.getByRole("status")).toHaveText("Draft saved")
})

test("editing a linked label preserves its URL, marks and adjacent image on publication", async ({
  page,
}) => {
  await page.goto(url)
  const label = page.locator('[data-docs-link="/map"] strong')
  await label.click()
  await page.keyboard.type("new")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  const link = page.locator('#preview a[href="/map"]')
  await expect(link).toHaveAttribute("title", "Visitor map")
  await expect(link.locator("strong")).toContainText("new")
  await expect(page.locator('#preview img[alt="Map legend"]')).toHaveAttribute("src", "/legend.svg")
})

test("pasted HTML links retain their targets, formatted labels and images through publication", async ({
  page,
}) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  await editor.locator('[data-block-id="welcome"]').click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.press("Enter")
  await editor.evaluate((element) => {
    const data = new DataTransfer()
    data.setData(
      "text/html",
      '<p><a href="../trails?area=north&amp;season=fall#map" title="Trail notes"><em>Trail map</em> ' +
        '<img src="/legend.svg" alt="Trail legend" title="Legend"></a> and <a href="#hours">opening times</a></p>',
    )
    element.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }),
    )
  })
  const target = "../trails?area=north&season=fall#map"
  const pasted = editor.locator(`[data-docs-link="${target}"]`)
  await expect(pasted.locator("em")).toHaveText("Trail map")
  await expect(pasted.locator("[data-docs-image]")).toHaveAttribute("data-alt", "Trail legend")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  const link = page.locator(`#preview a[href="${target}"]`)
  await expect(link).toHaveAttribute("title", "Trail notes")
  await expect(link.locator("em")).toHaveText("Trail map")
  const image = link.getByRole("img", { name: "Trail legend" })
  await expect(image).toHaveAttribute("src", "/legend.svg")
  await expect(image).toHaveAttribute("title", "Legend")
  await expect(page.locator('#preview a[href="#hours"]')).toHaveText("opening times")
})

test("publish a multiline edit to an addressed code block", async ({ page }) => {
  await page.goto(url)
  const code = page.locator('pre[data-block-id="directions"] code')
  await code.click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.press("Enter")
  await page.keyboard.type("<south gate>")
  await expect(code).toHaveText("North gate\n<south gate>", { useInnerText: true })
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  await expect(page.locator("#preview pre code").filter({ hasText: "North gate" })).toContainText(
    "<south gate>",
  )
  await expect(page.locator("#preview south")).toHaveCount(0)
})

test("edit a shared authority, detach one placement and publish both revision choices", async ({
  page,
}) => {
  await page.goto(url)
  const article = page.locator("#preview"),
    kiosk = page.locator("#kiosk")
  const publish = page.getByRole("button", { name: "Publish", exact: true })
  await publish.click()
  await page.getByText("Edit shared hours", { exact: true }).click()
  const hours = page.getByLabel("Hours in Markdown")
  const impact = page.getByRole("list", { name: "Affected draft views" })
  const original = await hours.inputValue()
  await hours.fill("Open **Saturday**.")
  await expect(impact.getByRole("listitem")).toHaveText(["Visitor guide", "Kiosk hours"])
  await expect(article).toContainText("Monday")
  await expect(kiosk).toContainText("Monday")
  await hours.fill(original)
  await expect(impact).toHaveCount(0)
  await hours.fill("Open **Saturday**.")
  await page.getByRole("button", { name: "Save shared hours" }).click()
  await expect(impact).toHaveCount(0)
  await expect(article.getByText("Saturday", { exact: true })).toBeVisible()
  await expect(kiosk.locator("strong")).toHaveText("Saturday")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  await expect(kiosk).toContainText("Monday")
  await expect(article).toContainText("Monday")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Draft", exact: true }).click()
  await hours.fill("Open Sunday.")
  await expect(impact.getByRole("listitem")).toHaveText(["Visitor guide", "Kiosk hours"])
  await page.getByRole("textbox", { name: "Article content" }).getByText("fragment:hours").click()
  await page.getByRole("button", { name: "Detach selected fragment" }).click()
  await expect(impact.getByRole("listitem")).toHaveText(["Kiosk hours"])
  await page.getByRole("button", { name: "Save shared hours" }).click()
  await publish.click()
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  await expect(article).toContainText("Saturday")
  await expect(article).not.toContainText("Sunday")
  await expect(kiosk).toHaveText("Open Sunday.")
})

test("Chromium IME composition commits Chinese text once, cancels a candidate and publishes the result", async ({
  page,
}) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  const preview = page.locator("#preview")
  const paragraph = editor.locator("p").first()
  await paragraph.click()
  await page.keyboard.press(endOfLine)
  const before = await paragraph.textContent()
  const ime = await page.context().newCDPSession(page)
  const compose = (text: string) =>
    ime.send("Input.imeSetComposition", {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    })
  try {
    await compose("shi")
    await compose("時間")
    await ime.send("Input.insertText", { text: "時間" })
    await expect(paragraph).toHaveText(before + "時間")
    await compose("候選")
    await compose("")
    await expect(paragraph).toHaveText(before + "時間")
    await expect(preview).toContainText("時間")
    await expect(preview).not.toContainText("候選")
    await expect(paragraph).toHaveAttribute("data-block-id", "welcome")
    await expect(paragraph.locator("[data-docs-image]")).toHaveCount(1)
    await expect(editor.getByText("fragment:hours")).toHaveCount(1)
    await page.getByRole("button", { name: "Publish", exact: true }).click()
    await expect(page.getByRole("status")).toHaveText("Published")
    await page.getByRole("combobox", { name: "Revision" }).click()
    await page.getByRole("option", { name: "Published", exact: true }).click()
    await expect(preview).toContainText("時間")
    await expect(preview).not.toContainText("候選")
  } finally {
    await ime.detach()
  }
})

test("two editors rebase concurrent changes, preserve block identity and publish the confirmed draft", async ({
  page,
}) => {
  await page.goto(new URL("/collaboration.html", url).href)
  const left = page.getByRole("region", { name: "First editor" }).getByRole("textbox")
  const right = page.getByRole("region", { name: "Second editor" }).getByRole("textbox")
  await left.click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.type(" Come early.")
  await right.click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.type(" Bring water.")
  await expect(left).not.toContainText("Bring water.")
  await expect(right).not.toContainText("Come early.")
  await page.getByRole("button", { name: "Sync drafts" }).click()
  const merged = "The garden is open. Come early. Bring water."
  for (const editor of [left, right])
    await expect(editor.locator('[data-block-id="notice"]')).toHaveText(merged)
  await page.getByRole("button", { name: "Publish synced draft" }).click()
  await expect(page.locator("#published")).toHaveText(merged)
  await right.click()
  await page.keyboard.press("ControlOrMeta+z")
  await page.getByRole("button", { name: "Sync drafts" }).click()
  await expect(left).toHaveText("The garden is open. Come early.")
  await expect(right).toHaveText("The garden is open. Come early.")
  await expect(page.locator("#published")).toHaveText(merged)
})

test("Sync draft stays busy and ignores repeat keyboard activation until the request finishes", async ({
  page,
}) => {
  await page.goto(new URL("/network.html", url).href)
  const button = page.getByRole("button", { name: "Sync draft" })
  await expect(button).toHaveAttribute("data-slot", "button")
  let requests = 0
  let release!: () => void
  const gate = new Promise<void>((done) => {
    release = done
  })
  await page.route("**/draft", async (route) => {
    requests++
    await gate
    await route.continue()
  })
  try {
    await button.press("Enter")
    await expect(button).toHaveAttribute("aria-busy", "true")
    await expect(page.locator("#status")).toHaveText("Syncing")
    await page.keyboard.press("Space")
  } finally {
    release()
  }
  await expect(page.locator("#status")).toHaveText("Synced")
  await expect(button).not.toHaveAttribute("aria-busy", "true")
  expect(requests).toBe(1)
})

test("independent browsers rebase offline edits and recover a lost acknowledgement without duplicating text", async ({
  browser,
  page,
}) => {
  const other = await browser.newContext()
  try {
    const peer = await other.newPage()
    const endpoint = new URL("/draft", url).href
    const opening = (await (await page.request.get(endpoint)).json()) as DraftState
    const { losses } = parseContentMdx(
      "# Visitor notice\n\n<Callout>\n\nThe garden is open.\n\n</Callout>",
      { file: "visitor.mdx" },
    )
    const imported = await page.request.post(endpoint, {
      data: {
        epoch: opening.epoch,
        version: opening.version,
        client: "importer",
        steps: [{ stepType: "attr", pos: 0, attr: "losses", value: losses }],
      },
    })
    expect(imported.ok()).toBe(true)
    const address = new URL("/network.html", url).href
    await Promise.all([page.goto(address), peer.goto(address)])
    const first = page.getByRole("textbox"),
      second = peer.getByRole("textbox")
    await expect(first).toHaveText("The garden is open.")
    await expect(second).toHaveText("The garden is open.")
    await other.route("**/draft", (route) => route.abort("internetdisconnected"))
    await second.click()
    await peer.keyboard.press(endOfLine)
    await peer.keyboard.type(" Bring water.")
    const sync = peer.getByRole("button", { name: "Sync draft" })
    await expect(sync).toHaveAttribute("data-slot", "button")
    await sync.press("Enter")
    await expect(peer.locator("#status")).toContainText(/Failed to fetch|Load failed|NetworkError/i)
    await first.click()
    await page.keyboard.press(endOfLine)
    await page.keyboard.type(" Come early.")
    // The server commits this request, but its acknowledgement never reaches the editor.
    await page.route(
      "**/draft",
      async (route) => {
        expect((await route.fetch()).status()).toBe(200)
        await route.abort("failed")
      },
      { times: 1 },
    )
    await page.getByRole("button", { name: "Sync draft" }).click()
    await expect(page.locator("#status")).toContainText(/Failed to fetch|Load failed|NetworkError/i)
    await other.unroute("**/draft")
    await peer.getByRole("button", { name: "Sync draft" }).click()
    await expect(peer.locator("#status")).toHaveText("Synced")
    await page.getByRole("button", { name: "Sync draft" }).click()
    await expect(page.locator("#status")).toHaveText("Synced")
    const merged = "The garden is open. Come early. Bring water."
    for (const editor of [first, second])
      await expect(editor.locator('[data-block-id="notice"]')).toHaveText(merged)
    const confirmed = (await (await page.request.get(endpoint)).json()) as DraftState
    expect(confirmed.content.blocks[0].losses).toEqual(losses)
    const send = (epoch: string, steps: unknown[]) =>
      page.request.post(endpoint, {
        data: { epoch, version: confirmed.version, client: "reviewer", steps },
      })
    expect((await send("expired", [])).status()).toBe(409)
    expect(
      (
        await send(confirmed.epoch, [
          { stepType: "attr", pos: 0, attr: "losses", value: [{ ...losses[0], line: 0 }] },
        ])
      ).status(),
    ).toBe(400)
    expect(
      (
        await send(confirmed.epoch, [
          { stepType: "replace", from: 1, to: 2 },
          { stepType: "unknown" },
        ])
      ).status(),
    ).toBe(400)
    expect(await (await page.request.get(endpoint)).json()).toEqual(confirmed)
    await peer.reload()
    await expect(second.locator('[data-block-id="notice"]')).toHaveText(merged)
  } finally {
    await other.close()
  }
})

test("strike out wording in an addressed paragraph and publish it", async ({ page }) => {
  await page.goto(url)
  const paragraph = page
    .getByRole("textbox", { name: "Article content" })
    .locator('[data-block-id="welcome"]')
  await paragraph.click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.press("ControlOrMeta+Shift+x")
  await page.keyboard.type(" Superseded")
  await expect(paragraph.locator("del")).toHaveText(" Superseded")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  await expect(page.locator("#preview del")).toHaveText("Superseded")
})

test("Shift+Enter publishes a hard line break inside one addressed paragraph", async ({ page }) => {
  await page.goto(url)
  const paragraph = page.getByRole("textbox", { name: "Article content" }).locator("p").first()
  await paragraph.click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.press("Shift+Enter")
  await page.keyboard.type("Use the side door.")
  await expect(paragraph).toHaveAttribute("data-block-id", "welcome")
  await expect(paragraph.locator("br")).toHaveCount(1)
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  const published = page.locator("#preview p").filter({ hasText: "Use the side door." })
  await expect(published.locator("br")).toHaveCount(1)
})

test("publishing nested formatting keeps one continuous outer mark", async ({ page }) => {
  await page.goto(url)
  const paragraph = page
    .getByRole("textbox", { name: "Article content" })
    .locator('[data-block-id="welcome"]')
  await paragraph.click()
  await page.keyboard.press(endOfLine)
  await page.keyboard.press("ControlOrMeta+b")
  await page.keyboard.type("One")
  await page.keyboard.press("ControlOrMeta+i")
  await page.keyboard.type("Two")
  await page.keyboard.press("ControlOrMeta+i")
  await page.keyboard.type("Three")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  const range = page.locator("#preview strong").filter({ hasText: "OneTwoThree" })
  await expect(range).toHaveCount(1)
  await expect(range.locator("em")).toHaveText("Two")
})

test("edit a nested quotation and publish its formatted text and original list", async ({
  page,
}) => {
  await page.goto(url)
  const quoted = page.locator('[data-block-id="visitor-note"] blockquote p')
  await quoted.click()
  await quoted.evaluate((paragraph) => {
    const range = document.createRange()
    range.selectNodeContents(paragraph)
    range.collapse(false)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
  })
  await page.keyboard.type(" Gates open at dawn.")
  await expect(quoted).toHaveText("Visit early. Gates open at dawn.")
  await expect(quoted.locator("strong")).toHaveText("early")
  await page.keyboard.press("ControlOrMeta+z")
  await expect(quoted).not.toContainText("dawn")
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  const published = page.locator("#preview blockquote").first()
  await expect(published.locator("blockquote p")).toHaveText("Visit early. Gates open at dawn.")
  await expect(published.locator("blockquote strong")).toHaveText("early")
  await expect(published.locator("li")).toHaveText(["East gate", "West gate"])
})

test("edit and split a nested task, change its status and publish the numbered checklist", async ({
  page,
}) => {
  await page.goto(url)
  const list = page.locator('ol[data-block-id="opening"]')
  await expect(list).toHaveAttribute("start", "3")
  const tasks = list.getByRole("checkbox")
  await expect(tasks.first()).toBeChecked()
  await tasks.nth(1).click()
  await expect(tasks.nth(1)).toBeChecked()
  const last = list.getByText("Open the gate.", { exact: true })
  await last.click()
  await last.evaluate((el) =>
    window.getSelection()!.collapse(el.firstChild, el.textContent!.length),
  )
  await page.keyboard.press("Enter")
  await page.keyboard.type("Ring the bell.")
  await expect(tasks).toHaveCount(3)
  await expect(tasks.last()).not.toBeChecked()
  await page.keyboard.press("ControlOrMeta+]")
  await expect(list.locator("ul ul li")).toContainText("Ring the bell.")
  await page.keyboard.press("ControlOrMeta+[")
  await expect(list.locator("ul ul")).toHaveCount(0)
  const command = list.locator("pre code")
  await command.click()
  await command.evaluate((el) =>
    window.getSelection()!.collapse(el.firstChild, el.textContent!.length),
  )
  await page.keyboard.press("Enter")
  await page.keyboard.type("gate status")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  const published = page.locator("#preview ol[start='3']")
  await expect(published.locator(":scope > li")).toHaveCount(2)
  await expect(published.locator("pre code")).toContainText("gate open\ngate status")
  await expect(published.locator("blockquote")).toContainText("Ask for the visitor pass.")
  await expect(published.locator("ul strong")).toHaveText("lock")
  await expect(published.locator("ul li").last()).toContainText("Ring the bell.")
  await expect(published.getByRole("checkbox").nth(1)).toBeChecked()
  await expect(published.getByRole("checkbox").nth(2)).not.toBeChecked()
})

test("edit, navigate and extend a rectangular table and publish column alignment and marks", async ({
  page,
}) => {
  await page.goto(url)
  const table = page.locator('table[data-block-id="schedule"]')
  await table.getByText("East").click()
  await page.keyboard.press("Tab")
  await page.keyboard.type("08:30")
  await expect(table.locator("tr").nth(1).locator("td").nth(1)).toHaveText("08:30")
  await page.keyboard.press("ControlOrMeta+Enter")
  await expect(table.locator("tr")).toHaveCount(4)
  await expect(table.locator("tr").nth(2).locator("td").last()).toHaveAttribute("align", "right")
  await table.locator("tr").nth(2).locator("td").first().click()
  await page.keyboard.type("South")
  await page.keyboard.press("Tab")
  await page.keyboard.type("10:15")
  await page.keyboard.press("ControlOrMeta+z")
  await expect(table).not.toContainText("10:15")
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  const published = page.locator("#preview table")
  await expect(published.locator("th")).toHaveText(["Gate", "Opens"])
  await expect(published.locator("th").last()).toHaveAttribute("align", "right")
  await expect(published.locator("td strong")).toHaveText("East")
  await expect(published.locator("td")).toHaveText(["East", "08:30", "South", "10:15", "West", ""])
})

test("pasting merged table cells reports the limitation and preserves the draft", async ({
  page,
}) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  await editor.locator("table").getByText("East").click()
  await editor.evaluate((element) => {
    const data = new DataTransfer()
    data.setData(
      "text/html",
      '<table><tr><th colspan="2">Merged</th></tr><tr><td>A</td><td>B</td></tr></table>',
    )
    element.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }),
    )
  })
  await expect(page.getByRole("status")).toContainText("merged cells")
  await expect(editor.locator("table tr")).toHaveCount(3)
  await expect(editor.locator("table")).not.toContainText("Merged")
})

test("browse shared fragments, append their content or a reference and publish the selected placements", async ({
  page,
}) => {
  await page.goto(url)
  await page.getByRole("button", { name: "Browse shared fragments" }).press("Enter")
  const choice = page.getByRole("combobox", { name: "Fragment", exact: true })
  await choice.press("Enter")
  await page.getByRole("option", { name: "Accessible entrance" }).click()
  const inspector = page.locator("#inspector")
  await expect(inspector).toContainText("access.md")
  await expect(inspector).toContainText("Use the level entrance on Garden Street.")
  await page.getByRole("button", { name: "Append shared content" }).press("Enter")
  const preview = page.locator("#preview")
  await expect(preview).toContainText("Use the level entrance on Garden Street.")
  await page.getByRole("button", { name: "Append reference link" }).press("Enter")
  const reference = preview.getByRole("link", { name: "Accessible entrance" })
  await expect(reference).toHaveAttribute("href", "#entrance")
  const editor = page.getByRole("textbox", { name: "Article content" })
  await expect(editor.getByText("fragment:access")).toHaveCount(1)
  await expect(editor.getByText("Accessible entrance", { exact: true })).toHaveCount(1)
  await page.getByRole("button", { name: "Save draft" }).click()
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await page.getByRole("combobox", { name: "Revision" }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  await expect(reference).toHaveAttribute("href", "#entrance")
  await reference.click()
  await expect(page).toHaveURL(/#entrance$/)
  await expect(page.locator("#entrance")).toHaveText("Use the level entrance on Garden Street.")
})

test("read a published guide outside the editor with its fallback and pinned sources", async ({
  page,
}) => {
  await page.goto(url)
  const link = page.getByRole("link", { name: "Download published guide" })
  const publish = page.getByRole("button", { name: "Publish", exact: true })
  async function downloadGuide() {
    const pending = page.waitForEvent("download")
    await link.click()
    const download = await pending
    expect(download.suggestedFilename()).toBe("visitor-guide.json")
    return JSON.parse(await readFile((await download.path())!, "utf8")) as PublishedGuide
  }
  await expect(link).toHaveCount(0)
  await publish.click()
  const first = await downloadGuide()
  await page.getByRole("textbox", { name: "Article content" }).getByText("editor.note").click()
  await page.locator("#note-text").fill("Bring your ticket.")
  await page.getByRole("button", { name: "Apply note" }).click()
  await expect(
    page.locator("#preview strong").filter({ hasText: "Bring your ticket." }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Save draft" }).click()
  expect(await downloadGuide()).toEqual(first)
  await publish.click()
  const second = await downloadGuide()
  expect(second.release.revision).not.toBe(first.release.revision)
  for (const [file, note] of [
    [first, "Bring a water bottle."],
    [second, "Bring your ticket."],
  ] as const) {
    const resolved = composeView(file.view, createSemanticReader(file.index))
    const output = projectContent(resolved.content)
    expect(output.markdown).toContain(note)
    expect(output.losses).toContainEqual(
      expect.objectContaining({
        target: "markdown",
        kind: "custom-block",
        source: "article:welcome",
      }),
    )
    for (const [entity, source] of [
      ["article:welcome", "article:welcome"],
      ["fragment:hours", "content/hours.md"],
    ] as const) {
      expect(resolved.dependencies.find((dep) => dep.entity === entity)?.provenance).toEqual([
        { source, revision: file.release.documents[entity] },
      ])
    }
  }
})

test("insert and revise a body recording, then reopen its published content in an independent reader", async ({
  page,
}) => {
  await page.goto(url)
  await page.getByRole("button", { name: "Audio and video" }).click()
  const title = page.getByRole("textbox", { name: "Media title" })
  const source = page.getByRole("textbox", { name: "Media URL" })
  await title.fill("Gate sounds")
  await source.fill("missing-scheme")
  await page.getByRole("button", { name: "Append audio" }).click()
  await expect(page.getByRole("status")).toContainText("media URL starting with /")
  await expect(page.locator("#preview audio")).toHaveCount(0)
  const audio = "https://media.example.org/gate.wav?day=1&take=2"
  await source.fill(audio)
  await page.getByRole("button", { name: "Append audio" }).click()
  await expect(page.locator("#preview audio[controls]")).toHaveAccessibleName("Gate sounds")
  await page.getByRole("button", { name: "Move block up" }).click()
  const label = 'Gate [recording] & "notes"'
  await title.fill(label)
  await page.getByRole("button", { name: "Update selected media" }).click()
  await expect(page.locator("#preview figcaption a")).toHaveText(label)
  await title.fill("Gate tour")
  await source.fill("/media/tour.webm")
  const transcriptTitle = page.getByRole("textbox", {
    name: "Transcript title (optional)",
    exact: true,
  })
  const transcriptUrl = page.getByRole("textbox", {
    name: "Transcript URL (optional)",
    exact: true,
  })
  await page.getByText("Transcript title (optional)", { exact: true }).click()
  await expect(transcriptTitle).toBeFocused()
  await transcriptTitle.fill("Read the gate tour")
  await page.getByRole("button", { name: "Append video" }).click()
  await expect(page.getByRole("status")).toContainText("transcript URL")
  await expect(page.locator("#preview video")).toHaveCount(0)
  const transcript = {
    title: "Read the gate tour",
    url: "https://media.example.org/tour.txt?lang=en#entrance",
  }
  await transcriptUrl.fill(transcript.url)
  await page.getByRole("button", { name: "Append video" }).click()
  await expect(page.locator("#preview video")).toHaveAccessibleName("Gate tour")
  const transcriptLink = page.locator("#preview").getByRole("link", { name: transcript.title })
  await expect(transcriptLink).toHaveAttribute("href", transcript.url)
  await transcriptTitle.fill("")
  await transcriptUrl.fill("")
  await page.getByRole("button", { name: "Update selected media" }).click()
  await expect(transcriptLink).toHaveCount(0)
  await transcriptTitle.fill(transcript.title)
  await transcriptUrl.fill(transcript.url)
  await page.getByRole("button", { name: "Update selected media" }).click()
  await page.getByRole("button", { name: "Save draft" }).click()
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  const download = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download published guide" }).click()
  const file = JSON.parse(
    await readFile((await (await download).path())!, "utf8"),
  ) as PublishedGuide
  const content = composeView(file.view, createSemanticReader(file.index)).content
  expect(content.blocks.filter((block) => block.type === "media")).toEqual([
    { type: "media", kind: "audio", title: label, url: audio },
    { type: "media", kind: "video", title: "Gate tour", url: "/media/tour.webm", transcript },
  ])
  const output = projectContent(content)
  expect(
    output.losses.filter((loss) => loss.kind === "media-player").map((loss) => loss.target),
  ).toEqual(["markdown", "markdown"])
  const fallback = projectContent(parseContentMarkdown(output.markdown).content)
  await page.setContent(fallback.html)
  await expect(page.getByRole("link", { name: label })).toHaveAttribute("href", audio)
  await expect(page.getByRole("link", { name: transcript.title })).toHaveAttribute(
    "href",
    transcript.url,
  )
  await expect(page.locator("audio, video")).toHaveCount(0)
  await page.setContent(output.html)
  await expect(page.locator("audio")).toHaveAttribute("src", audio)
  await expect(page.getByRole("link", { name: label })).toHaveAttribute("href", audio)
  await expect(page.getByRole("link", { name: transcript.title })).toHaveAttribute(
    "href",
    transcript.url,
  )
})

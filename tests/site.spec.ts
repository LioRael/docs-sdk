import { test, expect, type Page } from "@playwright/test"
import { readFile, readdir } from "node:fs/promises"
import { extname, resolve } from "node:path"

const route = "/components/version/v1/locale/en/disclosure/"
async function openSite(
  page: Page,
  query = "",
  path = route,
  beforeResponse?: (url: URL) => Promise<void>,
) {
  await page.route("http://localhost/**", async (request) => {
    const url = new URL(request.request().url())
    await beforeResponse?.(url)
    const file = resolve(
      ".docs-sdk/playground-tests/dist/site",
      "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
    )
    const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[
      extname(file)
    ]
    try {
      await request.fulfill({ body: await readFile(file), contentType })
    } catch {
      await request.fulfill({ status: 404 })
    }
  })
  await page.goto("http://localhost" + path + query)
}

async function clipboardReader(page: Page, browserName: string) {
  if (browserName !== "firefox") {
    const permissions =
      browserName === "webkit" ? ["clipboard-read"] : ["clipboard-read", "clipboard-write"]
    await page.context().grantPermissions(permissions, { origin: "http://localhost" })
    return () => page.evaluate(() => navigator.clipboard.readText())
  }
  // Firefox grants paste from a user gesture and has no clipboard-read permission override.
  return async () => {
    const field = await page.evaluateHandle(() =>
      document.body.appendChild(document.createElement("textarea")),
    )
    try {
      await field.press("ControlOrMeta+v")
      return await field.inputValue()
    } finally {
      await field.evaluate((element) => element.remove())
    }
  }
}

test("the home page opens with the site's name, the page's description and its actions; every page links agent outputs", async ({
  page,
}) => {
  await openSite(page, "", "/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Docs SDK")
  await expect(page.locator(".hero .lead")).toHaveText(/^Documentation as structure/)
  const actions = page.locator(".actions a")
  await expect(actions).toHaveText(["Get started", "Set up with an agent"])
  await expect(actions.first()).toHaveAttribute("href", "/guide/getting-started/")
  await expect(
    page.getByRole("navigation", { name: "On this page" }),
    "the home layout has no outline",
  ).toHaveCount(0)
  await expect(
    page.locator("main section:first-of-type .prose > ul:first-of-type > li"),
  ).toHaveCount(4)
  const footer = page.locator("footer.site-footer")
  await expect(footer.getByRole("link")).toHaveText([
    "llms.txt",
    "manifest.json",
    "This page in Markdown",
  ])
  await expect(footer.getByRole("link", { name: "This page in Markdown" })).toHaveAttribute(
    "href",
    "/content/guide/overview/index.md",
  )
  await openSite(page, "", "/guide/configuration/")
  await expect(
    page.getByRole("heading", { level: 1 }),
    "other pages keep their own title",
  ).toHaveText("Configuration")
  await expect(page.getByRole("navigation", { name: "On this page" })).toHaveCount(1)
  await expect(
    page.locator(".bar .manifest"),
    "the header is for readers; agent outputs are in the footer",
  ).toHaveCount(0)
})

test("stationary controls survive document navigation and browser history", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openSite(page, "", "/guide/getting-started/")
  const sidebar = page.locator('[data-slot="docs-sidebar"]')
  const main = page.locator("main")
  await expect(main).not.toBeFocused()
  const search = page.getByRole("button", { name: "Search" })
  await expect(search).toBeVisible()
  const current = sidebar.locator('.nav-desktop a[aria-current="page"]')
  await expect(current).toHaveText("Getting started")
  const authoring = sidebar
    .locator(".nav-desktop")
    .getByRole("link", { name: "Authoring", exact: true })
  const saved = await page.evaluateHandle(
    (link) => ({
      sidebar: link.closest('[data-slot="docs-sidebar"]'),
      search: document.querySelector("[data-docs-search] button"),
      link,
    }),
    await authoring.elementHandle(),
  )
  await page.evaluate(() => scrollTo(0, 250))
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(250)
  await authoring.click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Authoring")
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await expect(current).toHaveText("Authoring")
  await expect(page).toHaveTitle("Authoring · Docs SDK")
  expect(
    await saved.evaluate(({ sidebar, search, link }) => [
      sidebar?.isConnected,
      search?.isConnected,
      link === document.querySelector('.nav-desktop a[aria-current="page"]'),
    ]),
  ).toEqual([true, true, true])
  await expect(main).toBeFocused()
  await expect(main).toHaveCSS("outline-style", "none")
  await page.goBack()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Getting started")
  await expect(current).toHaveText("Getting started")
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(250)
  await page.goForward()
  await expect(current).toHaveText("Authoring")
  expect(await saved.evaluate(({ sidebar }) => sidebar?.isConnected)).toBe(true)
  await sidebar
    .locator(".nav-desktop")
    .getByRole("link", { name: "Getting started", exact: true })
    .press("Enter")
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Getting started")
  await expect(main).toBeFocused()
  await expect(main).toHaveCSS("outline-style", "none")
  await page.keyboard.press("Tab")
  const nextControl = main.locator(":focus-visible")
  await expect(nextControl).toBeFocused()
  await expect(nextControl).not.toHaveCSS("outline-style", "none")
})

test("the default theme highlights sidebar and outline links with color", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openSite(page, "", "/guide/getting-started/")
  const sidebar = page.locator(".nav-desktop").getByRole("link", { name: "Authoring", exact: true })
  const outline = page
    .locator(".outline [data-docs-toc]")
    .getByRole("link", { name: "Start locally", exact: true })
  for (const link of [sidebar, outline]) {
    const color = await link.evaluate((element) => getComputedStyle(element).color)
    await link.hover()
    await expect(link).not.toHaveCSS("color", color)
    await expect(link).toHaveCSS("text-decoration-line", "none")
  }
  await outline.click()
  await expect(outline).toHaveAttribute("aria-current", "location")
  await expect(outline).toHaveCSS("border-inline-start-width", "0px")
  await expect(outline).toHaveCSS("font-weight", "400")
})

test("the props playground starts from the example, changes the component live and resets", async ({
  page,
}) => {
  await openSite(page)
  const preview = page.locator(".example-body")
  await expect(preview.getByRole("button")).toHaveText("Advanced options")
  const controls = page.locator(".playground-controls")
  const title = controls.getByRole("textbox", { name: "title" })
  await expect(title).toBeHidden()
  const props = page.getByRole("button", { name: "Props", exact: true })
  await props.press("Enter")
  await expect(title, "controls start from the example's own props").toHaveValue("Advanced options")
  await title.fill("Release settings")
  await expect(preview.getByRole("button")).toHaveText("Release settings")
  await expect(title, "typing keeps focus in the field").toBeFocused()
  const open = controls.getByRole("switch", { name: "defaultOpen" })
  await expect(open).toHaveAttribute("aria-checked", "false")
  await open.focus()
  await page.keyboard.press("Space")
  await expect(open).toHaveAttribute("aria-checked", "true")
  await expect(
    preview.getByRole("button"),
    "defaultOpen applies: the component mounts again with it",
  ).toHaveAttribute("aria-expanded", "true")
  await expect(preview.getByRole("button"), "other props keep their values").toHaveText(
    "Release settings",
  )
  await page
    .locator(".playground-editor-actions")
    .getByRole("button", { name: "Reset props" })
    .click()
  await expect(title).toHaveValue("Advanced options")
  await props.press("Space")
  await expect(title).toBeHidden()
  await expect(preview.getByRole("button")).toHaveText("Advanced options")
  const trace = page.getByRole("button", { name: "Trace", exact: true })
  await trace.click()
  const events = page.getByRole("list", { name: "Trace", exact: true })
  await expect(events).toContainText("Props · title")
  await expect(events).toContainText("Advanced options → Release settings")
  await expect(events).toContainText("Reset props")
  await preview.getByRole("button").press("Enter")
  await expect(events).toContainText("Advanced options · open")
  await expect(events).toContainText("false → true")
  await props.click()
  await expect(events).toBeHidden()
  await expect(title).toBeVisible()
  await trace.click()
  await expect(title).toBeHidden()
  await expect(events).toContainText("Advanced options · open")
  await trace.click()
  await expect(events).toBeHidden()
})

test("the inline example loads only its demo and responds to the keyboard", async ({ page }) => {
  const requests: string[] = []
  page.on("request", (request) => {
    requests.push(request.url())
  })
  await openSite(page)
  const preview = page.locator(".example-body").getByRole("button", { name: "Advanced options" })
  await expect(preview).toBeVisible()
  await expect(page.getByRole("button", { name: "Run Disclosure example" })).toHaveCount(0)
  await expect(preview).toHaveAttribute("aria-expanded", "false")
  const candidates = (await readdir(".docs-sdk/playground-tests/dist/site/assets")).filter((name) =>
    /^disclosure-(?!example).*\.js$/.test(name),
  )
  const chunks = await Promise.all(
    candidates.map(async (name) => ({
      name,
      code: await readFile(resolve(".docs-sdk/playground-tests/dist/site/assets", name), "utf8"),
    })),
  )
  const source = chunks.find((chunk) => chunk.code.includes("doc-disclosure"))
  expect(source).toBeDefined()
  const component = (url: string) => new URL(url).pathname === "/assets/" + source!.name
  expect(requests.some(component)).toBeTruthy()
  expect(
    requests.some((url) => url.includes("disclosure-example-") || url.includes("/callout-")),
  ).toBeFalsy()
  await preview.press("Enter")
  await expect(preview).toBeFocused()
  await expect(preview).toHaveAttribute("aria-expanded", "true")
  await preview.press("Space")
  await expect(preview).toHaveAttribute("aria-expanded", "false")
})

test("navigation lists one entry per document and switches editions in place", async ({ page }) => {
  await openSite(page)
  const sidebar = page.getByRole("navigation", { name: "Documentation" })
  await expect(sidebar.getByRole("link", { name: /^Disclosure/ })).toHaveCount(1)
  const languages = page.getByRole("navigation", { name: "Language" })
  await expect(languages.getByRole("link", { name: "English" })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await languages.getByRole("link", { name: "Français" }).click()
  await expect(page).toHaveURL(/version\/v1\/locale\/fr\/disclosure\/$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Disclosure (français)")
  await expect(
    page
      .getByRole("navigation", { name: "Documentation" })
      .getByRole("link", { name: "Disclosure (français)" }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    page.getByRole("navigation", { name: "Langue" }).getByRole("link", { name: "Français" }),
    "the switcher speaks the page's language",
  ).toHaveAttribute("aria-current", "page")
  await page.getByText("Toutes les éditions").click()
  await expect(
    page.getByRole("navigation", { name: "Toutes les éditions" }).getByRole("link"),
  ).toHaveText(["Version: v1 · Langue: English", "Version: v1 · Langue: Français"])
})

test("examples load from their declared source, whatever the file name", async ({ page }) => {
  await openSite(page, "", "/components/callout/")
  // The Examples section shows the same text as source code, so look only inside the preview panel.
  const preview = page.locator(".example-body")
  await expect(preview.locator("aside.callout")).toBeVisible()
  await expect(preview.locator("aside.callout")).toContainText(
    "Run validation against every edition.",
  )
})

test("search opens from the header, ranks sections and navigates to the chosen one", async ({
  page,
}) => {
  const requests: string[] = []
  page.on("request", (request) => {
    requests.push(request.url())
  })
  await openSite(page, "", "/guide/getting-started/")
  const trigger = page.getByRole("button", { name: /^Search/ })
  await expect(trigger).toBeVisible()
  expect(requests.some((url) => /\/search-index-[^/]*\.js$/.test(url))).toBeFalsy()
  expect(requests.some((url) => url.endsWith("/search.json"))).toBeFalsy()
  await trigger.click()
  const input = page.getByRole("combobox", { name: "Search query" })
  await expect(input).toBeFocused()
  await input.fill("disclosure usage")
  await expect(page.getByRole("option").first()).toBeVisible()
  expect(
    (await page.getByRole("option").allTextContents()).some((title) => title.includes("français")),
    "an English page does not offer French editions",
  ).toBeFalsy()
  await input.fill("filter components by framework")
  const first = page.getByRole("option").first()
  await expect(first).toContainText("List components › Parameters")
  await input.press("Enter")
  await expect(page).toHaveURL(/\/reference\/list-components\/#parameter-query-framework$/)
  await expect(page.locator("tr#parameter-query-framework")).toBeVisible()
})

test("what a reader types while search is still loading reaches the search input", async ({
  page,
}) => {
  const commandChunk = /\/search-command-[^/]*\.js$/
  const commandRequests: string[] = []
  page.on("request", (request) => {
    if (commandChunk.test(request.url())) commandRequests.push(request.url())
  })
  await openSite(page, "", "/guide/getting-started/")
  expect(commandRequests).toEqual([])
  let releaseCommand!: () => void
  const commandPaused = new Promise<void>((resolve) => {
    releaseCommand = resolve
  })
  await page.route(commandChunk, async (request) => {
    await commandPaused
    await request.fallback()
  })
  // Hold the command UI and the search engine independently.
  await page.route(/\/search-index-[^/]*\.js$/, async (request) => {
    await new Promise((resolve) => setTimeout(resolve, 600))
    await request.fallback()
  })
  await expect(page.getByRole("button", { name: /^Search/ })).toBeEnabled()
  await page.keyboard.press("ControlOrMeta+k")
  await page.keyboard.type("filter componentz")
  await page.keyboard.press("Backspace")
  await page.keyboard.type("s by framework")
  const input = page.getByRole("combobox", { name: "Search query" })
  const initialInput = await input.elementHandle()
  try {
    await expect.poll(() => commandRequests.length).toBe(1)
    await expect(input).toBeFocused()
    await expect(input).toHaveValue("filter components by framework")
    await input.press("ArrowLeft")
  } finally {
    releaseCommand()
  }
  await expect(page.getByRole("option").first()).toContainText("List components › Parameters")
  expect(await input.evaluate((element, original) => element === original, initialInput)).toBe(true)
  await expect(input).toBeFocused()
  await expect(input).toHaveValue("filter components by framework")
  expect(await input.evaluate((element) => (element as HTMLInputElement).selectionStart)).toBe(
    "filter components by framewor".length,
  )
  await input.press("ArrowRight")
  await page.keyboard.type(" now")
  await expect(input, "typing after the input has focus is not doubled").toHaveValue(
    "filter components by framework now",
  )
})

test("cold search keeps the query and caret while the dialog code downloads", async ({ page }) => {
  let release!: () => void
  const loading = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await openSite(page, "", "/guide/getting-started/", async (url) => {
      if (/^\/assets\/search-[\w-]+\.js$/.test(url.pathname)) await loading
    })
    const trigger = page.getByRole("button", { name: "Search", exact: true })
    await expect(trigger).toBeEnabled()
    await page.keyboard.press("ControlOrMeta+k")
    const pending = page.locator("dialog[data-docs-search-loading] input")
    await expect(pending).toBeFocused()
    await page.keyboard.type("filter components by framework")
    await page.keyboard.press("ArrowLeft")
    release()
    const query = page.getByRole("combobox", { name: "Search query" })
    await expect(query).toBeFocused()
    await expect(query).toHaveValue("filter components by framework")
    await expect
      .poll(() => query.evaluate((input) => (input as HTMLInputElement).selectionStart))
      .toBe("filter components by framewor".length)
    await expect(page.getByRole("option").first()).toHaveText(/^List components › Parameters/)
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
  } finally {
    release()
  }
})

test("the keyboard shortcut opens search, Escape closes it and returns focus to the trigger", async ({
  page,
}) => {
  await openSite(page, "", "/guide/getting-started/")
  await expect(page.getByRole("button", { name: /^Search/ })).toBeEnabled()
  await page.keyboard.press("ControlOrMeta+k")
  const input = page.getByRole("combobox", { name: "Search query" })
  await expect(input).toBeFocused()
  const unmatched = "qzvxjkp wxqjvtz"
  await input.fill(unmatched)
  await expect(page.getByText(`No sections match “${unmatched}”.`)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(input).toBeHidden()
  await expect(page.getByRole("button", { name: /^Search/ })).toBeFocused()
})

test("search on a French page speaks French and returns only French editions", async ({ page }) => {
  await openSite(page, "", "/components/version/v1/locale/fr/disclosure/")
  await expect(page.getByRole("link", { name: "Aller au contenu" })).toBeAttached()
  await expect(page.getByRole("navigation", { name: "Sur cette page" })).toBeVisible()
  await page.getByRole("button", { name: /^Rechercher/ }).click()
  await expect(page.getByRole("dialog", { name: "Recherche dans la documentation" })).toBeVisible()
  await expect(page.getByText("Saisissez une question ou un nom.")).toBeVisible()
  await page.getByRole("combobox", { name: "Requête de recherche" }).fill("propriétés divulgation")
  const options = page.getByRole("option")
  await expect(options.first()).toBeVisible()
  const titles = await options.allTextContents()
  expect(titles.some((title) => title.includes("Propriétés"))).toBeTruthy()
  expect(titles.every((title) => !title.startsWith("Disclosure ›"))).toBeTruthy()
})

test("search switches languages without clearing the query or loading inactive dictionaries", async ({
  page,
}) => {
  const requests: string[] = []
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (/\/search\/(all|en|fr)\//.test(path)) requests.push(path)
  })
  await openSite(page, "", "/components/version/v1/locale/en/disclosure/")
  await page.getByRole("button", { name: /^Search/ }).click()
  const input = page.getByRole("combobox", { name: "Search query" })
  const language = page.getByRole("combobox", { name: "Search language" })
  await expect(input).toBeFocused()
  expect(requests).toEqual([])
  await input.fill("disclosure")
  const results = page.locator('[data-slot="command-list"]').getByRole("option")
  await expect(results.first()).toContainText("Disclosure")
  expect(requests.some((path) => path.includes("/search/all/"))).toBe(true)
  expect(requests.some((path) => path.includes("/search/fr/"))).toBe(false)

  await language.focus()
  await language.press("Enter")
  await expect(page.getByRole("option", { name: "Français", exact: true })).toBeVisible()
  const french = page.getByRole("option", { name: "Français", exact: true })
  await expect(language).toBeFocused()
  await language.press("End")
  await expect(french).toHaveAttribute("data-highlighted", "")
  await language.press("Enter")
  await expect(input).toHaveValue("disclosure")
  await expect(results.first()).toContainText("Disclosure (français)")
  expect(requests.some((path) => path.includes("/search/fr/"))).toBe(true)
  await input.press("Enter")
  await expect(page).toHaveURL(/\/locale\/fr\/disclosure\//)
})

test("search marks matched words and narrows results by section and tag from the keyboard", async ({
  page,
}) => {
  const requests: string[] = []
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith("/search/")) requests.push(path)
  })
  await openSite(page, "", "/guide/getting-started/")
  await page.getByRole("button", { name: /^Search/ }).click()
  const input = page.getByRole("combobox", { name: "Search query" })
  await expect(input).toBeFocused()
  const section = page.getByRole("combobox", { name: "Section" })
  await expect(section, "filters appear with the first query's index, not before").toHaveCount(0)
  expect(requests).toEqual([])

  await input.fill("how do I filter components by framework")
  const results = page.locator('[data-slot="command-list"]').getByRole("option")
  const first = results.first()
  await expect(first).toContainText("List components › Parameters")
  // Ranking's words are marked; the question's function words are not.
  const marks = (await first.locator("mark").allTextContents()).map((text) => text.toLowerCase())
  expect(marks).toContain("components")
  expect(marks.some((text) => ["how", "do", "by"].includes(text))).toBe(false)
  await expect(first.locator("[data-search=title]")).toHaveText(
    "List components › Parameters › framework",
  )
  // Filters ride in the manifest the query read: no request of their own.
  expect(
    requests.filter(
      (path) => !/\/(manifest|dictionary)\.json$|\/(postings|fragments)\//.test(path),
    ),
  ).toEqual([])
  expect(requests.filter((path) => path.endsWith("/manifest.json"))).toHaveLength(1)

  await input.fill("search index")
  await expect(first).toBeVisible()
  expect(
    (await results.allTextContents()).some(
      (text) => !text.startsWith("Search") && !text.startsWith("Agents"),
    ),
  ).toBe(true)
  await section.focus()
  await section.press("Enter")
  const guide = page.getByRole("option", { name: "Guide", exact: true })
  await expect(guide).toBeVisible()
  await section.press("ArrowDown")
  await expect(guide).toHaveAttribute("data-highlighted", "")
  await section.press("Enter")
  await expect(section).toHaveText(/Guide/)
  await expect(input).toHaveValue("search index")

  const tags = page.getByRole("group", { name: "Tags" })
  const agents = tags.getByRole("button", { name: "agents" })
  await agents.focus()
  await agents.press("Space")
  await expect(agents).toHaveAttribute("aria-pressed", "true")
  await expect(first).toContainText("Agents")
  expect((await results.allTextContents()).every((text) => text.startsWith("Agents"))).toBe(true)
  await agents.press("ArrowRight")
  const searchTag = tags.getByRole("button", { name: "search" })
  await expect(searchTag).toBeFocused()
  await searchTag.press("Enter")
  await expect(searchTag).toHaveAttribute("aria-pressed", "true")
  await expect(results.filter({ hasText: /^Search/ }).first()).toBeVisible()
  expect((await results.allTextContents()).every((text) => /^(Agents|Search)/.test(text))).toBe(
    true,
  )
  await input.focus()
  await input.press("Enter")
  await expect(page).toHaveURL(/\/guide\/(agents|search)\//)
})

test("an agent can open search, query it and run a result through the Agent Bridge", async ({
  page,
}) => {
  await openSite(page, "?agent=1", "/guide/getting-started/")
  await page.waitForFunction(() => "docsAgent" in window)
  type Bridge = {
    snapshot(): { component: string; label?: string; value?: string | null }[]
    act(input: unknown): Promise<{ ok: boolean; error?: { message: string } }>
  }
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { docsAgent: { snapshot(): { component: string }[] } }).docsAgent
          .snapshot()
          .map((entry) => entry.component),
      ),
    )
    .toContain("dialog")
  const opened = await page.evaluate(() =>
    (window as unknown as { docsAgent: Bridge }).docsAgent.act({
      steps: [{ ref: "Search", action: "setOpen", args: [true] }],
    }),
  )
  expect(opened.ok, opened.error?.message).toBe(true)
  await expect(page.getByRole("combobox", { name: "Search query" })).toBeVisible()
  const labels = await page.evaluate(() =>
    (window as unknown as { docsAgent: Bridge }).docsAgent
      .snapshot()
      .map((entry) => [entry.component, entry.label]),
  )
  expect(labels).toEqual(
    expect.arrayContaining([
      ["dialog", "Documentation search"],
      ["command", "Search query"],
      ["select", "Search language"],
    ]),
  )
  const switched = await page.evaluate(() =>
    (window as unknown as { docsAgent: Bridge }).docsAgent.act({
      steps: [
        { ref: "Search language", action: "setValue", args: ["fr"] },
        { ref: "Search query", action: "setQuery", args: ["disclosure"] },
      ],
    }),
  )
  expect(switched.ok, switched.error?.message).toBe(true)
  await expect(
    page.locator('[data-slot="command-list"]').getByRole("option").first(),
  ).toContainText("Disclosure (français)")
  const queried = await page.evaluate(() =>
    (window as unknown as { docsAgent: Bridge }).docsAgent.act({
      steps: [
        { ref: "Search language", action: "setValue", args: ["en"] },
        { ref: "Search query", action: "setQuery", args: ["filter components by framework"] },
      ],
    }),
  )
  expect(queried.ok, queried.error?.message).toBe(true)
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { docsAgent: Bridge }).docsAgent
            .snapshot()
            .find((entry) => entry.component === "command")?.value,
      ),
    )
    .toBe("/reference/list-components/#parameter-query-framework")
  // Running the result navigates away at once, so the step's own result never returns to this page.
  await page.evaluate(() => {
    void (window as unknown as { docsAgent: Bridge }).docsAgent.act({
      steps: [{ ref: "Search query", action: "run" }],
    })
  })
  await expect(page).toHaveURL(/\/reference\/list-components\/#parameter-query-framework$/)
})

test("the 404 page offers navigation and search, and names no canonical URL", async ({ page }) => {
  await openSite(page, "", "/404.html")
  await expect(page.getByRole("heading", { name: "Page not found", exact: true })).toBeVisible()
  await expect(
    page.getByRole("navigation", { name: "Documentation" }).getByRole("link").first(),
  ).toBeVisible()
  await expect(page.getByRole("button", { name: /^Search/ })).toBeVisible()
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
  await expect(page.locator('meta[property="og:url"]'), "nor an Open Graph URL").toHaveCount(0)
  await expect(
    page.locator("main .scope"),
    "a page outside the navigation names no scope",
  ).toHaveCount(0)
})

test("a short page's footer starts below the sidebar on a desktop screen", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await openSite(page, "", "/404.html")
  const sidebar = await page.locator('[data-slot="docs-sidebar"]').boundingBox()
  const footer = await page.locator('[data-slot="docs-footer"]').boundingBox()
  expect(footer!.y).toBeGreaterThanOrEqual(sidebar!.y + sidebar!.height)
})

test("a section's own URL opens its first page", async ({ page }) => {
  await openSite(page, "", "/components/")
  await expect(page).toHaveURL(/\/components\/version\/v1\/locale\/en\/disclosure\/$/)
  await expect(page.getByRole("heading", { level: 1, name: "Disclosure" })).toBeVisible()
})

test("a code block's Copy button copies its code and says so", async ({ page, browserName }) => {
  const readClipboard = await clipboardReader(page, browserName)
  await openSite(page, "", "/guide/getting-started/")
  const block = page.locator(".prose pre").first()
  // The button's name changes from "Copy" to "Copied", so hold it by its place, not its name.
  const button = page.locator("[data-docs-code-frame]").first().locator("button.copy")
  await expect(button).toHaveAccessibleName("Copy")
  await button.click()
  await expect(button).toHaveAccessibleName("Copied")
  await expect(page.getByRole("status")).toHaveText("Copied")
  expect(await readClipboard()).toBe(await block.locator("code").textContent())
})

test("on a phone, a wide table scrolls in its own named, focusable box instead of widening the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openSite(page, "", "/reference/update-component/")
  const box = page.getByRole("region", { name: "Table" }).first()
  await expect(box.locator("table")).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    "the page itself never scrolls sideways",
  ).toBeLessThanOrEqual(375)
  expect(
    await box.evaluate((element) => element.scrollWidth > element.clientWidth),
    "the table is wider than its box",
  ).toBe(true)
  await box.scrollIntoViewIfNeeded()
  await box.press("ArrowRight", { delay: 100 })
  await expect.poll(() => box.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
})

test("on a phone, an untitled code frame scrolls independently of its floating Copy button", async ({
  page,
  browserName,
}) => {
  const readClipboard = await clipboardReader(page, browserName)
  await page.setViewportSize({ width: 375, height: 812 })
  await openSite(page, "", "/guide/getting-started/")
  const frames = page.locator(".prose [data-docs-code-frame]")
  const titled = frames.filter({ has: page.locator("figcaption") }).first()
  await expect(titled.locator("figcaption button.copy")).toBeVisible()
  const frame = frames
    .filter({ hasNot: page.locator("figcaption") })
    .filter({
      has: page.locator("code", { hasText: "bun run docs read" }),
    })
    .first()
  const block = frame.locator("pre")
  const code = block.locator("code")
  const button = frame.locator(".code-copy-float button.copy")
  await expect(button).toBeVisible()
  await expect(block).toHaveCSS("padding-top", "14px")
  await expect(block).toHaveCSS("font-size", "14px")
  await expect(block).toHaveAttribute("tabindex", "0")
  await expect(code.locator("[data-docs-line]")).toHaveCount(0)
  await block.scrollIntoViewIfNeeded()
  await block.focus()
  const before = await button.boundingBox()
  await block.press("ArrowRight", { delay: 100 })
  await expect.poll(() => block.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  expect(await button.boundingBox()).toEqual(before)
  await button.click()
  await expect(button).toHaveAccessibleName("Copied")
  expect(await readClipboard()).toBe(await code.textContent())
  const multiline = frames
    .filter({ has: page.locator("code", { hasText: "bun install --frozen-lockfile" }) })
    .first()
  const lineNumbers = multiline.locator("[data-docs-line]")
  await expect(lineNumbers).toHaveCount(2)
  expect(
    await lineNumbers.first().evaluate((line) => getComputedStyle(line, "::before").boxSizing),
  ).toBe("border-box")
})

test("the first search shortcut works while dimension resources are pending", async ({ page }) => {
  let markRequested!: () => void
  const requested = new Promise<void>((resolve) => {
    markRequested = resolve
  })
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  const query = "filter components by framework"
  try {
    await openSite(page, "", "/guide/getting-started/", async (url) => {
      if (url.pathname !== "/dimensions.json") return
      markRequested()
      await pending
    })
    await requested
    const trigger = page.getByRole("button", { name: "Search", exact: true })
    await expect(trigger).toBeEnabled()
    await page.keyboard.press("ControlOrMeta+k")
    await page.keyboard.type(query)
    const search = page.getByRole("dialog")
    await expect(search.getByRole("combobox", { name: "Search query" })).toHaveValue(query)
    await expect(search.getByRole("option").first()).toHaveText(/^List components › Parameters/)
  } finally {
    release()
  }
})

test("a phone can close search on a page with long inline commands", async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    await openSite(page, "", "/guide/authoring/")
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await page.getByRole("button", { name: "Search" }).tap()
    const search = page.getByRole("dialog")
    await search.getByRole("combobox", { name: "Search query" }).fill("getting started")
    await expect(search.getByRole("option").first()).toBeVisible()
    await search.getByRole("button", { name: "Close search" }).tap()
    await expect(search).toBeHidden()
  } finally {
    await page.close()
  }
})

test("on a phone the navigation starts collapsed behind Menu; wider screens always show it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openSite(page, "", "/reference/update-component/")
  const navigation = page.getByRole("navigation", { name: "Documentation" })
  const guide = navigation.getByRole("link", { name: "Guide", exact: true })
  const current = navigation.getByRole("link", { name: "Update a component", exact: true })
  const menu = navigation.getByRole("button", { name: "Menu", exact: true })
  await expect(menu).toBeVisible()
  await expect(guide).toBeHidden()
  await menu.click()
  await expect(guide).toBeVisible()
  await expect(current).toHaveAttribute("aria-current", "page")
  await page.setViewportSize({ width: 1024, height: 800 })
  await expect(menu).toBeHidden()
  await expect(current).toBeVisible()
})

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })
  test("on a phone the navigation is collapsed behind Menu and opens, with no script at all", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openSite(page, "", "/reference/update-component/")
    const navigation = page.getByRole("navigation", { name: "Documentation" })
    const link = navigation.getByRole("link", { name: "Guide", exact: true })
    await expect(link).toBeHidden()
    await navigation.locator(".nav-mobile > summary").click()
    await expect(link).toBeVisible()
    await page.setViewportSize({ width: 1024, height: 800 })
    await expect(navigation.getByText("Menu", { exact: true })).toBeHidden()
    await expect(
      navigation.getByRole("link", { name: "Update a component", exact: true }),
    ).toBeVisible()
  })
  test("the document, section anchors and Markdown link are available", async ({ page }) => {
    await openSite(page)
    await expect(page.getByRole("heading", { name: "Disclosure", exact: true })).toBeVisible()
    await expect(page.locator("main .scope")).toHaveCount(0)
    await expect(
      page.locator(".nav-desktop").getByText("Sample components", { exact: true }),
    ).toBeVisible()
    await expect(page.getByRole("heading", { name: "Props", exact: true })).toBeVisible()
    await expect(page.getByRole("link", { name: "Props", exact: true })).toHaveAttribute(
      "href",
      "#props",
    )
    await expect(page.getByRole("link", { name: "Open as Markdown" })).toHaveAttribute(
      "href",
      "/content" + route + "index.md",
    )
    await expect(page.getByRole("button", { name: /^Search/ })).toBeHidden()
    await expect(page.locator("[data-docs-appearance]")).toBeHidden()
    await openSite(page, "", "/guide/getting-started/")
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /^Build the sample site/,
    )
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://docs-sdk.dev/guide/getting-started/",
    )
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Getting started",
    )
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      "content",
      /^Build the sample site/,
    )
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      "https://docs-sdk.dev/guide/getting-started/",
    )
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
      "content",
      "Docs SDK",
    )
    await expect(page.getByRole("navigation", { name: "Pages" }).getByRole("link")).toHaveText([
      "PreviousOverview",
      "NextAuthoring",
    ])
    await expect(page.getByRole("link", { name: "Edit this page ↗" })).toHaveAttribute(
      "href",
      "https://github.com/LioRael/docs-sdk/edit/main/content/pages/guide/getting-started.md",
    )
    await expect(
      page.locator('link[rel="alternate"][hreflang]'),
      "a page with one locale has no alternates",
    ).toHaveCount(0)
    await expect(
      page.locator("h2#start-locally"),
      "headings inside a section have linkable anchors",
    ).toHaveText("Start locally")
    await expect(
      page.getByRole("navigation", { name: "On this page" }).getByRole("link"),
      "a guide outlines its headings",
    ).toHaveText([
      "Set up with an agent",
      "Preview an existing Markdown folder",
      "Start locally",
      "Read without a browser",
      "Maintain a shared template",
    ])
  })
  test("an old URL redirects to the page that replaced it", async ({ page }) => {
    await openSite(page, "", "/guide/start/")
    await expect(page).toHaveURL(/\/guide\/getting-started\/$/)
    await expect(page.getByRole("heading", { name: "Getting started", exact: true })).toBeVisible()
  })
})

test("authored accordions use the SDK keyboard navigation and single selection", async ({
  page,
  browserName,
}) => {
  await openSite(page, "", "/guide/authoring/")
  const first = page.getByRole("button", { name: "How do I keep only one answer open?" })
  const second = page.getByRole("button", { name: "What will a Markdown reader see?" })
  await first.press("Enter")
  await expect(first).toHaveAttribute("aria-expanded", "true")
  // macOS Safari uses Option-Tab to include buttons in sequential focus navigation.
  const allControls = browserName === "webkit" && process.platform === "darwin"
  await first.press(allControls ? "Alt+Tab" : "Tab")
  await expect(second).toBeFocused()
  await second.press("Space")
  await expect(second).toHaveAttribute("aria-expanded", "true")
  await expect(first).toHaveAttribute("aria-expanded", "false")
})

test("accordion fragments open the linked answer on arrival and same-page navigation", async ({
  page,
}) => {
  await openSite(page, "#single-answer", "/guide/authoring/")
  const first = page.getByRole("button", { name: "How do I keep only one answer open?" })
  await expect(first).toHaveAttribute("aria-expanded", "true")
  await page.getByRole("link", { name: "the Markdown answer" }).click()
  await expect(
    page.getByRole("button", { name: "What will a Markdown reader see?" }),
  ).toHaveAttribute("aria-expanded", "true")
  await expect(first).toHaveAttribute("aria-expanded", "false")
  await page.goBack()
  await expect(first).toHaveAttribute("aria-expanded", "true")
})

test("authored single accordions support keyboard disclosure without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await openSite(page, "#markdown-answer", "/guide/authoring/")
    await expect(
      page.getByText("The Markdown edition contains every question and answer in reading order."),
    ).toBeVisible()
    const first = page.locator("summary", { hasText: "How do I keep only one answer open?" })
    const second = page.locator("summary", { hasText: "What will a Markdown reader see?" })
    await first.focus()
    await first.press("Enter")
    await expect(
      page.getByText("Opening a second answer closes the first.", { exact: false }),
    ).toBeVisible()
    await second.focus()
    await second.press("Space")
    await expect(
      page.getByText("The Markdown edition contains every question and answer in reading order."),
    ).toBeVisible()
    await expect(first.locator("..")).not.toHaveAttribute("open", "")
  } finally {
    await context.close()
  }
})

test("authored tabs switch with the keyboard and keep both panels in the static site", async ({
  page,
  browser,
}) => {
  await openSite(page, "", "/guide/authoring/")
  const list = page.getByRole("tablist", { name: "Markdown / HTML" })
  const markdown = list.getByRole("tab", { name: "Markdown" })
  await expect(markdown).toHaveAttribute("aria-selected", "true")
  await markdown.focus()
  await markdown.press("ArrowRight")
  await expect(list.getByRole("tab", { name: "HTML" })).toBeFocused()
  await expect(page.getByRole("tabpanel", { name: "HTML" })).toContainText(
    "Open the published route",
  )
  await expect(markdown).toHaveAttribute("aria-selected", "false")

  await markdown.click()
  await page.evaluate(() => {
    location.hash = "browser-preview"
  })
  await expect(page.getByRole("heading", { name: "Browser preview" })).toBeVisible()
  await page.reload()
  await expect(list.getByRole("tab", { name: "HTML" })).toHaveAttribute("aria-selected", "true")

  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const reader = await context.newPage()
    await openSite(reader, "", "/guide/authoring/")
    await expect(
      reader.getByText("Open the generated Markdown file in a text editor."),
    ).toBeVisible()
    await expect(reader.getByText("Open the published route in a browser.")).toBeVisible()
  } finally {
    await context.close()
  }
})

test("the default header keeps the site name readable at 320 CSS pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await openSite(page, "", "/guide/getting-started/")
  const brand = page.getByRole("banner").getByRole("link", { name: "Docs SDK", exact: true })
  expect(await brand.evaluate((link) => link.scrollWidth <= link.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test("a phone reader can open a heading link and immediately type into a cold search", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    const page = await context.newPage()
    await openSite(page, "#start-locally", "/guide/getting-started/")
    await expect(page.getByRole("button", { name: "On this page", exact: true })).toHaveCount(0)
    await expect(page.getByRole("navigation", { name: "On this page" })).toBeHidden()
    await expect(page.locator("h2:target")).toHaveText("Start locally")
    await page.reload()
    await expect(page.locator("h2:target")).toHaveText("Start locally")
    let release!: () => void
    const downloading = new Promise<void>((done) => {
      release = done
    })
    await page.route(/\/search-command-[^/]*\.js$/, async (request) => {
      await downloading
      await request.fallback()
    })
    const query = page.getByRole("combobox", { name: "Search query" })
    try {
      await page.getByRole("button", { name: /^Search/ }).tap()
      await query.fill("filter components by framework")
    } finally {
      release()
    }
    await expect(page.getByRole("option").first()).toContainText("List components")
    await expect(query).toHaveValue("filter components by framework")
  } finally {
    await context.close()
  }
})

test("a neutral guide keeps scoped requests dormant and exposes only project preferences", async ({
  page,
}) => {
  await openSite(page, "?agent=1&pm=pnpm")
  await page.waitForFunction(() => "docsAgent" in window)
  await page.getByRole("link", { name: "Quickstart", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Getting started", exact: true })).toBeVisible()
  const shared = new URL(page.url())
  expect(shared.searchParams.get("want.scope:components:locale")).toBe("en")
  expect(shared.searchParams.get("pm")).toBe("pnpm")
  type Bridge = { context(): { dimensions: Record<string, string> } }
  const evidence = await page.evaluate(() =>
    (window as unknown as { docsAgent: Bridge }).docsAgent.context(),
  )
  expect(evidence.dimensions).toEqual({ packageManager: "pnpm", runtime: "node" })
})

test("scoped preferences synchronize bound tabs with a named picker and survive fallback and history", async ({
  page,
}) => {
  await openSite(page, "", "/components/locale/fr/accessibility/")
  await expect(page.locator('[data-docs-switcher="locale"] [role="status"]')).toBeAttached()
  await page.getByRole("link", { name: "composant Disclosure", exact: true }).click()
  await expect(page).toHaveURL(/locale\/fr\/disclosure\//)
  await page.goBack()
  const tab = page.getByRole("tab", { name: "pointer", exact: true })
  await tab.click()
  const picker = page.getByRole("combobox", { name: "Input method" })
  await expect(picker).toContainText("pointer")
  await picker.focus()
  await picker.press("ArrowDown")
  await page.getByRole("option", { name: "keyboard" }).click()
  await expect(page.getByRole("tab", { name: "keyboard", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await page.getByRole("link", { name: "Examiner un encadré" }).click()
  await expect(page).toHaveURL(/locale\/en\/callout-check\//)
  await expect(page.locator('[data-docs-switcher="locale"] [role="status"]')).toContainText(
    "fr → en",
  )
  await page.getByRole("link", { name: "testing a disclosure" }).click()
  await expect(page).toHaveURL(/locale\/fr\/accessibility\//)
  await expect(picker).toContainText("keyboard")
  await page.goBack()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inspect a sample callout")
})

test("scoped edition links are accessible without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  try {
    await openSite(page, "", "/components/locale/en/accessibility/")
    await page
      .getByRole("navigation", { name: "Language" })
      .getByRole("link", { name: "Français" })
      .click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tester le panneau dépliable")
  } finally {
    await page.close()
  }
})

test("a shared package-manager selection applies to install commands, clipboard and navigation", async ({
  page,
  browserName,
}) => {
  const readClipboard = await clipboardReader(page, browserName)
  await openSite(page, "?pm=pnpm&agent=1", "/guide/authoring/")
  const install = page.getByRole("tablist", { name: "npm / pnpm / Yarn / Bun" })
  await expect(install.getByRole("tab", { name: "pnpm" })).toHaveAttribute("aria-selected", "true")
  await page.getByRole("tabpanel", { name: "pnpm" }).getByRole("button").click()
  expect(await readClipboard()).toContain("pnpm add @docs-sdk-dev/core")
  type Bridge = {
    snapshot(): { component: string; label: string; ref: string; value?: unknown }[]
    act(input: unknown): Promise<{ ok: boolean; error?: { message: string } }>
  }
  const action = await page.evaluate(async () => {
    const bridge = (window as unknown as { docsAgent: Bridge }).docsAgent
    const tab = bridge
      .snapshot()
      .find((entry) => entry.component === "tabs" && entry.value === "pnpm")
    if (!tab) throw new Error("The agent cannot find the selected package-manager tabs.")
    return bridge.act({ steps: [{ ref: tab.ref, action: "setValue", args: ["bun"] }] })
  })
  expect(action.ok, action.error?.message).toBe(true)
  await expect(install.getByRole("tab", { name: "Bun" })).toHaveAttribute("aria-selected", "true")
  expect(new URL(page.url()).searchParams.get("pm")).toBe("bun")
  await page.getByRole("link").filter({ hasText: "Getting started" }).first().click()
  await expect(page).toHaveURL(/getting-started\/\?pm=bun/)
  await page.goBack()
  await expect(install.getByRole("tab", { name: "Bun" })).toHaveAttribute("aria-selected", "true")
})

test("package manager code groups retain both commands and support keyboard selection", async ({
  page,
  browser,
}) => {
  await openSite(page, "", "/guide/authoring/")
  const install = page.getByRole("tablist", { name: "npm / pnpm / Yarn / Bun" })
  await install.getByRole("tab", { name: "pnpm", exact: true }).click()
  await expect(page.getByRole("tabpanel", { name: "pnpm", exact: true })).toContainText(
    "pnpm add @docs-sdk-dev/core",
  )
  const tabs = page.getByRole("tablist", { name: "npm / Bun" })
  await tabs.getByRole("tab", { name: "npm" }).focus()
  await page.keyboard.press("ArrowRight")
  await expect(tabs.getByRole("tab", { name: "Bun" })).toHaveAttribute("aria-selected", "true")
  await expect(
    page.getByRole("tabpanel", { name: "Bun", exact: true }).getByText(/bunx create-docs-sdk/),
  ).toBeVisible()
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const staticPage = await context.newPage()
    await openSite(staticPage, "", "/guide/authoring/")
    await expect(
      staticPage.locator("pre code").filter({ hasText: "yarn add @docs-sdk-dev/core" }),
    ).toBeVisible()
    await expect(
      staticPage.locator("pre code").filter({ hasText: "npm create docs-sdk@" }),
    ).toBeVisible()
    await expect(
      staticPage.locator("pre code").filter({ hasText: "bunx create-docs-sdk@" }),
    ).toBeVisible()
  } finally {
    await context.close()
  }
})

test("reader appearance follows the OS, persists overrides and returns to system colors", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await openSite(page, "", "/guide/overview/")
  const appearance = page.getByRole("group", { name: "Appearance" })
  const system = appearance.getByRole("button", { name: "System" })
  const light = appearance.getByRole("button", { name: "Light" })
  await expect(system).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(17, 17, 17)")
  await system.press("ArrowRight")
  await expect(light).toBeFocused()
  await light.press("Space")
  await expect(light).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(246, 246, 246)")
  await page.goto("http://localhost/guide/deploy/")
  await expect(light).toHaveAttribute("aria-pressed", "true")
  await system.click()
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(17, 17, 17)")
  await page.emulateMedia({ colorScheme: "light" })
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(246, 246, 246)")
})

test("the default theme keeps the outline in its desktop column and the narrow footer compact", async ({
  page,
}) => {
  await page.setViewportSize({ width: 569, height: 790 })
  await openSite(page, "", "/guide/editions/")
  const outline = page.getByRole("navigation", { name: "On this page" })
  await expect(outline).toBeHidden()
  const footer = page.locator("footer.site-footer")
  await expect(footer).toHaveCSS("height", "97px")
  await footer.locator("summary").click()
  await expect(footer.getByRole("link", { name: "This page in Markdown" })).toBeVisible()
  await expect(footer.getByRole("link", { name: "Edit this page ↗" })).toBeVisible()
  await page.setViewportSize({ width: 834, height: 1112 })
  const article = await page.locator("main").boundingBox()
  expect([article?.x, article?.width]).toEqual([32, 770])
  await expect(page.locator(".search-label")).toBeVisible()
  await page.setViewportSize({ width: 1279, height: 900 })
  await expect(outline).toBeHidden()
  const sidebar = page.locator(".nav-desktop")
  await expect(sidebar.locator(".sidebar-contents")).toBeVisible()
  await expect(sidebar.getByRole("link", { name: "Commands", exact: true })).toHaveCount(0)
  await expect(footer.getByRole("link", { name: "Edit this page ↗" })).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(outline).toBeVisible()
  await expect(sidebar.locator(".sidebar-contents")).toBeHidden()
  await expect(page.getByRole("link", { name: "Scroll to top" })).toBeVisible()
})

test("display formulas publish a static fraction and preserve TeX for Markdown readers", async ({
  browser,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  try {
    await openSite(page, "", "/guide/authoring/")
    const formula = page.locator("math").filter({ has: page.locator("mfrac") })
    await expect(formula).toHaveCount(1)
    await expect(formula.locator("annotation")).toContainText("\\frac{a}{b}")
    const markdown = await readFile(
      resolve(".docs-sdk/playground-tests/dist/site/content/guide/authoring/index.md"),
      "utf8",
    )
    expect(markdown).toContain("```math\n\\frac{a}{b}")
  } finally {
    await page.close()
  }
})

test("Mermaid diagrams load on their own page and preserve readable source", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1024, height: 420 })
  const runtime = /\/assets\/mermaid-[^/]+\.js$/
  const requested: string[] = []
  page.on("request", (request) => {
    if (runtime.test(request.url())) requested.push(request.url())
  })
  await openSite(page, "", "/guide/authoring/")
  const source = page.locator("code.language-mermaid")
  await expect(source).toBeAttached()
  expect(requested).toHaveLength(0)
  const request = page.waitForRequest(runtime)
  await source.scrollIntoViewIfNeeded()
  await request
  const diagram = page.getByRole("img", { name: "From source to publication" })
  await expect(diagram).toBeVisible()
  await page.getByText("Diagram source", { exact: true }).click()
  await expect(page.locator("code.language-mermaid")).toContainText(
    "Source --> Draft --> Publication",
  )
  await page.goto("http://localhost/guide/deploy/")
  await expect(
    page.locator("meta[data-docs-mermaid],script[data-docs-mermaid-runtime]"),
  ).toHaveCount(0)
  const plain = await browser.newPage({ javaScriptEnabled: false })
  try {
    await openSite(plain, "", "/guide/authoring/")
    await expect(plain.locator("code.language-mermaid")).toBeVisible()
  } finally {
    await plain.close()
  }
})

test.describe("long documentation navigation", () => {
  test.use({ javaScriptEnabled: false })
  for (const width of [390, 800, 1280]) {
    test(`keyboard navigation keeps the article in place at ${width}px`, async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize({ width, height: 480 })
      await openSite(page, "", "/guide/getting-started/")
      const sidebar = page.getByRole("navigation", { name: "Documentation" })
      if (width <= 1023) await sidebar.locator(".nav-mobile > summary").click()
      const list = width <= 1023 ? sidebar.locator(".nav-mobile .nav-groups") : sidebar
      expect(await list.evaluate((el) => el.scrollHeight)).toBeGreaterThan(
        await list.evaluate((el) => el.clientHeight),
      )
      const links = sidebar.getByRole("link")
      const before = await page.locator("main").boundingBox()
      await links.first().focus()
      const linkCount = await links.count()
      // macOS Safari uses Option+Tab to include links with its default keyboard settings.
      const nextLink = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab"
      for (let i = 1; i < linkCount; i++) await page.keyboard.press(nextLink)
      await expect(links.last()).toBeFocused()
      await expect(links.last()).toBeInViewport()
      expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      expect((await page.locator("main").boundingBox())?.y).toEqual(before?.y)
      await page.keyboard.press("Enter")
      await expect(page).not.toHaveURL(/\/guide\/getting-started\/$/)
    })
  }
})

test("declared reading preferences share a URL choice across a real tab group and navigation", async ({
  page,
}) => {
  await openSite(page, "?ctx.runtime=browser", "/guide/reading-preferences/")
  const browser = page.getByRole("tab", { name: "browser", exact: true })
  const node = page.getByRole("tab", { name: "node", exact: true })
  await expect(browser).toHaveAttribute("aria-selected", "true")
  await node.click()
  await expect(page).toHaveURL(/ctx\.runtime=node/)
  await expect(page.getByRole("tabpanel", { name: "node" })).toContainText("openPackageDocs")
  await page.reload()
  await expect(node).toHaveAttribute("aria-selected", "true")
  await page.locator('a[href="/guide/getting-started/"]').filter({ visible: true }).first().click()
  await expect(page).toHaveURL(/getting-started\/\?ctx\.runtime=node/)
})

test("the local Agent edits only declared controls in the active inline playground", async ({
  page,
}) => {
  type Actions = ReturnType<
    typeof import("@docs-sdk-dev/web/agent").createPlaygroundActions
  >["actions"]
  await openSite(page, "?agent=1")
  const actions = () =>
    page.evaluate(() =>
      (window as unknown as { docsAgent: { playgrounds: Actions } }).docsAgent.playgrounds.list(),
    )
  await page.waitForFunction(() => "docsAgent" in window)
  await expect.poll(actions).toHaveLength(1)
  const [{ ref, controls }] = (await actions()) as [ReturnType<Actions["list"]>[number]]
  expect(controls.map((control) => control.name)).toContain("title")
  const applied = await page.evaluate((ref) => {
    const methods = (window as unknown as { docsAgent: { playgrounds: Actions } }).docsAgent
      .playgrounds
    return [
      methods.set(ref, "title", "Agent preview"),
      methods.set(ref, "unknown", "No"),
      methods.set(ref, "defaultOpen", "No"),
    ]
  }, ref)
  expect(applied).toEqual([{ ok: true }, { ok: false }, { ok: false }])
  await expect(page.locator(".example-body button")).toHaveText("Agent preview")
  await page.evaluate(
    (ref) =>
      (window as unknown as { docsAgent: { playgrounds: Actions } }).docsAgent.playgrounds.reset(
        ref,
      ),
    ref,
  )
  await expect(page.locator(".example-body button")).toHaveText("Advanced options")
  await page
    .getByRole("navigation", { name: "Documentation" })
    .getByRole("link", { name: "Callout", exact: true })
    .click()
  await expect(page).toHaveTitle("Callout · Docs SDK")
  await expect.poll(async () => (await actions()).map((item) => item.name)).toEqual(["Callout"])
  expect(
    await page.evaluate(
      (ref) =>
        (window as unknown as { docsAgent: { playgrounds: Actions } }).docsAgent.playgrounds.set(
          ref,
          "title",
          "No",
        ),
      ref,
    ),
  ).toEqual({ ok: false })
})

test("a discovered extension restores a shared preference from real IndexedDB", async ({
  page,
}) => {
  const path = "/guide/reading-persistence/"
  await openSite(page, "", path)
  const detailed = page.getByRole("tab", { name: "Detailed" })
  await expect(detailed).toHaveCount(2)
  await detailed.first().click()
  await expect(detailed.last()).toHaveAttribute("aria-selected", "true")
  await expect(page).toHaveURL(/\/guide\/reading-persistence\/$/)

  async function records() {
    return page.evaluate(async () => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("docs-sdk-playground-preferences", 1)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      try {
        return await new Promise<string[]>((resolve, reject) => {
          const request = database.transaction("preferences").objectStore("preferences").getAll()
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
      } finally {
        database.close()
      }
    })
  }
  await expect.poll(records).toEqual([expect.stringContaining('"value":"detailed"')])
  await page.reload()
  await expect(detailed.first()).toHaveAttribute("aria-selected", "true")
  await expect(detailed.last()).toHaveAttribute("aria-selected", "true")

  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("docs-sdk-playground-preferences", 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction("preferences", "readwrite")
        const store = transaction.objectStore("preferences")
        const keys = store.getAllKeys()
        keys.onsuccess = () => {
          store.put(JSON.stringify({ version: 1, value: "expanded" }), keys.result[0]!)
        }
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      })
    } finally {
      database.close()
    }
  })
  await page.reload()
  await expect(detailed.first()).toHaveAttribute("aria-selected", "true")
  await expect.poll(records).toEqual([expect.stringContaining('"version":2,"value":"detailed"')])
})

test("section-scoped controls with the same key restore independently", async ({ page }) => {
  await openSite(page, "", "/guide/scoped-reading-persistence/")
  const full = page.getByRole("tab", { name: "Full", exact: true })
  await expect(full).toHaveCount(2)
  await full.first().click()
  await expect(full.first()).toHaveAttribute("aria-selected", "true")
  await expect(full.last()).toHaveAttribute("aria-selected", "false")
  await page.reload()
  await expect(full.first()).toHaveAttribute("aria-selected", "true")
  await expect(full.last()).toHaveAttribute("aria-selected", "false")
})

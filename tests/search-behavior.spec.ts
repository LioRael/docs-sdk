import { expect, test } from "@playwright/test"
import { createServer } from "vite"
import solid from "@solidjs/vite-plugin"
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises"
import { resolve } from "node:path"

// These fixtures write index.html after creating Vite. Watching it queues a reload on first connect.
const fixtureServer = { host: "127.0.0.1", port: 0, watch: null } as const

test("React composes search filters, result actions, errors and history with the shared store", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/search-react-composed-"))
  const server = await createServer({
    root,
    configFile: false,
    server: fixtureServer,
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      '<!doctype html><title>Find pages</title><main></main><script type="module" src="/app.ts"></script>',
    )
    await writeFile(
      resolve(root, "app.ts"),
      `
      import { createElement as h, StrictMode } from "react"
      import { createRoot } from "react-dom/client"
      import { createAgent } from "@ui-sdk/react/agent"
      import { Button } from "@ui-sdk/react/button"
      import { Search, useSearchBehavior } from "@docs-sdk-dev/react/search"
      window.testAgent = createAgent()
      function App() {
        const behavior = useSearchBehavior({
          filters: "en", historyLimit: 2, initialHistory: ["previous"], initialQuery: "initial",
          async search(text, { signal, filters }) {
            if (text === "slow") await new Promise(resolve => {
              signal.addEventListener("abort", () => { document.body.dataset.aborted = "true"; resolve() }, { once: true })
            })
            if (text === "error") throw Error("unavailable")
            return text === "empty" ? [] : [filters + "/" + text]
          },
          select(hit) { document.body.dataset.selected = hit },
        })
        return h(Search.Root, { behavior, "aria-label": "Find documentation" },
          h(Search.Input, { "aria-label": "Find pages" }),
          h(Search.Filters, null, h("legend", null, "Language"),
            h(Button, { onClick: () => behavior.setFilters("fr") }, "French results")),
          h(Search.Loading, null, "Searching sections"),
          h(Search.Error, null, "Search temporarily unavailable"),
          h(Search.Empty, null, "Nothing matches"),
          h(Search.Results, null, behavior.results.map(hit =>
            h(Search.Item, { key: hit, value: hit, onSelect: () => behavior.select(hit) }, hit))),
          h(Search.History, { children: ({ history, query, clearHistory }) =>
            h("nav", { "aria-label": "Recent searches" },
              history.map(text => h(Button, { key: text, onClick: () => query(text) }, text)),
              h(Button, { onClick: clearHistory }, "Clear searches")) }))
      }
      createRoot(document.querySelector("main")).render(h(StrictMode, null, h(App)));
    `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const input = page.getByRole("combobox", { name: "Find pages" })
    await expect(input).toHaveValue("initial")
    await expect(page.getByRole("option", { name: "en/initial" })).toBeVisible()
    await expect(page.getByRole("button", { name: "previous" })).toBeVisible()
    await input.fill("slow")
    await expect(page.getByText("Searching sections")).toBeVisible()
    await expect(page.locator("body")).not.toHaveAttribute("data-aborted", "true")
    await expect(page.getByText("Nothing matches")).toHaveCount(0)
    await input.fill("empty")
    await expect(page.locator("body")).toHaveAttribute("data-aborted", "true")
    await expect(page.getByText("Nothing matches")).toBeVisible()
    await input.fill("error")
    await expect(page.getByRole("status")).toHaveText("Search temporarily unavailable")
    await expect(page.getByText("Nothing matches")).toHaveCount(0)
    expect(
      await page.evaluate(async () => {
        const agent = (
          window as unknown as {
            testAgent: ReturnType<typeof import("@ui-sdk/react/agent").createAgent>
          }
        ).testAgent
        return (await agent.act({ steps: [{ ref: "French results", action: "press" }] })).ok
      }),
    ).toBe(true)
    await input.fill("guide")
    await expect(page.getByRole("option", { name: "fr/guide" })).toBeVisible()
    await input.press("ArrowDown")
    await input.press("Enter")
    await expect(page.locator("body")).toHaveAttribute("data-selected", "fr/guide")
    const history = page.getByRole("navigation", { name: "Recent searches" })
    await history.getByRole("button", { name: "previous" }).click()
    await expect(input).toHaveValue("previous")
    await history.getByRole("button", { name: "Clear searches" }).click()
    await expect(history).toHaveCount(0)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

for (const framework of ["Solid", "React"] as const) {
  test(`${framework} search exposes the same slots and result actions`, async ({ page }) => {
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/section-search-host-"))
    const server = await createServer({
      root,
      configFile: false,
      server: fixtureServer,
      logLevel: "error",
    })
    try {
      await writeFile(
        resolve(root, "index.html"),
        '<!doctype html><title>Custom section search</title><main></main><script type="module" src="/app.ts"></script>',
      )
      await writeFile(
        resolve(root, "app.ts"),
        `
        ${
          framework === "Solid"
            ? `
        import { render } from "@solidjs/web"
        import { createComponent } from "solid-js"
        import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
        const inputSlot = input => [input, "Custom input"]
        const resultSlot = hit => hit.title + " " + hit.snippet
        const footerSlot = (query, refresh) => {
          const button = document.createElement("button")
          button.textContent = "Refresh"
          button.onclick = refresh
          return button
        }
        function mount(props) { render(() => createComponent(SectionSearch, props), document.querySelector("main")) }
        `
            : `
        import { createElement } from "react"
        import { createRoot } from "react-dom/client"
        import { SectionSearch } from "@docs-sdk-dev/react/client"
        const inputSlot = input => createElement("div", null, input, "Custom input")
        const resultSlot = hit => hit.title + " " + hit.snippet
        const footerSlot = (query, refresh) => createElement("button", { onClick: refresh }, "Refresh")
        function mount(props) { createRoot(document.querySelector("main")).render(createElement(SectionSearch, props)) }
        `
        }
        let searches = 0
        mount({
          label: "Find sections",
          placeholder: "Enter a topic",
          inputRef(input) { input.dataset.searchRef = "true" },
          loading: "Retrieving sections",
          empty: query => query ? "Nothing matches " + query : "Find a section",
          failure: "Documentation search unavailable",
          groupLabel(hit) { return hit.title },
          renderInput: inputSlot,
          renderResult: resultSlot,
          renderFooter: footerSlot,
          async search(text, signal) {
            ++searches
            document.body.dataset.searches = String(searches)
            if (text === "slow") await new Promise(resolve => {
              signal.addEventListener("abort", () => { document.body.dataset.aborted = "true"; resolve() }, { once:true })
            })
            if (text === "error") throw Error("unavailable")
            if (text === "empty") return []
            return [
              { route: "/guide/shared/#install", title: "Guide", heading: "Install", snippet: "First result" },
              { route: "/guide/shared/#install", title: "Guide", heading: "Install", subheading: "Linux", snippet: "Second result" },
            ]
          },
          navigate(route) { document.body.dataset.route = route },
        })
      `,
      )
      await server.listen()
      await page.goto(server.resolvedUrls!.local[0]!)
      await expect(page.getByText("Custom input")).toBeVisible()
      const input = page.getByRole("combobox", { name: "Find sections" })
      await expect(input).toHaveAttribute("data-search-ref", "true")
      await expect(input).toHaveAttribute("placeholder", "Enter a topic")
      await input.fill("slow")
      await expect(page.getByText("Retrieving sections")).toBeVisible()
      await expect(page.locator("body")).toHaveAttribute("data-searches", "1")
      await input.fill("install")
      const options = page.getByRole("option")
      await expect(options).toHaveCount(2)
      await expect(options.nth(1)).toHaveText("Guide Second result")
      await expect(page.getByRole("group", { name: "Guide" })).toBeVisible()
      await expect(page.locator("body")).toHaveAttribute("data-aborted", "true")
      await page.getByRole("button", { name: "Refresh" }).click()
      await expect(page.locator("body")).toHaveAttribute("data-searches", "3")
      // An IME can commit the same value in compositionend and the final input event.
      await input.evaluate((field: HTMLInputElement) => {
        field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }))
        field.value = "anzhuang"
        field.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            data: field.value,
            inputType: "insertCompositionText",
            isComposing: true,
          }),
        )
      })
      await expect(page.locator("body")).toHaveAttribute("data-searches", "3")
      await input.evaluate((field: HTMLInputElement) => {
        const commit = { bubbles: true, data: "安装" }
        field.value = commit.data
        field.dispatchEvent(new CompositionEvent("compositionend", commit))
        field.dispatchEvent(
          new InputEvent("input", { ...commit, inputType: "insertCompositionText" }),
        )
      })
      await expect(input).toHaveValue("安装")
      await expect(page.locator("body")).toHaveAttribute("data-searches", "4")
      await page.getByRole("button", { name: "Refresh" }).click()
      await expect(page.locator("body")).toHaveAttribute("data-searches", "5")
      await input.fill("empty")
      await expect(page.getByText("Nothing matches empty")).toBeVisible()
      await input.fill("error")
      await expect(page.getByText("Documentation search unavailable")).toBeVisible()
      await input.fill("install")
      await expect(options.nth(1)).toBeVisible()
      await input.press("ArrowDown")
      await input.press("Enter")
      await expect(page.locator("body")).toHaveAttribute("data-route", "/guide/shared/#install")
    } finally {
      await server.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}

test("Solid connects the same headless search parts to a host backend", async ({ page }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/search-solid-composed-"))
  const server = await createServer({
    root,
    configFile: false,
    server: fixtureServer,
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      '<!doctype html><title>Find pages</title><main></main><script type="module" src="/app.ts"></script>',
    )
    await writeFile(
      resolve(root, "app.ts"),
      `
      import { createComponent as h, For } from "solid-js"
      import { dynamic, render } from "@solidjs/web"
      import { Search, createSearchBehavior } from "@docs-sdk-dev/solid/search"
      const HistoryOutput = dynamic(() => "output")
      function App() {
        let requests = 0
        const behavior = createSearchBehavior({
          historyLimit: 1,
          async search(text) {
            document.body.dataset.requests = String(++requests)
            if (text === "error") throw Error("Unavailable")
            return text === "empty" ? [] : [text]
          },
          select(hit) { document.body.dataset.selected = hit },
        })
        return h(Search.Root, { behavior, get children() { return [
          h(Search.Input, { "aria-label": "Find guides" }),
          h(Search.Empty, { children: "No guide found" }),
          h(Search.Error, { children: "Guide search unavailable" }),
          h(Search.Results, { get children() {
            return For({ get each() { return behavior.results() }, children(hit) {
              return h(Search.Item, { value: hit, onSelect: () => behavior.select(hit), children: hit })
            } })
          } }),
          h(Search.History, { children: state => HistoryOutput({ "aria-label": "Recent searches",
            get children() { return state.history().join(", ") },
          }) }),
        ] } })
      }
      render(App, document.querySelector("main"))
    `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const input = page.getByRole("combobox", { name: "Find guides" })
    await input.fill("empty")
    await expect(page.getByText("No guide found")).toBeVisible()
    await input.fill("error")
    await expect(page.getByRole("status")).toHaveText("Guide search unavailable")
    await expect(page.getByText("No guide found")).toHaveCount(0)
    await input.fill("Components")
    await expect(page.getByRole("option", { name: "Components" })).toBeVisible()
    await expect(page.locator("body")).toHaveAttribute("data-requests", "3")
    await input.press("Enter")
    await expect(page.locator("body")).toHaveAttribute("data-selected", "Components")
    await expect(page.getByRole("status", { name: "Recent searches" })).toHaveText("Components")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("Solid search hydrates its initial query and leaves the backend idle during SSR", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/search-ssr-"))
  const server = await createServer({
    root,
    configFile: false,
    plugins: [solid()],
    logLevel: "error",
    ssr: { noExternal: ["@docs-sdk-dev/solid", "@ui-sdk/solid"] },
    server: fixtureServer,
  })
  try {
    await writeFile(
      resolve(root, "surface.ts"),
      `
      import { createComponent } from "solid-js"
      import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
      let count = 0
      export const searches = () => count
      export function searchSurface() {
        return createComponent(SectionSearch, {
          label: "Search sections", initialQuery: "install",
          async search(text) {
            ++count
            document.body.dataset.searches = String(count)
            return [{ title: "Guide", heading: text, route: "/guide/#install", snippet: "Install the SDK" }]
          },
          navigate(route) { document.body.dataset.route = route },
        })
      }
    `,
    )
    await writeFile(
      resolve(root, "ssr.ts"),
      `
      import { generateHydrationScript, renderToString } from "@solidjs/web"
      import { searches, searchSurface } from "./surface"
      export { searches }
      export const html = '<!doctype html><title>SSR search</title>' + generateHydrationScript() +
        '<main>' + renderToString(searchSurface) + '</main><script type="module" src="/client.ts"></script>'
    `,
    )
    await writeFile(
      resolve(root, "client.ts"),
      `
      import { hydrate } from "@solidjs/web"
      import { searchSurface } from "./surface"
      const original = document.querySelector("input")
      hydrate(searchSurface, document.querySelector("main"))
      document.body.dataset.preservedInput = String(original === document.querySelector("input"))
    `,
    )
    const { html, searches } = await server.ssrLoadModule("/ssr.ts")
    expect(searches()).toBe(0)
    expect(html).toMatch(/<input[^>]*value="install"/)
    await writeFile(resolve(root, "index.html"), html)
    await server.listen()

    const errors: unknown[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.goto(server.resolvedUrls!.local[0]!)
    const input = page.getByRole("combobox", { name: "Search sections" })
    await expect(input).toHaveValue("install")
    await expect(page.getByRole("option", { name: "Guide › install" })).toBeVisible()
    await expect(page.locator("body")).toHaveAttribute("data-preserved-input", "true")
    await expect(page.locator("body")).toHaveAttribute("data-searches", "1")
    await input.press("ArrowDown")
    await expect(input).toHaveAttribute("aria-activedescendant", /.+/)
    await input.press("Enter")
    await expect(page.locator("body")).toHaveAttribute("data-route", "/guide/#install")
    expect(errors).toEqual([])
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

import { expect, test } from "@playwright/test"
import { createServer } from "vite"
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises"
import { resolve } from "node:path"

test("an inline search surface shares the SDK request lifecycle across input, filters, failures and selection", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/search-host-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      `<!doctype html><title>Custom search</title>
      <div id="dimension"></div><label>Query<input id="query"></label><button id="filter">French</button><button id="select">Open result</button>
      <output></output><script type="module" src="/app.ts"></script>`,
    )
    await writeFile(
      resolve(root, "app.ts"),
      `
      import { render } from "@solidjs/web"
      import { DimensionPicker } from "@docs-sdk-dev/solid/dimension-picker"
      import { createRoot, createEffect, createComponent } from "solid-js"
      import { createSearchBehavior } from "@docs-sdk-dev/solid/search-behavior"
      render(() => createComponent(DimensionPicker, { dimension: { dimension:"platform", choices:[
        { value:"mac", current:true, route:"/mac/" }, { value:"web", current:false, route:"/web/" }, { value:"other", current:false }
      ] }, label:"Platform", navigate(route) { document.body.dataset.route = route } }), document.querySelector("#dimension"))
      createRoot(() => {
        const surface = document.querySelector("output")
        queueMicrotask(() => {
          const dispatched = []
          const initial = (text) => createSearchBehavior({ initialQuery:text, async search(query) { dispatched.push(query); return [] } })
          const superseded = initial("old")
          surface.dataset.first = superseded.text()
          void superseded.query("new")
          initial("unmounted").destroy()
          initial("cold")
          queueMicrotask(() => { surface.dataset.dispatched = dispatched.join(",") })
        })
        const state = createSearchBehavior({ filters:"en", historyLimit:1,
          async search(text, { signal, filters }) {
            if (text === "slow") await new Promise(done => {
              signal.addEventListener("abort", () => { surface.dataset.aborted = "true"; done() }, { once:true })
            })
            if (text === "error") throw Error("unavailable")
            return text === "none" ? [] : [filters + "/" + text]
          },
          select(hit) { surface.dataset.selected = hit }
        })
        document.querySelector("#query").oninput = event => state.query(event.target.value)
        document.querySelector("#filter").onclick = () => state.setFilters("fr")
        document.querySelector("#select").onclick = () => state.select(state.results()[0])
        createEffect(() => [state.status(), ...state.results(), ...state.history()].join(" "), value => { surface.value = value })
      })
    `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const field = page.getByLabel("Query"),
      output = page.locator("output")
    await expect(output).toHaveAttribute("data-first", "old")
    await expect(output).toHaveAttribute("data-dispatched", "new,cold")
    await expect(output).toHaveText("idle")
    const picker = page.getByRole("combobox", { name: "Platform" })
    await picker.click()
    await expect(page.getByRole("option", { name: "other" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
    await page.getByRole("option", { name: "web" }).click()
    await expect(page.locator("body")).toHaveAttribute("data-route", "/web/")
    await field.fill("slow")
    await expect(output).toHaveText("loading")
    await field.fill("manual")
    await expect(output).toHaveText("ready en/manual")
    await expect(output).toHaveAttribute("data-aborted", "true")
    await page.getByRole("button", { name: "French" }).click()
    await expect(output).toHaveText("ready fr/manual")
    await page.getByRole("button", { name: "Open result" }).click()
    await expect(output).toHaveAttribute("data-selected", "fr/manual")
    await expect(output).toHaveText("ready fr/manual manual")
    await field.fill("none")
    await expect(output).toHaveText("empty manual")
    await field.fill("error")
    await expect(output).toHaveText("error manual")
    await field.fill("")
    await expect(output).toHaveText("idle manual")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

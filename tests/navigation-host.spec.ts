import { expect, test } from "@playwright/test"
import { createServer } from "vite"
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises"
import { resolve } from "node:path"

test("an independent host navigates the public tree by keyboard and tracks async headings in its own scroll surface", async ({ page }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/navigation-host-"))
  const server = await createServer({ root, cacheDir: resolve(root, ".vite"), configFile: false, server: { host: "127.0.0.1", port: 0 }, logLevel: "error" })
  try {
    await writeFile(resolve(root, "index.html"), `<!doctype html><title>Help host</title><div id="tree"></div>
      <main id="host"><nav><a href="#one">One</a><a href="#two">Two</a></nav>
      <div id="pane" style="height:100px; overflow:auto"><h2 id="one">One</h2><p style="height:160px">Text</p><h2 id="two">Two</h2><p style="height:160px">Text</p></div></main>
      <button id="jump">Jump to two</button><button id="later">Add heading</button><button id="stop">Disconnect</button><output></output>
      <script type="module" src="/app.ts"></script>`)
    await writeFile(resolve(root, "app.ts"), `
      import { render } from "@solidjs/web"
      import { createComponent } from "solid-js"
      import { createNavigationBehavior } from "@docs-sdk-dev/solid/navigation"
      import { InteractiveNavigationTree } from "@docs-sdk-dev/solid/navigation-tree"
      import { createAnchorNavigationBehavior, createScrollSpyBehavior } from "@docs-sdk-dev/solid/outline"
      const state = createNavigationBehavior({ name:"learning", context:{}, reads:[], nodes:[
        {id:"manual", title:"Manual", kind:"group", children:[
          { id:"start", document:"start", title:"Start", kind:"document", route:"/product/start/" },
          { id:"end", document:"end", title:"Finish", kind:"document", route:"/product/end/" }
        ]}
      ] }, "start")
      render(() => createComponent(InteractiveNavigationTree, { state, label:"Product help", navigate(route,id) {
        document.querySelector("output").textContent = id + " " + route
      } }), document.querySelector("#tree"))
      const root = document.querySelector("#host"), pane = document.querySelector("#pane")
      const anchors = createAnchorNavigationBehavior({ surface: root, scrollRoot: pane,
        target: id => document.getElementById(id), navigated: id => root.dataset.anchor = id })
      document.querySelector("#jump").onclick = () => {
        if (anchors.open("jump")) throw Error("An external target leaked into the surface")
        anchors.open("two", { smooth: true, focus: true })
      }
      const spy = createScrollSpyBehavior({ surface:root, scrollRoot:pane, observeChanges:true,
        links:() => [...root.querySelectorAll("nav a")], target:id => pane.querySelector("#"+id) })
      document.querySelector("#later").onclick = () => {
        root.querySelector("nav").insertAdjacentHTML("beforeend", '<a href="#three">Three</a>')
        pane.insertAdjacentHTML("beforeend", '<h2 id="three">Three</h2><p style="height:200px">Text</p>')
        pane.scrollTop = pane.scrollHeight
      }
      document.querySelector("#stop").onclick = () => { spy.destroy(); pane.scrollTop = 0 }
    `)
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const tree = page.getByRole("tree", { name: "Product help" })
    const start = tree.getByRole("treeitem", { name: "Start", exact: true })
    await start.focus()
    await start.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.locator("output")).toHaveText("end /product/end/")
    await expect(page.getByRole("link", { name: "One" })).toHaveAttribute("aria-current", "location")
    await page.locator("#pane").evaluate(node => { node.scrollTop = node.scrollHeight })
    await expect(page.getByRole("link", { name: "Two" })).toHaveAttribute("aria-current", "location")
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.getByRole("button", { name: "Jump to two" }).click()
    await expect(page.locator("#two")).toBeFocused()
    await expect(page.locator("#host")).toHaveAttribute("data-anchor", "two")
    await page.getByRole("button", { name: "Add heading" }).click()
    const three = page.getByRole("link", { name: "Three" })
    await expect(three).toHaveAttribute("aria-current", "location")
    await page.getByRole("button", { name: "Disconnect" }).click()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await expect(three).toHaveAttribute("aria-current", "location")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("an embedded outline tracks the visible heading when an earlier panel replaces the active panel", async ({ page }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/outline-panels-"))
  const server = await createServer({ root, cacheDir: resolve(root, ".vite"), configFile: false, server: { host: "127.0.0.1", port: 0 }, logLevel: "error" })
  try {
    await writeFile(resolve(root, "index.html"), `<!doctype html><title>Panel outline</title><main>
      <button>Change panel</button><nav><a href="#first">First</a> <a href="#last">Last</a></nav>
      <article style="height:160px;overflow:auto"><section><h2 id="first">First</h2></section>
      <section hidden><h2 id="last">Last</h2></section><p style="height:400px">Body</p></article></main>
      <script type="module" src="/app.js"></script>`)
    await writeFile(resolve(root, "app.js"), `
      import {createScrollSpyBehavior} from "@docs-sdk-dev/solid/scroll-spy"
      const surface = document.querySelector("main")
      createScrollSpyBehavior({ surface, scrollRoot: surface.querySelector("article"),
        links: () => [...surface.querySelectorAll("nav a")], target: id => document.getElementById(id) })
      surface.querySelector("button").onclick = () => { for (const section of surface.querySelectorAll("section")) section.hidden = !section.hidden }
    `)
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const first = page.getByRole("link", { name: "First" }), last = page.getByRole("link", { name: "Last" })
    await expect(first).toHaveAttribute("aria-current", "location")
    await expect(last).not.toHaveAttribute("aria-current")
    await page.getByRole("button").click()
    await expect(last).toHaveAttribute("aria-current", "location")
    await expect(first).not.toHaveAttribute("aria-current")
    await page.getByRole("button").click()
    await expect(first).toHaveAttribute("aria-current", "location")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("the Site sidebar keeps named placements and their keyboard disclosure across a windowed soft navigation", async ({ page, browser }) => {
  test.setTimeout(90_000)
  const { serveDev } = await import("../packages/cli/src/dev.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/named-navigation-"))
  const context = await browser.newContext({ javaScriptEnabled: false })
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    const pages = resolve(root, "content/pages/manual")
    await mkdir(pages, { recursive: true })
    await Promise.all(Array.from({ length: 30 }, (_, i) => writeFile(resolve(pages, "step-" + i + ".md"), "# Step " + i + "\n\nInstructions.")))
    await writeFile(resolve(root, "docs.config.ts"), `import { nav } from "@docs-sdk-dev/core"
      export default { site: { navigation: { sidebar: "window", views: {
        sidebar:[nav.group("Lessons", Array.from({ length:30 }, (_, i) => nav.document("manual/step-" + i)))]
      } } } }`)
    server = await serveDev(root, { port: 0, log() {} })
    const start = new URL("/manual/step-0/", server.url).href
    const staticPage = await context.newPage()
    await staticPage.goto(start)
    const staticRail = staticPage.locator('[data-docs-nav="sidebar"]')
    await expect(staticRail.getByRole("link", { name: "Step 21", exact: true })).toHaveCount(0)
    await staticRail.getByRole("link", { name: "Step 20", exact: true }).click()
    await expect(staticRail.getByRole("link", { name: "Step 21", exact: true })).toBeVisible()
    await page.goto(start)
    const rail = page.locator('[data-docs-nav="sidebar"]')
    const trigger = rail.getByRole("button", { name: "Lessons" })
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await trigger.press("Space")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await trigger.press("Enter")
    await page.evaluate(() => document.documentElement.setAttribute("data-host-session", "live"))
    await rail.getByRole("link", { name: "Step 20", exact: true }).click()
    await expect(page).toHaveURL(/\/manual\/step-20\/$/)
    await expect(page.locator("html")).toHaveAttribute("data-host-session", "live")
    await expect(rail.getByRole("link", { name: "Step 20", exact: true })).toHaveAttribute("aria-current", "page")
    await expect(rail.getByRole("link", { name: "Step 21", exact: true })).toBeVisible()
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
  } finally {
    await context.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

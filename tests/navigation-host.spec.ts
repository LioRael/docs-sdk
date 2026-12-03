import { expect, test } from "@playwright/test"
import { build, createServer } from "vite"
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

test("an independent host navigates the public tree by keyboard and tracks async headings in its own scroll surface", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/navigation-host-"))
  const server = await createServer({
    root,
    cacheDir: resolve(root, ".vite"),
    configFile: false,
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      `<!doctype html><title>Help host</title><div id="tree"></div>
      <main id="host"><nav><a href="#one">One</a><a href="#two">Two</a></nav>
      <div id="pane" style="height:100px; overflow:auto"><h2 id="one">One</h2><p style="height:160px">Text</p><h2 id="two">Two</h2><p style="height:160px">Text</p></div></main>
      <button id="jump">Jump to two</button><button id="later">Add heading</button><button id="stop">Disconnect</button><output></output>
      <script type="module" src="/app.ts"></script>`,
    )
    await writeFile(
      resolve(root, "app.ts"),
      `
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
    `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const tree = page.getByRole("tree", { name: "Product help" })
    const start = tree.getByRole("treeitem", { name: "Start", exact: true })
    await start.focus()
    await start.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.locator("output")).toHaveText("end /product/end/")
    await expect(page.getByRole("link", { name: "One" })).toHaveAttribute(
      "aria-current",
      "location",
    )
    await page.locator("#pane").evaluate((node) => {
      node.scrollTop = node.scrollHeight
    })
    await expect(page.getByRole("link", { name: "Two" })).toHaveAttribute(
      "aria-current",
      "location",
    )
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.getByRole("button", { name: "Jump to two" }).click()
    await expect(page.locator("#two")).toBeFocused()
    await expect(page.locator("#host")).toHaveAttribute("data-anchor", "two")
    await page.getByRole("button", { name: "Add heading" }).click()
    const three = page.getByRole("link", { name: "Three" })
    await expect(three).toHaveAttribute("aria-current", "location")
    await page.getByRole("button", { name: "Disconnect" }).click()
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    await expect(three).not.toHaveAttribute("aria-current", "location")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("an embedded outline tracks the visible heading when an earlier panel replaces the active panel", async ({
  page,
}) => {
  const origin = "https://outline.test"
  await page.route(`${origin}/anchor-navigation.js`, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      path: fileURLToPath(import.meta.resolve("@docs-sdk-dev/web/anchor-navigation")),
    }),
  )
  await page.route(`${origin}/scroll-spy.js`, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      path: fileURLToPath(import.meta.resolve("@docs-sdk-dev/web/scroll-spy")),
    }),
  )
  await page.route(`${origin}/`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><title>Panel outline</title><main>
    <button>Change panel</button><nav><a href="#first">First</a> <a href="#last">Last</a></nav>
    <article style="height:160px;overflow:auto"><section><h2 id="first">First</h2></section>
    <section hidden><h2 id="last">Last</h2></section><p style="height:400px">Body</p></article></main>
    <script type="module">
      import {createScrollSpyBehavior} from "./scroll-spy.js"
      const surface = document.querySelector("main")
      createScrollSpyBehavior({ surface, scrollRoot: surface.querySelector("article"),
        links: () => [...surface.querySelectorAll("nav a")], target: id => document.getElementById(id) })
      surface.querySelector("button").onclick = () => { for (const section of surface.querySelectorAll("section")) section.hidden = !section.hidden }
    </script>`,
    }),
  )
  await page.goto(origin)
  const button = page.getByRole("button", { name: "Change panel" })
  for (const [step, active] of ["First", "Last", "First"].entries()) {
    if (step) await button.click()
    await expect(page.getByRole("heading")).toHaveText([active])
    const current = page.locator("nav a[aria-current]")
    await expect(current).toHaveText([active])
    await expect(current).toHaveAttribute("aria-current", "location")
  }
})

test("a React host can select a named view and retain a placement when its router changes documents", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/react-navigation-host-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      '<!doctype html><title>Help panel</title><main></main><script type="module" src="/app.ts"></script>',
    )
    await writeFile(
      resolve(root, "app.ts"),
      `
      import { createElement as h, useState } from "react"
      import { createRoot } from "react-dom/client"
      import { InteractiveNavigationTree } from "@docs-sdk-dev/react/navigation-tree"
      import { Breadcrumb, Pagination } from "@docs-sdk-dev/react/navigation"
      const view = { name: "learning", context: {}, reads: [], nodes: [
        { id: "guide", title: "Guide", kind: "group", children: [
          { id: "intro", document: "intro", route: "/guide/intro/", title: "Introduction", kind: "document" },
          { id: "finish-first", document: "finish", route: "/guide/finish/", title: "First finish", kind: "document" },
          { id: "finish-second", document: "finish", route: "/guide/finish/", title: "Second finish", kind: "document" },
        ] },
      ] }
      const navigation = { views: { learning: view } }
      function App() {
        const [target, setTarget] = useState({ documentKey: "intro" })
        const input = { navigation, name: "learning", ...target }
        return h("div", null, h(InteractiveNavigationTree, {
          ...input, label: "Help chapters",
          navigate(route, placement) {
            document.body.dataset.route = route
            setTarget({ documentKey: route.includes("/finish/") ? "finish" : "intro", placement })
          },
        }), h(Breadcrumb, input), h(Pagination, input))
      }
      createRoot(document.querySelector("main")).render(h(App))
    `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const tree = page.getByRole("tree", { name: "Help chapters" })
    const intro = tree.getByRole("treeitem", { name: "Introduction" })
    const finish = tree.getByRole("treeitem", { name: "Second finish" })
    await intro.focus()
    await expect(intro).toHaveAttribute("aria-current", "page")
    await intro.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await expect(finish).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.locator("body")).toHaveAttribute("data-route", "/guide/finish/")
    await expect(finish).toHaveAttribute("aria-current", "page")
    await expect(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Second finish" }),
    ).toHaveAttribute("aria-current", "page")
    await expect(
      page
        .getByRole("navigation", { name: "Adjacent pages" })
        .getByRole("link", { name: "First finish" }),
    ).toHaveAttribute("rel", "prev")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("the Site sidebar keeps named placements and their keyboard disclosure across a windowed soft navigation", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  const { serveDev } = await import("../packages/cli/src/dev.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/named-navigation-"))
  const context = await browser.newContext({ javaScriptEnabled: false })
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    const pages = resolve(root, "content/pages/manual")
    await mkdir(pages, { recursive: true })
    await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        writeFile(resolve(pages, "step-" + i + ".md"), "# Step " + i + "\n\nInstructions."),
      ),
    )
    await writeFile(
      resolve(root, "docs.config.ts"),
      `import { nav } from "@docs-sdk-dev/core"
      export default { site: { navigation: { sidebar: "window", views: {
        sidebar:[nav.group("Lessons", Array.from({ length:30 }, (_, i) => nav.document("manual/step-" + i)))]
      } } } }`,
    )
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
    await expect(rail.getByRole("link", { name: "Step 20", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    )
    await expect(rail.getByRole("link", { name: "Step 21", exact: true })).toBeVisible()
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
  } finally {
    await context.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("an embedded outline follows a resized pane and retargeted links without selecting a neighboring document", async ({
  page,
}) => {
  const origin = "https://embedded-outline.test"
  await page.route(origin + "/anchor-navigation.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      path: fileURLToPath(import.meta.resolve("@docs-sdk-dev/web/anchor-navigation")),
    }),
  )
  await page.route(origin + "/spy.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      path: fileURLToPath(import.meta.resolve("@docs-sdk-dev/web/scroll-spy")),
    }),
  )
  await page.route(origin + "/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html>
    <style>*{margin:0} article{height:100px;overflow:auto} h2{height:30px} #other,.neighbor{position:fixed;top:0;inset-inline-end:0;pointer-events:none}</style>
    <h2 id="two" class="neighbor">Same ID in another document</h2>
    <main><nav><a href="#one">One</a><a href="#two">Two</a><a href="#other">Other</a></nav>
    <article><h2 id="one">One</h2><img alt="" style="display:block"><h2 id="two">Two</h2><div style="height:500px"></div></article></main>
    <h2 id="other">Other document</h2>
    <script type="module">
      import {createScrollSpyBehavior} from "./spy.js"
      import {createAnchorNavigationBehavior} from "./anchor-navigation.js"
      const surface = document.querySelector("main"), scrollRoot = document.querySelector("article")
      createScrollSpyBehavior({surface,scrollRoot,observeChanges:true,
        links:()=>[...surface.querySelectorAll("nav a")]})
      const anchors = createAnchorNavigationBehavior({surface,scrollRoot})
      surface.querySelector("nav").addEventListener("click", event => {
        if (anchors.openLocalFragment(event.target.hash)) event.preventDefault()
      })
    </script>`,
    }),
  )
  await page.goto(origin)
  const current = page.locator("nav [aria-current]")
  await expect(current).toHaveText(["One"])
  await page.locator("article").evaluate((node) => (node.style.height = "160px"))
  await expect(current).toHaveText(["Two"])
  await page
    .getByRole("link", { name: "One" })
    .evaluate((node) => node.setAttribute("href", "#two"))
  await expect(current).toHaveText(["One", "Two"])
  await page
    .getByRole("link", { name: "One" })
    .evaluate((node) => node.setAttribute("href", "#one"))
  await expect(current).toHaveText(["Two"])
  await page.locator("img").evaluate((image) => {
    image.setAttribute(
      "src",
      "data:image/svg+xml," +
        encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="80"/>'),
    )
  })
  await expect(current).toHaveText(["One"])
  await page.getByRole("link", { name: "Two" }).click()
  await expect(page.locator("main #two")).toBeFocused()
  await expect(current).toHaveText(["Two"])
})

test("native Solid and hydrated React dimension pickers share accessible choices and navigate the same routes", async ({
  page,
}) => {
  test.setTimeout(90_000)
  const { createElement } = await import("react")
  const { renderToString } = await import("react-dom/server")
  const { DimensionPicker } = await import("@docs-sdk-dev/react/dimension-picker")
  const dimension = {
    dimension: "locale",
    choices: [
      { value: "en", current: true, route: "/guide/" },
      { value: "de", current: false },
      { value: "fr", current: false, route: "/guide/fr/" },
    ],
  }
  const react = renderToString(
    createElement(DimensionPicker, { label: "Language", dimension, navigate() {} }),
  )
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/dimension-host-"))
  try {
    await writeFile(
      resolve(root, "app.ts"),
      `
      import { createElement } from "react"
      import { createRoot, hydrateRoot } from "react-dom/client"
      import { createComponent } from "solid-js"
      import { render } from "@solidjs/web"
      import { createContextStore } from "@docs-sdk-dev/core/context"
      import { DimensionPicker as ReactPicker, ContextDimensionPicker as ReactContext } from "@docs-sdk-dev/react/dimension-picker"
      import { DimensionPicker as SolidPicker, ContextDimensionPicker as SolidContext } from "@docs-sdk-dev/solid/dimension-picker"
      const dimension = ${JSON.stringify(dimension)}
      function props(framework) {
        return { label: "Language", dimension, navigate(route) {
          document.querySelector("output").textContent = framework + " " + route
        } }
      }
      render(() => createComponent(SolidPicker, props("solid")), document.querySelector("#solid"))
      hydrateRoot(document.querySelector("#react"), createElement(ReactPicker, props("react")), {
        onRecoverableError(error) { document.body.dataset.hydrationError = String(error) }
      })
      for (const framework of ["solid", "react"]) {
        const host = document.querySelector("#" + framework + "-preference")
        const store = createContextStore([{ id: "runtime", default: "Node", values: ["Node", "Browser"] }])
        const props = { name: "runtime", label: "Runtime preference", initialValue: "Node",
          context: store.bridge({ read: ["runtime"], write: ["runtime"] }) }
        store.subscribe("runtime", value => { host.dataset.preference = value })
        if (framework === "solid") render(() => createComponent(SolidContext, props), host)
        else createRoot(host).render(createElement(ReactContext, props))
      }
    `,
    )
    await build({
      root,
      configFile: false,
      logLevel: "error",
      build: {
        rollupOptions: {
          input: resolve(root, "app.ts"),
          output: { entryFileNames: "app.js", codeSplitting: false },
        },
      },
    })
    const origin = "https://dimension-host.test"
    await page.route(origin + "/app.js", (route) =>
      route.fulfill({ contentType: "text/javascript", path: resolve(root, "dist/app.js") }),
    )
    await page.route(origin + "/", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><title>Dimension hosts</title>
      <style>#solid,#react{margin:2rem}</style>
      <div id="solid"></div><div id="react">${react}</div><output></output><div id="solid-preference"></div><div id="react-preference"></div>
      <script type="module" src="/app.js"></script>`,
      }),
    )
    await page.goto(origin)
    for (const framework of ["solid", "react"]) {
      const trigger = page.locator("#" + framework).getByLabel("Language", { exact: true })
      await expect(trigger).toHaveText("English")
      await trigger.press("Enter")
      await expect(page.getByRole("option", { name: /Deutsch/ })).toHaveAttribute(
        "aria-disabled",
        "true",
      )
      await page.keyboard.press("ArrowDown")
      await page.keyboard.press("Enter")
      await expect(page.locator("output")).toHaveText(framework + " /guide/fr/")
      const preference = page.locator("#" + framework + "-preference")
      const picker = preference.getByRole("combobox", { name: "Runtime preference" })
      await expect(picker).toHaveText("Node")
      await picker.press("Enter")
      await page.getByRole("option", { name: "Browser" }).click()
      await expect(preference).toHaveAttribute("data-preference", "Browser")
      await expect(picker).toHaveText("Browser")
    }
    await expect(page.locator("body")).not.toHaveAttribute("data-hydration-error")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

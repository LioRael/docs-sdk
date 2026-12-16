import { expect, test } from "@playwright/test"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { createServer } from "vite"

test("independent host hydrates genuine React SSR, keeps snapshots on the mount path and cancels async manual islands", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/island-host-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
  })
  try {
    const ssr = renderToString(createElement("button", null, "React 0"))
    const island = (id: string, component: string, mode: string, html: string) =>
      '<section id="' +
      id +
      '" data-docs-island data-docs-component="' +
      component +
      '" data-docs-activation="' +
      mode +
      '">' +
      html +
      "</section>"
    await writeFile(
      resolve(root, "index.html"),
      "<!doctype html><title>Embedded gallery</title>" +
        island(
          "actual",
          "React",
          "manual",
          '<div data-ssr="react" data-revision="current">' + ssr + "</div>",
        ) +
        island(
          "stale",
          "React",
          "manual",
          '<div data-ssr="react" data-revision="older">' + ssr + "</div>",
        ) +
        island("snapshot", "React", "manual", '<div data-ssr="vue">Portable snapshot</div>') +
        island("never", "Never", "never", "Permanent fallback") +
        island("late", "Late", "manual", "Late fallback") +
        '<button id="open">Activate</button><button id="later">Start delayed mount</button><button id="cancel">Cancel</button><script type="module" src="/host.js"></script>',
    )
    await writeFile(
      resolve(root, "host.js"),
      `
      import {createElement, useState} from "react"
      import {createRoot, hydrateRoot} from "react-dom/client"
      import {mountContentIslands} from "@docs-sdk-dev/solid/islands"
      import {createIslandLoader, defineIslandAdapter} from "@docs-sdk-dev/web/island-adapter"
      const controller = new AbortController()
      function Counter({label = "React"}) { const [n, set] = useState(0); return createElement("button", {onClick: () => set(n+1)}, label + " " + n) }
      const entry = createIslandLoader(defineIslandAdapter({id:"react",
        mount({module,host,portalRoot}) {const root=createRoot(host); root.render(createElement(module)); window.shadow = portalRoot === host.getRootNode(); return {dispose: () => root.unmount(),update:props=>root.render(createElement(module,props))}},
        hydrate({module,host}) { const root=hydrateRoot(host,createElement(module)); return {dispose: () => root.unmount()} }
      }), async () => {window.requests++;return Counter}, {revision:"current"})
      window.requests=0
      const registry={React:entry, Never:async()=>{throw Error("never imported")}, Late:async()=>async ({signal})=>{
        window.started=true
        await new Promise(resolve => window.finish = resolve)
        window.aborted=signal.aborted
        return () => {window.disposed=true}
      }}
      window.original = document.querySelector("#actual button")
      window.originalStale = document.querySelector("#stale button")
      const controls=mountContentIslands(document, registry, {signal:controller.signal, shadow:name=>name==="React", prefetchOnHover:name=>name==="React",
        hydration(wrapper) {const host=wrapper.querySelector("[data-ssr]"); return host && {host,adapter:host.dataset.ssr,revision:host.dataset.revision}},
        onError(error) { throw error }})
      window.update = () => controls.update(document.querySelector("#snapshot"), {label:"Native"})
      document.querySelector("#open").onclick = () => Promise.all(["actual","stale","snapshot","never"].map(id => controls.activate(document.getElementById(id))))
      document.querySelector("#later").onclick = () => controls.activate(document.querySelector("#late"))
      document.querySelector("#cancel").onclick = () => {controller.abort(); window.finish()}
      window.ready=true
    `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>).ready)
    expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).requests)).toBe(
      0,
    )
    await page.locator("#actual").hover()
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Record<string, unknown>).requests))
      .toBe(1)
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(0)
    await page.getByText("Activate", { exact: true }).click()
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(3)
    expect(
      await page.evaluate(
        () =>
          document.querySelector("#actual button") ===
          (window as unknown as Record<string, unknown>).original,
      ),
    ).toBe(true)
    expect(
      await page.evaluate(
        () =>
          document.querySelector("#stale button") ===
          (window as unknown as Record<string, unknown>).originalStale,
      ),
    ).toBe(false)
    expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).shadow)).toBe(
      true,
    )
    await page.locator("#actual button").click()
    await expect(page.locator("#actual button")).toHaveText("React 1")
    await expect(page.locator("#snapshot button")).toHaveText("React 0")
    expect(
      await page.evaluate(() => (window as unknown as { update: () => unknown }).update()),
    ).toBe(true)
    await expect(page.locator("#snapshot button")).toHaveText("Native 0")
    await page.getByText("Start delayed mount").click()
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>).started)
    await page.getByText("Cancel").click()
    await page.waitForFunction(
      () =>
        (window as unknown as Record<string, unknown>).aborted &&
        (window as unknown as Record<string, unknown>).disposed,
    )
    await expect(page.locator("#actual")).toHaveText("React 0")
    await expect(page.locator("#late")).toHaveText("Late fallback")
    await expect(page.locator("#never")).toHaveText("Permanent fallback")
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(0)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("resource-only intent preloads the closure once without evaluation or activation", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/island-preload-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
  })
  try {
    await Promise.all([
      writeFile(
        resolve(root, "index.html"),
        `<!doctype html><title>Resource scheduling</title>
        <section id="first" tabindex="0" data-docs-example-name="setup-preview" data-docs-component="Example" data-docs-island data-docs-activation="manual">First fallback</section>
        <section id="second" tabindex="0" data-docs-component="Example" data-docs-island data-docs-activation="manual">Second fallback</section>
        <section id="none" tabindex="0" data-docs-component="Disabled" data-docs-island data-docs-preload="none" data-docs-activation="manual">Disabled fallback</section>
        <button id="activate">Activate</button><script type="module" src="/host.js"></script>`,
      ),
      writeFile(
        resolve(root, "host.js"),
        `
        import { mountContentIslands } from "@docs-sdk-dev/web/islands"
        import { createDocumentationEvents } from "@docs-sdk-dev/core/events"
        const resource = (href, kind = "module") => ({ href, kind, bytes: 256 })
        const entry = Object.assign(() => import("/entry.js").then(module => module.mount), {
          resources: { revision: "revision", files: [resource("/dependency.js"), resource("/entry.js"), resource("/example.css", "style")] }
        })
        const disabled = Object.assign(() => Promise.reject(Error("unexpected activation")), {
          resources: { revision: "revision", files: [resource("/disabled.js")] }
        })
        const controller = new AbortController()
        window.events = []
        window.exampleEvents = []
        const channel = createDocumentationEvents("client")
        channel.subscribe(event => window.exampleEvents.push([event.name, event.data.example]))
        const controls = mountContentIslands(document, { Example: entry, Disabled: disabled }, {
          signal: controller.signal, onPreload: event => window.events.push(event),
          exampleEvents: { channel, visibility: "public" }
        }, () => () => {})
        window.prepareOnly = () => controls.prepare(document.querySelector("#first"))
        document.querySelector("#activate").onclick = () => controls.activate(document.querySelector("#first"))
        document.documentElement.dataset.ready = ""
      `,
      ),
      writeFile(
        resolve(root, "entry.js"),
        `import { text } from "/dependency.js"
        window.evaluated = (window.evaluated || 0) + 1
        export function mount({host}) { host.textContent = text; return () => {} }`,
      ),
      writeFile(resolve(root, "dependency.js"), 'export const text = "Island mounted"'),
      writeFile(resolve(root, "example.css"), "section { color: rgb(255, 0, 0) }"),
      writeFile(resolve(root, "disabled.js"), 'throw new Error("unexpected import")'),
    ])
    await server.listen()
    const requests: string[] = []
    page.on("request", (request) => requests.push(new URL(request.url()).pathname))
    await page.goto(server.resolvedUrls!.local[0]!)
    await expect(page.locator("[data-ready]")).toHaveCount(1)
    await page.locator("#none").focus()
    await page.locator("#first").focus()
    await expect
      .poll(() =>
        requests
          .filter((url) => ["/entry.js", "/dependency.js", "/example.css"].includes(url))
          .sort(),
      )
      .toEqual(["/dependency.js", "/entry.js", "/example.css"])
    await page.locator("#second").focus()
    await expect
      .poll(() =>
        page.evaluate(() =>
          (Reflect.get(window, "events") as { status: string }[]).some(
            (event: { status: string }) => event.status === "reused",
          ),
        ),
      )
      .toBe(true)
    expect(await page.evaluate(() => Reflect.get(window, "evaluated") as unknown)).toBeUndefined()
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(0)
    await expect(page.locator("#first")).not.toHaveCSS("color", "rgb(255, 0, 0)")
    expect(requests).not.toContain("/disabled.js")
    await page.evaluate(() =>
      (Reflect.get(window, "prepareOnly") as (...args: unknown[]) => unknown)(),
    )
    expect(await page.evaluate(() => Reflect.get(window, "evaluated") as unknown)).toBe(1)
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(0)
    expect(await page.evaluate(() => Reflect.get(window, "exampleEvents") as unknown)).toEqual([])
    await page.locator("#activate").click()
    await expect(page.locator("#first")).toHaveText("Island mounted")
    await expect(page.locator("#second")).toHaveText("Second fallback")
    await expect
      .poll(() => page.evaluate(() => Reflect.get(window, "exampleEvents") as unknown))
      .toEqual([
        ["example.activated", "setup-preview"],
        ["example.run", "setup-preview"],
      ])
    expect(await page.evaluate(() => Reflect.get(window, "evaluated") as unknown)).toBe(1)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("shared hints wait for initial rendering and promote surviving reader intent", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/island-priority-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
  })
  function latch() {
    let resolve!: () => void
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    return { promise, resolve }
  }
  const critical = latch()
  const blocking = latch()
  const started = latch()
  try {
    await Promise.all([
      writeFile(
        resolve(root, "index.html"),
        '<!doctype html><title>Resource priority</title><h1>Readable content</h1><img src="/critical.svg" alt=""><script type="module" src="/host.js"></script>',
      ),
      writeFile(
        resolve(root, "host.js"),
        `
        import { createIslandPreloader } from "@docs-sdk-dev/web/islands"
        const scope = new AbortController()
        const canceled = new AbortController()
        const intent = new AbortController()
        const budget = { concurrency: 1 }
        const first = createIslandPreloader(document, { signal: scope.signal, budget })
        const second = createIslandPreloader(document, { signal: intent.signal, budget })
        const resource = (href) => ({ revision: "r1", files: [{ href, kind: "module", bytes: 1 }] })
        window.block = () => second.preload(resource("/blocking-intent.js"), "intent")
        first.preload(resource("/speculative.js"), "idle")
        first.preload(resource("/canceled.js"), "navigation", canceled.signal)
        first.preload(resource("/intent.js"), "near-viewport")
        window.promote = () => {
          second.preload(resource("/intent.js"), "intent")
          scope.abort()
          canceled.abort()
          second.preload(resource("/after-render.js"), "navigation")
        }
        document.documentElement.dataset.ready = ""
        `,
      ),
    ])
    await page.route("**/critical.svg", async (route) => {
      started.resolve()
      await critical.promise
      await route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>',
      })
    })
    const hints: string[] = []
    await page.route(
      /\/(speculative|canceled|intent|blocking-intent|after-render)\.js$/,
      async (route) => {
        const path = new URL(route.request().url()).pathname
        hints.push(path)
        if (path === "/blocking-intent.js") await blocking.promise
        await route.fulfill({ contentType: "text/javascript", body: "export {}" })
      },
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!, { waitUntil: "domcontentloaded" })
    await started.promise
    await expect(page.locator("[data-ready]")).toHaveCount(1)
    await expect(page.locator("head [data-docs-island-hint]")).toHaveCount(0)

    await page.evaluate(() => (Reflect.get(window, "block") as (...args: unknown[]) => unknown)())
    await expect.poll(() => hints.slice()).toEqual(["/blocking-intent.js"])
    await page.evaluate(() => (Reflect.get(window, "promote") as (...args: unknown[]) => unknown)())
    await expect(page.locator("head [data-docs-island-hint]")).toHaveCount(1)
    blocking.resolve()
    await expect.poll(() => hints.slice()).toEqual(["/blocking-intent.js", "/intent.js"])
    expect(await page.evaluate(() => document.readyState)).toBe("interactive")

    const deferred = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/after-render.js" && response.ok(),
    )
    critical.resolve()
    await page.waitForLoadState("load")
    await deferred
    expect(hints).toEqual(["/blocking-intent.js", "/intent.js", "/after-render.js"])
  } finally {
    blocking.resolve()
    critical.resolve()
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("host operations share the document's hint budget and abort only when every reader leaves", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/resource-operations-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
  })
  let release!: () => void
  const held = new Promise<void>((done) => {
    release = done
  })
  try {
    await Promise.all([
      writeFile(
        resolve(root, "index.html"),
        '<!doctype html><title>Shared scheduler</title><h1>Reader</h1><script type="module" src="/host.js"></script>',
      ),
      writeFile(
        resolve(root, "host.js"),
        `
        import { scheduleResourceOperation } from "@docs-sdk-dev/web/internal/resource-scheduler"
        import { createIslandPreloader } from "@docs-sdk-dev/web/islands"
        const scopes = Array.from({ length: 5 }, () => new AbortController())
        window.results = {}
        window.aborted = []
        window.cancel = (...indexes) => indexes.forEach(index => scopes[index].abort())
        function load(index, path) {
          void scheduleResourceOperation(document, { key: path, bytes: 1, reason: "intent", signal: scopes[index].signal }, async signal => {
            signal.addEventListener("abort", () => window.aborted.push(path), { once: true })
            const response = await fetch(path, { signal })
            return response.text()
          }).then(value => { window.results[index] = value })
        }
        load(0, "/shared")
        load(1, "/shared")
        load(2, "/second")
        load(3, "/third")
        load(4, "/fourth")
        createIslandPreloader(document, { signal: new AbortController().signal }).preload({
          revision: "test",
          files: [{ kind: "module", href: "/hint.js", bytes: 1 }],
        }, "intent")
        `,
      ),
    ])
    const requests: string[] = []
    await page.route(/\/(shared|second|third|fourth|hint\.js)$/, async (route) => {
      const path = new URL(route.request().url()).pathname
      requests.push(path)
      if (path !== "/hint.js") await held
      await route.fulfill({
        contentType: path === "/hint.js" ? "text/javascript" : "text/plain",
        body: path === "/hint.js" ? "export {}" : path,
      })
    })
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    await expect
      .poll(() => requests.toSorted())
      .toEqual(["/fourth", "/second", "/shared", "/third"])
    await expect(page.locator("head [data-docs-island-hint]")).toHaveCount(0)

    await page.evaluate(() =>
      (Reflect.get(window, "cancel") as (...args: unknown[]) => unknown)(0, 2),
    )
    await expect
      .poll(() => page.evaluate(() => Reflect.get(window, "aborted") as unknown))
      .toEqual(["/second"])
    await expect.poll(() => requests.filter((path) => path === "/hint.js").length).toBe(1)
    release()
    await expect
      .poll(() =>
        page.evaluate(() => (Reflect.get(window, "results") as Record<number, unknown>)[1]),
      )
      .toBe("/shared")
    expect(
      await page.evaluate(() => (Reflect.get(window, "results") as Record<number, unknown>)[0]),
    ).toBeUndefined()
    expect(
      await page.evaluate(() => (Reflect.get(window, "results") as Record<number, unknown>)[2]),
    ).toBeUndefined()
    expect(requests.filter((path) => path === "/shared")).toHaveLength(1)

    requests.length = 0
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "connection", { value: { saveData: true } })
    })
    await page.reload()
    await expect
      .poll(() => page.evaluate(() => Object.keys(Reflect.get(window, "results") ?? {}).length))
      .toBe(5)
    await expect(page.locator("head [data-docs-island-hint]")).toHaveCount(0)
    expect(requests).toEqual([])
  } finally {
    release()
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("diagnostic callback failures leave queued resource hints running", async ({ page }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/resource-diagnostics-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
  })
  try {
    await Promise.all([
      writeFile(
        resolve(root, "index.html"),
        '<!doctype html><title>Diagnostics</title><script type="module" src="/host.js"></script>',
      ),
      writeFile(
        resolve(root, "host.js"),
        `
        import { createIslandPreloader } from "@docs-sdk-dev/web/islands"
        window.statuses = []
        createIslandPreloader(document, {
          signal: new AbortController().signal,
          budget: { concurrency: 1 },
          onEvent(event) {
            window.statuses.push(event.status)
            if (event.status === "queued") return Promise.reject(new Error("Queue diagnostics failed."))
            if (event.status === "loaded") throw new Error("Load diagnostics failed.")
          },
        }).preload({
          revision: "test",
          files: ["/first.js", "/second.js"].map(href => ({ href, kind: "module", bytes: 1 })),
        })
        `,
      ),
    ])
    await page.route(/\/(first|second)\.js$/, (route) =>
      route.fulfill({ contentType: "text/javascript", body: "export {}" }),
    )
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await server.listen()
    const second = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/second.js" && response.ok(),
      { timeout: 4_000 },
    )
    await page.goto(server.resolvedUrls!.local[0]!)
    await second
    await expect
      .poll(() => page.evaluate(() => Reflect.get(window, "statuses") as unknown))
      .toEqual(["queued", "loaded", "loaded"])
    expect(errors).toEqual([])
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("a client host reuses the Site preview workspace or controls the same React adapter headlessly", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/embedded-preview-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      `<!doctype html><title>Preview</title>
      <div id="workspace">Workspace fallback</div><div id="custom">Custom fallback</div>
      <div id="source"></div><button id="reset">Reset</button><button id="dispose">Dispose</button>
      <script type="module" src="/host.js"></script>`,
    )
    await writeFile(
      resolve(root, "host.js"),
      `
      import { mountPreview } from "@docs-sdk-dev/solid/content/preview"
      import { mountPlayground,createPlaygroundGroup } from "@docs-sdk-dev/web/playground"
      import "@docs-sdk-dev/web/preview.css"
      const group=createPlaygroundGroup()
      const controls={source:"Tag.js",export:"Tag",props:[{name:"label",kind:"string",value:"Red"}]}
      const load=async()=>{
        const [{createElement},{createRoot}]=await Promise.all([import("react"),import("react-dom/client")])
        return ({host,props})=>{
          const root=createRoot(host)
          function Tag({label}){return createElement("strong", null, label)}
          const update=next=>root.render(createElement(Tag,next))
          update(props)
          return {update,dispose:()=>root.unmount()}
        }
      }
      const unmount=mountPreview(document.querySelector("#workspace"), {
        name:"Tags",load,controls,group,preview:{layout:"stack",tools:true,group:"shared",importFrom:"./Tag"},
        slots:{workspace({parts}){return [parts.code(),parts.toolbar(),parts.preview(),parts.controls()]},toolbar(props){const button=document.createElement("button");button.textContent="Edit";button.onclick=()=>{props.set("label","Blue");props.setMode("dark");props.setNarrow(true)};return button}}
      })
      const code=mountPreview(document.querySelector("#source"),{name:"Code",load:async()=>{document.title="Unexpected activation";throw Error()},files:[{file:"tag.js",load:async()=>"// Tag source"}],preview:{layout:"code"}})
      const custom=mountPlayground(document.querySelector("#custom"),{load,controls,store:group("shared",controls)})
      document.querySelector("#reset").onclick=custom.reset
      document.querySelector("#dispose").onclick=()=>{custom.dispose();unmount();code()}
    `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    await expect(page.locator("#workspace .example-playground > :first-child")).toHaveClass(
      "playground-code",
    )
    await expect(page.locator("#workspace strong")).toHaveText("Red")
    await expect(page.locator("#custom strong")).toHaveText("Red")
    await expect(page.locator("#source pre")).toContainText("// Tag source")
    await page.getByRole("button", { name: "Edit", exact: true }).click()
    await expect(page.locator("strong")).toHaveText(["Blue", "Blue"])
    await expect(page.locator("#workspace pre")).toContainText('label={"Blue"}')
    await expect(page.locator("[data-docs-preview-narrow]")).toHaveAttribute(
      "data-docs-preview-mode",
      "dark",
    )
    await page.locator("#reset").click()
    await expect(page.locator("strong")).toHaveText(["Red", "Red"])
    await page.locator("#dispose").click()
    await expect(page.locator("#workspace")).toHaveText("Workspace fallback")
    await expect(page.locator("#custom")).toHaveText("Custom fallback")
    await expect(page).toHaveTitle("Preview")
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

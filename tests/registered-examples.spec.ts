import { test, expect, type Response } from "@playwright/test"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

const frameworks = ["solid", "react", "vue", "svelte"] as const

test("Site paints registered Solid and React examples without a theme preview", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/default-example-preview-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    const files = {
      "docs.config.ts": `
        import { defineConfig } from "@docs-sdk-dev/site/config"
        import { defineExample, source, schema } from "@docs-sdk-dev/core"
        export default defineConfig({
          dimensions: { renderer: { kind: "preference", values: ["solid", "react"], default: "solid" } },
          examples: [
            ...["chart", "mirror"].map(id => defineExample({
              id, markdown: "Weekly chart",
              preview: { group: "sales", tools: true, localDimension: "renderer", layout: id === "chart" ? "split" : "tabs" },
              variants: ["solid","react"].map(framework => ({
                when: {renderer: framework},
                source: source.module("site/" + framework + ".tsx", {export: "Counter"}),
                preview: {importFrom: "./" + framework},
                execution: {framework},
                propsSchema: schema.object({label: schema.string()}),
                initialProps:{label:"East"}
              }))
            })),
            defineExample({id:"code",markdown:"Static source",source:"site/code.tsx",preview:{layout:"code"}}),
            defineExample({id:"shadow",markdown:"Isolated content",source:"site/shadow.tsx",files:["site/shadow.css"],preview:{layout:"preview",isolated:true}}),
            defineExample({ id: "solid", source: "site/first-frame-counter.tsx", markdown: "Portable Solid" }),
            defineExample({
              id: "react",
              source: source.module("site/react.tsx", { export: "Counter" }),
              execution: { framework: "react" },
              propsSchema: schema.object({ label: schema.string() }),
              initialProps: { label: "Initial React prop" },
              markdown: "Portable React",
            }),
            defineExample({ id: "browser", source: "site/browser.tsx", markdown: "Portable browser example" }),
            defineExample({
              id: "opt-out",
              source: "site/first-frame-counter.tsx",
              execution: { framework: "solid", serverPreview: false },
              markdown: "Portable opt-out example",
            }),
          ],
        })
      `,
      "site/first-frame-counter.tsx": `
        import { createSignal } from "solid-js"
        import "./counter.css"
        export default function Counter() {
          const [count, setCount] = createSignal(0)
          return <button class="fixture-counter" onClick={() => setCount(count() + 1)}>Solid count {count()}</button>
        }
      `,
      "site/solid.tsx":
        "export function Counter(props) { return <strong>{props.label} Solid</strong> }",
      "site/code.tsx": 'throw new Error("Must not execute"); export default () => null',
      "site/shadow.tsx":
        'export default function Shadow() {return <p class="isolated">Inside shadow</p>}',
      "site/shadow.css": ".isolated { color: rgb(11, 22, 33) }",
      "site/style.css": ".isolated {display:none!important}",
      "site/theme-client.ts":
        "export const previewSlots = { toolbar(props) {document.documentElement.dataset.toolbar = props.name; return props.children} }",
      "content/pages/guide/sales.mdx":
        '# Weekly sales\n\n<Example ref="chart" />\n\n<Example ref="mirror" />\n\n<Example ref="code" />\n\n<Example ref="shadow" />',
      "site/react.tsx": `
        import { useState } from "react"
        export default function Decoy() { return <p>Wrong export</p> }
        export function Counter({ label }: { label: string }) {
          const [count, setCount] = useState(0)
          return <button onClick={() => setCount(count + 1)}>{label} {count}</button>
        }
      `,
      "site/counter.css": ".fixture-counter { --fixture-example-style: ready; }",
      "site/browser.tsx": `
        const language = window.navigator.language
        export default function Browser() { return <p>{language}</p> }
      `,
      "content/pages/guide/previews.mdx":
        "# Previews\n\n" +
        ["solid", "react", "browser", "opt-out"]
          .map((name) => `<Example ref="${name}" />`)
          .join("\n\n"),
      "content/pages/guide/start.md": "# Start\n\n[Open previews](/guide/previews/)\n",
    }
    await Promise.all(
      ["site", "content/pages/guide"].map((path) =>
        mkdir(resolve(root, path), { recursive: true }),
      ),
    )
    await Promise.all(
      Object.entries(files).map(([path, content]) => writeFile(resolve(root, path), content)),
    )
    server = await serveDev(root, { port: 0, log() {} })
    let release!: () => void
    const paused = new Promise<void>((done) => {
      release = done
    })
    try {
      await page.route("**/assets/first-frame-counter-*.js", async (route) => {
        await paused
        await route.continue()
      })
      await page.goto(new URL("/guide/start/", server.url).href, { waitUntil: "domcontentloaded" })
      await expect.poll(() => page.evaluate(() => history.scrollRestoration)).toBe("manual")
      await page.evaluate(() => Reflect.set(window, "exampleSoftNavigation", true))
      await expect(page.locator("head [data-docs-example-style]")).toHaveCount(0)
      await page.locator("main").getByRole("link", { name: "Open previews" }).click()
      const frame = (name: string) =>
        page.locator(`[data-docs-example-frame]:has(> [data-docs-example-name="${name}"])`)
      const solid = frame("solid").locator("[data-docs-example-prerender] button")
      await expect(solid).toHaveText("Solid count 0")
      await expect(solid).toBeVisible()
      expect(await page.evaluate(() => Reflect.get(window, "exampleSoftNavigation"))).toBe(true)
      await expect(solid).toHaveCSS("--fixture-example-style", "ready")
      const react = frame("react").locator("[data-docs-example-prerender]")
      await expect(react).toContainText("Initial React prop 0")
      await expect(frame("browser").locator("[data-docs-example-prerender]")).toHaveCount(0)
      await expect(frame("opt-out").locator("[data-docs-example-prerender]")).toHaveCount(0)
      await expect(frame("browser").locator("[data-docs-example-fallback]")).toHaveText(
        "Portable browser example",
      )
    } finally {
      release()
    }
    const live = page.locator('[data-docs-example-frame]:has(> [data-docs-example-name="solid"])')
    await live.getByRole("button", { name: "Solid count 0" }).click()
    await expect(live.getByRole("button", { name: "Solid count 1" })).toBeVisible()
    await page.getByRole("button", { name: "Initial React prop 0" }).click()
    await expect(page.getByRole("button", { name: "Initial React prop 1" })).toBeVisible()

    await page.goto(new URL("/guide/sales/", server.url).href)
    const chart = page.locator("[data-docs-example-frame]").first()
    const mirror = page.locator("[data-docs-example-frame]").nth(1)
    await expect(chart.locator(".example-playground")).toBeVisible()
    await expect(page.locator("html")).toHaveAttribute("data-toolbar", /chart|mirror|code|shadow/)
    await expect(chart.getByText("Weekly chart", { exact: true })).toBeHidden()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect
      .poll(() =>
        chart.evaluate((frame) => {
          const preview = frame.querySelector(".example-body")!.getBoundingClientRect()
          const code = frame.querySelector(".playground-code")!.getBoundingClientRect()
          return code.top - preview.bottom
        }),
      )
      .toBeGreaterThanOrEqual(6)
    await page.setViewportSize({ width: 1280, height: 820 })
    await chart.getByRole("button", { name: "Props", exact: true }).click()
    await chart.getByRole("textbox").fill("West")
    await expect(mirror.locator("strong")).toHaveText("West Solid")
    await expect(chart.locator("pre")).toContainText('label={"West"}')
    await chart.getByRole("combobox", { name: "renderer" }).click()
    await page.getByRole("option", { name: "react", exact: true }).click()
    await chart.getByRole("button", { name: "West 0" }).click()
    await expect(chart.getByRole("button", { name: "West 1" })).toBeVisible()
    await expect(mirror.locator("strong")).toHaveText("West Solid")
    await chart.getByRole("combobox", { name: "Example source" }).click()
    await page.getByRole("option", { name: "react.tsx", exact: true }).click()
    await expect(chart.locator("pre")).toContainText("useState")
    await chart.getByRole("button", { name: "Reset props" }).click()
    await expect(mirror.locator("strong")).toHaveText("East Solid")
    await expect(page.locator('[data-docs-example-name="code"] pre')).toContainText(
      "Must not execute",
    )
    await expect(page.locator(".isolated")).toBeVisible()
    await expect(
      page.locator("[data-docs-example-frame] > [data-docs-example-fallback]:visible"),
    ).toHaveCount(0)
    await expect(page.locator(".isolated")).toHaveCSS("color", "rgb(11, 22, 33)")
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("MDX and template examples load the named exports and dispose each framework on navigation", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/registered-examples-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  const noScript = await browser.newContext({ javaScriptEnabled: false })
  try {
    await cp(resolve("tests/fixtures/registered-examples"), root, { recursive: true })
    server = await serveDev(root, { port: 0, log() {} })
    const staticPage = await noScript.newPage()
    const routes = ["/guide/counters/", "/reference/counters/"]
    for (const route of routes) {
      const markdown = await readFile(
        resolve(root, "dist/site/content" + route + "index.md"),
        "utf8",
      )
      await staticPage.goto(new URL(route, server.url).href)
      for (const framework of frameworks) {
        expect(markdown).toContain("Portable **" + framework + "** counter.")
        await expect(staticPage.getByText("Portable " + framework + " counter.")).toBeVisible()
      }
    }
    const scripts: Response[] = []
    page.on("response", (response) => {
      if (response.request().resourceType() === "script") scripts.push(response)
    })
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    await page.goto(new URL(routes[0] + "?pm=npm", server.url).href)
    await expect(page.getByText(/packageManager=bun/)).toHaveCount(frameworks.length)
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(0)
    const unavailableScripts = new Set(scripts.map((response) => response.url()))
    await page.getByRole("tab", { name: "Bun", exact: true }).click()
    await expect(page).toHaveURL(new URL(routes[0] + "?pm=bun", server.url).href)
    await page.evaluate((kinds) => {
      for (const kind of kinds)
        window.addEventListener("disposed-" + kind, () => {
          document.documentElement.setAttribute("data-disposed-" + kind, "")
        })
    }, frameworks)
    let reactChunk: URL | undefined
    for (const route of routes) {
      if (route === routes[1]) {
        await page.locator('#body a[href="/reference/counters/"]').click()
        await expect(page).toHaveURL(
          new URL(route + "?pm=bun&ctx.framework=react", server.url).href,
        )
        for (const framework of frameworks)
          await expect(page.locator("html")).toHaveAttribute("data-disposed-" + framework, "")
      }
      for (const framework of frameworks) {
        await page
          .locator(`[data-docs-example-name="${framework}-counter"]`)
          .scrollIntoViewIfNeeded()
        const label = framework === "react" && route === routes[1] ? "react-template" : framework
        const counter = page.getByRole("button", { name: label + " 0", exact: true })
        await counter.scrollIntoViewIfNeeded()
        await counter.click()
        await expect(page.getByRole("button", { name: label + " 1", exact: true })).toBeVisible()
      }
      if (route === routes[0]) {
        for (const response of scripts) {
          if (
            !unavailableScripts.has(response.url()) &&
            (await response.text()).includes("disposed-react")
          ) {
            reactChunk = new URL(response.url())
            break
          }
        }
        await page.getByRole("tab", { name: "npm", exact: true }).click()
        await expect(page.getByText(/packageManager=bun/)).toHaveCount(frameworks.length)
        for (const framework of frameworks)
          await expect(page.locator("html")).toHaveAttribute("data-disposed-" + framework, "")
        await page.evaluate((kinds) => {
          for (const kind of kinds)
            document.documentElement.removeAttribute("data-disposed-" + kind)
        }, frameworks)
        await page.getByRole("tab", { name: "Bun", exact: true }).click()
        for (const framework of frameworks) {
          await page
            .locator(`[data-docs-example-name="${framework}-counter"]`)
            .scrollIntoViewIfNeeded()
          await expect(
            page.getByRole("button", { name: framework + " 0", exact: true }),
          ).toBeVisible()
        }
      }
      await expect(page.getByText(/Wrong (Solid|React|Vue|Svelte) export/)).toHaveCount(0)
    }
    await page.getByRole("button", { name: "react radius 8" }).click()
    for (const framework of frameworks)
      await expect(page.getByText(framework + " radius 9", { exact: true })).toBeVisible()
    expect(reactChunk).toBeDefined()
    const unavailableChunk = reactChunk!.href
    const offlinePage = await browser.newPage()
    try {
      await offlinePage.route(unavailableChunk, (route) => route.abort())
      const aborted = offlinePage.waitForEvent("requestfailed", {
        predicate: (request) => request.url() === unavailableChunk,
      })
      await offlinePage.goto(new URL(routes[0] + "?pm=bun", server.url).href)
      await offlinePage
        .locator('[data-docs-example-name="react-counter"]')
        .evaluate((example) => example.scrollIntoView({ block: "center" }))
      await aborted
      await expect(offlinePage.getByText("Portable react counter.")).toBeVisible()
      await expect(offlinePage.getByRole("button", { name: "react 0", exact: true })).toHaveCount(0)
    } finally {
      await offlinePage.close()
    }
    await page.goto(new URL("/guide/playground/", server.url).href)
    await expect(page.getByRole("button", { name: "First 0" })).toBeVisible()
    await page.getByRole("button", { name: "Props", exact: true }).click()
    await page.getByRole("textbox", { name: "label" }).fill("Second")
    await expect(page.getByRole("button", { name: "Second 0" })).toBeVisible()
    await page.getByRole("button", { name: "Reset props" }).click()
    await expect(page.getByRole("button", { name: "First 0" })).toBeVisible()
    await staticPage.goto(new URL("/guide/binding/", server.url).href)
    await expect(staticPage.getByText("VueReading fallback 8")).toBeVisible()
    await page.goto(new URL("/guide/binding/", server.url).href)
    const dial = page.getByRole("slider", { name: "Radius" })
    await expect(dial).toHaveValue("8")
    await dial.press("ArrowRight")
    for (const name of ["React", "Solid", "Vue", "Svelte"])
      await expect(page.getByText(name + " bound 9", { exact: true })).toBeVisible()
    await page.goto(new URL("/guide/choices/", server.url).href)
    let loads = 0
    page.on("load", () => loads++)
    const choice = (field: string) => page.getByRole("main").getByRole("combobox", { name: field })
    // These registered commands use visible activation; their static projections exist before mount.
    await page.locator('[data-docs-component="Command"]').scrollIntoViewIfNeeded()
    await expect(page.getByText("npm install @acme/react", { exact: true })).toBeVisible()
    await page.locator('[data-docs-component="LockedCommand"]').scrollIntoViewIfNeeded()
    await expect(page.getByText("npm install @acme/vue", { exact: true })).toBeVisible()
    await page.getByRole("tab", { name: "Bun", exact: true }).first().click()
    await expect(choice("packageManager")).toHaveValue("bun")
    await expect(page.getByRole("tab", { name: "Bun", selected: true })).toHaveCount(2)
    await choice("packageManager").selectOption("pnpm")
    await choice("framework").selectOption("solid")
    await expect(page.getByRole("tab", { name: "pnpm", selected: true })).toHaveCount(2)
    await expect(page.getByText("pnpm add @acme/solid", { exact: true })).toBeVisible()
    await expect(page.getByText("pnpm add @acme/vue", { exact: true })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe("/guide/choices/")
    expect(loads).toBe(0)
    expect(errors).toEqual([])
  } finally {
    await noScript.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("one registered example selects its native module and matching source across Markdown, MDX and templates", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/example-variants-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  const noJS = await browser.newContext({ javaScriptEnabled: false })
  try {
    await cp(resolve("tests/fixtures/registered-examples"), root, { recursive: true })
    server = await serveDev(root, { port: 0, log() {} })
    const address = (path: string) => new URL(path, server!.url).href
    const staticPage = await noJS.newPage()
    for (const route of ["/guide/variants/", "/guide/directive/", "/reference/variants/"]) {
      await staticPage.goto(address(route))
      await expect(
        staticPage.getByText("Portable variant for react.", { exact: true }),
      ).toBeVisible()
      expect(
        await readFile(resolve(root, "dist/site/content" + route + "index.md"), "utf8"),
      ).toContain("Portable variant for react.")
    }
    await staticPage.goto(address("/guide/platform/"))
    await expect(staticPage.getByText("Browser preview.", { exact: true })).toBeVisible()
    await page.goto(address("/guide/platform/"))
    await expect(page.getByRole("button", { name: "react 0", exact: true })).toBeVisible()
    await page.getByRole("main").getByRole("combobox", { name: "platform" }).selectOption("desktop")
    await expect(page.getByRole("button", { name: "vue 0", exact: true })).toBeVisible()
    const desktopFallback = page.getByText("Desktop preview.", { exact: true })
    await expect(desktopFallback).toHaveCount(1)
    await expect(desktopFallback).toBeHidden()
    expect(page.url()).toBe(address("/guide/platform/"))
    const requested: Response[] = []
    page.on("response", (response) => {
      if (response.request().resourceType() === "script") requested.push(response)
    })
    await page.goto(address("/guide/variants/?ctx.framework=react"))
    await expect(page.getByRole("button", { name: "react 0", exact: true })).toBeVisible()
    const first = await Promise.all(
      requested.map(async (r) => ({ url: r.url(), body: await r.text() })),
    )
    const selected = (body: string, fw: string) => body.includes("disposed-" + fw)
    expect(first.some((script) => selected(script.body, "react"))).toBe(true)
    for (const fw of ["solid", "vue", "svelte"])
      expect(first.some((script) => selected(script.body, fw))).toBe(false)
    for (const fw of ["vue", "svelte"])
      expect(
        first.filter((script) => script.url.toLowerCase().includes(fw + "-islands")),
      ).toHaveLength(0)
    await page.getByRole("tab", { name: "Code", exact: true }).click()
    await expect(page.getByText("react.tsx", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("tabpanel", { name: "Code", exact: true }).locator("code"),
    ).toContainText("export function Counter(")
    await page.getByRole("main").getByRole("combobox", { name: "framework" }).selectOption("vue")
    await expect(page.getByRole("tab", { name: "Code", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await expect(page.getByText("vue.vue", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("tabpanel", { name: "Code", exact: true }).locator("code"),
    ).toContainText("export const Counter")
    await page.getByRole("tab", { name: "Preview", exact: true }).click()
    await expect(page.getByRole("button", { name: "vue 0", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "react 0", exact: true })).toHaveCount(0)
    await expect(page.getByText("Portable variant for vue.", { exact: true })).toBeHidden()
    await expect(page.getByText("Portable variant for react.", { exact: true })).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe("/guide/variants/")
    for (const route of ["/guide/compare/", "/guide/scopes/", "/reference/compare/"]) {
      await staticPage.goto(address(route))
      if (route === "/guide/scopes/")
        await expect(staticPage.getByText("Scoped text uses vue.")).toBeVisible()
      await expect(staticPage.getByText("Portable variant for vue.", { exact: true })).toBeVisible()
      await expect(
        staticPage.getByText("Portable variant for react.", { exact: true }),
      ).toBeVisible()
      await page.goto(address(route + "?ctx.framework=svelte"))
      await expect(page.getByRole("button", { name: "svelte 0", exact: true })).toBeVisible()
      await page.locator("[data-docs-example-frame]").last().scrollIntoViewIfNeeded()
      await expect(page.getByRole("button", { name: "vue 0", exact: true })).toBeVisible()
    }
    await page.goto(address("/guide/published/?pm=npm"))
    await expect(page.getByRole("button", { name: "npm install widgets", exact: true })).toHaveCSS(
      "color",
      "rgb(17, 68, 119)",
    )
    await expect(page.getByText("Portable npm example.", { exact: true })).toBeHidden()
    await page.getByRole("tab", { name: "Bun", exact: true }).click()
    await page.getByRole("button", { name: "bun add widgets", exact: true }).click()
    await expect(
      page.getByRole("button", { name: "Copied bun add widgets", exact: true }),
    ).toBeVisible()
    await page.getByRole("tab", { name: "Code", exact: true }).click()
    await expect(page.getByText("profile-example.ts", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("tabpanel", { name: "Code", exact: true }).locator("code"),
    ).toContainText("bun add widgets")
    await expect(
      page.locator('link[rel="stylesheet"][href*="resource-assets/interactive/"]'),
    ).toHaveCount(1)
    await page.goto(address("/guide/sparse/?ctx.framework=vue"))
    await expect(page.getByText("Example unavailable for this context.")).toBeVisible()
    await expect(page.getByText("Sparse example.", { exact: true })).toBeVisible()
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(0)
  } finally {
    await noJS.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("a registered example can activate only in a matching reading projection", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/conditional-example-preview-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await writeFile(
      resolve(root, "docs.config.ts"),
      `
      import { defineExample } from "@docs-sdk-dev/core"
      export default {
        dimensions: {
          mode: { kind: "preference", values: ["desk", "field"], default: "desk" },
          detail: { kind: "preference", values: ["brief", "complete"], default: "brief" },
        },
        examples: [defineExample({
          id: "counter", source: "counter.tsx", markdown: "Portable field counter",
          when: ["all", { mode: "field" }, ["not", { detail: "brief" }]],
        })],
      }
    `,
    )
    await writeFile(
      resolve(root, "counter.tsx"),
      `
      import { createSignal } from "solid-js"
      export default function Counter() {
        const [count, setCount] = createSignal(0)
        return <button onClick={() => setCount(count() + 1)}>Reading counter {count()}</button>
      }
    `,
    )
    await writeFile(
      resolve(root, "content/pages/guide/field.mdx"),
      '# Field procedure\n\n<Example ref="counter" />\n',
    )
    server = await serveDev(root, { port: 0, log() {} })
    const route = new URL("guide/field/", server.url)
    await page.goto(route.href)
    await expect(page.getByRole("heading", { name: "Field procedure" })).toBeVisible()
    await expect(page.getByRole("button", { name: /Reading counter/ })).toHaveCount(0)
    await expect(page.getByText("Portable field counter")).toHaveCount(0)
    route.searchParams.set("ctx.mode", "field")
    route.searchParams.set("ctx.detail", "complete")
    await page.goto(route.href)
    const counter = page.getByRole("button", { name: "Reading counter 0" })
    await expect(counter).toBeVisible()
    await counter.click()
    await expect(page.getByRole("button", { name: "Reading counter 1" })).toBeVisible()
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

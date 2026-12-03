import { expect, test } from "@playwright/test"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { promisify } from "node:util"
import { serveDev } from "../packages/cli/src/dev.ts"
import { serveSite } from "../packages/site/src/site-server.ts"

const cli = resolve("packages/cli/dist/cli.js")
const build = (root: string, ...args: string[]) =>
  promisify(execFile)(process.execPath, [cli, "build", "--root", root, ...args])

async function fixture(files: Record<string, string>) {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/native-solid-"))
  for (const [path, text] of Object.entries(files)) {
    const target = resolve(root, path)
    await mkdir(resolve(target, ".."), { recursive: true })
    await writeFile(target, text)
  }
  return root
}

test("Solid native routes publish coherent semantic and HTML views, hydrate one route and clean up on soft navigation", async ({
  browser,
  page,
}) => {
  test.setTimeout(200_000)
  const root = await fixture({
    "package.json": '{"type":"module"}',
    "content/pages/guide/start.md":
      "# Start\n\nVisit [the counter](/guide/counter/) or [the static view](/guide/static/).\n",
    "content/pages/guide/_parts/label.ts": 'export const label = "Native counter"',
    "content/pages/guide/_parts/static.css": ".native-fixture { color: rgb(12, 34, 56); }",
    "content/pages/guide/_parts/emblem.svg":
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="6"/></svg>',
    "content/pages/guide/static.tsx": `
      import "./_parts/static.css"
      export const meta = { title: "Static view" }
      export const layout = false
      export const projection = { markdown: "Static-native fallback." }
      export default function Page() { return <h1 class="native-fixture">Static native fixture</h1> }
    `,
    "content/pages/guide/full.tsx": `
      export const layout = "full"
      export default function Page() { return <h1>Full native layout</h1> }
    `,
    "content/pages/guide/custom.tsx": `
      import type { DocsLayoutProps } from "@docs-sdk-dev/solid/theme"
      export function Layout({ regions }: DocsLayoutProps) { return <div data-custom-layout>{regions.article()}</div> }
      export default function Page() { return <h1>Custom native layout</h1> }
    `,
    "content/pages/guide/counter.tsx": `
      import { createSignal, onCleanup } from "solid-js"
      import { content } from "@docs-sdk-dev/core/content"
      import { Content, type NativePageProps } from "@docs-sdk-dev/solid"
      import { Button } from "@ui-sdk/solid/button"
      import { label } from "./_parts/label"
      import emblem from "./_parts/emblem.svg?url"
      export const meta = { title: "Counter", description: "A hybrid native view" }
      export const interactive = true
      export const body = content.group([
        content.heading("Counter instructions"),
        content.paragraph("Run the counter locally before publishing."),
      ])
      export default function View({ document }: NativePageProps) {
        const [value, update] = createSignal(0)
        onCleanup(() => {
          if (typeof window !== "undefined") window.document.documentElement.dataset.nativeDisposed = "true"
        })
        return <div><h1>{document.title}</h1><img src={emblem} alt="Counter emblem" /><Content content={body} />
          <Content content={content.paragraph("An extra display fragment.")} />
          <Button onClick={() => update(value() + 1)}>{label}: {value()}</Button>
          <a href="/guide/start/">Return to Start</a></div>
      }
    `,
  })
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  let ssr: Awaited<ReturnType<typeof serveSite>> | undefined
  const devLog: string[] = []
  const withoutJs = await browser.newContext({ javaScriptEnabled: false })
  try {
    await build(root, "--ssr")
    const sitePath = resolve(root, "dist/site")
    const html = await readFile(resolve(sitePath, "guide/counter/index.html"), "utf8")
    expect(html).toContain('id="counter-instructions"')
    expect(html).toContain("A hybrid native view")
    expect(await readFile(resolve(sitePath, "content/guide/counter/index.md"), "utf8")).toContain(
      "Run the counter locally",
    )
    expect(await readFile(resolve(sitePath, "search.json"), "utf8")).toContain(
      "counter-instructions",
    )
    const plain = await readFile(resolve(sitePath, "guide/start/index.html"), "utf8")
    expect(plain).not.toContain("data-docs-native-module")
    expect(plain).not.toContain("data-docs-native-style")
    expect(await readFile(resolve(sitePath, "guide/full/index.html"), "utf8")).toContain(
      'data-layout="full"',
    )
    expect(await readFile(resolve(sitePath, "guide/custom/index.html"), "utf8")).toContain(
      "data-custom-layout",
    )
    ssr = await serveSite(root, { port: 0 })
    expect(
      await fetch(new URL("/guide/counter/", ssr.url)).then((result) => result.text()),
    ).toContain("Run the counter locally")
    await ssr.close()
    ssr = undefined
    server = await serveDev(root, {
      port: 0,
      log(line) {
        devLog.push(line)
      },
    })
    expect(devLog).toContainEqual(expect.stringMatching(/^Built 5 pages in /))
    const counter = new URL("/guide/counter/", server.url).href
    const staticPage = await withoutJs.newPage()
    await staticPage.goto(counter)
    await expect(staticPage.getByRole("heading", { name: "Counter instructions" })).toBeVisible()
    await expect(staticPage.getByRole("button", { name: "Native counter: 0" })).toBeVisible()
    await expect
      .poll(() =>
        staticPage
          .getByRole("img", { name: "Counter emblem" })
          .evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBe(16)
    await staticPage.goto(new URL("/guide/static/", server.url).href)
    await expect(staticPage.getByRole("heading", { name: "Static native fixture" })).toHaveCSS(
      "color",
      "rgb(12, 34, 56)",
    )
    await expect(staticPage.locator("[data-docs-layout]")).toHaveCount(0)
    await expect(staticPage.locator("[data-docs-native-module]")).toHaveCount(0)

    const errors: string[] = []
    const requested: string[] = []
    page.on("request", (request) => requested.push(new URL(request.url()).pathname))
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    await page.goto(new URL("/guide/start/", server.url).href)
    await expect(page.getByRole("heading", { name: "Start" })).toBeVisible()
    expect(
      requested.some((path) => /\/assets\/(?:native-client|counter)-[^/]+\.js$/.test(path)),
    ).toBe(false)
    await page.addInitScript(() =>
      document.addEventListener("readystatechange", () => {
        if (document.readyState === "interactive")
          Reflect.set(
            window,
            "unhydratedButton",
            document.querySelector("[data-docs-native-module] button"),
          )
      }),
    )
    await page.goto(counter)
    const button = page.getByRole("button", { name: /Native counter/ })
    await expect(button).toHaveText("Native counter: 0")
    await expect
      .poll(async () => {
        if ((await button.innerText()) === "Native counter: 0") await button.click()
        return button.innerText()
      })
      .toBe("Native counter: 1")
    expect(requested.some((path) => /\/assets\/native-client-[^/]+\.js$/.test(path))).toBe(true)
    expect(
      await button.evaluate((element) => element === Reflect.get(window, "unhydratedButton")),
    ).toBe(true)
    await expect(page.getByText("An extra display fragment.")).toBeVisible()
    await page.getByRole("link", { name: "Return to Start" }).click()
    await expect(page).toHaveURL(/\/guide\/start\/$/)
    await expect(page.locator("html")).toHaveAttribute("data-native-disposed", "true")
    await page.getByRole("link", { name: "the counter", exact: true }).click()
    await expect(page).toHaveURL(/\/guide\/counter\/$/)
    await expect
      .poll(async () => {
        if ((await button.innerText()) === "Native counter: 0") await button.click()
        return button.innerText()
      })
      .toBe("Native counter: 1")
    await expect(page.getByRole("heading", { name: "Counter instructions" })).toBeVisible()
    await writeFile(
      resolve(root, "content/pages/guide/_parts/label.ts"),
      'export const label = "Updated counter"',
    )
    await expect
      .poll(() => readFile(resolve(sitePath, "guide/counter/index.html"), "utf8"), {
        timeout: 60_000,
      })
      .toContain("Updated counter")
    await expect(page.getByRole("button", { name: "Updated counter: 0" })).toBeVisible({
      timeout: 30_000,
    })
    expect(errors).toEqual([])
  } catch (error) {
    if (!devLog.length) throw error
    throw new Error("Native Site development log:\n" + devLog.join("\n"), { cause: error })
  } finally {
    await page.close()
    await withoutJs.close()
    await ssr?.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("Solid rejects native browser code importing server modules and hybrid views with hidden semantic body", async () => {
  test.setTimeout(60_000)
  const root = await fixture({
    "package.json": '{"type":"module"}',
    "content/pages/guide/_parts/private.server.ts": "export const hidden = 'server import'",
    "content/pages/guide/demo.tsx": `
      import { hidden } from "./_parts/private.server"
      export const interactive = true
      export default function Page() { return <h1>{hidden}</h1> }
    `,
  })
  try {
    await expect(build(root)).rejects.toThrow(
      /interactive native page imports a server-only module/i,
    )
    await writeFile(
      resolve(root, "content/pages/guide/demo.tsx"),
      `
      import {content} from "@docs-sdk-dev/core/content"
      import type {NativePageProps} from "@docs-sdk-dev/solid"
      export const body = content.group([content.heading("Visible title")])
      export default function Page(props: NativePageProps) { return <div hidden>{props.children}</div> }
    `,
    )
    await expect(build(root)).rejects.toThrow(/Render the published semantic body once, visibly/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

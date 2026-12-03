import { expect, test } from "@playwright/test"
import { createServer, type ViteDevServer } from "vite"
import { createRequestContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import { createDimensionBehavior } from "@docs-sdk-dev/web/dimension"
import { contextDimensionBindings } from "@docs-sdk-dev/web/context-bridge"
import { preferenceContract, preferenceManifest } from "./fixtures/persistence-context.ts"

let server: ViteDevServer
let origin: string

test.beforeAll(async () => {
  server = await createServer({
    configFile: false,
    optimizeDeps: { entries: ["tests/fixtures/persistence-browser.ts"] },
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
    plugins: [
      {
        name: "persistence-request-host",
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const url = new URL(req.url ?? "/", "http://localhost")
            if (!url.pathname.startsWith("/persistence/")) return next()
            const [, , project, account, edition = "en"] = url.pathname.split("/")
            if (
              !project ||
              !["a", "b"].includes(project) ||
              !["", "one", "two", "guest"].includes(account ?? "") ||
              !["en", "fr"].includes(edition)
            )
              return next()
            try {
              const dimensions = createDimensionBehavior(preferenceManifest)
              const page = preferenceManifest.documents.find(
                (page) => page.identity.dimensions.locale === edition,
              )!
              const bindings = contextDimensionBindings(
                preferenceContract,
                dimensions.runtime.registry.definitions(page.identity),
              )
              dimensions.dispose()
              const snapshot = await createRequestContextSnapshot(preferenceContract, {
                projectId: project,
                account: account && account !== "guest" ? account : undefined,
                bindings,
                edition: page.identity.dimensions,
                cookie: req.headers.cookie,
                url,
              })
              res.setHeader("Content-Type", "text/html; charset=utf-8")
              res.setHeader("Cache-Control", "private, no-store")
              const displays = Object.entries(snapshot.values)
                .map(([key, value]) => `<output id="${key}">${value}</output>`)
                .join("")
              res.end(`<!doctype html><html><body data-project="${project}" data-account="${account === "guest" ? "" : (account ?? "")}" data-edition="${edition}">
                ${displays}
                <output id="dimension-accent"></output><output id="dimension-locale"></output>
                <button data-dimension="accent:red">Header red</button>
                <button data-dimension="locale:en">English edition</button>
                <button data-choice="accent:red">Red</button>
                <button data-choice="accent:green">Green</button>
                <button data-choice="accent">Reset accent</button>
                <button data-choice="density:compact">Compact</button>
                <button data-choice="density">Reset density</button>
                <button data-choice="view:expanded">Expanded</button>
                <button id="dispose">Dispose</button>
                <script type="application/json" id="initial-context">${JSON.stringify(snapshot).replaceAll("<", "\\u003c")}</script>
                <script type="module" src="/tests/fixtures/persistence-browser.ts"></script>
              </body></html>`)
            } catch (error) {
              next(error)
            }
          })
        },
      },
    ],
  })
  await server.listen()
  origin = server.resolvedUrls!.local[0]!
})

test.afterAll(async () => {
  await server?.close()
})

test("local choices synchronize across tabs while explicit links remain local to their tab", async ({
  context,
  page,
}) => {
  const url = new URL("/persistence/a/", origin).href
  await page.goto(url)
  const linked = await context.newPage()
  const following = await context.newPage()
  await linked.goto(url + "?ctx.accent=green#reading")
  await following.goto(url)
  await expect(linked.locator("body")).toHaveAttribute("data-ready", "true")
  await expect(following.locator("body")).toHaveAttribute("data-ready", "true")
  await expect(following.locator("#accent")).toHaveText("blue")
  await expect(linked.locator("#accent")).toHaveText("green")
  await page.getByRole("button", { name: "Red", exact: true }).click()
  await expect(following.locator("#accent")).toHaveText("red")
  await expect(following).toHaveURL(url)
  await expect(linked.locator("#accent")).toHaveText("green")
  await expect(linked).toHaveURL(url + "?ctx.accent=green#reading")
  await linked.getByRole("button", { name: "Red", exact: true }).click()
  await expect(linked).toHaveURL(url + "?ctx.accent=red#reading")
  await page.getByRole("button", { name: "Reset accent" }).click()
  await expect(following.locator("#accent")).toHaveText("blue")
  await expect(following).toHaveURL(url)
  await expect(linked.locator("#accent")).toHaveText("red")
  await linked.goto(url)
  await expect(linked.locator("body")).toHaveAttribute("data-ready", "true")
  await following.getByRole("button", { name: "Dispose" }).click()
  await page.getByRole("button", { name: "Green" }).click()
  await expect(linked.locator("#accent")).toHaveText("green")
  await expect(following.locator("#accent")).toHaveText("blue")
})

test("cookie preferences reach request HTML, survive hydration and preserve account isolation", async ({
  context,
  page,
  browser,
}) => {
  const url = new URL("/persistence/a/one", origin).href
  const otherAccount = await context.newPage()
  await otherAccount.goto(new URL("/persistence/a/two", origin).href)
  await expect(otherAccount.locator("#density")).toHaveText("normal")
  const sameAccount = await context.newPage()
  await sameAccount.goto(url)
  await expect(sameAccount.locator("body")).toHaveAttribute("data-ready", "true")
  await page.goto(url)
  await page.getByRole("button", { name: "Compact" }).click()
  await expect(sameAccount.locator("#density")).toHaveText("compact")
  await expect(otherAccount.locator("#density")).toHaveText("normal")
  const response = await context.request.get(url + "?ctx.audience=staff")
  expect(response.headers()["cache-control"]).toBe("private, no-store")
  expect(await response.text()).toContain('<output id="density">compact</output>')
  expect(await response.text()).toContain('<output id="audience">public</output>')
  const fresh = await browser.newContext()
  try {
    const response = await fresh.request.get(url)
    expect(await response.text()).toContain('<output id="density">normal</output>')
  } finally {
    await fresh.close()
  }
  await page.reload()
  await expect(page.locator("#density")).toHaveAttribute("data-hydrated", "compact")
  await expect(page.locator("#density")).toHaveText("compact")
  await expect(page).toHaveURL(url)
  await page.getByRole("button", { name: "Reset density" }).click()
  await expect(sameAccount.locator("#density")).toHaveText("normal")
  expect((await context.cookies()).filter(({ name }) => name.startsWith("docs-sdk-"))).toEqual([])
})

test("session storage stays tab-local and known legacy records migrate to stable project keys", async ({
  context,
  page,
}) => {
  const url = new URL("/persistence/a/", origin).href
  await context.addInitScript(() => {
    if (!localStorage.getItem("seeded")) {
      localStorage.setItem("docs-context:accent", JSON.stringify("green"))
      localStorage.setItem("seeded", "true")
    }
  })
  const otherProject = await context.newPage()
  await otherProject.goto(new URL("/persistence/b/", origin).href)
  await expect(otherProject.locator("body")).toHaveAttribute("data-ready", "true")
  await expect(otherProject.locator("#accent")).toHaveText("blue")
  expect(
    await otherProject.evaluate(() => localStorage.getItem("docs-context:accent")),
  ).not.toBeNull()
  await page.goto(url)
  await expect(page.locator("#accent")).toHaveText("green")
  expect(await page.evaluate(() => localStorage.getItem("docs-context:accent"))).toBeNull()
  await page.getByRole("button", { name: "Expanded" }).click()
  await page.reload()
  await expect(page.locator("#view")).toHaveText("expanded")
  await expect(page.locator("#accent")).toHaveText("green")
  const tab = await context.newPage()
  await tab.goto(url)
  await expect(tab.locator("#accent")).toHaveText("green")
  await expect(tab.locator("#view")).toHaveText("simple")
})

test("the Dimension header shares Context state and remembered locale leaves explicit editions in place", async ({
  context,
  page,
}) => {
  const english = new URL("/persistence/a/guest/en", origin).href
  const french = new URL("/persistence/a/guest/fr", origin).href
  await page.addInitScript(() => {
    if (localStorage.getItem("dimension-legacy-seeded")) return
    localStorage.setItem("docs:/persistence/:project:accent", "green")
    localStorage.setItem("dimension-legacy-seeded", "true")
  })
  await page.goto(english)
  await expect(page.locator("#dimension-accent")).toHaveText("green")
  await expect(page.locator("#accent")).toHaveText("green")
  const readingFrench = await context.newPage()
  await readingFrench.goto(french)
  await expect(readingFrench.locator("#dimension-locale")).toHaveText("fr")
  await expect(readingFrench.locator("#locale")).toHaveText("fr")
  await page.getByRole("button", { name: "Header red" }).click()
  await expect(page.locator("#accent")).toHaveText("red")
  await expect(readingFrench.locator("#accent")).toHaveText("red")
  await page.getByRole("button", { name: "English edition" }).click()
  await expect(page).toHaveURL(english)
  await expect(readingFrench).toHaveURL(french)
  await expect(readingFrench.locator("#dimension-locale")).toHaveText("fr")
  await expect(readingFrench.locator("#locale")).toHaveText("fr")
  expect(
    await page.evaluate(() => localStorage.getItem("docs:/persistence/:project:accent")),
  ).toBeNull()
  const records = await page.evaluate(() =>
    Object.keys(localStorage).filter((key) => key.startsWith("docs:v1:")),
  )
  expect(records).toHaveLength(2)
  expect(records.every((key) => key.includes("project:"))).toBe(true)
})

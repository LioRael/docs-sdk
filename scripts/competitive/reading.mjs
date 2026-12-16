/** Drive both production sites with the same task assertions. Pass the directory printed by reading-setup.mjs. */
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createServer } from "node:http"
import { readFile, writeFile } from "node:fs/promises"
import { extname, join, resolve, sep } from "node:path"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"
import { chromium } from "@playwright/test"

if (!process.argv[2]) throw new Error("Pass the directory printed by reading-setup.mjs")
const root = resolve(process.argv[2])
const staticRoot = join(root, "site/dist/site")
/** @type {Record<string, string>} */
const mime = {
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".html": "text/html",
  ".woff2": "font/woff2",
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost"),
    path = decodeURIComponent(url.pathname)
  const file = resolve(staticRoot, "." + path + (path.endsWith("/") ? "index.html" : ""))
  if (!file.startsWith(staticRoot + sep)) {
    res.writeHead(404).end()
    return
  }
  try {
    const bytes = await readFile(file)
    res
      .writeHead(200, { "content-type": mime[extname(file)] ?? "application/octet-stream" })
      .end(bytes)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, "127.0.0.1")
await once(server, "listening")
const site = "http://127.0.0.1:" + server.address().port
const next = spawn(
  join(root, "fumadocs/node_modules/.bin/next"),
  ["start", "--hostname", "127.0.0.1", "--port", "0"],
  {
    cwd: join(root, "fumadocs"),
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  },
)
let browser
try {
  const fuma = await /** @type {Promise<string>} */ (
    new Promise((resolve, reject) => {
      let text = ""
      next.stdout.on("data", (buf) => {
        text += buf.toString()
        const url = text.match(/http:\/\/127\.0\.0\.1:\d+/)
        if (url) resolve(url[0])
      })
      next.once("error", reject)
      next.once("exit", (code) => reject(new Error("Next exited " + code)))
    })
  )
  for (let tries = 0; ; tries++) {
    try {
      const res = await fetch(fuma + "/docs/overview")
      if (res.ok) break
    } catch {}
    if (tries > 100) throw new Error("Next production server did not become ready")
    await delay(100)
  }
  browser = await chromium.launch()
  const measurements = []
  for (let trial = 1; trial <= 3; trial++) {
    for (const [name, base, prefix] of [
      ["fumadocs", fuma, "/docs/"],
      ["site", site, "/guide/"],
    ]) {
      for (const width of [1280, 390]) {
        const mobile = width === 390
        const context = await browser.newContext({
          viewport: { width, height: mobile ? 844 : 900 },
          hasTouch: mobile,
          isMobile: mobile,
          permissions: ["clipboard-read", "clipboard-write"],
        })
        const page = await context.newPage()
        page.setDefaultTimeout(5000)
        /** @param {string} id */
        const path = (id) => base + prefix + id.toLowerCase() + (name === "site" ? "/" : "")
        /** @type {{ task: string, passed: boolean, ms?: number, error?: string }[]} */
        const rows = []
        /** @param {string} id */
        const go = async (id) => {
          await page.goto(path(id))
          await page.getByRole("heading", { name: id, exact: true }).waitFor()
        }
        /**
         * @param {string} label
         * @param {string} initial
         * @param {() => Promise<void>} work
         */
        async function task(label, initial, work) {
          await go(initial)
          const start = performance.now()
          try {
            await work()
            rows.push({ task: label, passed: true, ms: Math.round(performance.now() - start) })
          } catch (error) {
            rows.push({ task: label, passed: false, error: String(error).slice(0, 450) })
            console.error(
              name,
              width,
              label,
              String(error).slice(0, 450),
              await page.locator("body").ariaSnapshot(),
            )
          }
        }
        /** @param {import("@playwright/test").Locator} loc */
        const visible = (loc) => loc.filter({ visible: true }).first()
        await task("navigate", "Overview", async () => {
          const entry = page.getByRole("link", { name: "Recovery", exact: true })
          if (mobile && !(await visible(entry).isVisible())) {
            await visible(
              page.getByRole("button", { name: /open sidebar|toggle sidebar|menu/i }),
            ).click()
          }
          await visible(entry).click()
          await page.getByRole("heading", { name: "Recovery", exact: true }).waitFor()
        })
        await task("find", "Maintenance", async () => {
          await visible(page.getByRole("button", { name: /search/i })).click()
          const input = visible(
            page
              .getByRole("combobox")
              .or(page.getByRole("textbox").or(page.getByRole("searchbox"))),
          )
          await input.pressSequentially("retry window", { delay: 80 })
          const match = visible(
            page
              .getByRole("option")
              .or(page.getByRole("dialog").getByRole("link"))
              .filter({ hasText: /Recovery|Retry window/i }),
          )
          await match.click()
          await page
            .getByText("The retry window lasts 45 seconds.", { exact: true })
            .first()
            .waitFor()
        })
        await task("copy", "Recovery", async () => {
          const code = page.getByText("relay replay --safe", { exact: true }).first()
          if (mobile) await code.tap()
          else await code.hover()
          await visible(page.getByRole("button", { name: /copy (text|code)|^copy$/i })).click()
          await page.waitForFunction(
            async () => (await navigator.clipboard.readText()).trim() === "relay replay --safe",
          )
        })
        await task("permalink", "Recovery", async () => {
          const heading = page.getByRole("heading", { name: "Replay command", exact: true })
          const links = page.locator('a[href$="#replay-command"]')
          if (!(await visible(links).isVisible())) {
            if (!mobile) await heading.hover()
            const name = /on this page|table of contents/i
            const toc = visible(
              page
                .getByRole("button", { name })
                .or(page.locator("summary").filter({ hasText: name })),
            )
            if (!(await visible(links).isVisible()) && (await toc.isVisible())) await toc.click()
          }
          const link = visible(links)
          await link.click()
          await page.waitForFunction(() => location.hash === "#replay-command")
          const shared = await context.newPage()
          await shared.goto(page.url())
          assert.equal(await shared.locator(":target").getAttribute("id"), "replay-command")
          assert.match(await shared.locator("h2:target").innerText(), /^Replay command(?:\s|$)/)
          await shared.close()
        })
        measurements.push({ trial, name, width, rows })
        await context.close()
      }
    }
  }
  await writeFile(join(root, "reading.json"), JSON.stringify(measurements, null, 2))
  console.log(
    JSON.stringify(
      {
        chromium: browser.version(),
        setup: /** @type {unknown} */ (JSON.parse(await readFile(join(root, "setup.json")))),
        measurements,
      },
      null,
      2,
    ),
  )
} finally {
  await browser?.close()
  next.kill()
  server.close()
}

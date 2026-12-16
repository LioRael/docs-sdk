import { expect, test, type Page } from "@playwright/test"
import { createServer, request } from "node:http"
import { fork } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { build } from "vite"
import { join, resolve } from "node:path"

async function focusAtEnd(page: Page) {
  const editor = page.getByRole("textbox")
  await editor.focus()
  await editor.evaluate((element) => {
    const selection = window.getSelection()!
    selection.selectAllChildren(element)
    selection.collapseToEnd()
  })
}

async function appendText(page: Page, text: string) {
  await focusAtEnd(page)
  await page.keyboard.insertText(text)
}

test("built editors recover committed Chinese input after a host restart and isolate pending steps in a new window", async ({
  browser,
}) => {
  test.setTimeout(60000)
  const dir = await mkdtemp(join(tmpdir(), "docs-sdk-reconnect-"))
  const output = join(dir, "web")
  await build({
    root: resolve("examples/editor"),
    configFile: resolve("examples/editor/vite.config.ts"),
    build: { outDir: output },
    logLevel: "error",
  })
  let stop: (() => Promise<void>) | undefined
  async function start() {
    const child = fork("tests/fixtures/editor-room-server.mjs", [], {
      execArgv: ["--experimental-sqlite"],
      env: {
        ...process.env,
        DOCS_EDITOR_DRAFT_DB: join(dir, "draft.sqlite"),
        DOCS_EDITOR_PREVIEW_DIR: output,
      },
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    })
    const exited = once(child, "exit")
    stop = async () => {
      child.kill("SIGKILL")
      await exited
    }
    const url = await Promise.race([
      once(child, "message").then(([url]) => new URL(String(url))),
      exited.then(() => {
        throw new Error("Editor host exited before listening.")
      }),
    ])
    return url.port
  }

  let port = await start()
  // Keep the HTTP origin off localhost while routing every test request back to the fixture.
  let dropAcknowledgement = false
  const proxy = createServer((incoming, outgoing) => {
    const url = new URL(incoming.url!, "http://editor.test")
    if (url.hostname !== "editor.test") {
      outgoing.writeHead(404).end()
      return
    }
    const upstream = request(
      {
        hostname: "127.0.0.1",
        port,
        path: url.pathname + url.search,
        method: incoming.method,
        headers: { ...incoming.headers, host: "127.0.0.1:" + port },
      },
      (response) => {
        if (
          dropAcknowledgement &&
          incoming.method === "POST" &&
          url.pathname === "/draft" &&
          response.statusCode === 200
        ) {
          dropAcknowledgement = false
          response.resume()
          outgoing.writeHead(502).end()
          return
        }
        outgoing.writeHead(response.statusCode!, response.headers)
        response.pipe(outgoing)
      },
    )
    upstream.on("error", () => outgoing.writeHead(502).end())
    incoming.pipe(upstream)
  })
  const listening = once(proxy, "listening")
  proxy.listen(0, "127.0.0.1")
  await listening
  const endpoint = proxy.address()
  if (!endpoint || typeof endpoint === "string") throw new Error("Missing proxy port.")
  const options = { proxy: { server: "http://127.0.0.1:" + endpoint.port } }
  const page = await browser.newPage(options)
  const peer = await browser.newPage(options)
  try {
    const address = "http://editor.test/network.html"
    const [response] = await Promise.all([page.goto(address), peer.goto(address)])
    expect(await response?.text()).toMatch(/src="\/assets\/network-[^"]+\.js"/)
    expect(response?.status(), await page.locator("body").innerText()).toBe(200)
    expect(await page.evaluate(() => window.isSecureContext)).toBe(false)
    await expect(page.getByRole("status")).toHaveText("Ready")
    await expect(peer.getByRole("status")).toHaveText("Ready")
    const editor = page.getByRole("textbox")
    const opening = "The garden is open."
    const composed = opening + " 時間"
    await focusAtEnd(page)
    const ime = await page.context().newCDPSession(page)
    const compose = (text: string) =>
      ime.send("Input.imeSetComposition", {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      })
    try {
      await compose(" shijian")
      await compose(" 時間")
      await expect(editor).toHaveText(composed)
      await ime.send("Input.insertText", { text: " 時間" })
      await compose("候選")
      await expect(editor).toContainText("候選")
      await compose("")
      await expect(editor).toHaveText(composed)
    } finally {
      await ime.detach()
    }
    const sync = page.getByRole("button", { name: "Sync draft" })
    dropAcknowledgement = true
    const originalPost = page.waitForRequest(
      (request) => request.method() === "POST" && request.url().endsWith("/draft"),
    )
    await sync.click()
    const originalClient = ((await originalPost).postDataJSON() as { client: string }).client
    await expect(page.getByRole("status")).toHaveText("Draft update failed.")
    expect(dropAcknowledgement).toBe(false)
    await stop!()
    await appendText(page, " Offline.")
    port = await start()
    const opened = page.waitForEvent("popup")
    await page.evaluate(() => {
      window.open(location.href, "_blank")
    })
    const popup = await opened
    try {
      expect(await popup.evaluate(() => !!window.opener)).toBe(true)
      await expect(popup.getByRole("status")).toHaveText("Ready")
      await expect(popup.getByRole("textbox")).toHaveText(composed)
      await appendText(popup, " Separate tab.")
      await popup.reload()
      await expect(popup.getByRole("status")).toHaveText("Recovered local edits")
      const popupPost = popup.waitForRequest(
        (request) => request.method() === "POST" && request.url().endsWith("/draft"),
      )
      await popup.getByRole("button", { name: "Sync draft" }).click()
      expect((await popupPost).postDataJSON().client).not.toBe(originalClient)
      await expect(popup.getByRole("status")).toHaveText("Synced")
      await expect(editor).toHaveText(composed + " Offline.")
    } finally {
      await popup.close()
    }
    await page.evaluate(() => {
      // Previous builds saved checkpoints without a version or history marker.
      const key = "docs-sdk:network-draft:" + location.pathname
      const saved = JSON.parse(sessionStorage.getItem(key)!) as { schemaVersion?: number }
      delete saved.schemaVersion
      sessionStorage.setItem(key, JSON.stringify(saved))
      history.replaceState(null, "")
    })
    await page.route("**/draft", (route) => route.abort("internetdisconnected"))
    await page.reload()
    await expect(page.getByRole("status")).toHaveText("Recovered local edits")
    await expect(editor).toHaveText(composed + " Offline.")
    await page.unroute("**/draft")
    await sync.click()
    await expect(page.getByRole("status")).toHaveText("Synced")
    const peerSync = peer.getByRole("button", { name: "Sync draft" })
    await peerSync.click()
    await expect(peer.getByRole("textbox")).toHaveText(await editor.innerText())
    await appendText(peer, " Second edit.")
    await peerSync.click()
    await expect(peer.getByRole("status")).toHaveText("Synced")
    await page.reload()
    await expect(page.getByRole("status")).toHaveText("Ready")
    await expect(editor).toHaveText(composed + " Separate tab. Offline. Second edit.")
  } finally {
    await Promise.all([peer.close(), page.close()])
    proxy.closeAllConnections()
    await new Promise<void>((done) => proxy.close(() => done()))
    await stop?.()
    await rm(dir, { recursive: true, force: true })
  }
})

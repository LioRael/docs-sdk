import { test, expect } from "@playwright/test"
import { createServer } from "node:http"
import { once } from "node:events"
import { createHash } from "node:crypto"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { openPinnedReader } from "@docs-sdk-dev/reader"
import { compile as compileTailwind } from "tailwindcss"
import { operations } from "../packages/cli/src/operations.ts"
import { serveDev } from "../packages/cli/src/dev.ts"

test("the Notion Button guide keeps its identity, bound commands and selected executable across six reader tasks", async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(100_000)
  page.setDefaultTimeout(8000)
  const pageId = "00000000000000000000000000000001",
    parent = "00000000000000000000000000000002",
    child = "00000000000000000000000000000003"
  const sibling = "00000000000000000000000000000004"
  let title = "Button API",
    body = "Use the primary Button.",
    calls = 0
  const upstream = createServer((req, res) => {
    calls++
    expect(req.headers.authorization).toBe("Bearer recorded")
    const path = new URL(req.url!, "http://localhost").pathname
    const span = (text: string) => ({ type: "text", plain_text: text, text: { content: text } })
    const data =
      path === "/v1/pages/" + sibling
        ? {
            object: "page",
            id: sibling,
            properties: { title: { type: "title", title: [span("Sibling")] } },
          }
        : path === "/v1/pages/" + pageId
          ? {
              object: "page",
              id: pageId,
              properties: { title: { type: "title", title: [span(title)] } },
            }
          : {
              object: "list",
              has_more: false,
              next_cursor: null,
              results: path.includes(sibling)
                ? []
                : path.includes(parent)
                  ? [
                      {
                        object: "block",
                        id: child,
                        type: "paragraph",
                        has_children: false,
                        paragraph: { rich_text: [span(body)] },
                      },
                    ]
                  : [
                      {
                        object: "block",
                        id: parent,
                        type: "bulleted_list_item",
                        has_children: true,
                        bulleted_list_item: { rich_text: [span("Notion handbook")] },
                      },
                      {
                        object: "block",
                        id: sibling,
                        type: "child_page",
                        has_children: true,
                        child_page: { title: "Sibling" },
                      },
                    ],
            }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(data))
  }).listen(0, "127.0.0.1")
  await once(upstream, "listening")
  const addr = upstream.address()
  if (!addr || typeof addr === "string") throw Error("Missing port")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/notion-button-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  const noJS = await browser.newContext({ javaScriptEnabled: false })
  try {
    await cp(resolve("tests/fixtures/notion-button"), root, { recursive: true })
    const config = resolve(root, "docs.config.ts")
    await writeFile(
      config,
      (await readFile(config, "utf8")).replace(
        "http://127.0.0.1:1",
        "http://127.0.0.1:" + addr.port,
      ),
    )
    server = await serveDev(root, { port: 0, log() {} })
    const resource = (op: string, conditions: Record<string, string>) =>
      operations
        .find((item) => item.id === op)!
        .run(
          {
            provider: "reviewed-buttons",
            id: "example:button/basic",
            context: conditions,
          } as never,
          { root },
        )
    const reviewed = { framework: "solid", review: "verified" }
    expect(await resource("resources.plan", reviewed)).toMatchObject({ status: "generatable" })
    expect(await resource("resources.materialize", reviewed)).toMatchObject({
      text: await readFile(resolve(root, "site/solid.tsx"), "utf8"),
    })
    expect(
      await resource("resources.plan", { framework: "svelte", review: "verified" }),
    ).toMatchObject({
      status: "unavailable",
    })
    const siblingBytes = await readFile(
      resolve(root, "dist/site/content/guide/sibling/index.md"),
      "utf8",
    )
    const url = new URL("/walkthrough/button/", server.url).href
    const scripts: string[] = []
    page.on("request", (r) => {
      if (r.resourceType() === "script") scripts.push(r.url())
    })
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(url).origin,
    })
    await page.goto(url)
    await expect(page.getByText("Use the primary Button.", { exact: true })).toBeVisible()
    const react = page.getByRole("button", { name: "React CSS button", exact: true }),
      vue = page.getByRole("button", { name: "Vue button", exact: true })
    await page.locator("[data-docs-example-variants]").first().scrollIntoViewIfNeeded()
    await expect(react).toBeVisible()
    await page.locator("[data-docs-example-variants]").last().scrollIntoViewIfNeeded()
    await expect(vue).toBeVisible()
    const tab = (name: string) => page.getByRole("tab", { name, exact: true })
    const commands = page.getByRole("tabpanel").filter({ has: page.locator("code") })
    await expect(commands.getByText("pnpm add @acme/button-react", { exact: true })).toHaveCount(2)
    const before = calls
    const npm = tab("npm").first()
    // Let the pointer activate the lazy hover effect before measuring the choice.
    await npm.hover()
    await expect(npm).toHaveAttribute("data-hover-indicator-target", "")
    const loaded = scripts.length
    await react.evaluate((el) => el.setAttribute("data-kept", "true"))
    await npm.click()
    await expect(commands.getByText("npm install @acme/button-react", { exact: true })).toHaveCount(
      2,
    )
    await page.bringToFront()
    await page
      .getByRole("tabpanel", { name: "npm", exact: true })
      .getByRole("button", { name: /copy/i })
      .first()
      .click()
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe("npm install @acme/button-react")
    expect(page.url()).toBe(url)
    expect(calls).toBe(before)
    const choiceScripts = scripts.length - loaded,
      choiceRequests = calls - before
    expect(scripts.slice(loaded)).toEqual([])
    await expect(react).toHaveAttribute("data-kept", "true")
    await tab("tailwind").click()
    await page.locator("[data-docs-example-variants]").first().scrollIntoViewIfNeeded()
    const utility = page.getByRole("button", { name: "React utility button", exact: true })
    await expect(utility).toBeVisible()
    await expect(utility).toHaveCSS("border-radius", "37px")
    const tailwind = await compileTailwind(
      await readFile(resolve(root, "site/utilities.css"), "utf8"),
    )
    expect(await readFile(resolve(root, "dist/site/notion-demo/button-tailwind.css"), "utf8")).toBe(
      tailwind.build(["rounded-[37px]"]),
    )
    await expect(
      page.getByText("Effective Button: react @acme/button", { exact: true }),
    ).toBeVisible()
    const previewFrame = page.locator("[data-docs-example-frame]").filter({ has: utility })
    await previewFrame.getByRole("tab", { name: "Code", exact: true }).click()
    const frame = page.locator("[data-docs-example-frame]").filter({
      has: page.getByRole("tabpanel", { name: "Code", exact: true }),
    })
    const source = frame.getByRole("tabpanel", { name: "Code", exact: true })
    const file = frame.getByRole("combobox", { name: "Example source" })
    await expect(file).toHaveText("react-tailwind.tsx")
    await expect(source.locator("code")).toContainText("React utility button")
    const copy = frame.getByRole("button", { name: "Copy", exact: true })
    await copy.click()
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(await readFile(resolve(root, "site/react-tailwind.tsx"), "utf8"))
    await file.focus()
    await page.keyboard.press("Enter")
    await page.getByRole("option", { name: "utilities.css", exact: true }).click()
    await expect(file).toHaveText("utilities.css")
    await expect(source.locator("pre[data-highlighted] code")).toContainText("@")
    await expect(source.locator("code")).toHaveCount(1)
    await copy.click()
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(await readFile(resolve(root, "site/utilities.css"), "utf8"))
    await tab("solid").click()
    await expect(
      page.getByRole("tabpanel", { name: "Code", exact: true }).locator("code"),
    ).toContainText("Solid button")
    await expect(frame.getByText("solid.tsx", { exact: true })).toBeVisible()
    await expect(file).toHaveCount(0)
    const selectedExample = page.locator("[data-docs-example-frame]").filter({
      has: page.getByRole("tabpanel", { name: "Code", exact: true }),
    })
    await selectedExample.getByRole("tab", { name: "Preview", exact: true }).click()
    await expect(page.getByRole("button", { name: "Solid button", exact: true })).toBeVisible()
    await expect(vue).toBeVisible()
    await expect(commands.getByText("npm install @acme/button-solid", { exact: true })).toHaveCount(
      2,
    )
    await expect(
      page.getByText("Effective Button: solid @acme/button", { exact: true }),
    ).toBeVisible()
    await tab("svelte").click()
    await expect(page.getByRole("status").filter({ hasText: "Example unavailable" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Solid button", exact: true })).toHaveCount(0)
    await tab("css").click()
    await tab("react").click()
    await page.locator("[data-docs-example-frame]").first().scrollIntoViewIfNeeded()
    await expect(react).toBeVisible()
    await expect(vue).toBeVisible()
    await page.evaluate(() => {
      window.addEventListener(
        "dispose-button-react",
        () => document.body.setAttribute("data-react-disposed", "true"),
        {
          once: true,
        },
      )
    })
    await tab("solid").click()
    await tab("react").click()
    await page.locator("[data-docs-example-frame]").first().scrollIntoViewIfNeeded()
    await expect(page.locator("body")).toHaveAttribute("data-react-disposed", "true")
    await expect(react).toBeVisible()
    await expect(page.getByRole("button", { name: "Solid button", exact: true })).toHaveCount(0)
    expect(calls).toBe(before)
    // A normal dev rebuild reads the new nested Notion block and the changed local module.
    const build = server.next()
    title = "Renamed Button API"
    body = "Updated nested instructions."
    const module = resolve(root, "site/react.tsx")
    const css = resolve(root, "site/button.css")
    const beforeModule = await readFile(module, "utf8"),
      beforeCss = await readFile(css, "utf8")
    await Promise.all([
      writeFile(module, beforeModule.replace("React CSS button", "Updated React CSS button")),
      writeFile(css, beforeCss.replace("3px", "7px")),
    ])
    expect((await build).type).toBe("built")
    expect(await readFile(resolve(root, "dist/site/content/guide/sibling/index.md"), "utf8")).toBe(
      siblingBytes,
    )
    await server.settled()
    await expect(page.getByText(body, { exact: true })).toBeVisible()
    await page.locator("[data-docs-example-variants]").first().scrollIntoViewIfNeeded()
    await expect(
      page.getByRole("button", { name: "Updated React CSS button", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Updated React CSS button", exact: true }),
    ).toHaveCSS("border-radius", "7px")
    const receipt = JSON.parse(
      await readFile(resolve(root, ".docs-sdk/snapshot.json"), "utf8"),
    ) as { inventoryRevision: string }
    const pinned = await openPinnedReader(receipt.inventoryRevision, {
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
      readBytes: (path) => readFile(resolve(root, "dist/site", path)),
    })
    expect((await pinned.reader.read({ scope: "guide", id: "button" }))?.title).toBe(title)
    const output = await pinned.reader.read({ scope: "views", id: "button" })
    expect(output?.markdown).toContain(body)
    expect(output?.markdown).toContain("pnpm add @acme/button-react")
    expect(output?.markdown).toContain("React CSS example.")
    const staticPage = await noJS.newPage()
    await staticPage.goto(url)
    await expect(
      staticPage.getByText("pnpm add @acme/button-react", { exact: true }).first(),
    ).toBeVisible()
    expect(calls).toBeGreaterThan(before)
    const evidence = test.info().outputPath("notion-button-evidence.json")
    await writeFile(
      evidence,
      JSON.stringify(
        {
          browser: browser.version(),
          route: new URL(url).pathname,
          notionRequestsBeforeChoice: before,
          scriptsBeforeChoice: loaded,
          additionalScriptsOnChoice: choiceScripts,
          additionalNotionRequestsOnChoice: choiceRequests,
          notionRequestsAfterRefresh: calls,
          inventoryRevision: receipt.inventoryRevision,
          offlineCommand: "pnpm add @acme/button-react",
          untouchedSiblingMarkdown: true,
        },
        null,
        2,
      ),
    )
    await test.info().attach("notion-button", { path: evidence, contentType: "application/json" })
  } finally {
    await noJS.close()
    await server?.close()
    upstream.closeAllConnections()
    upstream.close()
    await rm(root, { recursive: true, force: true })
  }
})

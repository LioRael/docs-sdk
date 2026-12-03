import { test, expect } from "@playwright/test"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { appendFile, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"
import { createProject } from "create-docs-sdk"

const run = promisify(execFile)

test("the generated React host serves readable SSR and activates native controls", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  const directory = await mkdtemp(join(tmpdir(), "docs-react-host-"))
  try {
    await createProject(directory, { framework: "react" })
    await symlink(resolve("node_modules"), join(directory, "node_modules"), "dir")
    await appendFile(
      join(directory, "content/pages/guide/introduction.md"),
      "\n## Installation\n\n```sh\nnpm install example\n```\n\nThe literal `</script>` remains readable after hydration.\n",
    )
    await writeFile(
      join(directory, "content/pages/guide/reading.mdx"),
      `---
dimensionDefinitions:
  inputMethod:
    kind: preference
    values: [keyboard, pointer]
    default: keyboard
---
# Reading choices

<Tabs context="inputMethod">
<Tab title="Keyboard" value="keyboard">Use the keyboard.</Tab>
<Tab title="Pointer" value="pointer">Use a pointer.</Tab>
</Tabs>
`,
    )
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", PORT: "0" }
    await run(process.execPath, [resolve("packages/cli/dist/cli.js"), "prepare-web"], {
      cwd: directory,
      env,
    })
    await run(process.execPath, ["build.mjs"], { cwd: directory, env })
    const server = spawn(process.execPath, ["server.mjs"], {
      cwd: directory,
      env,
      stdio: ["ignore", "pipe", "inherit"],
    })
    const closed = once(server, "exit")
    try {
      const lines = createInterface({ input: server.stdout })
      const [line] = await Promise.race([
        once(lines, "line") as Promise<[string]>,
        closed.then(([code]) => {
          throw new Error("The React host exited before listening: " + code)
        }),
      ])
      lines.close()
      const origin = /http:\/\/localhost:\d+/.exec(line)?.[0]
      expect(origin).toBeTruthy()
      const script = await page.request.get(origin! + "/_docs/client.js", {
        headers: { "accept-encoding": "gzip" },
      })
      expect(script.headers()["content-encoding"]).toBe("gzip")
      const uncompressed = await page.request.get(origin! + "/_docs/client.js", {
        headers: { "accept-encoding": "gzip;q=0" },
      })
      expect(uncompressed.headers()["content-encoding"]).toBeUndefined()

      const staticContext = await browser.newContext({ javaScriptEnabled: false })
      try {
        const staticPage = await staticContext.newPage()
        await staticPage.goto(origin!)
        await expect(staticPage.getByRole("heading", { name: "Introduction" })).toBeVisible()
        await expect(staticPage.locator("h2#installation")).toBeVisible()
        await staticPage.getByRole("link", { name: "Writing pages", exact: true }).last().click()
        await expect(staticPage).toHaveTitle("Writing pages")
      } finally {
        await staticContext.close()
      }

      const errors: Error[] = []
      page.on("pageerror", (error) => errors.push(error))
      page.setDefaultTimeout(10_000)
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
      await page.goto(origin!)
      await expect(page.locator("article p code").last()).toHaveText("</script>")
      await page.getByRole("button", { name: "Copy code" }).click()
      await expect(page.getByRole("button", { name: "Copied" })).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe("npm install example")
      await page.getByRole("button", { name: "Search documentation" }).press("Enter")
      const dialog = page.getByRole("dialog", { name: "Search documentation" })
      const input = dialog.getByRole("combobox")
      await expect(input).toBeFocused()
      await input.fill("installation")
      await expect(dialog.getByRole("option", { name: /Introduction.*Installation/ })).toBeVisible()
      await page.goto(origin! + "/guide/reading/?ctx.inputMethod=pointer")
      await expect(page.getByRole("tab", { name: "Pointer" })).toHaveAttribute(
        "aria-selected",
        "true",
      )
      await expect(page.getByRole("tabpanel").filter({ hasText: "Use a pointer." })).toBeVisible()
      await page.getByRole("tab", { name: "Keyboard" }).click()
      await expect(page).toHaveURL(/ctx\.inputMethod=keyboard$/)
      expect(errors).toEqual([])
    } finally {
      server.kill()
      await closed
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

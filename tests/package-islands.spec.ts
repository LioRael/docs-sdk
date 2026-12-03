import { test, expect } from "@playwright/test"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"
import { createProject } from "create-docs-sdk"

const run = promisify(execFile)

for (const framework of ["react", "next"] as const) {
  test(`${framework} mounts an installed extension component only after activation`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    await mkdir(".docs-sdk", { recursive: true })
    const scratch = await mkdtemp(resolve(".docs-sdk/package-component-"))
    const directory = join(scratch, "consumer")
    const noScript = await browser.newContext({ javaScriptEnabled: false })
    try {
      const fixture = resolve("tests/fixtures/content-dx-package")
      const { stdout: packed } = await run(
        "npm",
        ["pack", "--json", "--pack-destination", scratch],
        { cwd: fixture },
      )
      const [entry] = Object.values<{ filename: string }>(JSON.parse(packed))
      await createProject(directory, { framework })
      const packagePath = join(directory, "node_modules", "@docs-dx", "notes")
      await mkdir(packagePath, { recursive: true })
      await run("tar", [
        "-xf",
        join(scratch, entry!.filename),
        "--strip-components=1",
        "-C",
        packagePath,
      ])
      const content = join(directory, "content")
      await mkdir(join(content, "extensions"))
      await writeFile(
        join(content, "extensions", "notes.extension.ts"),
        'import { notes } from "@docs-dx/notes"\nexport default notes({ title: "Release notes" })\n',
      )
      await writeFile(
        join(content, "pages", "guide", "counter.mdx"),
        "# Counter\n\n<ReleaseCounter />\n",
      )
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        NODE_ENV: framework === "react" ? "production" : "development",
        PORT: "0",
        NEXT_TELEMETRY_DISABLED: "1",
      }
      if (framework === "react") {
        await run(process.execPath, [resolve("packages/cli/dist/cli.js"), "prepare-web"], {
          cwd: directory,
          env,
        })
        await run(process.execPath, ["build.mjs"], { cwd: directory, env })
      }
      const args =
        framework === "react"
          ? ["server.mjs"]
          : ["dev.mjs", "--webpack", "--hostname", "127.0.0.1", "--port", "0"]
      const server = spawn(process.execPath, args, {
        cwd: directory,
        env,
        stdio: ["ignore", "pipe", "inherit"],
      })
      const closed = once(server, "exit")
      try {
        const origin = await Promise.race([
          (async () => {
            const lines = createInterface({ input: server.stdout })
            for await (const line of lines) {
              const origin = /http:\/\/(?:localhost|127\.0\.0\.1):\d+/.exec(line)?.[0]
              if (origin) return origin
            }
            throw new Error("Host output ended before listening")
          })(),
          closed.then(([code]) => {
            throw new Error("Host exited before listening: " + code)
          }),
        ])
        const url = origin + "/guide/counter/"
        const staticPage = await noScript.newPage()
        await staticPage.goto(url)
        await expect(staticPage.getByText("Portable release counter.")).toBeVisible()
        await expect(staticPage.getByRole("button", { name: "Open ReleaseCounter" })).toHaveCount(0)
        const errors: string[] = []
        page.on("pageerror", (error) => errors.push(error.message))
        page.on("console", (message) => {
          if (message.type() === "error" || message.type() === "warning")
            errors.push(message.text())
        })
        const moduleLoaded = () =>
          page.evaluate(() => Object.hasOwn(window, "__docsDxCounterLoaded"))
        await page.goto(url)
        await expect(page).toHaveTitle("Counter · Documentation")
        await expect(page.getByText("Portable release counter.")).toBeVisible()
        await expect(page.getByRole("button", { name: "Release counter 0" })).toHaveCount(0)
        expect(await moduleLoaded()).toBe(false)
        await page.getByRole("button", { name: "Open ReleaseCounter" }).click()
        await page.getByRole("button", { name: "Release counter 0" }).click()
        await expect(page.getByRole("button", { name: "Release counter 1" })).toBeVisible()
        expect(await moduleLoaded()).toBe(true)
        expect(errors).toEqual([])
      } finally {
        server.kill()
        await closed
      }
    } finally {
      await noScript.close()
      await rm(scratch, { recursive: true, force: true })
    }
  })
}

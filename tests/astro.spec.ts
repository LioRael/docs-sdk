import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { basename, join, resolve } from "node:path"
import { promisify } from "node:util"
import { expect, test } from "@playwright/test"

const run = promisify(execFile)
const example = resolve("examples/astro")
const bin = resolve("node_modules/astro/bin/astro.mjs")

for (const mode of ["static", "server", "dev"] as const) {
  test(`Astro ${mode} serves the publication under its base and activates four native islands`, async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    const scratch = resolve(".docs-sdk")
    await mkdir(scratch, { recursive: true })
    const root = await mkdtemp(join(scratch, "astro-test-"))
    const output = join(root, "dist")
    try {
      const generated = new Set(["node_modules", "dist", ".astro", ".docs-sdk"])
      await cp(example, root, {
        recursive: true,
        filter: (path) => !generated.has(basename(path)),
      })
      const env = { ...process.env, DOCS_ASTRO_OUTPUT: mode, ASTRO_TELEMETRY_DISABLED: "1" }
      try {
        if (mode !== "dev")
          await run(process.execPath, [bin, "build", "--outDir", output], { cwd: root, env })
      } catch (error) {
        throw new Error(String(error), { cause: error })
      }
      const probe = createServer()
      probe.listen(0, "127.0.0.1")
      await once(probe, "listening")
      const address = probe.address()
      if (!address || typeof address === "string") throw new Error("Expected a loopback port.")
      const { port } = address
      probe.close()
      await once(probe, "close")
      const args =
        mode === "server"
          ? [join(output, "server/entry.mjs")]
          : [
              bin,
              mode === "dev" ? "dev" : "preview",
              "--ignore-lock",
              "--outDir",
              output,
              "--host",
              "127.0.0.1",
              "--port",
              String(port),
            ]
      const server = spawn(process.execPath, args, {
        cwd: root,
        env: { ...env, HOST: "127.0.0.1", PORT: String(port) },
        stdio: ["ignore", "pipe", "pipe"],
      })
      const closed = once(server, "close")
      let logs = ""
      const log = (bytes: Buffer) => (logs += bytes.toString())
      server.stdout.on("data", log)
      server.stderr.on("data", log)
      try {
        const base = `http://127.0.0.1:${port}/handbook`
        const install = base + "/guide/install/"
        await expect
          .poll(
            async () => {
              if (server.exitCode !== null) throw new Error(logs || "Astro exited unexpectedly.")
              return (
                await request.get(install, { timeout: 10_000 }).catch(() => undefined)
              )?.status()
            },
            { timeout: 60_000 },
          )
          .toBe(200)
        const scripts: string[] = []
        page.on("request", (item) => {
          if (item.resourceType() === "script") scripts.push(item.url())
        })
        await page.goto(install, { waitUntil: "networkidle" })
        await expect(page.getByRole("heading", { name: "Installation", level: 1 })).toBeVisible()
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          "https://example.test/handbook/guide/install/",
        )
        if (mode !== "dev") expect(scripts).toEqual([])
        expect(await (await request.get(base + "/checklist.txt")).text()).toBe("Pack batteries.\n")
        expect(await (await request.get(base + "/markdown/guide/install.txt")).text()).toContain(
          "Choose the output directory",
        )
        expect((await request.get(base + "/missing/")).status()).toBe(404)
        await page.getByRole("link", { name: "Interactive examples" }).first().click()
        for (const framework of ["React", "Solid", "Svelte", "Vue"]) {
          const counter = page.getByRole("button", { name: framework + " count 0" })
          await counter.scrollIntoViewIfNeeded()
          await expect(counter.locator("xpath=ancestor::astro-island")).not.toHaveAttribute("ssr")
          await counter.click()
          await expect(page.getByRole("button", { name: framework + " count 1" })).toBeVisible()
        }
        if (mode === "dev") {
          const file = join(root, "docs/content/pages/guide/install.md")
          const before = await readFile(file, "utf8")
          await writeFile(
            file,
            before.replace("Choose the output directory", "Confirm the survey directory"),
          )
          await expect
            .poll(async () => (await request.get(install)).text(), { timeout: 30_000 })
            .toContain("Confirm the survey directory")
        }
      } catch (error) {
        await test.info().attach("Astro server log", { body: logs, contentType: "text/plain" })
        throw error
      } finally {
        server.kill("SIGKILL")
        await closed
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
}

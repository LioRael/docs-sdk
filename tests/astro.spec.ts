import { expectDocumentSession } from "./fixtures/document-session.js"
import {
  expectReferenceAccess,
  expectReferenceAgent,
  expectReferenceMetadata,
  expectReferenceNativePage,
  expectReferencePackageManager,
  copyReferencePublication,
  expectConditionalDocument,
  expectReferenceFieldResponse,
  expectReferenceResponse,
  expectReferenceRoutes,
  expectReferenceTemplateCondition,
  expectReferenceSearch,
  expectReferenceTabs,
  fieldQuery,
  fieldRoute,
  referenceRoute,
  privateReferenceRoute,
  privateReferenceText,
} from "./fixtures/reference-publication.js"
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

for (const [mode, restricted] of [
  ["static", false],
  ["server", false],
  ["dev", false],
  ["server", true],
  ["dev", true],
] as const) {
  test(`Astro ${mode}${restricted ? " with request access" : ""} serves the publication under its base and activates four native islands`, async ({
    page,
    request,
  }) => {
    test.setTimeout(mode === "dev" ? 240_000 : 120_000)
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
      await copyReferencePublication(join(root, "docs"), {
        publicWorkflow: true,
        privateAccess: restricted,
      })
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        DOCS_ASTRO_OUTPUT: mode,
        NODE_ENV: mode === "dev" ? "development" : "production",
        ASTRO_TELEMETRY_DISABLED: "1",
        ...(restricted && { DOCS_ASTRO_PRIVATE: "1" }),
      }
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
                await request.get(install, { timeout: 20_000 }).catch(() => undefined)
              )?.status()
            },
            { timeout: mode === "dev" ? 120_000 : 60_000 },
          )
          .toBe(200)
        if (mode === "static" || (mode === "server" && !restricted))
          await expectDocumentSession(page, base + "/guide/document-session/")
        const scripts: string[] = []
        page.on("request", (item) => {
          if (item.resourceType() === "script") scripts.push(item.url())
        })
        await page.goto(install, { waitUntil: "networkidle" })
        await expect(page.getByRole("heading", { name: "Installation", level: 1 })).toBeVisible()
        if (restricted) await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
        else
          await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            "href",
            "https://example.test/handbook/guide/install/",
          )
        if (mode !== "dev") expect(scripts).toEqual([])
        await expectReferenceRoutes(page, base)
        await expectReferenceResponse(await request.get(base + "/markdown/guide/reference.txt"))
        await expectReferenceAgent(await request.get(base + "/agent/guide/reference.json"))
        if (mode !== "static") {
          await expectReferenceTemplateCondition(page, base)
          const fieldMarkdown =
            base + "/markdown/guide/reference-inputs/regions/europe/field-check.txt"
          await expectConditionalDocument(
            await request.get(fieldMarkdown),
            await request.get(fieldMarkdown + fieldQuery),
          )
          expect((await request.get(base + fieldRoute)).status()).toBe(404)
          const fieldHtml = await request.get(base + fieldRoute + fieldQuery)
          expect(fieldHtml.status()).toBe(200)
          expect(await fieldHtml.text()).toContain(
            "Record the serial number before adjusting the sensor.",
          )
          await expectReferenceFieldResponse(
            await request.get(base + "/markdown/guide/workflow.txt" + fieldQuery),
          )
          expectReferenceSearch(
            await (await request.get(base + "/search.json?q=anemometer")).json(),
          )
        }
        if (!restricted) {
          await page.goto(base + referenceRoute)
          await expectReferenceTabs(page)
          await expectReferenceMetadata(page)
          await page.getByRole("button", { name: /search/i }).click()
          await page.getByRole("combobox", { name: "Search documentation" }).fill("anemometer")
          await expect(page.getByRole("option", { name: /Alpine station/i }).first()).toBeVisible()
          await expect(page.getByRole("option", { name: /Coastal station/i }).first()).toBeVisible()
          await expectReferencePackageManager(page, base)
          await expectReferenceNativePage(page, base)
        }
        await page.goto(install)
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
        if (restricted) {
          const privatePage = base + privateReferenceRoute
          const privateMarkdown = base + "/markdown/private/members/calibration.txt"
          for (const url of [privatePage, privateMarkdown]) {
            const denied = await request.get(url)
            expect(denied.status()).toBe(404)
            expect(denied.headers()["cache-control"]).toBe("private, no-store")
            expect(await denied.text()).not.toContain(privateReferenceText)
          }
          const cookie = { cookie: "field-session=member" }
          const privateAgent = base + "/agent/private/members/calibration.json"
          await expectReferenceAccess(
            await request.get(privateAgent),
            await request.get(privateAgent, { headers: cookie }),
          )
          const search = base + "/search.json?q=meteorograph"
          const deniedSearch = await request.get(search)
          expect(await deniedSearch.json()).toEqual([])
          expect(deniedSearch.headers()["cache-control"]).toBe("private, no-store")
          const authorizedSearch = await request.get(search, { headers: cookie })
          expect(await authorizedSearch.text()).toContain("Calibration log")
          await page.context().addCookies([{ name: "field-session", value: "member", url: base }])
          const response = await page.goto(privatePage)
          expect(response?.status()).toBe(200)
          expect(response?.headers()["cache-control"]).toBe("private, no-store")
          await expect(page.getByRole("heading", { name: "Calibration log" })).toBeVisible()
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
          const markdown = await request.get(privateMarkdown, { headers: cookie })
          expect(markdown.status()).toBe(200)
          expect(await markdown.text()).toContain(privateReferenceText)
          for (const url of [
            base + "/docs/.docs-sdk/private.json",
            base + "/@fs" + join(root, "docs/.docs-sdk/private.json"),
          ]) {
            const file = await request.get(url)
            expect(file.status()).not.toBe(200)
            expect(await file.text()).not.toContain(privateReferenceText)
          }
        }
        if (mode === "dev") {
          const declarations = () => readFile(join(root, "docs/.docs-sdk/project.d.ts"), "utf8")
          expect(await declarations()).toContain('"/guide/install/"')
          if (restricted) expect(await declarations()).not.toContain(privateReferenceRoute)
          const file = join(root, "docs/content/pages/guide/install.md")
          const before = await readFile(file, "utf8")
          expect(before).toContain("Choose the output directory")
          await writeFile(
            file,
            before.replace("Choose the output directory", "Confirm the survey directory") +
              "\n## Survey verification anchor\n",
          )
          await expect
            .poll(
              async () => {
                const response = await request.get(install, { timeout: 20_000 }).catch(() => null)
                return (await response?.text())?.includes("Confirm the survey directory")
              },
              { timeout: 60_000 },
            )
            .toBe(true)
          await expect.poll(declarations).toContain('"survey-verification-anchor"')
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

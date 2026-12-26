import { expect, test } from "@playwright/test"
import { spawn, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:net"
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { createInterface } from "node:readline"
import { createProject } from "../packages/create/src/index.ts"

async function launch(root: string, framework: "react" | "next") {
  const probe = createServer().listen(0, "127.0.0.1")
  await once(probe, "listening")
  const address = probe.address()
  if (!address || typeof address === "string") throw new Error("Expected a loopback port.")
  await new Promise<void>((done, fail) => probe.close((error) => (error ? fail(error) : done())))
  const flags =
    framework === "react"
      ? ["server.mjs", "--dev"]
      : ["dev.mjs", "--hostname", "127.0.0.1", "--port", String(address.port)]
  return {
    child: spawn(process.execPath, flags, {
      cwd: root,
      env: {
        ...process.env,
        NODE_ENV: "development",
        NEXT_TELEMETRY_DISABLED: "1",
        PORT: String(address.port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    }),
    origin: `http://${framework === "next" ? "127.0.0.1" : "localhost"}:${address.port}`,
  }
}

async function outputReady(child: ChildProcess, framework: "react" | "next") {
  const failures: Buffer[] = []
  child.stderr?.on("data", (data: Buffer) => failures.push(data))
  for await (const line of createInterface({ input: child.stdout! })) {
    if (
      framework === "react"
        ? line.includes("Documentation is available")
        : line.includes("Ready in")
    )
      return
  }
  throw new Error(Buffer.concat(failures).toString() || "The native dev server exited early.")
}

for (const framework of ["react", "next"] as const) {
  test(`${framework} updates native module imports, published semantics and routes after an edit and rename`, async ({
    page,
    request,
  }) => {
    test.setTimeout(150_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/native-dev-" + framework + "-"))
    await createProject(root, { framework })
    const directory = resolve(root, "content/guide")
    await mkdir(resolve(directory, "_components"))
    const dependency = resolve(directory, "_components/title.ts")
    const title = (name: string) => `export const title = ${JSON.stringify(name)}\n`
    await writeFile(dependency, title("First author revision"))
    await writeFile(
      resolve(directory, "_components/counter.tsx"),
      `
      "use client"
      import { useEffect, useState } from "react"
      export function Counter() {
        const [count, setCount] = useState(0)
        // The server can paint the button before the client attaches its click listener.
        const [ready, setReady] = useState(false)
        useEffect(() => setReady(true), [])
        return <button type="button" disabled={!ready} onClick={() => setCount(count + 1)}>Live count {count}</button>
      }
    `,
    )
    const original = resolve(directory, "live-author.tsx")
    await writeFile(
      original,
      `
      ${framework === "react" ? "export const interactive = true" : ""}
      import { content } from "@docs-sdk-dev/core/content"
      import type { NativePageProps } from "@docs-sdk-dev/react/server"
      import { Counter } from "./_components/counter"
      import { title } from "./_components/title"
      export const meta = { title }
      export const body = content.group([content.heading(title), content.paragraph("Live native content.")])
      export default function NativeAuthor({ children }: NativePageProps) {
        return <div>{children}<Counter /></div>
      }
    `,
    )
    const { child, origin } = await launch(root, framework)
    const closed = once(child, "exit")
    const route = (name: string) => `${origin}/guide/${name}${framework === "react" ? "/" : ""}`
    try {
      await outputReady(child, framework)
      await expect
        .poll(
          async () => (await request.get(route("live-author")).catch(() => undefined))?.status(),
          { timeout: 30_000 },
        )
        .toBe(200)
      await page.goto(route("live-author"))
      await expect(page.getByRole("heading", { name: "First author revision" })).toBeVisible()
      await page.getByRole("button", { name: "Live count 0" }).click()
      await expect(page.getByRole("button", { name: "Live count 1" })).toBeVisible()
      await writeFile(dependency, title("Second author revision"))
      await expect
        .poll(async () => (await request.get(route("live-author"))).text(), { timeout: 60_000 })
        .toContain('id="second-author-revision"')
      await expect(page.getByRole("heading", { name: "Second author revision" })).toBeVisible({
        timeout: 15_000,
      })
      await rename(original, resolve(directory, "moved-author.tsx"))
      await expect
        .poll(async () => (await request.get(route("moved-author"))).status(), { timeout: 60_000 })
        .toBe(200)
      expect((await request.get(route("live-author"))).status()).toBe(404)
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM")
      await closed
      await rm(root, { recursive: true, force: true })
    }
  })
}

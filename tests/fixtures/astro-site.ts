import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:net"
import { join, resolve } from "node:path"
import { setTimeout } from "node:timers/promises"
import { promisify } from "node:util"

const run = promisify(execFile)
const config = resolve("examples/astro-site")
const astro = resolve("node_modules/astro/bin/astro.mjs")
const site = resolve("packages/site/dist/cli.js")

export async function startAstroSite(root: string, mode: "server" | "static" | "dev") {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ASTRO_TELEMETRY_DISABLED: "1",
    NODE_ENV: mode === "dev" ? "development" : "production",
    DOCS_ASTRO_SITE_ROOT: root,
    DOCS_ASTRO_SITE_STATIC: mode === "static" ? "1" : "0",
  }
  const output = join(root, ".docs-sdk", "astro-" + mode)
  const args = ["--root", config, "--outDir", output]
  const started = performance.now()
  if (mode !== "dev") await run(process.execPath, [astro, "build", ...args], { env })
  const buildMs = performance.now() - started
  return {
    ...(await startHost(
      (port) =>
        mode === "server"
          ? [join(output, "server/entry.mjs")]
          : [
              astro,
              mode === "dev" ? "dev" : "preview",
              ...args,
              "--ignore-lock",
              "--host",
              "127.0.0.1",
              "--port",
              String(port),
            ],
      env,
    )),
    buildMs,
    output,
  }
}

export function startNodeSite(root: string, mode: "start" | "dev" | "preview") {
  return startHost(
    (port) => [
      site,
      mode,
      "--root",
      root,
      ...(mode === "start" ? ["--host", "127.0.0.1"] : []),
      "--port",
      String(port),
    ],
    { ...process.env, NODE_ENV: mode === "dev" ? "development" : "production" },
    mode === "dev" ? "localhost" : "127.0.0.1",
  )
}

async function startHost(
  args: (port: number) => string[],
  env: NodeJS.ProcessEnv,
  host = "127.0.0.1",
) {
  const probe = createServer().listen(0, host)
  await once(probe, "listening")
  const address = probe.address()
  if (!address || typeof address === "string") throw new Error("Expected a loopback port")
  const { port } = address
  await new Promise<void>((done, fail) => probe.close((error) => (error ? fail(error) : done())))
  const started = performance.now()
  const server = spawn(process.execPath, args(port), {
    env: { ...env, HOST: "127.0.0.1", PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  })
  const closed = once(server, "close")
  let logs = ""
  const log = (data: Buffer) => (logs += data)
  server.stdout.on("data", log)
  server.stderr.on("data", log)
  const url = `http://${host}:${port}/`
  const close = async () => {
    if (server.exitCode === null) server.kill()
    await closed
  }
  try {
    const deadline = Date.now() + 30_000
    while (Date.now() < deadline && server.exitCode === null) {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(5000),
      }).catch(() => undefined)
      if (response && response.status < 500) {
        await response.body?.cancel()
        return {
          url,
          close,
          logs: () => logs,
          startupMs: performance.now() - started,
        }
      }
      await response?.body?.cancel()
      await setTimeout(25)
    }
    throw new Error("Docs host did not start:\n" + logs.slice(-15_000))
  } catch (error) {
    await close()
    throw error
  }
}

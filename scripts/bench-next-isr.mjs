import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { cp, mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { arch, cpus, platform, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { setTimeout as delay } from "node:timers/promises"
import { summarize } from "./bench-samples.mjs"

const apps = process.argv.slice(2).map((path) => resolve(path))
if (!apps.length || apps.length > 2)
  throw new Error("Pass one or two built Next example paths, for example examples/next.")

const scratch = await mkdtemp(join(tmpdir(), "docs-sdk-isr-timing-"))
const publicRoute = "/guide/start"
const privateRoute = "/private/guide/confidential"
const privateMarker = "Confidential release marker for the authorized fixture."
const fixtureSession = "fixture-session"
const cookie = { cookie: "docs-session=" + fixtureSession }
const measurements = 11
const hosts = []
/** @param {number} ms */
const rounded = (ms) => +ms.toFixed(3)

/** @param {Awaited<ReturnType<typeof shared>>[]} samples */
function summarizeRequests(samples) {
  return { ...summarize(samples.map(({ ttfb }) => ttfb)), samples }
}

/** @param {string} app */
async function prepare(app, index) {
  const directory = join(scratch, String(index))
  const deployment = join(directory, "deployment")
  const cwd = join(deployment, "examples/next")
  const buildId = (await readFile(join(app, ".next/BUILD_ID"), "utf8")).trim()
  await mkdir(directory)
  await cp(join(app, ".next/standalone"), deployment, { recursive: true })
  await cp(join(app, ".next/static"), join(cwd, ".next/static"), { recursive: true })
  const next = JSON.parse(await readFile(join(app, "package.json"), "utf8")).dependencies.next
  const sessions = join(directory, "sessions.json")
  await writeFile(
    sessions,
    JSON.stringify({ [fixtureSession]: { organization: "north", tier: "member" } }),
  )
  const manifest = JSON.parse(await readFile(join(cwd, ".next/prerender-manifest.json"), "utf8"))
  assert.equal(manifest.routes[publicRoute].initialRevalidateSeconds, 60)
  // Expire the built entry before the server reads it, preserving its actual HTML bytes.
  const page = join(cwd, ".next/server/app/guide/start.html")
  const expired = new Date(Date.now() - 61_000)
  await utimes(page, expired, expired)
  assert.equal((await readFile(join(cwd, ".next/BUILD_ID"), "utf8")).trim(), buildId)
  assert.equal((await readFile(join(app, ".next/BUILD_ID"), "utf8")).trim(), buildId)
  return { app, cwd, sessions, next, buildId, hit: [], stale: [], private: [], denied: [] }
}

async function start(host) {
  const probe = createServer()
  probe.listen(0, "127.0.0.1")
  await once(probe, "listening")
  const { port } = probe.address()
  await new Promise((accept) => probe.close(accept))
  const started = performance.now()
  const server = spawn(process.execPath, ["server.js"], {
    cwd: host.cwd,
    env: {
      ...process.env,
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      DOCS_FIXTURE_SESSIONS_FILE: host.sessions,
    },
    stdio: ["ignore", "pipe", "inherit"],
  })
  host.server = server
  host.exited = once(server, "close")
  const output = createInterface({ input: server.stdout })
  host.origin = await new Promise((accept, reject) => {
    const timer = setTimeout(() => reject(new Error("Next did not start.")), 15_000)
    output.on("line", (line) => {
      const address = /http:\/\/127\.0\.0\.1:\d+/.exec(line)?.[0]
      if (address) {
        clearTimeout(timer)
        accept(address)
      }
    })
    server.once("exit", () => {
      clearTimeout(timer)
      reject(new Error("Next exited before listening."))
    })
  })
  host.readyMs = rounded(performance.now() - started)
}

/** @param {HeadersInit} [headers] */
async function probe(host, path, headers) {
  const started = performance.now()
  const response = await fetch(host.origin + path, {
    headers,
    signal: AbortSignal.timeout(10_000),
  })
  const ttfb = rounded(performance.now() - started)
  const html = await response.text()
  return {
    html,
    ttfb,
    total: rounded(performance.now() - started),
    status: response.status,
    cache: response.headers.get("x-nextjs-cache"),
    cacheControl: response.headers.get("cache-control"),
  }
}

async function shared(host) {
  const { html, ...sample } = await probe(host, publicRoute)
  assert.equal(sample.status, 200)
  assert.match(html, /This content is compiled by Docs SDK/)
  assert.ok(!html.includes(privateMarker))
  assert.match(sample.cacheControl, /s-maxage=60/)
  if (sample.cache === "STALE") host.stale.push(sample)
  return sample
}

async function restricted(host, kind) {
  const { html, ...sample } = await probe(host, privateRoute, kind === "private" ? cookie : {})
  assert.equal(sample.status, kind === "private" ? 200 : 404)
  assert.match(sample.cacheControl, /no-store/)
  assert.equal(html.includes(privateMarker), kind === "private")
  return sample
}

try {
  for (const [index, app] of apps.entries()) hosts.push(await prepare(app, index))
  for (const host of hosts) await start(host)
  for (const host of hosts) {
    host.first = await shared(host)
    for (let attempt = 0; attempt < 50; attempt++) {
      if ((await shared(host)).cache === "HIT") break
      await delay(30)
    }
    assert.ok(host.stale.length, "The fixture must serve a stale ISR entry.")
  }
  for (let round = 0; round <= measurements; round++) {
    for (const host of round % 2 ? [...hosts].reverse() : hosts) {
      const publicHit = await shared(host)
      assert.equal(publicHit.cache, "HIT")
      const privateHit = await restricted(host, "private")
      const denied = await restricted(host, "denied")
      if (round) {
        host.hit.push(publicHit)
        host.private.push(privateHit)
        host.denied.push(denied)
      }
    }
  }
  for (const host of hosts) {
    await writeFile(host.sessions, "{}")
    const revoked = await probe(host, privateRoute, cookie)
    assert.equal(revoked.status, 404)
    assert.match(revoked.cacheControl, /no-store/)
    assert.ok(!revoked.html.includes(privateMarker))
    host.revoked = revoked.status
  }

  console.log(
    JSON.stringify(
      {
        node: process.version,
        platform: platform(),
        architecture: arch(),
        processor: cpus()[0]?.model,
        measurements,
        revalidationSeconds: 60,
        results: hosts.map(
          ({
            app,
            next,
            buildId,
            readyMs,
            first,
            hit,
            stale,
            private: allowed,
            denied,
            revoked,
          }) => ({
            app,
            next,
            buildId,
            readyMs,
            first,
            stale,
            hit: summarizeRequests(hit),
            private: summarizeRequests(allowed),
            denied: summarizeRequests(denied),
            revoked,
          }),
        ),
      },
      null,
      2,
    ),
  )
} finally {
  for (const host of hosts) host.server?.kill("SIGTERM")
  await Promise.all(hosts.map((host) => host.exited))
  await rm(scratch, { recursive: true, force: true })
}

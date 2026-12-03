import assert from "node:assert/strict"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { createInterface } from "node:readline"

/** Run the optional host against a fresh standalone installation of the package tarballs. */
export async function checkLensoDocs(binary: string, project: string) {
  const args = ["--project", project, "--offline", "--json"]
  const options = { cwd: project, encoding: "utf8" as const }
  const run = (...command: string[]) => execFileSync(binary, [...args, ...command], options)
  run("docs", "init")
  const scaffold = await readFile(join(project, "docs/package.json"), "utf8")
  assert.equal(JSON.parse(scaffold).scripts.dev, "docs dev")
  assert.notEqual(spawnSync(binary, [...args, "--locked", "docs", "init"], options).status, 0)
  assert.equal(await readFile(join(project, "docs/package.json"), "utf8"), scaffold)
  run("--locked", "docs", "build")
  const publication = join(project, "docs/dist/site/guide/writing/index.html")
  const html = await readFile(publication, "utf8")
  assert.match(html, /<h1>Writing pages<\/h1>/)
  const standalone = execFileSync(
    join(project, "node_modules/.bin/docs"),
    ["build", "--root", "docs"],
    options,
  )
  assert.equal(JSON.parse(standalone).documents, 2)
  assert.equal(await readFile(publication, "utf8"), html)

  const declaration = join(project, "lenso.toml")
  const grants = await readFile(declaration, "utf8")
  await writeFile(
    declaration,
    grants
      .split("\n")
      .filter((line) => !line.includes('"docs:build"'))
      .join("\n"),
  )
  try {
    const denied = spawnSync(binary, [...args, "--locked", "docs", "build"], options)
    assert.notEqual(denied.status, 0)
    assert.match(JSON.parse(denied.stdout).message, /permission denied.*docs:build/)
  } finally {
    await writeFile(declaration, grants)
  }

  const dev = spawn(binary, [...args, "--locked", "docs", "dev"], {
    cwd: project,
    stdio: ["ignore", "ignore", "pipe"],
  })
  const closed = once(dev, "close")
  const lines = createInterface({ input: dev.stderr })
  const timeout = setTimeout(() => dev.kill("SIGINT"), 30_000)
  try {
    for await (const line of lines) {
      const address = /Serving .* at (http:\/\/[^ ]+\/)\. Watching/.exec(line)?.[1]
      if (!address) continue
      const response = await fetch(new URL("guide/writing/", address), {
        signal: AbortSignal.timeout(5_000),
      })
      assert.equal(response.status, 200)
      assert.match(await response.text(), /<h1>Writing pages<\/h1>/)
      return
    }
    assert.fail("Lenso docs dev exited before announcing its URL")
  } finally {
    clearTimeout(timeout)
    dev.kill("SIGINT")
    await closed
  }
}

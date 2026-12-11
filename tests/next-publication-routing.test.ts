import assert from "node:assert/strict"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import {
  publicationBasePath,
  publicationRedirects,
  publicationRouting,
} from "../packages/next/src/build.ts"

test("Next routing keeps each config bound to one publication", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-next-routing-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, "publication.json")
  const fixture = {
    manifest: {
      basePath: "/handbook",
      redirects: [
        { from: "/old/", to: "/new/" },
        { from: "/", to: "https://example.test/" },
      ],
    },
  }
  await writeFile(file, JSON.stringify(fixture))
  const first = await publicationRouting(file)
  assert.equal(first.basePath, await publicationBasePath(file))
  assert.deepEqual(await first.redirects(), await publicationRedirects(file))
  await writeFile(file, JSON.stringify({ manifest: {} }))
  const next = await publicationRouting(file)
  assert.equal(next.basePath, "")
  assert.deepEqual(await next.redirects(), [])
  assert.equal(first.basePath, "/handbook")
  assert.deepEqual(await first.redirects(), [
    { source: "/old", destination: "/new/", permanent: true },
    { source: "/", destination: "https://example.test/", permanent: true },
  ])
  const redirects = await first.redirects()
  redirects[0]!.destination = "/changed"
  assert.equal((await first.redirects())[0]!.destination, "/new/")
})

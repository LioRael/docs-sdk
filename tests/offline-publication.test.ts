import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import test from "node:test"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"
import { createPortalHandler } from "../examples/react/src/delivery.ts"
import {
  openOfflinePublication,
  saveOfflinePublication,
} from "../examples/react/src/offline-publication.ts"

test("a disconnected portal replays two independent pins and never exposes an interrupted copy", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const dir = await mkdtemp(resolve(".docs-sdk/offline-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = resolve(dir, "project"),
    database = resolve(dir, "offline.sqlite")
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await mkdir(resolve(root, "public"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    "export const collections = () => ({})\nexport default { collections: Object.values(collections()) }\n",
  )
  const image = Uint8Array.of(0, 128, 255)
  await writeFile(resolve(root, "public/sample.bin"), image)
  const page = resolve(root, "content/pages/guide/arrival.md")
  const origin = {
    sha256: digest,
    readBytes: (path: string) => readFile(resolve(root, "dist/site", path)),
  }
  await writeFile(page, "# Arrival\n\nFirst edition.")
  const first = (await buildSite(root)).inventoryRevision
  await saveOfflinePublication(database, first, origin)
  await writeFile(page, "# Arrival\n\nNew edition.")
  const second = (await buildSite(root)).inventoryRevision
  await assert.rejects(
    saveOfflinePublication(database, second, {
      ...origin,
      readBytes: async (path) =>
        path === "sample.bin" ? Buffer.from("incomplete") : origin.readBytes(path),
    }),
    { code: "DOCS_ARTIFACT_INTEGRITY" },
  )
  const check = new DatabaseSync(database, { readOnly: true })
  try {
    assert.deepEqual(
      check
        .prepare("SELECT DISTINCT revision FROM publication_files")
        .all()
        .map((row) => row.revision),
      [first],
    )
  } finally {
    check.close()
  }
  await saveOfflinePublication(database, second, origin)
  await saveOfflinePublication(database, second, origin)
  const inventoryBytes = await origin.readBytes("artifacts.json")
  const inventory = JSON.parse(inventoryBytes.toString("utf8")) as {
    files: Record<string, { sha256: string }>
  }
  await rm(root, { recursive: true })
  const db = new DatabaseSync(database, { readOnly: true })
  try {
    const files = db
      .prepare("SELECT path, bytes FROM publication_files WHERE revision = ?")
      .all(second)
    assert.deepEqual(
      files.map((row) => row.path).sort(),
      [...Object.keys(inventory.files), "artifacts.json"].sort(),
    )
    for (const { path, bytes } of files) {
      assert.ok(bytes instanceof Uint8Array && typeof path === "string")
      assert.equal(
        digest(bytes),
        path === "artifacts.json" ? second : inventory.files[path]!.sha256,
      )
    }
    for (const [pin, expected] of [
      [first, "First edition."],
      [second, "New edition."],
    ] as const) {
      const publication = await openOfflinePublication(db, pin)
      const serve = createPortalHandler(publication, {
        renderOnRequest: () => true,
        serveAsset: async () => new Response(null, { status: 404 }),
      })
      const response = await serve(new Request("https://offline.example/guide/arrival/"))
      assert.equal(response.status, 200)
      assert.ok((await response.text()).includes(expected))
      assert.deepEqual([...(await publication.readBytes("sample.bin"))], [...image])
    }
  } finally {
    db.close()
  }
})

test("an inventory cannot announce itself as a second, intermediate receipt", async () => {
  const { readPublicationArtifacts } = await import("@docs-sdk-dev/reader")
  const bytes = Buffer.from(
    JSON.stringify({
      schemaVersion: 1,
      buildRevision: "one",
      files: {
        "artifacts.json": { bytes: 0, sha256: digest("") },
      },
    }),
  )
  const files = readPublicationArtifacts(digest(bytes), {
    sha256: digest,
    readBytes: async () => bytes,
  })
  await assert.rejects(files.next(), {
    code: "DOCS_ARTIFACT_INTEGRITY",
    location: { source: "artifacts.json" },
  })
})

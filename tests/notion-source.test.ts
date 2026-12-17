import { once } from "node:events"
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve, join } from "node:path"
import { tmpdir } from "node:os"
import { notion } from "@docs-sdk-dev/cli/notion"
import { openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"

const uuid = (n: number) => n.toString(16).padStart(32, "0")
const span = (text: string) => ({
  type: "text",
  text: { content: text },
  plain_text: text,
  href: null,
})
const page = (n: number, title: string, status = "stable") => ({
  object: "page",
  id: uuid(n),
  in_trash: false,
  properties: {
    Name: { type: "title", title: [span(title)] },
    Related: { type: "relation", id: "R%3Fa", has_more: n === 1, relation: [] },
    Status: { type: "status", status: { name: status } },
    Date: { type: "date", date: { start: "2026-12-02" } },
  },
})
const block = (n: number, type: string, fields: object, has_children = false) => ({
  object: "block",
  id: uuid(n),
  type,
  has_children,
  [type]: fields,
})
const listing = (results: unknown[], next_cursor: string | null = null) =>
  Response.json({ object: "list", results, next_cursor, has_more: !!next_cursor })
function fixture() {
  const calls: string[] = []
  let childStatus = 200,
    secondStatus = 200,
    title = "Button guide",
    complete = true
  const transport: typeof fetch = async (input, init) => {
    const url = new URL(String(input)),
      headers = new Headers(init?.headers)
    calls.push(url.pathname)
    assert.equal(init?.redirect, "error")
    if (url.hostname === "files.example") {
      assert.equal(headers.get("authorization"), null)
      if (url.pathname === "/clip")
        return new Response(Uint8Array.of(73, 68, 51), {
          headers: { "Content-Type": "audio/mpeg" },
        })
      return new Response(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), {
        headers: { "Content-Type": "image/png" },
      })
    }
    assert.equal(url.origin, "https://api.notion.com")
    assert.equal(headers.get("authorization"), "Bearer producer-only")
    assert.equal(headers.get("Notion-Version"), "2025-09-03")
    const last = url.searchParams.get("start_cursor")
    switch (url.pathname) {
      case "/v1/pages/" + uuid(1):
        return Response.json(page(1, title))
      case "/v1/pages/" + uuid(2):
        return childStatus === 200
          ? Response.json(page(2, "Switch styles"))
          : new Response(null, { status: childStatus })
      case "/v1/pages/" + uuid(3):
        return Response.json(page(3, "Secret", "internal"))
      case "/v1/pages/" + uuid(1) + "/properties/R%3Fa":
        return listing(
          [{ object: "property_item", type: "relation", relation: { id: uuid(last ? 3 : 2) } }],
          last ? null : "rest",
        )
      case "/v1/data_sources/" + uuid(9) + "/query": {
        assert.equal(init?.method, "POST")
        const payload = JSON.parse(String(init?.body)) as { start_cursor?: string }
        return payload.start_cursor
          ? listing([page(3, "Secret", "internal")])
          : listing([page(1, title), page(2, "Switch styles")], "more")
      }
      case "/v1/blocks/" + uuid(1) + "/children":
        if (!last)
          return listing(
            [
              block(4, "heading_2", { rich_text: [span("Setup")] }),
              block(5, "bulleted_list_item", { rich_text: [span("Install it")] }, true),
            ],
            "more",
          )
        if (secondStatus !== 200) return new Response(null, { status: secondStatus })
        return listing([
          ...(complete ? [block(2, "child_page", { title: "Switch styles" }, true)] : []),
          block(3, "child_page", { title: "Secret" }, true),
          block(7, "image", {
            type: "file",
            file: { url: "https://files.example/transient?signature=temporary-key" },
            caption: [span("Screenshot")],
          }),
          block(8, "unknown_widget", { rich_text: [span("Readable unknown")] }),
          block(10, "paragraph", {
            rich_text: [
              {
                type: "mention",
                mention: { type: "page", page: { id: uuid(3) } },
                plain_text: "Secret",
              },
            ],
          }),
        ])
      case "/v1/blocks/" + uuid(5) + "/children":
        return listing([
          block(6, "bulleted_list_item", { rich_text: [span("Nested step")] }),
          block(12, "quote", { rich_text: [span("Before running")] }, true),
        ])
      case "/v1/blocks/" + uuid(12) + "/children":
        return listing([
          block(14, "audio", {
            type: "file",
            file: { url: "https://files.example/clip?signature=temporary-key" },
            caption: [span("Listen here")],
          }),
          block(15, "video", {
            type: "external",
            external: { url: "https://private.example/hidden" },
            caption: [span("Restricted preview")],
          }),
          block(13, "paragraph", { rich_text: [span("Check the output")] }),
        ])
      case "/v1/blocks/" + uuid(2) + "/children":
        return listing([block(11, "paragraph", { rich_text: [span("Styling on disk")] })])
      default:
        throw Error("Unexpected fixture request " + url.pathname)
    }
  }
  const connection = notion.connect({ token: () => "producer-only", fetch: transport })
  const policy = {
    audience: "public",
    revision: "grant-1",
    page: (raw: Readonly<Record<string, unknown>>) => raw.id !== uuid(3),
    assetOrigins: ["https://files.example"],
  }
  return {
    connection,
    policy,
    calls,
    rename() {
      title = "Renamed"
    },
    remove() {
      complete = false
    },
    child(status: number) {
      childStatus = status
    },
    second(status: number) {
      secondStatus = status
    },
  }
}
test("Notion scans only authorized pages and blocks; pagination, signed files, deletion and revocation are transactional", async () => {
  const f = fixture(),
    opts = { connection: f.connection, root: { page: uuid(1) }, policy: f.policy }
  const initial = await notion.scan(opts)
  assert.equal(initial.pages.length, 2)
  assert.ok(!JSON.stringify(initial).match(/Secret|temporary-key|producer-only|files.example/))
  assert.ok(initial.pages[0]?.data.diagnostics.some((item) => item.block === uuid(8)))
  assert.deepEqual(
    initial.pages[0]?.data.positions.find((item) => item.block === uuid(6))?.position,
    [1, 0],
  )
  const list = initial.pages[0]!.blocks.find((block) => block.type === "list")!
  assert.deepEqual(
    list.items[0]!.blocks.map((block) => block.type),
    ["paragraph", "list", "blockquote"],
  )
  const quote = list.items[0]!.blocks[2]!
  assert.ok(quote.type === "blockquote")
  const audioPath = initial.pages[0]!.assets.find((asset) => asset.path.endsWith(".mp3"))!.path
  assert.deepEqual(
    quote.blocks.map((block) => block.type === "paragraph" && block.children),
    [
      [{ type: "text", value: "Before running" }],
      [{ type: "link", url: "/" + audioPath, children: [{ type: "text", value: "Listen here" }] }],
      [{ type: "text", value: "Restricted preview" }],
      [{ type: "text", value: "Check the output" }],
    ],
  )
  assert.ok(!f.calls.includes("/v1/blocks/" + uuid(3) + "/children"))
  f.second(503)
  await assert.rejects(notion.scan(opts), /503/)
  assert.equal(initial.pages.length, 2)
  f.second(200)
  f.rename()
  const renamed = await notion.scan(opts)
  assert.equal(initial.pages[0]?.id, renamed.pages[0]?.id)
  assert.notEqual(initial.revision, renamed.revision)
  f.child(403)
  assert.equal((await notion.scan(opts)).pages.length, 1)
  f.child(401)
  assert.equal((await notion.scan(opts)).pages.length, 0)
  f.child(200)
  f.remove()
  assert.equal((await notion.scan(opts)).pages.length, 1)
  const fromData = await notion.scan({
    ...opts,
    root: { dataSource: uuid(9) },
    properties: { status: "Status", date: "Date", related: "Related" },
  })
  assert.deepEqual(
    fromData.pages.map((page) => [page.data.status, page.data.date]),
    [
      ["stable", "2026-12-02"],
      ["stable", "2026-12-02"],
    ],
  )
  assert.deepEqual(fromData.pages[0]?.data.related, [uuid(2)])
  assert.notEqual(initial.sourceId, fromData.sourceId)
  assert.throws(
    () =>
      notion.pinned(initial, {
        audience: "staff",
        policyRevision: "grant-1",
        revision: initial.revision,
      }),
    /grant mismatch/,
  )
  await assert.rejects(
    notion.scan({ ...opts, root: { database: uuid(9) } as never }),
    /data source ID/,
  )
  await assert.rejects(
    notion.scan({ ...opts, token: "also" } as never),
    /either token or connection/,
  )
})

test("captured Notion pages build without credentials and publish a directly readable native body and content-addressed bytes", async (t) => {
  const f = fixture(),
    snapshot = await notion.scan({
      connection: f.connection,
      root: { page: uuid(1) },
      policy: f.policy,
    })
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-notion-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"))
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { notion } from "@docs-sdk-dev/cli/notion"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
const captured = ${JSON.stringify(snapshot)}
const source = notion.pinned(captured, {audience:"public",policyRevision:"grant-1",revision:${JSON.stringify(snapshot.revision)}})
export default { collections: [defineCollection({id:"handbook",from:source})] }
`,
  )
  const result = await buildSite(root)
  const reader = await openPinnedReader(result.inventoryRevision, {
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    readBytes: (path) => readFile(join(root, result.directory, path)),
  })
  const doc = await reader.reader.read({ scope: "handbook", id: uuid(1) })
  assert.ok(doc)
  assert.ok(doc.markdown.includes("Nested step"))
  assert.match(doc.markdown, /^\s*> Check the output$/m)
  assert.ok(doc.markdown.includes("Readable unknown"))
  const audio = snapshot.pages[0]!.assets.find((asset) => asset.path.endsWith(".mp3"))!
  assert.deepEqual([...(await readFile(join(root, result.directory, audio.path)))], [73, 68, 51])
  assert.match(
    doc.markdown,
    /Before running[\s\S]*> \[Listen here\]\([^)]+\)[\s\S]*> Restricted preview[\s\S]*> Check the output/,
  )
  const entry = reader.manifest.documents.find((item) => item.identity.id === uuid(1))!
  for (const block of [14, 15]) {
    assert.deepEqual(
      entry.losses
        ?.filter((loss) => loss.source === "notion/" + uuid(1) + "/" + uuid(block))
        .map((loss) => [loss.target, loss.kind, loss.severity])
        .sort(),
      [
        ["markdown", "media-player", block === 14 ? "info" : "warning"],
        ["web", "media-player", "warning"],
      ],
    )
  }
  const html = await readFile(join(root, result.directory, entry.route, "index.html"), "utf8")
  const quotation = html.match(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/)?.[1]
  assert.ok(quotation)
  assert.match(
    quotation,
    /Before running[\s\S]*<a [^>]*>Listen here<\/a>[\s\S]*Restricted preview[\s\S]*Check the output/,
  )
  assert.ok(quotation.includes(audio.path))
  assert.ok(!quotation.includes("private.example"))
  const asset = snapshot.pages[0]!.assets.find((asset) => asset.path.endsWith(".png"))!
  assert.deepEqual(
    [...(await readFile(join(root, result.directory, asset.path)))],
    [137, 80, 78, 71, 13, 10, 26, 10],
  )
  assert.ok(doc.markdown.includes(asset.path))
  for (const path of await readdir(join(root, result.directory), { recursive: true })) {
    if (/\.(?:json|md|html)$/.test(path))
      assert.doesNotMatch(
        await readFile(join(root, result.directory, path), "utf8"),
        /producer-only|temporary-key|Secret/,
        path,
      )
  }
  assert.equal(reader.manifest.documents.length, 2)
})

test("live build keeps its prior revision after a failed scan and publishes the removal after a new authorization check", async (t) => {
  const { createServer } = await import("node:http")
  const f = fixture()
  const server = createServer(async (req, res) => {
    const input = "https://api.notion.com" + req.url
    const response = await f.connection.transport(input, {
      method: "GET",
      redirect: "error",
      headers: { authorization: "Bearer producer-only", "Notion-Version": "2025-09-03" },
    })
    res
      .writeHead(response.status, { "Content-Type": "application/json" })
      .end(await response.text())
  }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const root = await mkdtemp(join(tmpdir(), "notion-live-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"))
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { notion } from "@docs-sdk-dev/cli/notion"
const connection = notion.connect({token:"recorded",fetch:(url,init)=>fetch(new URL(new URL(url).pathname + new URL(url).search, "http://127.0.0.1:${address.port}"),init)})
const source = notion({root:{page:"${uuid(1)}"},connection,policy:{audience:"readers",revision:"1",page:page=>page.id!=="${uuid(3)}"}})
export default {collections:[{id:"handbook",from:source}]}
`,
  )
  const first = await buildSite(root)
  const open = (revision: string) =>
    openPinnedReader(revision, {
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
      readBytes: (path) => readFile(join(root, "dist/site", path)),
    })
  assert.equal((await open(first.inventoryRevision)).manifest.documents.length, 2)
  f.second(503)
  await assert.rejects(buildSite(root), /503/)
  assert.equal((await open(first.inventoryRevision)).manifest.documents.length, 2)
  f.second(200)
  f.child(403)
  const updated = await buildSite(root)
  const reader = await open(updated.inventoryRevision)
  assert.equal(reader.manifest.documents.length, 1)
  assert.equal(await reader.reader.read({ scope: "handbook", id: uuid(2) }), null)
  assert.ok(
    !(await reader.reader.read({ scope: "handbook", id: uuid(1) }))!.markdown.includes(
      "Switch styles",
    ),
  )
  f.child(401)
  const revoked = await buildSite(root)
  assert.equal((await open(revoked.inventoryRevision)).manifest.documents.length, 0)
})

test("Notion cancellation rejects even with a transport that ignores the signal and stops late pagination", async () => {
  const controller = new AbortController()
  let resume!: (response: Response) => void,
    entered!: () => void,
    calls = 0
  const ready = new Promise<void>((resolve) => {
    entered = resolve
  })
  const connection = notion.connect({
    token: "fixture",
    fetch: async () => {
      calls++
      entered()
      return new Promise<Response>((resolve) => {
        resume = resolve
      })
    },
  })
  const options = { root: { dataSource: uuid(9) }, connection, signal: controller.signal }
  const scan = notion.scan(options)
  await ready
  controller.abort(new Error("superseded scan"))
  await assert.rejects(scan, /superseded scan/)
  resume(listing([page(1, "Late response")], "next"))
  await new Promise((resolve) => setImmediate(resolve))
  await assert.rejects(notion.scan(options), /superseded scan/)
  const source = notion({ root: options.root, connection })
  await assert.rejects(
    async () =>
      source.load({
        scope: "guide",
        files: [],
        read: async () => {
          throw Error("unused")
        },
        glob: () => [],
        stat: async () => undefined,
        signal: controller.signal,
      }),
    /superseded scan/,
  )
  assert.equal(calls, 1)
})

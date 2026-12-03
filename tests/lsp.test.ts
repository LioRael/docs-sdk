import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

/** A minimal LSP client: Content-Length framing, requests by ID and a log of published diagnostics. */
function client(root: string) {
  const child = spawn(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "lsp", "--root", root],
    { stdio: ["pipe", "pipe", "pipe"] },
  )
  let buffer = Buffer.alloc(0)
  let next = 0
  const pending = new Map<number, (message: any) => void>()
  const published: any[] = []
  const waiters: { match: (params: any) => boolean; done: (params: any) => void }[] = []
  let stderr = ""
  child.stderr.on("data", (chunk) => {
    stderr += chunk
  })
  child.stdout.on("data", (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk])
    for (;;) {
      const header = buffer.indexOf("\r\n\r\n")
      if (header === -1) return
      const length = Number(/Content-Length: (\d+)/.exec(buffer.subarray(0, header).toString())![1])
      if (buffer.length < header + 4 + length) return
      const message = JSON.parse(buffer.subarray(header + 4, header + 4 + length).toString("utf8"))
      buffer = buffer.subarray(header + 4 + length)
      if (message.method === "textDocument/publishDiagnostics") {
        published.push(message.params)
        for (const waiter of [...waiters])
          if (waiter.match(message.params)) {
            waiters.splice(waiters.indexOf(waiter), 1)
            waiter.done(message.params)
          }
      } else if (message.id !== undefined && pending.has(message.id)) {
        pending.get(message.id)!(message)
        pending.delete(message.id)
      }
    }
  })
  const send = (message: object) => {
    const body = JSON.stringify({ jsonrpc: "2.0", ...message })
    child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`)
  }
  return {
    child,
    published,
    stderr: () => stderr,
    notify: (method: string, params?: object) => send({ method, params }),
    request: (method: string, params?: object) =>
      new Promise<any>((done, fail) => {
        const id = ++next
        const timer = setTimeout(() => fail(new Error(`${method} timed out. ${stderr}`)), 60_000)
        pending.set(id, (message) => {
          clearTimeout(timer)
          message.error ? fail(new Error(message.error.message)) : done(message.result)
        })
        send({ id, method, params })
      }),
    diagnostics: (uri: string, version: number) =>
      new Promise<any[]>((done, fail) => {
        const existing = published.find((item) => item.uri === uri && item.version === version)
        if (existing) return done(existing.diagnostics)
        const timer = setTimeout(
          () => fail(new Error(`No diagnostics for version ${version}. ${stderr}`)),
          60_000,
        )
        waiters.push({
          match: (params) => params.uri === uri && params.version === version,
          done: (params) => {
            clearTimeout(timer)
            done(params.diagnostics)
          },
        })
      }),
  }
}

test(
  "docs lsp diagnoses unsaved pages and completes, explains and locates links, components and entities over stdio",
  { timeout: 120_000 },
  async (t) => {
    await mkdir(resolve(".docs-sdk"), { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/lsp-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    await cp(resolve("tests/fixtures/components-site"), root, { recursive: true })
    await writeFile(
      resolve(root, "content/pages/guide/other.md"),
      "---\ndescription: Where the other things live.\n---\n\n# Other\n\nIntro.\n\n## Setup steps\n\nInstall it.\n",
    )
    const lsp = client(root)
    t.after(() => {
      if (lsp.child.exitCode === null) lsp.child.kill()
    })

    const init = await lsp.request("initialize", {
      processId: null,
      rootUri: null,
      capabilities: {},
    })
    assert.equal(init.serverInfo.name, "docs-sdk")
    assert.ok(
      init.capabilities.completionProvider &&
        init.capabilities.hoverProvider &&
        init.capabilities.definitionProvider,
    )
    lsp.notify("initialized", {})

    const file = resolve(root, "content/pages/guide/start.mdx")
    const uri = pathToFileURL(file).href
    const lines = [
      "---",
      "references:",
      "  - document:guide/other",
      "---",
      "# Start",
      "",
      "See [missing](/guide/missing/), [setup](/guide/other/#setup-steps), [nope](/guide/other/#nope) and [file](./nowhere.md).",
      "",
      '<Since version="0.4" />',
      "",
      '<Counter label="Retries">',
      "Each click counts.",
      "</Counter>",
      "",
    ]
    const text = lines.join("\n")
    lsp.notify("textDocument/didOpen", {
      textDocument: { uri, languageId: "mdx", version: 1, text },
    })
    const first = await lsp.diagnostics(uri, 1)
    const at = (diagnostics: any[], code: string) =>
      diagnostics.filter((item) => item.code === code)
    const broken = at(first, "DOCS_LINK_BROKEN")
    assert.deepEqual(
      broken.map((item) => item.range.start.line),
      [6, 6],
      JSON.stringify(first),
    )
    const missing = broken.find((item) => /\/guide\/missing\/ is not a page/.test(item.message))
    assert.equal(
      lines[6]!.slice(missing.range.start.character, missing.range.end.character),
      "/guide/missing/",
      "the range is the link destination",
    )
    assert.ok(broken.some((item) => /#nope names a section or heading/.test(item.message)))
    const relative = at(first, "DOCS_REFERENCE_UNKNOWN")
    assert.equal(relative.length, 1)
    assert.equal(
      lines[6]!.slice(relative[0].range.start.character, relative[0].range.end.character),
      "./nowhere.md",
    )

    // The unsaved buffer is what is checked: component props, undeclared components, then frontmatter.
    const edited = [...lines.slice(0, 8), "<Since />", "", "<Unknown />", ""].join("\n")
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 2 },
      contentChanges: [{ text: edited }],
    })
    const second = await lsp.diagnostics(uri, 2)
    assert.match(
      at(second, "DOCS_COMPONENT_PROPS")[0]?.message ?? "",
      /<Since> needs version/,
      JSON.stringify(second),
    )
    assert.equal(at(second, "DOCS_COMPONENT_PROPS")[0].range.start.line, 8)
    assert.equal(at(second, "DOCS_PROJECTION_MISSING")[0]?.range.start.line, 10)
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 3 },
      contentChanges: [{ text: "---\ntitle: [unclosed\n---\n\n# Start\n" }],
    })
    const third = await lsp.diagnostics(uri, 3)
    assert.equal(at(third, "DOCS_PAGE_INVALID")[0]?.range.start.line, 2, JSON.stringify(third))
    // A misspelled field is a contract finding on the page, a warning.
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 4 },
      contentChanges: [
        {
          range: { start: { line: 1, character: 0 }, end: { line: 1, character: 16 } },
          text: "descripton: Typo",
        },
      ],
    })
    const fourth = await lsp.diagnostics(uri, 4)
    const typo = at(fourth, "page-fields-known")[0]
    assert.equal(typo?.severity, 2, JSON.stringify(fourth))
    assert.match(typo.message, /descripton looks like description/)

    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 5 },
      contentChanges: [{ text }],
    })
    await lsp.diagnostics(uri, 5)
    const complete = async (line: number, character: number) =>
      (
        await lsp.request("textDocument/completion", {
          textDocument: { uri },
          position: { line, character },
        })
      ).items as any[]
    const routes = await complete(6, lines[6]!.indexOf("/guide/missing/") + 1)
    const other = routes.find((item) => item.label === "/guide/other/")
    assert.equal(other?.detail, "Other")
    assert.equal(other.textEdit.range.start.character, lines[6]!.indexOf("/guide/missing/"))
    const anchors = await complete(6, lines[6]!.indexOf("setup-steps"))
    assert.ok(
      anchors.some((item) => item.label === "setup-steps" && item.detail === "Setup steps"),
      JSON.stringify(anchors),
    )
    const components = (await complete(8, 1)).map((item) => item.label)
    assert.ok(
      ["Since", "Counter", "Toggle", "Callout"].every((name) => components.includes(name)),
      components.join(),
    )
    const props = (await complete(10, "<Counter ".length)).map((item) => item.label)
    assert.deepEqual(props, ["start"], "a prop already given is not offered again")
    const entities = (await complete(2, 4)).map((item) => item.label)
    assert.ok(entities.includes("document:guide/other"), entities.slice(0, 5).join())

    const hover = async (line: number, character: number) =>
      (
        await lsp.request("textDocument/hover", {
          textDocument: { uri },
          position: { line, character },
        })
      )?.contents.value as string
    const linkHover = await hover(6, lines[6]!.indexOf("/guide/other/#setup") + 3)
    assert.match(linkHover, /\*\*Other\*\*/)
    assert.match(linkHover, /Where the other things live\./)
    assert.match(linkHover, /Section: Setup steps/)
    assert.match(await hover(8, 3), /project component[^]*`version`: string, required/)
    assert.match(await hover(2, 8), /\*\*document:guide\/other\*\* · document/)

    const definition = async (line: number, character: number) =>
      lsp.request("textDocument/definition", {
        textDocument: { uri },
        position: { line, character },
      })
    const page = await definition(6, lines[6]!.indexOf("/guide/other/#setup") + 3)
    assert.equal(page.uri, pathToFileURL(resolve(root, "content/pages/guide/other.md")).href)
    assert.equal(page.range.start.line, 8, "the heading the fragment names")
    const counter = (await definition(10, 3)) as any[]
    const config = (await readFile(resolve(root, "docs.config.ts"), "utf8")).split("\n")
    assert.deepEqual(
      counter.map((item) => item.uri),
      [
        pathToFileURL(resolve(root, "docs.config.ts")).href,
        pathToFileURL(resolve(root, "site/counter.tsx")).href,
      ],
    )
    assert.match(config[counter[0].range.start.line]!, /name: "Counter"/)

    // A saved change elsewhere is picked up: the missing page now exists.
    await writeFile(resolve(root, "content/pages/guide/missing.md"), "# Missing\n\nFound.\n")
    lsp.notify("textDocument/didSave", { textDocument: { uri } })
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 6 },
      contentChanges: [{ text }],
    })
    const saved = await lsp.diagnostics(uri, 6)
    assert.ok(!saved.some((item) => /\/guide\/missing\//.test(item.message)), JSON.stringify(saved))

    const composed = '# Start\n\n<Include ref="guide/other" />'
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 7 },
      contentChanges: [{ text: composed }],
    })
    const included = await lsp.diagnostics(uri, 7)
    assert.ok(!included.some((item) => item.severity === 1), JSON.stringify(included))
    assert.equal(await lsp.request("shutdown"), null)
    const exited = new Promise<number | null>((done) => lsp.child.once("exit", done))
    lsp.notify("exit")
    assert.equal(await exited, 0)
  },
)

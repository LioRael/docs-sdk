import test from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import type { CodeAction, Diagnostic, Location, TextDocumentEdit } from "vscode-languageserver"

type EditorDiagnostic = Omit<Diagnostic, "message"> & { message: string }
type PublishedDiagnostics = { uri: string; version: number; diagnostics: EditorDiagnostic[] }
type RpcMessage = {
  id?: number
  method?: string
  params: PublishedDiagnostics
  result?: unknown
  error?: { message: string }
}

/** A minimal LSP client: Content-Length framing, requests by ID and a log of published diagnostics. */
function client(root: string) {
  const child = spawn(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "lsp", "--root", root],
    { stdio: ["pipe", "pipe", "pipe"] },
  )
  let buffer = Buffer.alloc(0)
  let next = 0
  const pending = new Map<number, (message: RpcMessage) => void>()
  const published: PublishedDiagnostics[] = []
  const waiters: {
    match: (params: PublishedDiagnostics) => boolean
    done: (params: PublishedDiagnostics) => void
  }[] = []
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
      const message = JSON.parse(
        buffer.subarray(header + 4, header + 4 + length).toString("utf8"),
      ) as RpcMessage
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
    request: <T = unknown>(method: string, params?: object) =>
      new Promise<T>((done, fail) => {
        const id = ++next
        const timer = setTimeout(() => fail(new Error(`${method} timed out. ${stderr}`)), 60_000)
        pending.set(id, (message) => {
          clearTimeout(timer)
          message.error ? fail(new Error(message.error.message)) : done(message.result as T)
        })
        send({ id, method, params })
      }),
    diagnostics: (uri: string, version: number) =>
      new Promise<EditorDiagnostic[]>((done, fail) => {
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
    await writeFile(
      resolve(root, "content/pages/guide/value.json"),
      JSON.stringify({ channel: { stable: "current" }, helpLabel: "Help" }),
    )
    await writeFile(
      resolve(root, "content/pages/guide/start.value.json"),
      JSON.stringify({ channel: { stable: "solid", preview: "next" } }),
    )
    const lsp = client(root)
    t.after(() => {
      if (lsp.child.exitCode === null) lsp.child.kill()
    })

    const init = await lsp.request<{
      serverInfo: { name: string }
      capabilities: Record<string, unknown>
    }>("initialize", {
      processId: null,
      rootUri: null,
      capabilities: { workspace: { workspaceEdit: { documentChanges: true } } },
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
      "See [missing](/guide/missing/), [setup](/guide/other/#setup-steps), [nope](/guide/other/#nope), [Caps](/guide/other/#SETUP-STEPS) and [file](./nowhere.md).",
      "",
      '<Since version="0.4" />',
      "",
      '<Counter label="Retries">',
      "Each click counts.",
      "</Counter>",
      "",
      "Read {{channel#stable}} and {{helpLabel}}.",
    ]
    const text = lines.join("\n")
    lsp.notify("textDocument/didOpen", {
      textDocument: { uri, languageId: "mdx", version: 1, text },
    })
    const first = await lsp.diagnostics(uri, 1)
    const at = (diagnostics: EditorDiagnostic[], code: string) =>
      diagnostics.filter((item) => item.code === code)
    const broken = at(first, "DOCS_LINK_BROKEN")
    assert.deepEqual(
      broken.map((item) => item.range.start.line),
      [6, 6, 6],
      JSON.stringify(first),
    )
    const missing = broken.find((item) => /\/guide\/missing\/ is not a page/.test(item.message))
    assert.ok(missing)
    assert.equal(
      missing.codeDescription?.href,
      "https://docs-sdk.dev/reference/errors/metadata-audit/#docs-link-broken",
    )
    assert.equal(
      lines[6]!.slice(missing.range.start.character, missing.range.end.character),
      "/guide/missing/",
      "the range is the link destination",
    )
    assert.ok(broken.some((item) => /#nope names a section or heading/.test(item.message)))
    const actions = (await lsp.request("textDocument/codeAction", {
      textDocument: { uri },
      range: { start: { line: 6, character: 0 }, end: { line: 6, character: lines[6]!.length } },
      context: { diagnostics: broken, only: ["quickfix"] },
    })) as CodeAction[]
    assert.equal(actions.length, 1)
    assert.match(String(Reflect.get(actions[0]!.data as object, "review")), /^[a-f0-9]{64}$/)
    const edit = actions[0]!.edit?.documentChanges?.[0] as TextDocumentEdit
    assert.deepEqual(edit.textDocument, { uri, version: 1 })
    const firstEdit = edit.edits[0]
    assert.ok(firstEdit && "newText" in firstEdit)
    assert.equal(firstEdit.newText, "/guide/other/#setup-steps")
    const receipt = actions[0]!.data as {
      file: string
      snapshot: string
      sourceRevision: string
      candidateRevision: string
    }
    const candidate = [...lines]
    const { start: editStart, end: editEnd } = firstEdit.range
    candidate[editStart.line] =
      lines[editStart.line]!.slice(0, editStart.character) +
      firstEdit.newText +
      lines[editEnd.line]!.slice(editEnd.character)
    const sha256 = (bytes: string) => createHash("sha256").update(bytes).digest("hex")
    assert.equal(receipt.file, "content/pages/guide/start.mdx")
    assert.match(receipt.snapshot, /^[a-f0-9]{64}$/)
    assert.equal(receipt.sourceRevision, sha256(text))
    assert.equal(receipt.candidateRevision, sha256(candidate.join("\n")))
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
    const complete = async (line: number, character: number) => {
      const result = (await lsp.request("textDocument/completion", {
        textDocument: { uri },
        position: { line, character },
      })) as {
        items: {
          label: string
          detail?: string
          documentation?: string
          textEdit: { range: EditorDiagnostic["range"] }
        }[]
      }
      return result.items
    }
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

    const named = await complete(14, lines[14]!.indexOf("channel") + 3)
    assert.ok(
      named.some(
        (item) =>
          item.label === "channel" &&
          item.documentation === "Source: content/pages/guide/start.value.json",
      ),
    )
    const selection = await complete(14, lines[14]!.indexOf("stable"))
    assert.deepEqual(selection.map(({ label }) => label).sort(), ["preview", "stable"])
    assert.equal(selection[0]?.textEdit.range.end.character, lines[14]!.indexOf("stable") + 6)

    const hover = async (line: number, character: number) =>
      (
        await lsp.request<{ contents: { value: string } } | null>("textDocument/hover", {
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

    const definition = async <T>(line: number, character: number) =>
      lsp.request<T>("textDocument/definition", {
        textDocument: { uri },
        position: { line, character },
      })
    const page = await definition<Location>(6, lines[6]!.indexOf("/guide/other/#setup") + 3)
    assert.equal(page.uri, pathToFileURL(resolve(root, "content/pages/guide/other.md")).href)
    assert.equal(page.range.start.line, 8, "the heading the fragment names")
    const counter = await definition<Location[]>(10, 3)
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
    const link = "/guide/other/"
    const unicode = `😀 [guide](${link})`
    const start = unicode.indexOf(link)
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 8 },
      contentChanges: [{ text: "# Start\r\n\r\n" + unicode + "\r\n" }],
    })
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 9 },
      contentChanges: [
        {
          range: {
            start: { line: 2, character: start },
            end: { line: 2, character: start + link.length },
          },
          text: "/guide/not-written/",
        },
      ],
    })
    const unicodeDiagnostics = await lsp.diagnostics(uri, 9)
    const misplacedLink = unicodeDiagnostics.find((diagnostic) =>
      diagnostic.message.includes("/guide/not-written/"),
    )
    assert.equal(misplacedLink?.range.start.line, 2)
    assert.equal(misplacedLink?.range.start.character, start)
    const typoValue = "Read {{ helpLABEL }}."
    lsp.notify("textDocument/didChange", {
      textDocument: { uri, version: 10 },
      contentChanges: [{ text: "# Start\n\n" + typoValue }],
    })
    const valueDiagnostics = at(await lsp.diagnostics(uri, 10), "DOCS_VALUE_MISSING")
    assert.equal(valueDiagnostics.length, 1)
    const valueFixes = (await lsp.request("textDocument/codeAction", {
      textDocument: { uri },
      range: valueDiagnostics[0]!.range,
      context: { diagnostics: valueDiagnostics, only: ["quickfix"] },
    })) as CodeAction[]
    assert.equal(valueFixes.length, 1)
    const valueEdit = valueFixes[0]!.edit?.documentChanges?.[0] as TextDocumentEdit
    assert.deepEqual(valueEdit.textDocument, { uri, version: 10 })
    assert.deepEqual(valueEdit.edits, [
      {
        range: {
          start: { line: 2, character: typoValue.indexOf("helpLABEL") },
          end: { line: 2, character: typoValue.indexOf("helpLABEL") + "helpLABEL".length },
        },
        newText: "helpLabel",
      },
    ])
    assert.equal(await lsp.request("shutdown"), null)
    const exited = new Promise<number | null>((done) => lsp.child.once("exit", done))
    lsp.notify("exit")
    assert.equal(await exited, 0)
  },
)

test(
  "editor symbols share project discovery and include enabled extension resources",
  { timeout: 120_000 },
  async (t) => {
    await mkdir(resolve(".docs-sdk"), { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/lsp-project-symbols-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    await mkdir(resolve(root, "content/guide"), { recursive: true })
    await mkdir(resolve(root, "content/extensions"), { recursive: true })
    await writeFile(resolve(root, "package.json"), '{"type":"module"}')
    const extension = resolve(root, "content/extensions/widgets.extension.ts")
    await writeFile(
      extension,
      `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    export default defineExtension({
      id: "fixtures/widgets", version: "1.0.0",
      templates: [defineTemplate({ id: "widget", sections: { details: "Details." } })],
    })
  `,
    )
    const startFile = resolve(root, "content/guide/start.md")
    const start = "---\ntemplate: widget\n---\n# Start\n\nSee [Other](/guide/other/).\n"
    await writeFile(startFile, start)
    const other = resolve(root, "content/guide/other.md")
    await writeFile(other, "# Other\n\nOriginal summary.\n")
    const play = resolve(root, "content/guide/_play.tsx")
    const code = [
      'import { doc as target } from "@docs-sdk-dev/core/authoring"',
      'export const reference = target("guide/other", { section: "body" })',
      'export const invalid = target("guide/missing")',
      'import { content } from "@docs-sdk-dev/core/content"',
      'export const route = content.link("/guide/other/", "Other")',
      'export function helper(target: (id: string) => void) { target("guide/ignored") }',
    ]
    const text = code.join("\n") + "\n"
    await writeFile(play, text)
    const lsp = client(root)
    t.after(() => {
      if (lsp.child.exitCode === null) lsp.child.kill()
    })
    const init = await lsp.request<{
      capabilities: { referencesProvider: unknown; renameProvider: { prepareProvider: unknown } }
    }>("initialize", {
      capabilities: {
        workspace: {
          workspaceEdit: { documentChanges: true, resourceOperations: ["create", "delete"] },
        },
      },
    })
    assert.equal(init.capabilities.referencesProvider, true)
    assert.ok(init.capabilities.renameProvider.prepareProvider)

    const open = (file: string, text: string, languageId: string) => {
      const uri = pathToFileURL(file).href
      lsp.notify("textDocument/didOpen", { textDocument: { uri, languageId, version: 1, text } })
      return uri
    }
    const requestAt = <T>(method: string, uri: string, line: number, character: number) =>
      lsp.request<T>("textDocument/" + method, {
        textDocument: { uri },
        position: { line, character },
        context: { includeDeclaration: true },
      })
    const startUri = open(startFile, start, "markdown")
    const tsUri = open(play, text, "typescriptreact")
    const issues = await lsp.diagnostics(tsUri, 1)
    assert.equal(issues.filter((item) => item.code === "DOCS_REFERENCE_UNKNOWN").length, 1)
    assert.equal(
      issues.find((item) => item.code === "DOCS_REFERENCE_UNKNOWN")?.range.start.line,
      2,
      JSON.stringify(issues),
    )
    const template = await requestAt<{ items: { label: string }[] }>(
      "completion",
      startUri,
      1,
      "template: wi".length,
    )
    assert.ok(
      template.items.some((item: { label: string }) => item.label === "widget"),
      JSON.stringify(template),
    )
    const origin = await requestAt<{ contents: { value: string } }>(
      "hover",
      startUri,
      1,
      "template: wi".length,
    )
    assert.match(origin.contents.value, /fixtures\/widgets/)
    const declaration = await requestAt<{ uri: string }>(
      "definition",
      startUri,
      1,
      "template: wi".length,
    )
    assert.equal(declaration.uri, pathToFileURL(extension).href)
    const position = code[1]!.indexOf("guide/other") + 2
    const definitions = await requestAt<{ uri: string }>("definition", tsUri, 1, position)
    assert.equal(definitions.uri, pathToFileURL(other).href)
    const references = await requestAt<{ uri: string }[]>("references", tsUri, 1, position)
    assert.deepEqual(
      references.map((item: { uri: string }) => item.uri).sort(),
      [pathToFileURL(other).href, startUri, tsUri, tsUri].sort(),
    )

    const route = await requestAt<{ uri: string }>(
      "definition",
      tsUri,
      4,
      code[4]!.indexOf("/guide/other/") + 3,
    )
    assert.equal(route.uri, pathToFileURL(other).href)
    const renameParams = {
      textDocument: { uri: tsUri },
      position: { line: 1, character: position },
    }
    assert.equal(
      (await lsp.request<{ placeholder: string }>("textDocument/prepareRename", renameParams))
        .placeholder,
      "guide/other",
    )
    const rename = await lsp.request<{
      documentChanges: {
        kind?: string
        uri?: string
        textDocument?: { uri: string; version: number }
        edits?: { newText: string }[]
      }[]
    }>("textDocument/rename", { ...renameParams, newName: "new" })
    assert.ok(
      rename.documentChanges.some(
        (change: { kind?: string; uri?: string }) =>
          change.kind === "create" && change.uri?.endsWith("/new.md"),
      ),
      JSON.stringify(rename),
    )
    assert.ok(
      rename.documentChanges.some(
        (change: {
          textDocument?: { uri: string; version: number }
          edits?: { newText: string }[]
        }) =>
          change.textDocument?.uri === startUri &&
          change.textDocument.version === 1 &&
          change.edits?.some((edit) => edit.newText.includes("/guide/new/")),
      ),
      JSON.stringify(rename),
    )
    assert.match(await readFile(other, "utf8"), /Original summary/)
    lsp.notify("textDocument/didChange", {
      textDocument: { uri: startUri, version: 2 },
      contentChanges: [{ text: start + "Unsaved note" }],
    })
    await assert.rejects(
      lsp.request("textDocument/rename", { ...renameParams, newName: "new" }),
      /Save or close/,
    )

    const jsonText =
      '{"schemaVersion":2,"kind":"document","title":"Data","template":"widget","blocks":[]}'
    const jsonUri = open(resolve(root, "content/guide/data.doc.json"), jsonText, "json")
    const jsonOrigin = await requestAt<{ uri: string }>(
      "definition",
      jsonUri,
      0,
      jsonText.indexOf("widget") + 2,
    )
    assert.equal(jsonOrigin.uri, pathToFileURL(extension).href)
  },
)

test("project declarations are optional type-only files and exclude protected content", async (t) => {
  const { generateProjectDeclarations } = await import("../packages/node/src/project-symbols.js")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/project-declarations-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await mkdir(resolve(root, "content/extensions"), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { defineAccess } from "@docs-sdk-dev/core/access"
    import { defineDimensions } from "@docs-sdk-dev/core"
    export default {
      access: defineAccess({ context: () => false, policies: { member: allowed => allowed } }),
      dimensions: defineDimensions({ version: { values: ["stable", "internal"] } }),
    }
  `,
  )
  await writeFile(
    resolve(root, "content/pages/guide/start.md"),
    "---\ndimensions: { version: stable }\n---\n# Start\n\nWelcome.\n",
  )
  await writeFile(
    resolve(root, "content/pages/guide/company-draft.md"),
    "---\naccess: member\ndimensions: { version: internal }\n---\n# Company draft\n\nUnreleased item.\n",
  )
  await writeFile(
    resolve(root, "content/extensions/declarations.extension.ts"),
    `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    import { defineComponent } from "@docs-sdk-dev/core"
    export default defineExtension({
      id: "fixtures/declarations", version: "1.0.0",
      components: [
        defineComponent({ name: "Tone", props: { kind: { type: "string", values: ["normal", "quiet"], required: true } }, markdown: () => "Tone" }),
      ],
    })
  `,
  )
  await writeFile(
    resolve(root, "content/extensions/member.extension.ts"),
    `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    export default defineExtension({
      id: "fixtures/member", version: "1.0.0",
      pages: [{ id: "private-notes", title: "Private notes", scope: "views", access: "member", parts: [{ markdown: "Protected." }] }],
    })
  `,
  )
  const declarations = await generateProjectDeclarations(root)
  assert.match(declarations, /"guide\/start": "body"/)
  assert.match(declarations, /"Tone": \{ "kind": "normal" \| "quiet" \}/)
  assert.match(declarations, /export type ExtensionId = "fixtures\/declarations"/)
  assert.match(declarations, /"version": "stable"/)
  assert.doesNotMatch(
    declarations,
    /company-draft|private-notes|Unreleased item|internal|^import /m,
  )
})

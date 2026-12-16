import { createHash } from "node:crypto"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { execFileSync, spawnSync } from "node:child_process"
import { resolve } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { buildSite } from "../packages/cli/src/operations.ts"

test(
  "official MCP client discovers and validates tools, searches a site and reads its Markdown over stdio",
  { timeout: 120_000 },
  async (t) => {
    const dir = resolve(".docs-sdk")
    await mkdir(dir, { recursive: true })
    const root = await mkdtemp(resolve(dir, "mcp-client-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await writeFile(
      resolve(root, "docs.config.ts"),
      "export const collections = () => ({})\nexport default { collections: Object.values(collections()) }\n",
    )
    await writeFile(
      resolve(root, "content/pages/guide/orchard.md"),
      "# Orchard\n\nPrune dormant pear trees. 果樹🍐。\n",
    )
    await buildSite(root)
    const client = new Client({ name: "docs-consumer", version: "1.0.0" })
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [
        resolve("packages/cli/dist/cli.js"),
        "mcp",
        "--advanced",
        "--root",
        root,
        "--no-project-code",
      ],
    })
    try {
      await client.connect(transport)
      assert.equal(client.getServerVersion()?.name, "docs-sdk")
      await client.ping()
      const { tools } = await client.listTools()
      const publicationTools = tools.filter(
        (tool) => JSON.stringify(tool._meta?.["docs-sdk.dev/reads"]) === '["output"]',
      )
      const searchSchema = publicationTools.find(
        (tool) => tool.name === "docs_search",
      )?.outputSchema
      assert.ok(searchSchema)
      assert.equal(
        (searchSchema.properties?.results as { items: { properties: { score: { type: string } } } })
          .items.properties.score.type,
        "number",
      )
      assert.ok(
        !publicationTools.some(
          (tool) => tool.name === "docs_eval" || tool.name === "block_inspect",
        ),
      )
      assert.ok(
        !tools.some((tool) => tool.name === "fragment_apply" || tool.name === "fragment_preview"),
      )
      const found = await client.callTool({ name: "docs_search", arguments: { query: "pear" } })
      assert.ok(!found.isError)
      assert.match(JSON.stringify(found.structuredContent), /section:guide\/orchard#body/)
      const { resources } = await client.listResources()
      assert.equal(resources.filter((item) => item.mimeType === "text/markdown").length, 1)
      const [content] = (await client.readResource({ uri: resources[0]!.uri })).contents
      assert.ok(content && "text" in content)
      assert.match(content.text, /Prune dormant pear trees/)
      const denied = await client.callTool({ name: "fragment_apply", arguments: {} })
      assert.equal(denied.isError, true)

      const identity = { scope: "guide", id: "orchard" }
      const chunk = (args: Record<string, unknown>) =>
        client.callTool({ name: "docs_read_chunk", arguments: { identity, ...args } })
      const first = JSON.parse(
        execFileSync(
          process.execPath,
          [
            resolve("packages/cli/dist/cli.js"),
            "read-chunk",
            JSON.stringify({ identity, maxBytes: 5 }),
            "--root",
            root,
          ],
          { encoding: "utf8" },
        ),
      ) as { status: string; markdown: string; revision: string; nextCursor?: string }
      assert.equal(first.status, "found")
      let cursor = first.nextCursor
      assert.ok(cursor)
      let markdown = first.markdown
      while (cursor) {
        const call = await chunk({ cursor, maxBytes: 4 })
        assert.ok(!call.isError)
        const page = call.structuredContent as {
          markdown: string
          revision: string
          nextCursor?: string
        }
        assert.equal(page.revision, first.revision)
        assert.ok(Buffer.byteLength(page.markdown) > 0 && Buffer.byteLength(page.markdown) <= 4)
        markdown += page.markdown
        cursor = page.nextCursor
      }
      assert.equal(markdown, content.text)
      const section = (await chunk({ section: "body" })).structuredContent as {
        markdown: string
        nextCursor?: string
      }
      assert.match(String(section?.markdown), /果樹🍐。/)
      assert.equal(section?.nextCursor, undefined)
      assert.equal(
        ((await chunk({ section: "missing" })).structuredContent as { status: string }).status,
        "not-found",
      )
      for (const args of [
        { section: "body" },
        { identity: { ...identity, dimensions: { locale: "fr" } } },
      ]) {
        const changed = await chunk({ cursor: first.nextCursor, ...args })
        assert.match(JSON.stringify(changed.content), /DOCS_READ_CURSOR/)
      }
      const expectedBuildRevision = (found.structuredContent as { buildRevision: string })
        .buildRevision
      const read = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool({
          name,
          arguments: { identity, expectedBuildRevision, ...args },
        })
      const whole = await read("docs_read")
      assert.equal(whole.isError, false)
      assert.equal(
        JSON.parse((whole.content as { text: string }[])[0]!.text).buildRevision,
        expectedBuildRevision,
      )
      const inventory = await readFile(resolve(root, "dist/site/artifacts.json"))
      const expectedInventoryRevision = createHash("sha256").update(inventory).digest("hex")
      const pinnedUri = resources[0]!.uri + "?inventoryRevision=" + expectedInventoryRevision
      assert.deepEqual((await client.readResource({ uri: pinnedUri })).contents, [
        { ...content, uri: pinnedUri },
      ])
      const verifiedChunk = { identity, section: "body", expectedInventoryRevision, maxBytes: 4 }
      const verifiedFirst = JSON.parse(
        execFileSync(
          process.execPath,
          [
            resolve("packages/cli/dist/cli.js"),
            "read-chunk",
            JSON.stringify(verifiedChunk),
            "--root",
            root,
          ],
          { encoding: "utf8" },
        ),
      ) as { inventoryRevision: string; markdown: string; nextCursor?: string }
      assert.equal(verifiedFirst.inventoryRevision, expectedInventoryRevision)
      assert.ok(verifiedFirst.nextCursor)
      let verifiedMarkdown = verifiedFirst.markdown
      for (let next: string | undefined = verifiedFirst.nextCursor; next;) {
        const verified = await chunk({ ...verifiedChunk, cursor: next })
        assert.equal(verified.isError, false)
        const page = verified.structuredContent as {
          inventoryRevision: string
          markdown: string
          nextCursor?: string
        }
        assert.equal(page.inventoryRevision, expectedInventoryRevision)
        assert.ok(Buffer.byteLength(page.markdown) <= verifiedChunk.maxBytes)
        verifiedMarkdown += page.markdown
        next = page.nextCursor
      }
      assert.equal(verifiedMarkdown, section.markdown)
      const missingPin = await chunk({ section: "body", cursor: verifiedFirst.nextCursor })
      assert.equal(missingPin.isError, true)
      assert.match(JSON.stringify(missingPin.content), /DOCS_READ_CURSOR/)
      const pinnedRead = () => read("docs_read", { expectedInventoryRevision, section: "body" })
      const pinned = await pinnedRead()
      assert.equal(pinned.isError, false)
      const pinnedBody = JSON.parse((pinned.content as { text: string }[])[0]!.text) as {
        inventoryRevision: string
        buildRevision: string
        markdown: string
      }
      assert.equal(pinnedBody.inventoryRevision, expectedInventoryRevision)
      assert.equal(pinnedBody.buildRevision, expectedBuildRevision)
      assert.equal(pinnedBody.markdown, section.markdown)
      const cliPinned = JSON.parse(
        execFileSync(
          process.execPath,
          [
            resolve("packages/cli/dist/cli.js"),
            "op",
            "docs.read",
            JSON.stringify({
              identity,
              section: "body",
              expectedBuildRevision,
              expectedInventoryRevision,
            }),
            "--root",
            root,
          ],
          { encoding: "utf8" },
        ),
      ) as { status: string; result: unknown }
      assert.equal(cliPinned.status, "ok")
      assert.deepEqual(cliPinned.result, pinnedBody)
      const manifestFile = resolve(root, "dist/site/manifest.json")
      const manifestText = await readFile(manifestFile, "utf8")
      const document = (
        JSON.parse(manifestText) as {
          documents: { markdown: string; sections: { markdown: string }[] }[]
        }
      ).documents[0]
      const wholeFile = resolve(root, "dist/site", document.markdown)
      const wholeBytes = await readFile(wholeFile)
      await writeFile(wholeFile, Buffer.concat([wholeBytes, Buffer.from("\n")]))
      await assert.rejects(client.readResource({ uri: pinnedUri }), {
        code: -32603,
        message: /publication verification failed/,
      })
      await writeFile(wholeFile, wholeBytes)
      const sectionFile = resolve(root, "dist/site", document.sections[0].markdown)
      const markdownBytes = await readFile(sectionFile)
      const changedBytes = Buffer.from(markdownBytes)
      changedBytes[0] = changedBytes[0]! ^ 1
      await writeFile(sectionFile, changedBytes)
      const changedSection = await pinnedRead()
      assert.equal(changedSection.isError, true)
      assert.match(JSON.stringify(changedSection.content), /DOCS_ARTIFACT_INTEGRITY/)
      // The mutated first byte is outside the next page's range.
      const changedChunk = await chunk({ ...verifiedChunk, cursor: verifiedFirst.nextCursor })
      assert.equal(changedChunk.isError, true)
      assert.match(JSON.stringify(changedChunk.content), /DOCS_ARTIFACT_INTEGRITY/)
      await writeFile(sectionFile, markdownBytes)
      await writeFile(manifestFile, manifestText + "\n")
      const changedManifest = await pinnedRead()
      assert.equal(changedManifest.isError, true)
      assert.match(
        JSON.stringify(changedManifest.content),
        /DOCS_ARTIFACT_INTEGRITY[\s\S]*manifest\.json/,
      )
      await writeFile(manifestFile, manifestText)
      assert.equal((await pinnedRead()).isError, false)
      const bounded = await read("docs_read_chunk", { section: "body", maxBytes: 6 })
      assert.equal(
        (bounded.structuredContent as { revision: string }).revision,
        expectedBuildRevision,
      )
      const absent = await read("docs_read", { identity: { scope: "guide", id: "absent" } })
      assert.equal(absent.isError, false)
      assert.equal(JSON.parse((absent.content as { text: string }[])[0]!.text), null)
      const file = "content/pages/guide/orchard.md"
      const dataset = "questions.json"
      const datasetPath = resolve(root, dataset)
      const questionBytes =
        JSON.stringify({
          schemaVersion: 1,
          questions: [
            {
              id: "pruning",
              question: "pear",
              expect: { section: "section:guide/orchard#body", source: file },
            },
          ],
        }) + "\n"
      await writeFile(datasetPath, questionBytes)
      const evalTool = (pins: Record<string, string>) =>
        client.callTool({ name: "docs_eval", arguments: { dataset, ...pins } })
      const score = JSON.parse(
        execFileSync(
          process.execPath,
          [resolve("packages/cli/dist/cli.js"), "eval", dataset, "--root", root],
          { encoding: "utf8" },
        ),
      ) as {
        status: string
        datasetRevision: string
        indexRevision: string
        buildRevision: string
        citations: unknown
        questions: unknown[]
      }
      const pins = {
        expectedDatasetRevision: score.datasetRevision,
        expectedIndexRevision: score.indexRevision,
      }
      assert.equal(score.datasetRevision, createHash("sha256").update(questionBytes).digest("hex"))
      assert.equal(score.status, "pass")
      assert.deepEqual(score.citations, { checked: 1, correct: 1 })
      assert.deepEqual(score.questions[0], {
        id: "pruning",
        rank: 1,
        hit: true,
        cited: true,
        top: ["section:guide/orchard#body"],
      })
      assert.equal(
        score.indexRevision,
        (found.structuredContent as { indexRevision: string }).indexRevision,
      )
      assert.deepEqual((await evalTool(pins)).structuredContent, score)
      assert.deepEqual((await evalTool({ ...pins, expectedInventoryRevision })).structuredContent, {
        ...score,
        inventoryRevision: expectedInventoryRevision,
      })
      await writeFile(datasetPath, questionBytes + "\n")
      assert.match(
        JSON.stringify((await evalTool(pins)).content),
        /DOCS_EVAL_REVISION[\s\S]*questions\.json/,
      )
      await writeFile(datasetPath, questionBytes)
      const searchFile = resolve(root, "dist/site/search.json")
      const previousIndex = await readFile(searchFile)
      assert.equal(previousIndex.at(-1), 10)
      await writeFile(searchFile, previousIndex.subarray(0, -1))
      const changedIndex = await evalTool({ ...pins, expectedInventoryRevision })
      assert.equal(changedIndex.isError, true)
      assert.match(
        JSON.stringify(changedIndex.content),
        /DOCS_ARTIFACT_INTEGRITY[\s\S]*search\.json/,
      )
      assert.deepEqual((await evalTool(pins)).structuredContent, score)
      await writeFile(searchFile, previousIndex)
      await writeFile(resolve(root, "content/pages/guide/orchard.md"), "# Orchard\n\nUpdated.")
      await buildSite(root)
      await assert.rejects(client.readResource({ uri: pinnedUri }), {
        code: -32603,
        message: /publication verification failed/,
      })
      assert.match(
        JSON.stringify((await chunk({ cursor: first.nextCursor })).content),
        /DOCS_READ_CURSOR/,
      )
      const replacedChunk = await chunk({ ...verifiedChunk, cursor: verifiedFirst.nextCursor })
      assert.equal(replacedChunk.isError, true)
      assert.match(JSON.stringify(replacedChunk.content), /DOCS_ARTIFACT_INTEGRITY/)
      const replaced = await client.callTool({
        name: "docs_read",
        arguments: { identity, expectedInventoryRevision },
      })
      assert.equal(replaced.isError, true)
      assert.match(
        JSON.stringify(replaced.content),
        /DOCS_ARTIFACT_INTEGRITY[\s\S]*artifacts\.json/,
      )

      assert.match(
        JSON.stringify((await evalTool(pins)).content),
        /DOCS_EVAL_REVISION[\s\S]*search\.json/,
      )
      const fresh = (await evalTool({ expectedDatasetRevision: score.datasetRevision }))
        .structuredContent as typeof score
      assert.equal(fresh.status, "fail")
      assert.deepEqual(fresh.questions[0], {
        id: "pruning",
        rank: null,
        hit: false,
        cited: false,
        top: [],
      })
      assert.notEqual(fresh.indexRevision, score.indexRevision)
      assert.notEqual(fresh.buildRevision, score.buildRevision)
      for (const name of ["docs_read", "docs_read_chunk"]) {
        const staleRead = await read(name)
        assert.equal(staleRead.isError, true)
        assert.match(JSON.stringify(staleRead.content), /DOCS_BUILD_REVISION/)
      }
      const currentIndex = await readFile(searchFile)
      assert.notDeepEqual(previousIndex, currentIndex)
      await writeFile(searchFile, previousIndex)
      const mismatched = await client.callTool({
        name: "docs_search",
        arguments: { query: "pear" },
      })
      assert.equal(mismatched.isError, true)
      assert.match(JSON.stringify(mismatched.content), /DOCS_SEARCH_INVALID/)
      await writeFile(
        resolve(root, "questions.json"),
        JSON.stringify({ schemaVersion: 1, questions: [] }),
      )
      const evaluation = spawnSync(
        process.execPath,
        [
          resolve("packages/cli/dist/cli.js"),
          "op",
          "docs.eval",
          '{"dataset":"questions.json"}',
          "--root",
          root,
        ],
        { encoding: "utf8" },
      )
      assert.equal(evaluation.status, 1)
      const diagnostic = (
        JSON.parse(evaluation.stdout) as { diagnostics: { code: string; source: string }[] }
      ).diagnostics[0]
      assert.equal(diagnostic.code, "DOCS_SEARCH_INVALID")
      assert.equal(diagnostic.source, "search.json")
      await writeFile(searchFile, currentIndex)
      const recovered = await client.callTool({
        name: "docs_search",
        arguments: { query: "Updated" },
      })
      assert.ok(!recovered.isError)
      assert.match(JSON.stringify(recovered.structuredContent), /section:guide\/orchard#body/)

      const manifest = JSON.parse(await readFile(manifestFile, "utf8")) as {
        search: { entries: number }
      }
      manifest.search.entries += 1
      await writeFile(manifestFile, JSON.stringify(manifest))
      const wrongCount = await client.callTool({
        name: "docs_search",
        arguments: { query: "Updated" },
      })
      assert.equal(wrongCount.isError, true)
      assert.match(JSON.stringify(wrongCount.content), /entry count/)

      // The directory is published, but its manifest can no longer be decoded.
      await writeFile(resolve(root, "dist/site/manifest.json"), "{")
      for (const request of [
        () => client.listResources(),
        () => client.readResource({ uri: resources[0]!.uri }),
      ])
        await assert.rejects(request, { code: -32603 })
      await client.ping()
    } finally {
      await client.close()
    }
  },
)

test("CLI and MCP pin the active build from ranked search through document reads and semantic trace", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/search-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  for (const id of ["apple", "pear", "quince", "plum"])
    await writeFile(resolve(root, `content/pages/guide/${id}.md`), `# ${id}\n\nOrchard guide.\n`)
  await buildSite(root)
  const cli = resolve("packages/cli/dist/cli.js")
  const context = { locale: "en", version: "v1" }
  const query = "orchard"
  type SearchPage = {
    results: { section: string; document: string; citation: { revision: string } }[]
    nextCursor?: string
    buildRevision: string
    indexRevision: string
  }
  const run = (...flags: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [cli, "search", query, JSON.stringify(context), ...flags, "--root", root],
        { encoding: "utf8" },
      ),
    ) as SearchPage
  const all = run()
  assert.equal(all.results.length, 4)
  const first = run("--limit", "1")
  assert.equal(first.results.length, 1)
  assert.ok(first.nextCursor)
  const client = new Client({ name: "search-reader", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [cli, "mcp", "--advanced", "--no-project-code", "--root", root],
      }),
    )
    await client.listTools()
    const search = (args: Record<string, unknown>) =>
      client.callTool({ name: "docs_search", arguments: { query, context, ...args } })
    const expectedBuildRevision: string = first.buildRevision
    const hit = first.results[0] as { section: string; document: string }
    const identity = { scope: "guide", id: hit.document.split("/").at(-1) }
    const body = await client.callTool({
      name: "docs_read_chunk",
      arguments: { identity, section: "body", expectedBuildRevision },
    })
    assert.equal(body.isError, false)
    assert.match(JSON.stringify(body.structuredContent), /Orchard guide/)
    const trace = JSON.parse(
      execFileSync(
        process.execPath,
        [
          cli,
          "op",
          "semantic.trace",
          JSON.stringify({ id: hit.section, expectedBuildRevision }),
          "--no-project-code",
          "--root",
          root,
        ],
        { encoding: "utf8" },
      ),
    ) as { status: string; result: { revision: string; value: { entity: string }[] } }
    assert.equal(trace.status, "ok")
    assert.equal(trace.result.value[0].entity, hit.section)
    const expectedRevision: string = trace.result.revision
    const expectedInventoryRevision = createHash("sha256")
      .update(await readFile(resolve(root, "dist/site/artifacts.json")))
      .digest("hex")
    const verifiedSearch = JSON.parse(
      execFileSync(
        process.execPath,
        [
          cli,
          "op",
          "docs.search",
          JSON.stringify({ query, context, limit: 1, expectedInventoryRevision }),
          "--root",
          root,
        ],
        { encoding: "utf8" },
      ),
    ) as { status: string; result: SearchPage & { inventoryRevision: string } }
    assert.equal(verifiedSearch.status, "ok")
    const verifiedFirst = verifiedSearch.result
    assert.equal(verifiedFirst.inventoryRevision, expectedInventoryRevision)
    const withInventory = (result: { citation: { revision: string } }) => ({
      ...result,
      citation: { ...result.citation, inventoryRevision: expectedInventoryRevision },
    })
    assert.deepEqual(verifiedFirst.results, first.results.map(withInventory))
    const verifiedNext = await search({
      cursor: verifiedFirst.nextCursor,
      expectedInventoryRevision,
    })
    assert.equal(verifiedNext.isError, false)
    const verifiedPage = verifiedNext.structuredContent as {
      results: unknown[]
      nextCursor?: string
      inventoryRevision: string
    }
    assert.equal(verifiedPage.inventoryRevision, expectedInventoryRevision)
    assert.equal(verifiedPage.nextCursor, undefined)
    assert.deepEqual(
      [...verifiedFirst.results, ...verifiedPage.results],
      all.results.map(withInventory),
    )
    assert.match(
      JSON.stringify((await search({ cursor: verifiedFirst.nextCursor })).content),
      /DOCS_SEARCH_CURSOR/,
    )
    const semantic = (name: string, build: string, pins: Record<string, string> = {}) =>
      client.callTool({
        name: "semantic_" + name,
        arguments: {
          ...(name === "entities" ? { type: "section" } : { id: hit.section }),
          expectedRevision,
          expectedBuildRevision: build,
          ...pins,
        },
      })
    for (const name of ["entities", "entity", "relations", "trace"]) {
      const verified = await semantic(name, expectedBuildRevision, { expectedInventoryRevision })
      assert.equal(verified.isError, false, name)
      assert.equal(
        (verified.structuredContent as { inventoryRevision: string }).inventoryRevision,
        expectedInventoryRevision,
        name,
      )
    }
    const second = await search({
      cursor: first.nextCursor,
      context: { version: "v1", locale: "en" },
      limit: 1,
    })
    assert.equal(second.isError, false)
    const page = second.structuredContent as { results: unknown[]; nextCursor: string }
    const last = run("--cursor", page.nextCursor)
    assert.deepEqual([...first.results, ...page.results, ...last.results], all.results)
    assert.equal(last.nextCursor, undefined)
    for (const changed of [{ query: "pear" }, { context: { locale: "fr", version: "v1" } }]) {
      const stale = await search({ cursor: first.nextCursor, ...changed })
      assert.equal(stale.isError, true)
      assert.match(JSON.stringify(stale.content), /DOCS_SEARCH_CURSOR/)
    }

    await mkdir(resolve(root, "public"))
    await writeFile(resolve(root, "public/download.txt"), "A new download")
    await buildSite(root)
    const updated = run()
    assert.notEqual(updated.buildRevision, first.buildRevision)
    assert.equal(updated.indexRevision, first.indexRevision)
    assert.deepEqual(
      updated.results,
      all.results.map((result: { citation: { revision: string } }) => ({
        ...result,
        citation: { ...result.citation, revision: updated.buildRevision },
      })),
    )
    const stale = await search({ cursor: first.nextCursor })
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_SEARCH_CURSOR/)
    const pinned = await search({ expectedBuildRevision: first.buildRevision })
    assert.equal(pinned.isError, true)
    assert.match(JSON.stringify(pinned.content), /DOCS_BUILD_REVISION/)
    const oldInventory = await search({ expectedInventoryRevision })
    assert.equal(oldInventory.isError, true)
    assert.match(
      JSON.stringify(oldInventory.content),
      /DOCS_ARTIFACT_INTEGRITY[\s\S]*artifacts\.json/,
    )
    for (const name of ["entities", "entity", "relations", "trace"]) {
      const old = await semantic(name, expectedBuildRevision)
      assert.equal(old.isError, true, name)
      assert.match(JSON.stringify(old.content), /DOCS_BUILD_REVISION/, name)
      const sameGraph = await semantic(name, updated.buildRevision)
      assert.equal(sameGraph.isError, false, name)
      assert.equal(
        (sameGraph.structuredContent as { revision: string }).revision,
        expectedRevision,
        name,
      )
      const staleInventory = await semantic(name, updated.buildRevision, {
        expectedInventoryRevision,
      })
      assert.equal(staleInventory.isError, true, name)
      assert.match(
        JSON.stringify(staleInventory.content),
        /DOCS_ARTIFACT_INTEGRITY[\s\S]*artifacts\.json/,
        name,
      )
    }
  } finally {
    await client.close()
  }
})

test("bounded CLI and MCP relation reads share cursors pinned to the published graph and query", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/relation-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  const source = resolve(root, "content/pages/guide/index.md")
  await writeFile(source, "# Catalog")
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    export const collections = () => ({})
    export const sources = [defineSource({ sourceId: "catalog", implementationRevision: "1", load() {
      const entities = Array.from({ length: 27 }, (_, i) => ({ type: "record", id: "record:entry-" + i,
        data: i, provenance: [], relations: [{ type: "references", target: "record:catalog", order: i }] }))
      return { facts: [...entities,
        { type: "record", id: "record:catalog", data: { title: "Catalog" }, provenance: [{ source: "content/pages/guide/index.md" }] },
        { type: "record", id: "record:localized", context: { locale: "en" }, data: "English", provenance: [] },
        { type: "record", id: "record:localized", context: { version: "v1" }, data: "Version one", provenance: [] },
      ] }
    } })]

export default { collections: Object.values(collections()), sources }
`,
  )
  await buildSite(root)
  const id = "record:catalog",
    options = { direction: "in", type: "references" }
  const cli = resolve("packages/cli/dist/cli.js")
  const first = JSON.parse(
    execFileSync(
      process.execPath,
      [cli, "relations", id, JSON.stringify(options), "--root", root],
      { encoding: "utf8" },
    ),
  ) as {
    status: string
    total: number
    revision: string
    relations: { order: number }[]
    nextCursor?: string
  }
  assert.equal(first.status, "found")
  assert.equal(first.total, 27)
  assert.deepEqual(
    first.relations.map((edge: { order: number }) => edge.order),
    Array.from({ length: 25 }, (_, i) => i),
  )
  const client = new Client({ name: "catalog-reader", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [cli, "mcp", "--advanced", "--no-project-code", "--root", root],
      }),
    )
    const { tools } = await client.listTools()
    const entityTool = tools.find((tool) => tool.name === "semantic_entity")!
    const relationOption = entityTool.inputSchema.properties?.includeRelations
    assert.ok(relationOption && "type" in relationOption)
    assert.equal(relationOption.type, "boolean")
    assert.ok(entityTool.outputSchema?.properties?.resolution)
    const discoverySchema = tools.find((tool) => tool.name === "semantic_entities")?.outputSchema
    const summarySchema = discoverySchema?.properties?.entities as { items: { required: string[] } }
    assert.deepEqual(summarySchema?.items?.required, ["id", "type", "contexts"])
    const traceSchema = tools.find((tool) => tool.name === "semantic_trace")?.outputSchema
    const stepSchema = traceSchema?.properties?.value as {
      items: { required: string[]; properties: { via: { required: string[] } } }
    }
    assert.deepEqual(stepSchema?.items?.required, ["entity", "type", "variant", "provenance"])
    assert.deepEqual(stepSchema.items.properties.via.required, ["relation", "type", "from"])
    const discovery = { subjectPrefix: "entry-", type: "record" }
    const listed = JSON.parse(
      execFileSync(process.execPath, [cli, "entities", JSON.stringify(discovery), "--root", root], {
        encoding: "utf8",
      }),
    ) as { entities: unknown[]; nextCursor?: string }
    const discover = (args: Record<string, unknown>) =>
      client.callTool({
        name: "semantic_entities",
        arguments: { ...discovery, cursor: listed.nextCursor, ...args },
      })
    const rest = (await discover({})).structuredContent as {
      entities: { id: string }[]
      nextCursor?: string
    }
    assert.equal(rest.nextCursor, undefined)
    assert.deepEqual(
      [...listed.entities, ...rest.entities],
      Array.from({ length: 27 }, (_, i) => "record:entry-" + i)
        .sort()
        .map((id) => ({ id, type: "record", contexts: [{}] })),
    )
    assert.match(JSON.stringify((await discover({ type: "api" })).content), /DOCS_ENTITY_CURSOR/)
    const page = (args: Record<string, unknown>) =>
      client.callTool({ name: "semantic_relations", arguments: { id, ...options, ...args } })
    const second = await page({ cursor: first.nextCursor })
    assert.ok(!second.isError)
    const body = second.structuredContent as {
      revision: string
      relations: { order: number }[]
      nextCursor?: string
    }
    assert.equal(body.revision, first.revision)
    assert.deepEqual(
      body.relations.map((edge) => edge.order),
      [25, 26],
    )
    assert.equal(body.nextCursor, undefined)
    for (const change of [
      { direction: "out" },
      { context: { locale: "en" } },
      { type: "contains" },
      { id: "record:entry-0" },
    ]) {
      const result = await page({ cursor: first.nextCursor, ...change })
      assert.equal(result.isError, true)
      assert.match(JSON.stringify(result.content), /DOCS_RELATION_CURSOR/)
    }
    assert.deepEqual((await page({ id: "record:absent" })).structuredContent, {
      id: "record:absent",
      status: "not-found",
      revision: first.revision,
      relations: [],
      total: 0,
    })
    const tooLarge = await page({ limit: 101 })
    assert.equal(tooLarge.isError, true)
    assert.match(JSON.stringify(tooLarge.content), /DOCS_OPERATION_INPUT/)
    const pinned = (name: string, args: Record<string, unknown> = {}) =>
      client.callTool({
        name: "semantic_" + name,
        arguments: {
          ...(name === "entities" ? discovery : { id }),
          expectedRevision: first.revision,
          ...args,
        },
      })
    for (const name of ["entities", "entity", "relations", "trace"]) {
      const result = await pinned(name)
      assert.equal(result.isError, false)
      assert.equal((result.structuredContent as { revision: string }).revision, first.revision)
    }
    const legacy = (await pinned("entity")).structuredContent as {
      relations: { in: unknown[] }
      resolution: { value: { data: unknown; provenance: unknown[] } }
    }
    assert.equal(legacy.relations.in.length, 27)
    const compact = JSON.parse(
      execFileSync(process.execPath, [cli, "entity", id, "--no-relations", "--root", root], {
        encoding: "utf8",
      }),
    ) as Omit<typeof legacy, "relations">
    const { relations: _relations, ...fact } = legacy
    assert.deepEqual(compact, fact)
    assert.deepEqual(compact.resolution.value.data, { title: "Catalog" })
    assert.deepEqual(compact.resolution.value.provenance, [
      { source: "content/pages/guide/index.md" },
    ])
    assert.deepEqual(
      (await pinned("entity", { includeRelations: false })).structuredContent,
      compact,
    )
    const trace = await pinned("trace", { id: "document:guide/index" })
    assert.equal(trace.isError, false)
    const traced = trace.structuredContent as {
      status: string
      value: {
        entity: string
        via?: { from: string; type: string }
        provenance: { source: string }[]
      }[]
    }
    assert.equal(traced.status, "exact")
    assert.equal(traced.value[0]?.entity, "document:guide/index")
    assert.ok(
      traced.value.some(
        (step) =>
          step.via?.from === "document:guide/index" &&
          step.via.type === "contains" &&
          step.provenance.some((source) => source.source === "content/pages/guide/index.md"),
      ),
    )
    const expectedInventoryRevision = createHash("sha256")
      .update(await readFile(resolve(root, "dist/site/artifacts.json")))
      .digest("hex")
    const pinnedList = JSON.parse(
      execFileSync(
        process.execPath,
        [
          cli,
          "entities",
          JSON.stringify({ ...discovery, expectedInventoryRevision }),
          "--root",
          root,
        ],
        { encoding: "utf8" },
      ),
    ) as { inventoryRevision: string; entities: unknown[]; nextCursor?: string }
    assert.equal(pinnedList.inventoryRevision, expectedInventoryRevision)
    assert.deepEqual(pinnedList.entities, listed.entities)
    const pinnedRest = await discover({ cursor: pinnedList.nextCursor, expectedInventoryRevision })
    assert.equal(pinnedRest.isError, false)
    assert.deepEqual(pinnedRest.structuredContent, {
      ...rest,
      inventoryRevision: expectedInventoryRevision,
    })
    assert.match(
      JSON.stringify((await discover({ cursor: pinnedList.nextCursor })).content),
      /DOCS_ENTITY_CURSOR/,
    )
    const pinnedPage = await page({ expectedInventoryRevision })
    assert.equal(pinnedPage.isError, false)
    const pinnedRelations = pinnedPage.structuredContent as {
      inventoryRevision: string
      nextCursor: string
    }
    assert.equal(pinnedRelations.inventoryRevision, expectedInventoryRevision)
    const pinnedLast = await page({ cursor: pinnedRelations.nextCursor, expectedInventoryRevision })
    assert.equal(pinnedLast.isError, false)
    assert.deepEqual(pinnedLast.structuredContent, {
      ...body,
      inventoryRevision: expectedInventoryRevision,
    })
    assert.match(
      JSON.stringify((await page({ cursor: pinnedRelations.nextCursor })).content),
      /DOCS_RELATION_CURSOR/,
    )

    const manifest = JSON.parse(
      await readFile(resolve(root, "dist/site/manifest.json"), "utf8"),
    ) as { semantic: { shards: Record<string, { path: string }> } }
    const shard = resolve(root, "dist/site", manifest.semantic.shards.catalog.path)
    const originalShard = await readFile(shard, "utf8")
    assert.ok(!originalShard.endsWith("\n"))
    await writeFile(shard, originalShard + "\n")
    const broken = await pinned("entity", { expectedInventoryRevision, includeRelations: false })
    assert.equal(broken.isError, true)
    assert.match(JSON.stringify(broken.content), /DOCS_ARTIFACT_INTEGRITY/)
    assert.equal((await pinned("entity", { includeRelations: false })).isError, false)
    await writeFile(shard, originalShard)
    const invalid = await pinned("entity", { includeRelations: "false" })
    assert.equal(invalid.isError, true)
    assert.match(JSON.stringify(invalid.content), /DOCS_OPERATION_INPUT/)
    const locale = { locale: "en" },
      edition = { version: "v1" }
    for (const [context, expected] of [
      [{ locale: "fr" }, { status: "unsupported-context", available: [locale, edition] }],
      [
        { ...locale, ...edition },
        { status: "ambiguous", candidates: [locale, edition] },
      ],
    ] as const) {
      const result = await pinned("entity", {
        id: "record:localized",
        context,
        includeRelations: false,
      })
      assert.equal(result.isError, false)
      assert.deepEqual((result.structuredContent as { resolution: unknown }).resolution, expected)
      const traceMiss = await pinned("trace", { id: "record:localized", context })
      assert.equal(traceMiss.isError, false)
      assert.deepEqual(traceMiss.structuredContent, {
        id: "record:localized",
        revision: first.revision,
        shardsRead: 1,
        ...expected,
      })
    }
    const missing = await pinned("entity", { id: "record:absent" })
    assert.deepEqual(missing.structuredContent, {
      id: "record:absent",
      status: "not-found",
      revision: first.revision,
    })
    assert.deepEqual((await pinned("trace", { id: "record:absent" })).structuredContent, {
      id: "record:absent",
      status: "not-found",
      revision: first.revision,
      shardsRead: 0,
    })
    await writeFile(source, "# Catalog\n\nUpdated publication.")
    await buildSite(root)
    assert.match(JSON.stringify((await discover({})).content), /DOCS_ENTITY_CURSOR/)
    for (const name of ["entities", "entity", "relations", "trace"]) {
      const result = await pinned(name, name === "entity" ? { includeRelations: false } : {})
      assert.equal(result.isError, true)
      assert.match(JSON.stringify(result.content), /DOCS_SEMANTIC_REVISION/)
    }
    const stale = await page({ cursor: first.nextCursor })
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_RELATION_CURSOR/)
  } finally {
    await client.close()
  }
})

test("a resources-only MCP consumer can attach verified facts in a publication with no pages", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/model-resources-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  await writeFile(
    resolve(root, "content/catalog.json"),
    JSON.stringify(Array.from({ length: 101 }, (_, i) => "catalog/" + i)),
  )
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/site/config"
    export default defineConfig({ sources: [defineSource({ sourceId: "catalog", implementationRevision: "1", async load({ read }) {
      const source = "content/catalog.json", { text, revision } = await read(source)
      return { facts: JSON.parse(text).map((subject, i) => ({ id: "record:" + subject, type: "record",
        context: { version: "v1" }, data: { ordinal: i }, provenance: [{ source, revision }],
        relations: i ? [] : [{ type: "references", target: "record:catalog/1" }] })) }
    } })] })`,
  )
  await buildSite(root)
  const client = new Client({ name: "attachment-reader", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          resolve("packages/cli/dist/cli.js"),
          "mcp",
          "--advanced",
          "--root",
          root,
          "--no-project-code",
        ],
      }),
    )
    const first = await client.listResources()
    assert.equal(first.resources.length, 100)
    assert.ok(first.nextCursor)
    const second = await client.listResources({ cursor: first.nextCursor })
    assert.equal(second.nextCursor, undefined)
    const resources = [...first.resources, ...second.resources]
    assert.deepEqual(
      resources.map((item) => item.name),
      Array.from({ length: 101 }, (_, i) => "catalog/" + i).sort(),
    )
    const { uri, mimeType } = resources[0]!
    assert.equal(mimeType, "application/json")
    const [content] = (await client.readResource({ uri })).contents
    assert.ok(content && "text" in content)
    const graph = JSON.parse(content.text) as {
      subject: string
      revision: string
      entities: {
        id: string
        variants: { data: unknown; context: unknown; provenance: { source: string }[] }[]
      }[]
      relations: { target: string }[]
    }
    assert.equal(graph.subject, "catalog/0")
    assert.equal(graph.entities[0].id, "record:catalog/0")
    const variant = graph.entities[0].variants[0]
    assert.deepEqual(variant.data, { ordinal: 0 })
    assert.deepEqual(variant.context, { version: "v1" })
    assert.equal(variant.provenance[0].source, "content/catalog.json")
    assert.equal(graph.relations[0].target, "record:catalog/1")
    await assert.rejects(client.readResource({ uri: "docs://semantic/missing" }), { code: -32002 })
    const site = resolve(root, "dist/site")
    const inventory = createHash("sha256")
      .update(await readFile(resolve(site, "artifacts.json")))
      .digest("hex")
    const pinnedUri = uri + "?inventoryRevision=" + inventory
    assert.deepEqual((await client.readResource({ uri: pinnedUri })).contents, [
      { ...content, uri: pinnedUri },
    ])
    await assert.rejects(
      client.readResource({ uri: "docs://semantic/missing?inventoryRevision=" + inventory }),
      { code: -32002 },
    )
    const { semantic } = JSON.parse(await readFile(resolve(site, "manifest.json"), "utf8")) as {
      semantic: { revision: string; shards: Record<string, { path: string }> }
    }
    assert.equal(graph.revision, semantic.revision)
    const graphFile = resolve(site, semantic.shards["catalog/0"].path)
    const graphText = await readFile(graphFile, "utf8")
    await writeFile(graphFile, graphText + "\n")
    assert.deepEqual((await client.readResource({ uri })).contents, [content])
    await assert.rejects(client.readResource({ uri: pinnedUri }), {
      code: -32603,
      message: /publication verification failed/,
    })
    await writeFile(graphFile, "{}")
    await assert.rejects(client.readResource({ uri }), { code: -32603 })
  } finally {
    await client.close()
  }
})

test("agent MCP topic returns one compact excerpt and reopens the cited heading without guessing", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/mcp-agent-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  for (const id of ["apple", "pear", "plum"])
    await writeFile(
      resolve(root, `content/pages/guide/${id}.md`),
      `# ${id}\n\nAn orchard handbook.\n\n## Quick start\n\nPrune ${id} trees in winter.\n\n## Notes\n\nDo not quote this unrelated section.\n`,
    )
  await buildSite(root)
  const client = new Client({ name: "agent-reader", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          resolve("packages/cli/dist/cli.js"),
          "mcp",
          "--topic",
          "agent",
          "--no-project-code",
          "--root",
          root,
        ],
      }),
    )
    const { tools } = await client.listTools()
    const contextTool = tools.find(({ name }) => name === "docs_context")
    const readTool = tools.find(({ name }) => name === "docs_read")
    assert.deepEqual(tools.map(({ name }) => name).sort(), ["docs_context", "docs_read"])
    assert.deepEqual(Object.keys(contextTool!.inputSchema.properties!).sort(), [
      "context",
      "limit",
      "query",
    ])
    assert.deepEqual(Object.keys(readTool!.inputSchema.properties!), ["citation"])
    const ask = (arguments_: Record<string, unknown>) =>
      client.callTool({ name: "docs_context", arguments: arguments_ })
    const query = { query: "prune pear trees in winter", context: { locale: "en" } }
    const reply = await ask(query)
    assert.ok(!reply.isError, JSON.stringify(reply.content))
    const receipt = reply.structuredContent as {
      buildRevision: string
      results: { markdown: string; citation: { route: string; revision: string }; rank?: number }[]
    }
    assert.equal(receipt.results.length, 1)
    const [{ markdown, citation, rank }] = receipt.results as [(typeof receipt.results)[number]]
    assert.equal(rank, undefined)
    assert.match(markdown, /Prune pear trees in winter/)
    assert.match(citation.route, /\/pear\/#quick-start$/)
    assert.equal(citation.revision, receipt.buildRevision)
    const read = (arguments_: Record<string, unknown>) =>
      client.callTool({ name: "docs_read", arguments: arguments_ })
    const expanded = await read({ citation })
    assert.ok(!expanded.isError, JSON.stringify(expanded.content))
    const result = JSON.parse((expanded.content as { text: string }[])[0]!.text) as {
      markdown: string
      buildRevision: string
    }
    assert.match(result.markdown, /Prune pear trees in winter/)
    assert.doesNotMatch(result.markdown, /unrelated section/)
    assert.equal(result.buildRevision, receipt.buildRevision)
    assert.equal((await read({ citation: { ...citation, revision: "stale" } })).isError, true)
    assert.equal((await read({ citation, section: "quick-start" })).isError, true)
    assert.equal((await ask({ ...query, project: "." })).isError, true)
    const wide = await ask({ query: "orchard handbook", limit: 3 })
    assert.ok(!wide.isError, JSON.stringify(wide.content))
    assert.equal((wide.structuredContent as typeof receipt).results.length, 3)
    const missing = await ask({ query: "zyxwvutsrqpo nonsense" })
    assert.ok(!missing.isError)
    assert.equal((missing.structuredContent as { status: string }).status, "no-applicable-results")
  } finally {
    await client.close()
  }
})

test("local manifest reuse is invalidated by changed bytes even at the same claimed revision", async (t) => {
  const { published } = await import("../packages/cli/src/operations-publication-reader.ts")
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "mcp-manifest-cache-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "dist/site"), { recursive: true })
  const path = resolve(root, "dist/site/manifest.json")
  const before = JSON.stringify({ schemaVersion: 1, buildRevision: "same", documents: [] })
  await writeFile(path, before)
  const first = (await published(root)).manifest
  assert.equal((await published(root)).manifest, first)
  await writeFile(path, before.replace('"documents":[]', '"documents":[],"basePath":"/new"'))
  const updated = (await published(root)).manifest
  assert.notEqual(updated, first)
  assert.equal(updated.buildRevision, first.buildRevision)
  assert.equal(updated.basePath, "/new")
  await writeFile(path, "{")
  await assert.rejects(published(root), SyntaxError)
})

import solid from "@solidjs/vite-plugin"
import { randomUUID } from "node:crypto"
import { defineConfig, type Plugin } from "vite"
import type { ContentTree } from "@docs-sdk-dev/core/content"
import { openStepJournal, type LoggedStep } from "./src/step-journal.js"
import { Step } from "prosemirror-transform"
import { editorDocument, portableDocument } from "./src/adapter.js"

const initial: ContentTree = { schemaVersion: 1, blocks: [{ type: "paragraph", blockId: "notice",
  children: [{ type: "text", value: "The garden is open." }] }] }

function networkDraft(): Plugin {
  return { name: "local-network-draft", async configureServer(server) {
    const path = process.env.DOCS_EDITOR_DRAFT_DB
    const journal = path ? await openStepJournal(path, initial) : undefined
    server.httpServer?.once("close", () => journal?.close())
    const epoch = journal?.epoch ?? randomUUID()
    let doc = editorDocument(journal?.initial ?? initial)
    const log: LoggedStep[] = []
    function apply(entries: LoggedStep[]) {
      let candidate = doc
      for (const entry of entries) {
        const result = Step.fromJSON(doc.type.schema, entry.step).apply(candidate)
        if (!result.doc) throw new Error("Invalid step.")
        candidate = result.doc
      }
      candidate.check()
      portableDocument(candidate)
      return candidate
    }
    function refresh() {
      const missing = journal?.since(log.length)
      if (missing?.length) {
        doc = apply(missing)
        for (const entry of missing) log.push(entry)
      }
    }
    server.middlewares.use("/draft", async (req, res, next) => {
      res.setHeader("Content-Type", "application/json")
      res.setHeader("Cache-Control", "no-store")
      if (req.method === "GET") {
        try { refresh() } catch (error) { next(error); return }
        res.end(JSON.stringify({ epoch, version: log.length, content: portableDocument(doc) }))
        return
      }
      if (req.method !== "POST" || req.headers["content-type"] !== "application/json") {
        res.writeHead(405).end()
        return
      }
      try {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(Buffer.from(chunk))
        const batch = JSON.parse(Buffer.concat(chunks).toString("utf8"))
        try { refresh() } catch (error) { next(error); return }
        if (batch.epoch !== epoch) { res.writeHead(409).end(); return }
        if (!Number.isSafeInteger(batch.version) || batch.version < 0 || batch.version > log.length ||
          typeof batch.client !== "string" || !Array.isArray(batch.steps)) throw new Error("Invalid batch.")
        if (batch.version === log.length && batch.steps.length) {
          const entries = batch.steps.map((step: unknown) => ({ client: batch.client, step }))
          const candidate = apply(entries)
          try {
            if (!journal || journal.append(batch.version, entries)) {
              for (const entry of entries) log.push(entry)
              doc = candidate
            } else refresh()
          } catch (error) { next(error); return }
        }
        res.end(JSON.stringify(log.slice(batch.version)))
      } catch {
        res.writeHead(400).end(JSON.stringify({ error: "Invalid draft update." }))
      }
    })
  } }
}

export default defineConfig({ plugins: [solid(), networkDraft()], optimizeDeps: { exclude: ["@ui-sdk/core"] }, server: { host: "127.0.0.1" } })

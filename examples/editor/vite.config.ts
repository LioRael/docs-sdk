import { randomUUID } from "node:crypto"
import { defineConfig, type Plugin } from "vite"
import { Step } from "prosemirror-transform"
import { editorDocument, portableDocument } from "./src/adapter.js"

// One local editor room per dev server. Accepted steps and the initial version share a single lifetime.
function networkDraft(): Plugin {
  const epoch = randomUUID()
  let doc = editorDocument({ schemaVersion: 1, blocks: [{ type: "paragraph", blockId: "notice",
    children: [{ type: "text", value: "The garden is open." }] }] })
  const log: { client: string; step: ReturnType<Step["toJSON"]> }[] = []
  return { name: "local-network-draft", configureServer(server) {
    server.middlewares.use("/draft", async (req, res) => {
      res.setHeader("Content-Type", "application/json")
      res.setHeader("Cache-Control", "no-store")
      if (req.method === "GET") {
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
        if (batch.epoch !== epoch) { res.writeHead(409).end(); return }
        if (!Number.isSafeInteger(batch.version) || batch.version < 0 || batch.version > log.length ||
          typeof batch.client !== "string" || !Array.isArray(batch.steps)) throw new Error("Invalid batch.")
        if (batch.version === log.length && batch.steps.length) {
          let candidate = doc
          for (const encoded of batch.steps) {
            const result = Step.fromJSON(doc.type.schema, encoded).apply(candidate)
            if (!result.doc) throw new Error("Invalid step.")
            candidate = result.doc
          }
          candidate.check()
          portableDocument(candidate)
          const entries = batch.steps.map((step: unknown) => ({ client: batch.client, step }))
          for (const entry of entries) log.push(entry)
          doc = candidate
        }
        res.end(JSON.stringify(log.slice(batch.version)))
      } catch {
        res.writeHead(400).end(JSON.stringify({ error: "Invalid draft update." }))
      }
    })
  } }
}

export default defineConfig({ plugins: [networkDraft()], server: { host: "127.0.0.1" } })

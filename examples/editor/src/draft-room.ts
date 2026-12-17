import type { IncomingMessage, ServerResponse } from "node:http"
import { randomUUID } from "node:crypto"
import type { ContentTree } from "@docs-sdk-dev/core/content"
import { openStepJournal, type LoggedStep } from "./step-journal.js"
import { Step } from "prosemirror-transform"
import { editorDocument, portableDocument } from "./adapter.js"

/** The body a client posts; each field is checked before the steps are applied. */
interface DraftUpdate {
  epoch: string
  version: number
  client: string
  steps: unknown[]
}

const initial: ContentTree = {
  schemaVersion: 1,
  blocks: [
    {
      type: "paragraph",
      blockId: "notice",
      children: [{ type: "text", value: "The garden is open." }],
    },
  ],
}

export async function openDraftRoom(path?: string) {
  const journal = path ? await openStepJournal(path, initial) : undefined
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
  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("Content-Type", "application/json")
    res.setHeader("Cache-Control", "no-store")
    if (req.method === "GET") {
      refresh()
      res.end(JSON.stringify({ epoch, version: log.length, content: portableDocument(doc) }))
      return
    }
    if (req.method !== "POST" || req.headers["content-type"] !== "application/json") {
      res.writeHead(405).end()
      return
    }
    let batch: DraftUpdate | null
    try {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      batch = JSON.parse(Buffer.concat(chunks).toString("utf8")) as DraftUpdate | null
      if (batch === null) throw new Error("Missing draft update.")
    } catch {
      res.writeHead(400).end(JSON.stringify({ error: "Invalid draft update." }))
      return
    }
    refresh()
    if (batch.epoch !== epoch) {
      res.writeHead(409).end()
      return
    }
    if (
      !Number.isSafeInteger(batch.version) ||
      batch.version < 0 ||
      batch.version > log.length ||
      typeof batch.client !== "string" ||
      !Array.isArray(batch.steps)
    ) {
      res.writeHead(400).end(JSON.stringify({ error: "Invalid draft update." }))
      return
    }
    if (batch.version === log.length && batch.steps.length) {
      const entries = batch.steps.map((step) => ({ client: batch.client, step }))
      let candidate
      try {
        candidate = apply(entries)
      } catch {
        res.writeHead(400).end(JSON.stringify({ error: "Invalid draft update." }))
        return
      }
      if (!journal || journal.append(batch.version, entries)) {
        for (const entry of entries) log.push(entry)
        doc = candidate
      } else refresh()
    }
    res.end(JSON.stringify(log.slice(batch.version)))
  }
  return { handle, close: () => journal?.close() }
}

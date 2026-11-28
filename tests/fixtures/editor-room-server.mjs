import { resolve } from "node:path"
import { createServer, preview } from "vite"

const options = { root: resolve("examples/editor"), configFile: resolve("examples/editor/vite.config.ts"), logLevel: "error" }
const listen = { host: "127.0.0.1", port: 0 }
const output = process.env.DOCS_EDITOR_PREVIEW_DIR
const server = output
  ? await preview({ ...options, build: { outDir: output }, preview: listen })
  : await (await createServer({ ...options, server: listen })).listen()
process.send(`http://127.0.0.1:${server.httpServer.address().port}/draft`)

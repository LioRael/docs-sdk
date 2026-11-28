import { resolve } from "node:path"
import { createServer } from "vite"

const server = await createServer({ root: resolve("examples/editor"), configFile: resolve("examples/editor/vite.config.ts"),
  server: { host: "127.0.0.1", port: 0 }, logLevel: "error" })
await server.listen()
process.send(`http://127.0.0.1:${server.httpServer.address().port}/draft`)

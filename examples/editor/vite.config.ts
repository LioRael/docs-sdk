import solid from "@solidjs/vite-plugin"
import { fileURLToPath } from "node:url"
import { defineConfig, type PreviewServer, type ViteDevServer } from "vite"
import { openDraftRoom } from "./src/draft-room.js"

async function mountDraft(server: ViteDevServer | PreviewServer) {
  const room = await openDraftRoom(process.env.DOCS_EDITOR_DRAFT_DB)
  server.httpServer?.once("close", room.close)
  server.middlewares.use("/draft", (req, res, next) => {
    room.handle(req, res).catch(next)
  })
}

export default defineConfig({
  plugins: [
    solid(),
    {
      name: "local-network-draft",
      configureServer: mountDraft,
      configurePreviewServer: mountDraft,
    },
  ],
  build: {
    target: "esnext",
    rolldownOptions: {
      input: Object.fromEntries(
        ["index", "collaboration", "network"].map((name) => [
          name,
          fileURLToPath(new URL(name + ".html", import.meta.url)),
        ]),
      ),
    },
  },
  optimizeDeps: { exclude: ["@ui-sdk/core"] },
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
})

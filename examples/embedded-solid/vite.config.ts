import { readFile } from "node:fs/promises"
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import solid from "@solidjs/vite-plugin"

import { helpContributions } from "../content/src/help.ts"
import { buildSemanticIndex } from "@docs-sdk-dev/core"

export default defineConfig({
  plugins: [
    solid(),
    {
      name: "product-help",
      resolveId(id) {
        if (id === "virtual:product-help") return "\0" + id
      },
      async load(id) {
        if (id !== "\0virtual:product-help") return
        const entities = await helpContributions(undefined, async (path) => {
          const file = fileURLToPath(new URL("../content/" + path, import.meta.url))
          this.addWatchFile(file)
          const text = await readFile(file, "utf8")
          return { text, revision: createHash("sha256").update(text).digest("hex") }
        })
        const { index, diagnostics } = buildSemanticIndex([], {
          entities,
          digest: (text) => createHash("sha256").update(text).digest("hex"),
        })
        if (diagnostics.length) throw new Error(diagnostics[0]!.message)
        return "export default " + JSON.stringify(index)
      },
    },
  ],
  publicDir: fileURLToPath(new URL("../../apps/playground/dist/site/", import.meta.url)),
})

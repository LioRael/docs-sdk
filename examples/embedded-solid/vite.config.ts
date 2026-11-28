import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import solid from "@solidjs/vite-plugin"

export default defineConfig({ plugins: [solid()], publicDir: fileURLToPath(new URL("../../dist/site/", import.meta.url)) })

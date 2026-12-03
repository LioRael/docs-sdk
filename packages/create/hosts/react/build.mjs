import { rm } from "node:fs/promises"
import { build } from "esbuild"

const outdir = ".docs-sdk/react"
await rm(outdir, { recursive: true, force: true })
await build({
  entryPoints: ["client.mjs"],
  outdir,
  bundle: true,
  splitting: true,
  minify: true,
  format: "esm",
  loader: { ".woff2": "file" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
})

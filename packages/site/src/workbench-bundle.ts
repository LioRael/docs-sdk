import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/** The local development server requests this bundle on demand. It never enters the published site. */
export async function buildWorkbench() {
  const { build } = await import("vite")
  const { default: solid } = await import("@solidjs/vite-plugin")
  const entry = fileURLToPath(new URL("../assets/workbench.tsx", import.meta.url))
  const result = await build({
    root: dirname(entry),
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [solid()],
    build: {
      write: false,
      lib: { entry: resolve(entry), formats: ["es"], fileName: "client" },
      minify: true,
      // The Workbench handler serves a single client.js module.
      rolldownOptions: { output: { codeSplitting: false } },
    },
  })
  const bundles = Array.isArray(result) ? result : [result]
  const chunk = bundles
    .flatMap((bundle) => ("output" in bundle ? bundle.output : []))
    .find((item) => item.type === "chunk" && item.isEntry)
  if (!chunk || chunk.type !== "chunk") throw new Error("Missing Workbench entry.")
  if ([...chunk.imports, ...chunk.dynamicImports].some((file) => file !== "client.js"))
    throw new Error("The Workbench bundle must be self-contained.")
  return chunk.code
}

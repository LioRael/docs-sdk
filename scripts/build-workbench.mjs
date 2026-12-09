import { dirname } from "node:path"
import { writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

/** Build the Workbench client with the Site package. It stays outside published documentation sites. */
async function buildWorkbench(name) {
  const { build } = await import("vite")
  const { default: solid } = await import("@solidjs/vite-plugin")
  const entry = fileURLToPath(new URL(`../packages/site/assets/${name}.tsx`, import.meta.url))
  const result = await build({
    root: dirname(entry),
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [solid()],
    build: {
      write: false,
      lib: { entry, formats: ["es"], fileName: "client" },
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

for (const [entry, output] of [
  ["workbench", "workbench-client"],
  ["dev-toolbar", "dev-toolbar-client"],
]) {
  await writeFile(
    new URL(`../packages/site/dist/${output}.js`, import.meta.url),
    await buildWorkbench(entry),
  )
}

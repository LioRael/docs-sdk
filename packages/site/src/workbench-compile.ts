import { createRequire } from "node:module"
import { dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const editorEntry = import.meta.resolve("@docs-sdk-dev/editor/browser")
const resolveEditor = createRequire(editorEntry).resolve

export async function buildClient(entry: string): Promise<string> {
  // The local authoring handler is the only caller. Neither package builds nor
  // the public Site compiler should invoke the browser compiler for DevTools.
  const [{ build }, { default: solid }] = await Promise.all([
    import("vite"),
    import(pathToFileURL(resolveEditor("@solidjs/vite-plugin")).href) as Promise<
      typeof import("@solidjs/vite-plugin")
    >,
  ])
  const result = await build({
    root: dirname(fileURLToPath(editorEntry)),
    // The local editor owns these dependencies, even in a React-only Site.
    resolve: { dedupe: ["@solidjs/web", "@ui-sdk/solid", "solid-js"] },
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [solid()],
    build: {
      write: false,
      lib: { entry, formats: ["es"], fileName: "client" },
      minify: true,
      rolldownOptions: { output: { codeSplitting: false } },
    },
  })
  const bundles = Array.isArray(result) ? result : [result]
  const chunk = bundles
    .flatMap((bundle) => ("output" in bundle ? bundle.output : []))
    .find((item) => item.type === "chunk" && item.isEntry)
  if (
    chunk?.type !== "chunk" ||
    [...chunk.imports, ...chunk.dynamicImports].some((file) => file !== chunk.fileName)
  )
    throw new Error("The local editor bundle must be self-contained.")
  return chunk.code
}

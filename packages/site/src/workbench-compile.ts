import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"
import { pathToFileURL } from "node:url"

function projectRequire(root: string) {
  return createRequire(resolve(root, "package.json"))
}

export interface WorkbenchEditor {
  browser: string
  stylesheet: string
  passages?: string
}

export function resolveWorkbenchEditor(root: string): WorkbenchEditor | undefined {
  const require = projectRequire(root)
  try {
    let passages
    try {
      passages = require.resolve("editor-sdk/passages")
    } catch {
      // The page editor also works without the optional Editor SDK.
    }
    return {
      passages,
      browser: require.resolve("@docs-sdk-dev/editor/browser"),
      stylesheet: require.resolve("@docs-sdk-dev/editor/editor.css"),
    }
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error.code === "MODULE_NOT_FOUND" || error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED")
    ) {
      return
    }
    throw error
  }
}

export async function buildClient(
  entry: string,
  root: string,
  { editor, preserveExports = false }: { editor?: WorkbenchEditor; preserveExports?: boolean } = {},
): Promise<string> {
  // Resolve editor dependencies only on local authoring routes, not Site
  // import, package installation, or production builds.
  const owner = editor?.browser
  const resolveToolchain = owner ? createRequire(owner).resolve : projectRequire(root).resolve
  const [{ build }, { default: solid }] = await Promise.all([
    import("vite"),
    import(pathToFileURL(resolveToolchain("@solidjs/vite-plugin")).href) as Promise<
      typeof import("@solidjs/vite-plugin")
    >,
  ])
  const result = await build({
    root: owner ? dirname(owner) : root,
    // Prefer the opted-in editor's toolchain for authoring a React site.
    resolve: { dedupe: ["@solidjs/web", "@ui-sdk/solid", "solid-js"] },
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [solid()],
    build: {
      write: false,
      modulePreload: false,
      minify: true,
      rolldownOptions: {
        input: entry,
        // On-demand authoring modules have public entry points.
        preserveEntrySignatures: preserveExports ? "strict" : false,
        output: { codeSplitting: false, entryFileNames: "client.js" },
      },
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
    throw new Error("The Workbench client bundle must be self-contained: " + entry)
  return chunk.code
}

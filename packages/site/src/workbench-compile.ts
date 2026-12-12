import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"
import { pathToFileURL } from "node:url"

function projectRequire(root: string) {
  return createRequire(resolve(root, "package.json"))
}

function optionalEditorAsset(root: string, asset: "browser" | "editor.css") {
  try {
    return projectRequire(root).resolve("@docs-sdk-dev/editor/" + asset)
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "MODULE_NOT_FOUND")
      return
    throw error
  }
}

export function editorAvailable(root: string) {
  return Boolean(optionalEditorAsset(root, "browser") && optionalEditorAsset(root, "editor.css"))
}

export function resolveEditorAsset(root: string, asset: "browser" | "editor.css") {
  const file = optionalEditorAsset(root, asset)
  if (!file) {
    throw new Error(
      "Inline editing requires the matching @docs-sdk-dev/editor as a project dev dependency.",
    )
  }
  return file
}

export async function buildClient(
  entry: string,
  root: string,
  preserveExports = false,
): Promise<string> {
  // Resolve editor dependencies only on local authoring routes, not Site
  // import, package installation, or production builds.
  const owner = optionalEditorAsset(root, "browser")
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
        preserveEntrySignatures: entry === owner || preserveExports ? "strict" : false,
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
    throw new Error("The local editor bundle must be self-contained.")
  return chunk.code
}

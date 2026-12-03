import { dirname, relative, resolve, posix, extname } from "node:path"
import { build, type BuildOptions, type Loader } from "esbuild"
import { DocsError, isProviderAssetPath } from "@docs-sdk-dev/core"
import type { BuildEntry, BuildInput, BuildProfile } from "@docs-sdk-dev/core/resources"

export {
  defineBuildProfile,
  type BuildEntry,
  type BuildInput,
  type BuildProfile,
  type ResourceBundle,
} from "@docs-sdk-dev/core/resources"

const loaders = new Map<string, Loader>([
  [".js", "js"],
  [".mjs", "js"],
  [".cjs", "js"],
  [".jsx", "jsx"],
  [".ts", "ts"],
  [".mts", "ts"],
  [".cts", "ts"],
  [".tsx", "tsx"],
  [".css", "css"],
  [".json", "json"],
  [".txt", "text"],
  [".svg", "file"],
])

type ProfileOptions = Omit<BuildProfile, "build"> &
  Pick<BuildOptions, "jsx" | "jsxImportSource" | "target" | "minify"> & {
    preview?(resource: BuildInput): Omit<NonNullable<BuildEntry["preview"]>, "source">
  }

export function esbuildBuildProfile({
  preview,
  jsx,
  jsxImportSource,
  target,
  minify,
  ...profile
}: ProfileOptions): BuildProfile {
  return {
    ...profile,
    async build(group, inputs) {
      const entryPoints: Record<string, string> = {}
      const entries = new Map<string, BuildInput>()
      const modules = new Map<string, string>()
      const ordered = [...group].sort((left, right) =>
        left.key < right.key ? -1 : left.key > right.key ? 1 : 0,
      )
      for (const [index, resource] of ordered.entries()) {
        const prefix = `/${index}/`
        const capture = (path: string, text: string) => {
          if (!isProviderAssetPath(path))
            throw new DocsError(
              "DOCS_BUILD_PROFILE_INPUT",
              "Expected a captured relative source path.",
              { source: path },
            )
          modules.set(prefix + path, text)
        }
        for (const [path, text] of inputs) capture(path, text)
        for (const { path, text } of resource.files ?? []) capture(path, text)
        capture(resource.file, resource.text)
        const id = prefix + resource.file
        entryPoints["entry-" + index] = id
        entries.set(id, resource)
      }
      const runtime = Object.keys(this.runtime ?? {})
      const outdir = resolve(".docs-sdk", "profile-output")
      const output = await build({
        entryPoints,
        outdir,
        jsx,
        jsxImportSource,
        target,
        minify,
        bundle: true,
        splitting: true,
        platform: "browser",
        format: "esm",
        write: false,
        metafile: true,
        entryNames: "[name]-[hash]",
        chunkNames: "chunks/[name]-[hash]",
        assetNames: "assets/[name]-[hash]",
        plugins: [
          {
            name: "docs-profile-inputs",
            setup(plugin) {
              plugin.onResolve({ filter: /.*/ }, ({ path, importer, kind }) => {
                if (kind === "entry-point" && entries.has(path))
                  return { path, namespace: "profile" }
                if (path.startsWith(".")) {
                  const candidate = posix.join(posix.dirname(importer), path)
                  const group = importer.split("/")[1]
                  if (candidate.startsWith("/" + group + "/") && modules.has(candidate))
                    return { path: candidate, namespace: "profile" }
                } else if (runtime.some((id) => path === id || path.startsWith(id + "/")))
                  return { path, external: true }
                if (/^(?:data:|https?:|#)/.test(path) && kind === "url-token")
                  return { path, external: true }
                return {
                  errors: [
                    {
                      text:
                        "Declare " + path + " in the build profile's captured inputs or runtime.",
                    },
                  ],
                }
              })
              plugin.onLoad({ filter: /.*/, namespace: "profile" }, ({ path }) => {
                const loader = loaders.get(extname(path))
                return loader
                  ? { contents: modules.get(path)!, loader }
                  : { errors: [{ text: "Unsupported captured input " + path }] }
              })
            },
          },
        ],
      }).catch((error) => {
        throw new DocsError(
          "DOCS_BUILD_PROFILE_INPUT",
          error instanceof Error ? error.message : String(error),
          { source: this.id },
        )
      })
      const pathFor = (file: string) => relative(outdir, resolve(file)).replaceAll("\\", "/")
      const files = output.outputFiles.map((file) => ({
        path: pathFor(file.path),
        bytes: file.contents,
      }))
      const artifacts = new Map(
        Object.entries(output.metafile.outputs).map(([file, entry]) => [resolve(file), entry]),
      )
      const result: Record<string, BuildEntry> = Object.create(null)
      for (const [file, entry] of artifacts) {
        const resource = entry.entryPoint && entries.get(entry.entryPoint.replace(/^profile:/, ""))
        if (!resource || !file.endsWith(".js")) continue
        const importsOf = (file: string) =>
          (artifacts.get(file)?.imports ?? []).flatMap((item) => {
            if (item.external) return []
            const path = [resolve(item.path), resolve(dirname(file), item.path)].find((path) =>
              artifacts.has(path),
            )
            return path ? [{ path, kind: item.kind }] : []
          })
        const closure = (root: string, staticModules: boolean) => {
          const visited = new Set([root])
          function visit(file: string) {
            for (const { path, kind } of importsOf(file)) {
              if (
                visited.has(path) ||
                (staticModules && (kind !== "import-statement" || !/\.m?js$/.test(path)))
              )
                continue
              visited.add(path)
              visit(path)
            }
          }
          visit(root)
          visited.delete(root)
          return [...visited].map(pathFor)
        }
        const css = entry.cssBundle ? [pathFor(entry.cssBundle)] : []
        const assets = new Set([
          ...closure(file, false),
          ...(entry.cssBundle ? closure(resolve(entry.cssBundle), false) : []),
        ])
        const source = preview && "sources/" + Object.keys(result).length + ".txt"
        if (source) files.push({ path: source, bytes: new TextEncoder().encode(resource.text) })
        result[resource.key] = {
          entry: pathFor(file),
          css,
          assets: [...assets].filter((path) => !css.includes(path)),
          imports: closure(file, true),
          ...(source && { preview: { ...preview!(resource), source } }),
        }
      }
      return { files, entries: result }
    },
  }
}

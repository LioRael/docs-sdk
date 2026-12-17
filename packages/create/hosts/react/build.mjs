import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, extname, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { brotliCompress, constants } from "node:zlib"
import { promisify } from "node:util"
import { build } from "esbuild"
import { writePackageIslands } from "@docs-sdk-dev/node"
import {
  readNativeWebPublication,
  writeWebPublication,
} from "@docs-sdk-dev/node/internal/web-build"

const compress = promisify(brotliCompress)

export async function buildReact({ precompress = true } = {}) {
  const publicationFile = ".docs-sdk/web-publication.json"
  const { manifest, documents } = await readNativeWebPublication(process.cwd(), publicationFile)
  const publicPath = (manifest.basePath ?? "") + "/_docs"
  await writePackageIslands(process.cwd(), documents)
  const outdir = `.docs-sdk/react/${manifest.buildRevision}`
  const browser = resolve(outdir, "browser")
  const server = resolve(outdir, "server")
  const sources = new Map()
  for (const document of documents) {
    const view = document.nativeView
    if (!view) continue
    const entry = sources.get(view.module) ?? {
      name: `native/view-${sources.size}`,
      interactive: false,
    }
    entry.interactive ||= !!view.interactive
    sources.set(view.module, entry)
  }
  await rm(outdir, { recursive: true, force: true })
  const options = {
    bundle: true,
    minify: true,
    format: "esm",
    splitting: true,
    jsx: "automatic",
    metafile: true,
    loader: Object.fromEntries(
      [".woff", ".woff2", ".svg", ".png", ".jpg", ".webp", ".avif"].map((extension) => [
        extension,
        "file",
      ]),
    ),
    assetNames: "assets/[name]-[hash]",
    publicPath,
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  }
  const clientEntries = [...sources]
    .filter(([, entry]) => entry.interactive)
    .map(([path, entry]) => [entry.name, path])
  const client = await build({
    ...options,
    entryPoints: { client: "client.mjs", ...Object.fromEntries(clientEntries) },
    outdir: browser,
  })
  // Compress immutable browser output once, rather than blocking each server on first start.
  if (precompress) {
    const scripts = Object.keys(client.metafile.outputs).filter((path) => extname(path) === ".js")
    for (const path of scripts) {
      const body = await readFile(path)
      const compressed = await compress(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })
      await writeFile(path + ".br", compressed)
    }
  }
  const native = sources.size
    ? await build({
        ...options,
        platform: "node",
        packages: "external",
        outdir: server,
        outExtension: { ".js": ".mjs" },
        entryPoints: Object.fromEntries([...sources].map(([path, entry]) => [entry.name, path])),
      })
    : undefined
  const assetName = (directory, path) => relative(directory, resolve(path)).split(sep).join("/")
  for (const path of Object.keys(native?.metafile.outputs ?? {})) {
    if (extname(path) === ".mjs") continue
    const target = resolve(browser, assetName(server, path))
    await mkdir(dirname(target), { recursive: true })
    await copyFile(path, target)
  }
  await readNativeWebPublication(process.cwd(), publicationFile)
  const entries = Object.fromEntries(
    [...sources].map(([path, entry]) => {
      const outputs = entry.interactive ? client.metafile.outputs : native.metafile.outputs
      const css = Object.values(outputs).find((output) => output.entryPoint === path)?.cssBundle
      return [
        path,
        {
          server: `${entry.name}.mjs`,
          ...(entry.interactive && { client: `${publicPath}/${entry.name}.js` }),
          ...(css && {
            css: `${publicPath}/${assetName(entry.interactive ? browser : server, css)}`,
          }),
        },
      ]
    }),
  )
  await writeFile(resolve(outdir, "views.json"), JSON.stringify(entries))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  console.log(JSON.stringify(await writeWebPublication(process.cwd()), null, 2))
  await buildReact()
}

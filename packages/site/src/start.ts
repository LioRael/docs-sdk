import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const assets = new URL("../assets/", import.meta.url)
const entry = fileURLToPath(new URL("start-server.ts", assets))
export const startFile = "start.mjs"
export const startSourceRevision = createHash("sha256")
  .update(await readFile(new URL(import.meta.url)))
  .update(await readFile(entry))
  .digest("hex")

type StartHandler = (
  request: Request,
  options: { context: { renderPage: () => string } },
) => Promise<Response>

let compiled: Promise<string> | undefined

async function compileStart() {
  const [{ createBuilder }, { default: solid }] = await Promise.all([
    import("vite"),
    import("@solidjs/vite-plugin"),
  ])
  const builder = await createBuilder({
    root: fileURLToPath(assets),
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [
      solid({
        ssr: true,
        start: {
          externalServer: true,
          devtools: false,
          entries: { server: entry, client: fileURLToPath(new URL("client.tsx", assets)) },
        },
      }),
    ],
    environments: {
      ssr: {
        consumer: "server",
        resolve: { noExternal: true },
        build: {
          write: false,
          target: "node22",
          rolldownOptions: {
            input: "virtual:solid-ssr-handler",
            output: { entryFileNames: startFile, codeSplitting: false },
          },
        },
      },
    },
  })
  const result = await builder.build(builder.environments.ssr!)
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((bundle) =>
    "output" in bundle ? bundle.output : [],
  )
  const handler = outputs[0]
  if (outputs.length !== 1 || handler?.type !== "chunk" || !handler.isEntry)
    throw new Error("Solid Start must emit one self-contained request handler.")
  return handler.code
}

export async function prepareStart(directory: string) {
  const code = await (compiled ??= compileStart().catch((error: unknown) => {
    compiled = undefined
    throw error
  }))
  await writeFile(join(directory, startFile), code)
}

export async function openStart(directory: string, revision: string) {
  const url = pathToFileURL(join(directory, startFile))
  url.searchParams.set("revision", revision)
  const { handleRequest } = (await import(url.href)) as { handleRequest: StartHandler }
  return async (request: Request, renderPage: () => string) => {
    let failure: { error: unknown } | undefined
    const response = await handleRequest(request, {
      context: {
        renderPage() {
          try {
            return renderPage()
          } catch (error) {
            failure = { error }
            throw error
          }
        },
      },
    })
    if (failure) throw failure.error
    if (!response.ok)
      throw new Error(
        `Solid Start could not render ${new URL(request.url).pathname}: ${response.status}`,
      )
    return response.text()
  }
}

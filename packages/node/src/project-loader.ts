import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import * as nodeModule from "node:module"
import { isAbsolute, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { MessageChannel, type MessagePort } from "node:worker_threads"
import { DocsError } from "@docs-sdk-dev/core"
import { register, type NamespacedUnregister } from "tsx/esm/api"
import {
  setModuleInputs,
  forgetModuleInputs,
  readModuleInput,
  checkModuleResolution,
} from "../config-inputs.mjs"
import { configFormat } from "../config-format.mjs"
import { digest } from "./digest.js"
import { createCommonJsScope } from "./project-commonjs.js"
import type { Snapshot } from "./project-snapshot.js"
import { ignoredInput, inputConfig, reservedInputs } from "./snapshot-inputs.js"

/**
 * One module namespace per project revision. Within a namespace, files the project definition imports stay cached
 * under their URLs, so a long-running host (docs dev, docs mcp) would keep running an edited helper's old code.
 */
let configHookInstalled = false
export function enableConfigModules() {
  if (configHookInstalled) return
  if (supportsSynchronousHooks()) {
    nodeModule.registerHooks({
      resolve: (specifier, context, next) =>
        configFormat(context.parentURL, next(specifier, context)),
    })
  } else nodeModule.register(new URL("../config-format.mjs", import.meta.url))
  configHookInstalled = true
}

interface LoaderScope {
  imports: Set<string>
  use<T>(
    run: (loader: NamespacedUnregister) => T | Promise<T>,
    verify: () => Promise<void>,
  ): Promise<T>
  closeIfUnused(): Promise<void>
}

const loaders = new Map<string, LoaderScope>()
let inputHook: MessagePort | undefined
let syncInputHookInstalled = false

function hasTypeScriptPreload() {
  const imports = process.execArgv.flatMap((flag, index) =>
    flag === "--import"
      ? [process.execArgv[index + 1] ?? ""]
      : flag.startsWith("--import=")
        ? [flag.slice("--import=".length)]
        : [],
  )
  for (const match of (process.env.NODE_OPTIONS ?? "").matchAll(/(?:^|\s)--import(?:=|\s+)(\S+)/g))
    imports.push(match[1]!)
  return imports.some((file) => /\.(?:[cm]?ts|tsx)(?:[?#].*)?$/.test(file))
}

function synchronousTsxHooks() {
  const [major = 0, minor = 0, patch = 0] = process.versions.node.split(".").map(Number)
  // Match the CJS reload support required by the pinned tsx module hooks.
  if (major === 22) return minor > 22 || (minor === 22 && patch >= 3)
  if (major === 24) return minor > 11 || (minor === 11 && patch >= 1)
  return major >= 26 || (major === 25 && minor >= 1)
}

function supportsSynchronousHooks() {
  // A host's synchronous TS loader can short-circuit other hooks.
  return (
    typeof nodeModule.registerHooks === "function" &&
    synchronousTsxHooks() &&
    !hasTypeScriptPreload()
  )
}

async function trackModuleInputs(
  namespace: string,
  root: string,
  files: ReadonlyMap<string, string>,
  pageModules?: ReadonlyMap<string, string>,
) {
  const inputs = {
    root,
    files,
    scoped: files.has(inputConfig),
    ignored: reservedInputs,
    pageModules,
  }
  const synchronousCommonJs = Number(process.versions.node.split(".")[0]) >= 26
  if (supportsSynchronousHooks()) {
    if (!syncInputHookInstalled) {
      nodeModule.registerHooks({
        resolve: (specifier, context, next) => {
          checkModuleResolution(specifier, context.parentURL)
          const result = next(specifier, context)
          if (result.url.startsWith("file:"))
            checkModuleResolution(specifier, context.parentURL, result.url)
          return result
        },
        load: (url, context, next) =>
          readModuleInput(url, context, synchronousCommonJs) ?? next(url, context),
      })
      syncInputHookInstalled = true
    }
    setModuleInputs(namespace, inputs)
    return
  }
  if (!inputHook) {
    const { port1, port2 } = new MessageChannel()
    // Register under tsx so the hook sees the source before TypeScript transformation.
    nodeModule.register(new URL("../config-inputs.mjs", import.meta.url), {
      data: port2,
      transferList: [port2],
    })
    port1.unref()
    inputHook = port1
  }
  const hook = inputHook
  const { port1, port2 } = new MessageChannel()
  await new Promise<void>((done) => {
    port1.once("message", () => {
      port1.close()
      done()
    })
    hook.postMessage({ namespace, inputs, ready: port2 }, [port2])
  })
}

function createLoaderScope(
  key: string,
  namespace: string,
  moduleRoot: string,
  files: ReadonlyMap<string, string>,
  pageModules?: ReadonlyMap<string, string>,
): LoaderScope {
  const imports = new Set<string>()
  const commonJs = [...files.keys()].some((path) => /\.c[jt]s$/.test(path))
    ? createCommonJsScope(moduleRoot, files, imports)
    : undefined
  let loader: Promise<NamespacedUnregister> | undefined
  let active = 0
  let rejected: { error: unknown } | undefined
  const check = () => {
    if (rejected) throw rejected.error
  }
  const scope: LoaderScope = {
    imports,
    async use(run, verify) {
      check()
      // A project definition can outlive the recent-loader cache. Its lazy imports still use the original namespace.
      const current = (loader ??= trackModuleInputs(namespace, moduleRoot, files, pageModules).then(
        () =>
          register({
            namespace,
            onImport(url: string) {
              if (!url.startsWith("file:")) return
              const local = relative(moduleRoot, fileURLToPath(url)).split(sep).join("/")
              if (
                !local.startsWith("../") &&
                !isAbsolute(local) &&
                !local.split("/").some(ignoredInput)
              )
                imports.add(local)
            },
          }),
      ))
      active++
      try {
        const loader = await current
        const load = async () => run(loader)
        const result = commonJs ? await commonJs(load, verify) : await load()
        if (!commonJs) await verify()
        check()
        return result
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          (error.code === "DOCS_PLAN_STALE" || error.code === "DOCS_SNAPSHOT_INPUT") &&
          "docsModuleSource" in error &&
          typeof error.docsModuleSource === "string"
        )
          error = new DocsError(error.code, error.message, { source: error.docsModuleSource })
        // Node can cache exports and import failures even after the original source bytes are restored.
        rejected ??= { error }
        if (loaders.get(key) === scope) loaders.delete(key)
        throw error
      } finally {
        active--
        await scope.closeIfUnused()
      }
    },
    async closeIfUnused() {
      if (active || loaders.get(key) === scope) return
      const idle = loader
      loader = undefined
      if (idle) {
        forgetModuleInputs(namespace)
        inputHook?.postMessage({ namespace })
        await idle.then(
          (current) => current.unregister(),
          () => undefined,
        )
      }
    },
  }
  return scope
}

export async function loaderFor(
  root: string,
  snapshot: Snapshot,
  namespace: string,
  pageModules?: ReadonlyMap<string, string>,
) {
  const key = digest(
    JSON.stringify([namespace, root, snapshot.revision, pageModules && [...pageModules.keys()]]),
  )
  const cached = loaders.get(key)
  if (cached) return cached
  const inputs = new Map([...snapshot.files].map(([path, file]) => [path, file.revision]))
  const scope = createLoaderScope(key, namespace + randomUUID(), root, inputs, pageModules)
  loaders.set(key, scope)
  for (const [revision, old] of [...loaders].slice(0, -4)) {
    loaders.delete(revision)
    await old.closeIfUnused()
  }
  return scope
}

export async function verifyModuleInputs(scope: LoaderScope, root: string, snapshot: Snapshot) {
  for (const source of scope.imports) {
    const expected = snapshot.files.get(source)
    if (!expected && snapshot.files.has(inputConfig))
      throw new DocsError(
        "DOCS_SNAPSHOT_INPUT",
        "Declare this project module in docs.inputs.json.",
        { source },
      )
    const bytes =
      expected &&
      (await readFile(resolve(root, source)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT" && error.code !== "ENOTDIR" && error.code !== "EISDIR")
          throw error
      }))
    if (!bytes || !expected || digest(bytes) !== expected.revision)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "A project module changed after the snapshot was captured.",
        { source },
      )
  }
}

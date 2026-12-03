import { AsyncLocalStorage } from "node:async_hooks"
import { createRequire } from "node:module"
import { join, sep } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"
import { ignoredInput } from "./snapshot-inputs.js"

const nativeCache = createRequire(import.meta.url).cache
const revisions = new WeakMap<NodeModule, string>()
const unverified = new WeakSet<NodeModule>()
const pending = new Map<string, Promise<void>>()
const evaluating = new AsyncLocalStorage<ReadonlySet<string>>()

export class StaleCommonJsModule extends DocsError {
  constructor(source: string) {
    super(
      "DOCS_PLAN_STALE",
      "A cached CommonJS module belongs to an earlier snapshot. Start a fresh Docs host.",
      { source },
    )
  }
}

export function createCommonJsScope(
  root: string,
  files: ReadonlyMap<string, string>,
  imports: Set<string>,
) {
  const prefix = root.endsWith(sep) ? root : root + sep

  return async function runWithCommonJs<T>(run: () => Promise<T>, verify: () => Promise<void>) {
    async function inspect() {
      const result = await run()
      const modules = new Set<NodeModule>()
      for (const path of imports) {
        const module = nativeCache[join(root, path)]
        if (module) modules.add(module)
      }
      const revisionsToRecord = new Map<NodeModule, string | undefined>()
      for (const module of modules) {
        if (!module.filename.startsWith(prefix)) continue
        const path = module.filename.slice(prefix.length).split(sep).join("/")
        if (path.split("/").some(ignoredInput)) continue
        imports.add(path)
        const known = revisions.get(module)
        const revision = files.get(path)
        if (unverified.has(module) || (known !== undefined && known !== revision))
          throw new StaleCommonJsModule(path)
        if (known === undefined) revisionsToRecord.set(module, revision)
        for (const child of module.children) modules.add(child)
      }
      try {
        await verify()
      } catch (error) {
        for (const module of revisionsToRecord.keys()) unverified.add(module)
        throw error
      }
      for (const [module, revision] of revisionsToRecord)
        if (revision !== undefined) revisions.set(module, revision)
      return result
    }

    const active = evaluating.getStore()
    if (active?.has(root)) return inspect()
    // Native CommonJS can share a module object across namespaces. Record its revision before the next scope inspects it.
    const earlier = pending.get(root)
    let release!: () => void
    const promise = new Promise<void>((resolve) => {
      release = resolve
    })
    pending.set(root, promise)
    try {
      await earlier
      return await evaluating.run(new Set([...(active ?? []), root]), inspect)
    } finally {
      release()
      if (pending.get(root) === promise) pending.delete(root)
    }
  }
}

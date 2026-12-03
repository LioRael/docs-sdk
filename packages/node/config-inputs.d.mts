import type { LoadHookContext } from "node:module"

export function setModuleInputs(
  namespace: string,
  inputs: {
    root: string
    files: ReadonlyMap<string, string>
    scoped: boolean
    ignored: ReadonlySet<string>
    pageModules?: ReadonlyMap<string, string>
  },
): void
export function forgetModuleInputs(namespace: string): void
export function checkModuleResolution(specifier: string, parent?: string, resolved?: string): void
export function readModuleInput(
  url: string,
  context: LoadHookContext,
  synchronous?: boolean,
):
  | {
      format: "module" | "module-typescript" | "json" | "commonjs"
      source: Uint8Array | string
      shortCircuit: true
    }
  | undefined

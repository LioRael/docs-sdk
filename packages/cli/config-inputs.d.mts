import type { LoadHookContext } from "node:module"

export function setModuleInputs(namespace: string, inputs: {
  root: string; files: ReadonlyMap<string, string>; scoped: boolean; ignored: ReadonlySet<string>
}): void
export function forgetModuleInputs(namespace: string): void
export function readModuleInput(url: string, context: LoadHookContext):
  { format: "module" | "module-typescript" | "json"; source: Uint8Array; shortCircuit: true } | undefined

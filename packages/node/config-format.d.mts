import type { ResolveHookSync } from "node:module"

export function configFormat(
  parent: string | undefined,
  result: ReturnType<ResolveHookSync>,
): ReturnType<ResolveHookSync>

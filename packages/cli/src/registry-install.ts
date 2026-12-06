import { DocsError } from "@docs-sdk-dev/core"
import {
  installUniversalItem,
  openRegistry,
  type RegistryLocation,
} from "@docs-sdk-dev/node/internal/registry"
import { previewRegistry, applyRegistry } from "@docs-sdk-dev/node/internal/registry"
import {
  previewSourceResource,
  applySourceResource,
  installPackageResource,
} from "@docs-sdk-dev/node/internal/registry"

export interface RegistryInstall extends RegistryLocation {
  name: string
  mode?: "copy" | "package"
}

/** Dispatch by the pinned registry's declared resource kind. The two representations keep their existing pin formats. */
export async function installRegistryItem(root: string, input: RegistryInstall, review?: string) {
  const universal = await installUniversalItem(root, input, review)
  if (universal) return universal
  const entry = (await openRegistry(root, input)).entries.get(input.name)
  if (!entry)
    throw new DocsError("DOCS_REGISTRY_RESOURCE", "Unknown registry entry.", { source: input.name })
  if (entry.kind === "template") {
    const request = { ...input, mode: input.mode ?? "copy" }
    return review ? applyRegistry(root, { ...request, review }) : previewRegistry(root, request)
  }
  if (input.mode === "package" || (!input.mode && input.package && entry.module))
    return installPackageResource(root, input, review)
  return review
    ? applySourceResource(root, { ...input, review })
    : previewSourceResource(root, input)
}

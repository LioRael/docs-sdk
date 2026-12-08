import { posix } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project-snapshot.js"

export function scopedValues(snapshot: Snapshot, definition: ProjectDefinition) {
  const valueLayers = new Map<string, NonNullable<ProjectDefinition["valueLayers"]>[number]>()
  for (const layer of definition.valueLayers ?? []) {
    const owner = layer.directory
      ? posix.dirname(layer.file)
      : layer.file.replace(/\.value\.[^.]+$/, "")
    const key = (layer.directory ? "directory:" : "file:") + owner
    const previous = valueLayers.get(key)
    if (previous)
      throw new DocsError(
        "DOCS_RESOURCE_CONFLICT",
        "Value scope already declared by " + previous.file,
        {
          source: layer.file,
        },
      )
    valueLayers.set(key, layer)
  }
  function namedValues(source: string) {
    const directories = [posix.dirname(source)]
    while (directories[0] !== ".") directories.unshift(posix.dirname(directories[0]!))
    const named: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue> = {
      ...definition.values?.named,
    }
    const namedOrigins = new Map(Object.entries(definition.values?.namedOrigins ?? {}))
    const stem = source.replace(/(?:\.doc)?\.[^.]+$/, "")
    for (const key of [
      ...directories.map((directory) => "directory:" + directory),
      "file:" + stem,
    ]) {
      const layer = valueLayers.get(key)
      if (!layer) continue
      for (const [name, value] of Object.entries(layer.value)) {
        Object.defineProperty(named, name, { value, enumerable: true, configurable: true })
        namedOrigins.set(name, {
          source: layer.file,
          revision: snapshot.files.get(layer.file)?.revision,
        })
      }
    }
    return { named, namedOrigins: Object.fromEntries(namedOrigins) }
  }

  return { namedValues, hasLayers: valueLayers.size > 0 }
}

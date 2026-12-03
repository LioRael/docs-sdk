"use client"

import { preload, preloadModule } from "react-dom"
import type { IslandResourceFile } from "@docs-sdk-dev/web/islands"

export function IslandHead({ files }: { files: readonly IslandResourceFile[] }) {
  // The HTML renderer runs this component. A prefetched RSC payload carries data without emitting hints.
  if (typeof window !== "undefined") return null
  for (const file of files) {
    if (file.kind === "module")
      preloadModule(file.href, { as: "script", crossOrigin: file.credentials ?? "anonymous" })
    else preload(file.href, { as: "style", crossOrigin: file.credentials, fetchPriority: "low" })
  }
  return null
}

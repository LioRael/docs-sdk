import { createDocsRuntime, type LoadOptions } from "@docs-sdk-dev/web/runtime"
import type { ContextController } from "@docs-sdk-dev/core/context"
import type { Manifest } from "@docs-sdk-dev/reader"

/** Open the publication that serves this page. */
export function openRuntime(signal?: AbortSignal) {
  const readText = async (path: string, options?: LoadOptions) => {
    const request = options?.signal
    const lifetime = signal && request ? AbortSignal.any([signal, request]) : (signal ?? request)
    const response = await fetch("/" + path, { signal: lifetime })
    if (!response.ok) throw new Error("Publication artifact unavailable")
    return response.text()
  }
  return readText("manifest.json").then((text) =>
    createDocsRuntime({ reader: { manifest: JSON.parse(text) as Manifest, readText } }),
  )
}

export function exampleDimensions() {
  return { locale: globalThis.document?.documentElement.lang === "zh-CN" ? "zh-CN" : "en" }
}

/** The Site passes the reader's current context to a preview. */
export type PreviewContextProps = { docsContext?: ContextController }

export function exampleContext(context?: ContextController) {
  const framework = context?.get("framework")
  const integration = context?.get("integration")
  return {
    ...exampleDimensions(),
    ...(typeof framework === "string" && { framework }),
    ...(typeof integration === "string" && { integration }),
  }
}

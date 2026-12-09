import type { IslandMount } from "@docs-sdk-dev/web/islands"

export function mount({ host, signal }: IslandMount) {
  const result = host.ownerDocument.createElement("output")
  result.setAttribute("aria-label", "Published resource version")
  result.textContent = "Reading publication manifest…"
  host.append(result)

  const base = host.ownerDocument.documentElement.dataset.docsRoot ?? "/"
  const url = base.replace(/\/$/, "") + "/manifest.json"
  void fetch(url, { signal })
    .then((response) => {
      if (!response.ok) throw new Error("Manifest unavailable")
      return response.json() as Promise<{ schemaVersion: number; documents: unknown[] }>
    })
    .then((manifest) => {
      if (!signal.aborted) {
        result.textContent = `Schema version ${manifest.schemaVersion} · ${manifest.documents.length} published documents`
      }
    })
    .catch(() => {
      if (!signal.aborted) result.textContent = "Publication manifest unavailable."
    })

  return { dispose: () => result.remove() }
}

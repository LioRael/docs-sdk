import { createPersistenceRuntime } from "@docs-sdk-dev/reader"
import { createBrowserPersistence } from "@docs-sdk-dev/web/persistence"
import type { ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import { loadPersistenceModules } from "virtual:docs-persistence"

export function pageContextSnapshot(page = document): ContextSnapshot | undefined {
  const source = page.querySelector<HTMLElement>("[data-docs-context-snapshot]")
  return source?.dataset.docsContextSnapshot
    ? JSON.parse(source.dataset.docsContextSnapshot)
    : undefined
}

let opening: ReturnType<typeof open> | undefined
async function open() {
  const page = document.querySelector<HTMLElement>("[data-docs-persistence-id]")
  const projectId = page?.dataset.docsPersistenceId
  const reported = new Set<string>()
  const onError: Parameters<typeof createPersistenceRuntime>[0]["onError"] = ({
    code,
    adapter,
  }) => {
    const diagnostic = code + ":" + (adapter ?? "")
    if (reported.has(diagnostic)) return
    reported.add(diagnostic)
    console.warn("Docs SDK persistence:", { code, adapter })
  }
  if (!projectId)
    return createPersistenceRuntime({ projectId: "unconfigured", defer: true, onError })
  const modules = await loadPersistenceModules?.()
  const base = document.documentElement.dataset.docsRoot ?? "/"
  return createBrowserPersistence({
    projectId,
    legacyBasePath: base,
    initial: pageContextSnapshot()?.persistence,
    defer: true,
    onError,
    cookie: { path: base },
    migrateLegacyContext: page?.hasAttribute("data-docs-migrate-legacy-context"),
    ...modules,
  })
}

export function sitePersistence() {
  return (opening ??= open())
}

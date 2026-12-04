import { createComponent, createContext, createMemo, useContext, type Accessor } from "solid-js"
import type { JSX } from "@solidjs/web"
import type { Identity } from "@docs-sdk-dev/core"
import { resolveDocument, type DocsRuntime, type DocumentState } from "@docs-sdk-dev/web/runtime"

export type {
  DocsRuntime,
  DocumentState,
  ReaderRuntimeOptions,
  RuntimeReader,
  RuntimeSearchOptions,
} from "@docs-sdk-dev/web/runtime"

const RuntimeContext = createContext<Accessor<DocsRuntime>>()

export function DocsProvider(props: { runtime: DocsRuntime; children: JSX.Element }) {
  return createComponent(RuntimeContext, {
    value: () => props.runtime,
    get children() {
      return props.children
    },
  })
}

export function useDocsRuntime() {
  const runtime = useContext(RuntimeContext)
  if (!runtime) throw new Error("Wrap this component in DocsProvider.")
  return runtime
}

export function useDocument(identity: Accessor<Identity | string>): Accessor<DocumentState> {
  const runtime = useDocsRuntime()
  return createMemo(() => resolveDocument(runtime(), identity()))
}

export function useDocsSearch() {
  const runtime = useDocsRuntime()
  const search: DocsRuntime["search"] = (text, options) => runtime().search(text, options)
  return search
}

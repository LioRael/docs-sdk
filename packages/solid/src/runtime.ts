import { createContext, createMemo, useContext, type Accessor } from "solid-js"
import type { Identity } from "@docs-sdk-dev/core"
import { resolveDocument, type DocsRuntime, type DocumentState } from "@docs-sdk-dev/web/runtime"

export {
  createDocsRuntime,
  createDocumentPresenter,
  createPublishedDocumentPresenter,
} from "@docs-sdk-dev/web/runtime"
export type {
  DocsRuntime,
  DocumentState,
  ReaderRuntimeOptions,
  RuntimeReader,
  RuntimeSearchOptions,
} from "@docs-sdk-dev/web/runtime"

export const DocsProvider = createContext<DocsRuntime>()

export function useDocument(identity: Accessor<Identity | string>): Accessor<DocumentState> {
  const runtime = useContext(DocsProvider)
  return createMemo(() => resolveDocument(runtime, identity()))
}

export function useDocsSearch() {
  return useContext(DocsProvider).search
}

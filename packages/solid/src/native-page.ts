import { createContext, useContext } from "solid-js"
import type { JSX } from "@solidjs/web"
import type { ContentBlock, ContentTree, composeContent } from "@docs-sdk-dev/core/content"
import type { ContextController } from "@docs-sdk-dev/core/context"
import type { NativePageDocument } from "@docs-sdk-dev/web/renderers"

export type NativePageProps = {
  document: NativePageDocument
  children?: JSX.Element
  docsContext?: ContextController
}
export type NativeContent = ContentTree | ContentBlock | readonly ContentBlock[]
export type NativeContentProjection = { key: string; html: string; canonical: boolean }
export type NativeContentProps = {
  content?: NativeContent
  projections?: Parameters<typeof composeContent>[3]
  facts?: Parameters<typeof composeContent>[4]
}

interface NativePageScope {
  page: Omit<NativePageProps, "children">
  project(props: NativeContentProps): NativeContentProjection
  render(projection: NativeContentProjection): JSX.Element
}

/** The native host supplies the resolved document and its compiled semantic fragments. */
export const NativePageProvider = createContext<NativePageScope>()
export const useNativePage = () => useContext(NativePageProvider)?.page

export function Content(props: NativeContentProps = {}) {
  const scope = useContext(NativePageProvider)
  if (!scope) throw new Error("Solid Content requires a Docs SDK native page.")
  return scope.render(scope.project(props))
}

export function nativeContentKey(
  content: NativeContent | undefined,
  body: NativeContent | undefined,
) {
  if (content === undefined || content === body) return "body"
  const text = JSON.stringify(content)
  let hash = 2166136261
  for (let index = 0; index < text.length; index++)
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  return (hash >>> 0).toString(36)
}

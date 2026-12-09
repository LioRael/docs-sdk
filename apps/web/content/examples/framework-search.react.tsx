/** @jsxImportSource react */
"use client"

import { useEffect, useRef } from "react"
import { SectionSearch } from "@docs-sdk-dev/react/search"
import { exampleContext, openRuntime, type PreviewContextProps } from "./_shared/publication"
import "./framework-search.css"

function usePublicationSearch(limit: number, docsContext?: PreviewContextProps["docsContext"]) {
  const runtime = useRef<ReturnType<typeof openRuntime>>(null)
  const lifetime = useRef<AbortController>(null)
  useEffect(
    () => () => {
      lifetime.current?.abort()
      lifetime.current = null
      runtime.current = null
    },
    [],
  )
  return async (query: string, signal?: AbortSignal) => {
    const controller = (lifetime.current ??= new AbortController())
    runtime.current ??= openRuntime(controller.signal).catch((error) => {
      if (lifetime.current === controller) runtime.current = null
      throw error
    })
    return (await runtime.current).search(query, {
      signal,
      limit,
      context: exampleContext(docsContext),
    })
  }
}

export default function SearchExample({ docsContext }: PreviewContextProps = {}) {
  const search = usePublicationSearch(6, docsContext)
  return (
    <div className="framework-search">
      <SectionSearch
        label="Search the current publication"
        placeholder="Try document, rendering, or feedback"
        search={search}
        navigate={(route) => {
          location.href = route
        }}
      />
    </div>
  )
}

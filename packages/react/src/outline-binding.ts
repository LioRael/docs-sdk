"use client"

import {
  createElement,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { mountDocumentOutline } from "@docs-sdk-dev/web/scroll-spy"
import { readingScrollRoot } from "@docs-sdk-dev/web/reading"

interface OutlineBindingOptions {
  scrollRoot?: RefObject<HTMLElement | null>
  onChange?(anchor: string | undefined): void
  navigated?(anchor: string): void
}

export function useOutline(
  surfaceRef: RefObject<HTMLElement | null>,
  options: OutlineBindingOptions = {},
) {
  const [active, setActive] = useState<string>()
  const { scrollRoot } = options
  const onChange = useEffectEvent((anchor: string | undefined) => {
    setActive(anchor)
    options.onChange?.(anchor)
  })
  const navigated = useEffectEvent((anchor: string) => options.navigated?.(anchor))
  useEffect(() => {
    const surface = surfaceRef.current?.closest<HTMLElement>("[data-docs-page]")
    if (!surface) return
    const lifetime = new AbortController()
    const binding = mountDocumentOutline(surface, {
      scrollRoot: scrollRoot?.current ?? readingScrollRoot(surface),
      signal: lifetime.signal,
      onChange,
      navigated,
    })
    setActive(binding.current())
    return () => lifetime.abort()
  }, [surfaceRef, scrollRoot])
  return active
}

export function ScrollSpy(options: OutlineBindingOptions): ReactNode {
  const marker = useRef<HTMLSpanElement>(null)
  useOutline(marker, options)
  return createElement("span", { ref: marker, hidden: true })
}

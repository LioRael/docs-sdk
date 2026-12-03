"use client"

import { createElement, useEffect, useRef, type ReactNode } from "react"

export function ProtectedPage({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // A no-store page can still be restored by the browser's history cache.
    const hide = (event: PageTransitionEvent) => {
      if (event.persisted && content.current) content.current.hidden = true
    }
    const revalidate = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload()
    }
    window.addEventListener("pagehide", hide)
    window.addEventListener("pageshow", revalidate)
    return () => {
      window.removeEventListener("pagehide", hide)
      window.removeEventListener("pageshow", revalidate)
    }
  }, [])
  return createElement("div", { ref: content }, children)
}

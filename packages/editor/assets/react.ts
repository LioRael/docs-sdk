"use client"

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import type { DocumentSurface, DocumentSurfaceOptions, EditSource } from "./headless.ts"

/** Keep the source object stable and let the native editing surface own the article during the draft. */
export function useDocumentSurface(
  article: HTMLElement | null,
  source: EditSource | undefined,
  options: DocumentSurfaceOptions,
) {
  const surface = useRef<DocumentSurface | undefined>(undefined)
  const [active, setActive] = useState<{ article: HTMLElement; source: EditSource }>()
  const change = useEffectEvent((dirty: boolean) => options.change(dirty))
  const notice = useEffectEvent((message: string) => options.notice(message))
  const busy = useEffectEvent(() => options.busy())

  useEffect(() => {
    if (!article || !source) return
    let closed = false
    let mounted: DocumentSurface | undefined
    void import("./headless.ts")
      .then(({ mountDocumentSurface }) => {
        if (closed) return
        mounted = mountDocumentSurface(article, source, { change, notice, busy })
        surface.current = mounted
        if (mounted) setActive({ article, source })
      })
      .catch((error: unknown) => {
        if (!closed) notice(error instanceof Error ? error.message : String(error))
      })
    return () => {
      closed = true
      mounted?.dispose()
      if (surface.current === mounted) {
        surface.current = undefined
        if (mounted) setActive(undefined)
      }
    }
  }, [article, source])

  const draft = useCallback(() => surface.current?.draft(), [])
  const focusTitle = useCallback(() => surface.current?.focusTitle() ?? false, [])
  return { active: active?.article === article && active.source === source, draft, focusTitle }
}

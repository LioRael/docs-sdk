"use client"

import { createElement, useEffect, useState, type ComponentType } from "react"
import type { PanelProps } from "@docs-sdk-dev/web/api-request"

export function ApiRequestWidget({ raw }: { raw: string }) {
  const [loaded, setLoaded] = useState<{
    Panel: ComponentType<{ data: PanelProps }>
    data: PanelProps
    raw: string
  }>()
  useEffect(() => {
    let active = true
    void import("./api-request.js").then(
      ({ ApiRequestPanel, parseRequestPanel }) => {
        const data = parseRequestPanel(raw)
        if (active && data) setLoaded({ Panel: ApiRequestPanel, data, raw })
      },
      () => {},
    )
    return () => {
      active = false
    }
  }, [raw])
  return loaded?.raw === raw ? createElement(loaded.Panel, { data: loaded.data }) : null
}

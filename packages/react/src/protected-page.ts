"use client"

import { createElement, useEffect, type ReactNode } from "react"
import { hideProtectedPage, revalidateProtectedHistory } from "@docs-sdk-dev/web/protected-history"

export function ProtectedPage({ children }: { children: ReactNode }) {
  useEffect(() => revalidateProtectedHistory(hideProtectedPage), [])
  return createElement("div", null, children)
}

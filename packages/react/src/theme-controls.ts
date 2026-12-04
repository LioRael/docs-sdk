"use client"

import { createContext, createElement, useContext, type ReactNode } from "react"
import type { Labels } from "@docs-sdk-dev/web/internal/labels-runtime"

type ThemeControls = {
  locale: string
  product?: { id: string; title: string }
  labels: Pick<
    Labels,
    | "appearance"
    | "systemTheme"
    | "lightTheme"
    | "darkTheme"
    | "searchDocumentation"
    | "closeSearch"
    | "searchPlaceholder"
    | "searchHint"
    | "searchLoading"
    | "searchNoResults"
    | "searchFailed"
  >
}

const ThemeControlsContext = createContext<ThemeControls | undefined>(undefined)

export function ThemeControlsProvider({
  locale,
  product,
  labels,
  children,
}: ThemeControls & { children: ReactNode }) {
  return createElement(
    ThemeControlsContext.Provider,
    { value: { locale, product, labels } },
    children,
  )
}

export function useThemeControls() {
  return useContext(ThemeControlsContext)
}

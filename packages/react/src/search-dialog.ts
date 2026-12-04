"use client"

import { createElement, useEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"
import {
  sectionSearchLabel,
  type SectionSearchHit,
  type SectionSearchOptions,
} from "@docs-sdk-dev/web/search-behavior"
import type { RuntimeSearchOptions } from "@docs-sdk-dev/web/runtime"
import type { SectionSearchProps } from "./search.js"
import { useThemeControls } from "./theme-controls.js"
import { SearchTriggerText } from "./search-trigger-text.js"

type SearchDialogSearch = (
  text: string,
  signal: AbortSignal,
  options?: Pick<RuntimeSearchOptions, "locale" | "product">,
) => Promise<readonly SectionSearchHit[]>

type SearchDialogBackend =
  | { endpoint: string; search?: SearchDialogSearch }
  | { endpoint?: string; search: SearchDialogSearch }

export type SearchDialogProps = Omit<SectionSearchProps, "search" | "navigate" | "inputId"> &
  SearchDialogBackend & {
    basePath?: string
    closeLabel?: string
    locale?: string
    navigate?: SectionSearchOptions["navigate"]
  }

export function SearchDialog(props: SearchDialogProps): ReactNode {
  const theme = useThemeControls()
  const label = props.label ?? theme?.labels.searchDocumentation ?? sectionSearchLabel
  const [Active, setActive] =
    useState<typeof import("./search-dialog-enhanced.js").ActiveSearchDialog>()
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle")
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const activate = () => {
    if (status === "loading") return
    setStatus("loading")
    void import("./search-dialog-enhanced.js").then(
      ({ ActiveSearchDialog }) => {
        if (alive.current) setActive(() => ActiveSearchDialog)
      },
      () => {
        if (alive.current) setStatus("failed")
      },
    )
  }
  useShortcut(Active ? null : searchShortcut, activate, { description: label })
  const hint = useShortcutHint(searchShortcut)
  if (Active) return createElement(Active, props)
  return createElement(
    "div",
    { className: "search" },
    createElement(
      Button,
      {
        "aria-label": label,
        "aria-haspopup": "dialog",
        "aria-keyshortcuts": hint.ariaKeyshortcuts,
        "aria-busy": status === "loading" || undefined,
        ...{ "data-slot": "dialog-trigger" },
        onClick: activate,
      },
      createElement(SearchTriggerText, { label }),
      createElement("kbd", { "aria-hidden": true, "data-slot": "dialog-shortcut" }, hint.text),
    ),
    status === "failed" &&
      createElement(
        "span",
        { role: "status", className: "visually-hidden" },
        theme?.labels.searchFailed ?? "Search is unavailable.",
      ),
  )
}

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
    initialOpen?: boolean
    locale?: string
    navigate?: SectionSearchOptions["navigate"]
  }

let dialogModule: Promise<typeof import("./search-dialog-enhanced.js")> | undefined
const loadDialog = () =>
  (dialogModule ??= import("./search-dialog-enhanced.js").catch((error) => {
    dialogModule = undefined
    throw error
  }))

export function SearchDialog(props: SearchDialogProps): ReactNode {
  const theme = useThemeControls()
  const label = props.label ?? theme?.labels.searchDocumentation ?? sectionSearchLabel
  const [Active, setActive] =
    useState<typeof import("./search-dialog-enhanced.js").ActiveSearchDialog>()
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle")
  const alive = useRef(true)
  const preparation = useRef<AbortController>(null)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      preparation.current?.abort()
      preparation.current = null
    }
  }, [])
  const prepare = (document: Document) => {
    if (dialogModule || preparation.current) return
    const controller = new AbortController()
    preparation.current = controller
    void import("@docs-sdk-dev/web/internal/resource-scheduler")
      .then(({ scheduleResourceOperation }) =>
        scheduleResourceOperation(
          document,
          {
            key: "react:search-dialog",
            bytes: 48 * 1024,
            reason: "intent",
            signal: controller.signal,
          },
          loadDialog,
        ),
      )
      .catch(() => {})
      .finally(() => {
        if (preparation.current === controller) preparation.current = null
      })
  }
  const activate = () => {
    if (status === "loading") return
    preparation.current?.abort()
    preparation.current = null
    setStatus("loading")
    void loadDialog().then(
      ({ ActiveSearchDialog }) => {
        if (alive.current) setActive(() => ActiveSearchDialog)
      },
      () => {
        if (alive.current) setStatus("failed")
      },
    )
  }
  useEffect(() => {
    if (!props.initialOpen) return
    void loadDialog().then(
      ({ ActiveSearchDialog }) => {
        if (alive.current) setActive(() => ActiveSearchDialog)
      },
      () => {
        if (alive.current) setStatus("failed")
      },
    )
  }, [props.initialOpen])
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
        onFocus: (event) => prepare(event.currentTarget.ownerDocument),
        onPointerEnter: (event) => prepare(event.currentTarget.ownerDocument),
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

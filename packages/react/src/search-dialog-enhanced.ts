"use client"

import { createElement, Fragment, useId, useRef, useState, type ReactNode } from "react"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { Toggle } from "@ui-sdk/react/toggle"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"
import {
  searchDialogResults,
  searchHighlightParts,
  sectionSearchLabel,
  type SectionSearchHit,
  type SectionSearchResult,
} from "@docs-sdk-dev/web/search-behavior"
import { SectionSearch } from "./search.js"
import type { SearchDialogProps } from "./search-dialog.js"
import { SearchTriggerText } from "./search-trigger-text.js"
import { useThemeControls } from "./theme-controls.js"

export function ActiveSearchDialog(props: SearchDialogProps): ReactNode {
  const {
    endpoint,
    search,
    navigate,
    basePath = "",
    label: suppliedLabel,
    closeLabel: suppliedCloseLabel,
    locale: suppliedLocale,
    product: suppliedProduct,
    ...section
  } = props
  const theme = useThemeControls()
  const label = suppliedLabel ?? theme?.labels.searchDocumentation ?? sectionSearchLabel
  const closeLabel = suppliedCloseLabel ?? theme?.labels.closeSearch ?? "Close search"
  const locale = suppliedLocale ?? theme?.locale
  const inputId = useId()
  const [open, setOpen] = useState(true)
  const product = suppliedProduct ?? theme?.product
  const [productOnly, setProductOnly] = useState(true)
  const limitToProduct = useRef(true)
  return createElement(
    "div",
    { className: "search" },
    createElement(
      Dialog,
      { open, onOpenChange: setOpen },
      createElement(
        DialogTrigger,
        { shortcut: searchShortcut, "aria-label": label },
        createElement(SearchTriggerText, { label }),
        createElement(DialogShortcut),
      ),
      createElement(DialogBackdrop, { className: "ui-search-backdrop" }),
      createElement(
        DialogContent,
        {
          className: "search-dialog ui-search-dialog",
          initialFocus: () => document.getElementById(inputId),
          // Site dismisses immediately. Standalone and Next hosts keep Command’s clear-first behavior.
          onKeyDownCapture(event) {
            if (
              event.key !== "Escape" ||
              event.nativeEvent.isComposing ||
              document.documentElement.dataset.docsRenderer !== "react" ||
              event.target !== document.getElementById(inputId)
            )
              return
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
          },
        },
        createElement(DialogTitle, null, label),
        createElement(
          DialogClose,
          { className: "ui-search-close", "aria-label": closeLabel },
          createElement(
            "svg",
            {
              width: 20,
              height: 20,
              viewBox: "0 0 24 24",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: 2,
              "aria-hidden": true,
            },
            createElement("path", { d: "m6 6 12 12M18 6 6 18" }),
          ),
        ),
        createElement(SectionSearch, {
          ...section,
          label,
          inputId,
          renderResult:
            section.renderResult ??
            ((hit, result, query) => renderDialogSearchResult(hit, result, query, locale)),
          search: async (text, signal) => {
            const activeProduct = limitToProduct.current ? product?.id : undefined
            if (search)
              return searchDialogResults({ search }, text, signal, {
                locale,
                product: activeProduct,
              })
            if (!activeProduct && product && endpoint) {
              const url = new URL(endpoint, location.href)
              url.searchParams.delete("product")
              return searchDialogResults({ endpoint: url.href }, text, signal, { locale })
            }
            return searchDialogResults(props, text, signal, { locale, product: activeProduct })
          },
          renderFooter: product
            ? (text, refresh) =>
                createElement(
                  Fragment,
                  null,
                  createElement(
                    "div",
                    { className: "search-filters" },
                    createElement(
                      Toggle,
                      {
                        className: "docs-search-product",
                        pressed: productOnly,
                        onPressedChange(pressed) {
                          limitToProduct.current = pressed
                          setProductOnly(pressed)
                          refresh()
                        },
                      },
                      product.title,
                    ),
                  ),
                  section.renderFooter?.(text, refresh),
                )
            : section.renderFooter,
          navigate: (route) => {
            setOpen(false)
            if (navigate) navigate(route)
            else location.assign(basePath + route)
          },
        }),
      ),
    ),
  )
}

function renderDialogSearchResult(
  hit: SectionSearchHit,
  result: SectionSearchResult,
  query: string,
  locale?: string,
) {
  const mark = (value: string) =>
    searchHighlightParts(value, query, locale).map((part) =>
      typeof part === "string" ? part : createElement("mark", { key: part.start }, part.mark),
    )
  return createElement(
    "span",
    { "data-search": "result" },
    createElement(
      "span",
      { "data-search": "title" },
      mark(hit.title),
      result.section &&
        createElement("span", { "data-search": "section" }, " › ", mark(result.section)),
    ),
    hit.snippet && createElement("span", { "data-search": "snippet" }, " — ", mark(hit.snippet)),
  )
}

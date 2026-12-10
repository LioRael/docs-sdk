"use client"

import {
  createElement,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { dimensionIconPaths } from "@docs-sdk-dev/web/dimension"
import { useContextSurface } from "./context.js"

export interface SidebarPreferenceProps {
  /** The dimension name shown in the markup. */
  name: string
  /** The context key that stores the reader's choice. */
  contextKey: string
  label: string
  placement: "header" | "drawer"
  valueLabels?: Readonly<Record<string, string>>
}

export function DimensionLabel({ label, integration }: { label: string; integration?: boolean }) {
  return createElement(
    "span",
    { className: "islands-dimension-label", "aria-hidden": true },
    createElement(
      "svg",
      {
        width: 14,
        height: 14,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.7,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      },
      createElement("path", {
        d: integration ? dimensionIconPaths.integration : dimensionIconPaths.preference,
      }),
    ),
    label,
  )
}

type Root = NonNullable<ReturnType<typeof useContextSurface>>["root"]

function readPreference(root: Root | undefined, key: string) {
  const value = root?.get(key)
  return {
    value: typeof value === "string" ? value : undefined,
    options: (root?.options(key) ?? []).filter((option) => typeof option === "string"),
    available: root?.canSet?.(key) ?? true,
  }
}

type PreferenceSelect = typeof import("./sidebar-preference-select.js").SidebarPreferenceSelect

/**
 * A reading preference in the sidebar controls area or the mobile menu. The server renders the current value in a
 * trigger, and the selector loads when a reader points at, focuses or presses it.
 */
export function SidebarPreference({
  name,
  contextKey,
  label,
  placement,
  valueLabels,
}: SidebarPreferenceProps): ReactNode {
  const root = useContextSurface()?.root
  const [state, setState] = useState(() => ({ root, ...readPreference(root, contextKey) }))
  const current = state.root === root ? state : { root, ...readPreference(root, contextKey) }
  useEffect(() => {
    if (!root) return
    setState({ root, ...readPreference(root, contextKey) })
    return root.observe(
      (context) => JSON.stringify([context.get(contextKey), context.options(contextKey)]),
      () => setState({ root, ...readPreference(root, contextKey) }),
    )
  }, [root, contextKey])
  const wrapper = useRef<HTMLDivElement>(null)
  const request = useRef<{ open: boolean; focus: boolean }>(undefined)
  const [enhanced, setEnhanced] = useState<{
    Select: PreferenceSelect
    open: boolean
    focus: boolean
  }>()
  const load = (open = false) => {
    const focus = !!wrapper.current?.contains(document.activeElement)
    const pending = request.current
    request.current = { open: !!pending?.open || open, focus: !!pending?.focus || focus }
    if (pending) return
    void import("./sidebar-preference-select.js").then(
      ({ SidebarPreferenceSelect }) =>
        setEnhanced({ Select: SidebarPreferenceSelect, ...request.current! }),
      () => {
        // The trigger keeps showing the current value if the selector cannot load.
        request.current = undefined
      },
    )
  }
  useEffect(() => {
    if (enhanced?.focus)
      wrapper.current?.querySelector<HTMLElement>('[data-slot="select-trigger"]')?.focus()
  }, [enhanced])
  const valueLabel = (value: string) => valueLabels?.[value] ?? value
  const leading = createElement(DimensionLabel, { label, integration: name === "integration" })
  const value = current.value === undefined ? undefined : valueLabel(current.value)
  return createElement(
    "nav",
    {
      hidden: current.options.length ? undefined : true,
      "data-slot": "edition-dimension",
      className: "docs-reading-preference docs-header-select",
      "data-docs-kind": "preference",
      "data-docs-switcher": name,
      "data-docs-preference-placement": placement,
      "data-dimension": name,
      "aria-label": label,
    },
    placement === "drawer" && createElement("span", { className: "docs-mobile-menu-label" }, label),
    createElement(
      "div",
      { ref: wrapper },
      enhanced && root
        ? createElement(enhanced.Select, {
            label,
            leading,
            value: current.value,
            defaultOpen: enhanced.open,
            items: current.options.map((option) => ({
              value: option,
              label: valueLabel(option),
              disabled: !current.available,
            })),
            select(next: string) {
              if (root.canSet?.(contextKey) !== false && root.options(contextKey)?.includes(next))
                root.set(contextKey, next)
            },
          })
        : createElement(
            "button",
            {
              type: "button",
              "data-slot": "select-trigger",
              "aria-label": label,
              role: "combobox",
              "aria-haspopup": "listbox",
              "aria-expanded": false,
              onPointerEnter: () => load(),
              onFocus: () => load(),
              onClick: () => load(true),
              onKeyDown(event: KeyboardEvent) {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault()
                  load(true)
                }
              },
            },
            leading,
            createElement("span", { "data-slot": "select-value" }, value),
          ),
    ),
  )
}

/** Group sidebar preferences the way the Docs Site does, in the sidebar header or the mobile menu. */
export function SidebarPreferences({
  placement,
  preferences,
}: {
  placement: "header" | "drawer"
  preferences: readonly Omit<SidebarPreferenceProps, "placement">[]
}): ReactNode {
  const controls = preferences.map((preference) =>
    createElement(SidebarPreference, { key: preference.contextKey, ...preference, placement }),
  )
  return placement === "header"
    ? createElement(
        "div",
        {
          className: "docs-header-dimensions",
          style: { display: "var(--docs-dimension-stack-display,contents)" },
        },
        createElement("div", {
          className: "docs-header-menu docs-language-picker",
          "data-docs-nav": "language",
          "data-docs-language-menu": "",
        }),
        createElement(
          "div",
          { className: "docs-header-preferences", "data-docs-nav": "header-preferences" },
          controls,
        ),
      )
    : createElement(
        "div",
        { className: "docs-mobile-switchers" },
        createElement(
          "div",
          {
            className: "docs-drawer-dimensions",
            style: { display: "var(--docs-dimension-stack-display,contents)" },
          },
          controls,
        ),
      )
}

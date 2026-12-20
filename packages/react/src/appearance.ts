"use client"

import { createElement, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react"
import { useThemeControls } from "./theme-controls.js"
import { DimensionSelect } from "./dimension-picker.js"
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle"
import {
  appearanceIcons,
  appearanceLabels,
  appearanceValues,
  createAppearance,
  outlineAppearanceLocation,
  type ThemeSwitcherOptions,
} from "@docs-sdk-dev/web/appearance"

export function ThemeSwitcher({
  defaultAppearance,
  label,
  labels: suppliedLabels,
  renderOption,
  preference: supplied,
}: ThemeSwitcherOptions<ReactNode>): ReactNode {
  const messages = useThemeControls()?.labels
  const labels =
    suppliedLabels ??
    (messages
      ? { system: messages.systemTheme, light: messages.lightTheme, dark: messages.darkTheme }
      : appearanceLabels)
  const preference = useMemo(
    () => supplied ?? createAppearance(defaultAppearance),
    [supplied, defaultAppearance],
  )
  const { value } = useSyncExternalStore(
    preference.subscribe,
    preference.get,
    () => preference.initialState,
  )
  useEffect(
    () => (supplied ? undefined : preference.applyTo(document.documentElement)),
    [preference, supplied],
  )
  return createElement(
    ToggleGroup,
    {
      ...{ "data-docs-appearance-options": "" },
      "aria-label": label ?? messages?.appearance ?? "Appearance",
      value: [value],
      deselectable: false,
      onValueChange: (values) => {
        preference.select(values[0])
      },
    },
    appearanceValues.map((option) =>
      createElement(
        Toggle,
        { key: option, value: option, "aria-label": labels[option], title: labels[option] },
        renderOption
          ? renderOption(option)
          : createElement(
              "svg",
              {
                width: 16,
                height: 16,
                viewBox: "0 0 24 24",
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 2,
                strokeLinejoin: "round",
                strokeLinecap: "round",
                "aria-hidden": true,
              },
              createElement("path", { d: appearanceIcons[option] }),
            ),
      ),
    ),
  )
}

function appearanceViewport() {
  const style = getComputedStyle(document.documentElement)
  const mobile = style.getPropertyValue("--islands-mobile-breakpoint").trim() || "760px"
  const narrow = style.getPropertyValue("--docs-layout-narrow-breakpoint").trim() || "1120px"
  return [matchMedia(`(width <= ${mobile})`), matchMedia(`(width <= ${narrow})`)] as const
}

function subscribeAppearanceViewport(onChange: () => void) {
  const queries = appearanceViewport()
  for (const query of queries) query.addEventListener("change", onChange)
  return () => {
    for (const query of queries) query.removeEventListener("change", onChange)
  }
}

type OutlineAppearanceLocation = ReturnType<typeof outlineAppearanceLocation>

/** One active selector, rendered into the appropriate default layout region. */
export function LayoutAppearance({
  location,
  outline,
  drawer,
}: {
  location: OutlineAppearanceLocation
  outline: boolean
  drawer: boolean
}) {
  const active = useSyncExternalStore(
    subscribeAppearanceViewport,
    () => {
      const [compact, narrow] = appearanceViewport()
      return outlineAppearanceLocation({
        compact: compact.matches,
        narrow: narrow.matches,
        outline,
        drawer,
      })
    },
    () => null,
  )
  return active === location ? createElement(AppearanceSelect) : null
}

function AppearanceSelect() {
  const messages = useThemeControls()?.labels
  const labels = messages
    ? { system: messages.systemTheme, light: messages.lightTheme, dark: messages.darkTheme }
    : appearanceLabels
  const preference = useMemo(() => createAppearance(), [])
  const { value } = useSyncExternalStore(
    preference.subscribe,
    preference.get,
    () => preference.initialState,
  )
  useEffect(() => preference.applyTo(document.documentElement), [preference])
  return createElement(
    "div",
    {
      className: "appearance footer-appearance",
      "data-docs-react-appearance": "",
      "data-docs-layout-appearance": "",
    },
    createElement(AppearancePicker, {
      label: messages?.appearance ?? "Appearance",
      labels,
      current: value,
      select: preference.select,
    }),
  )
}

/** Shared Appearance dropdown for React Site and host-owned Islands layouts. */
export function AppearancePicker({
  label,
  labels,
  current,
  select,
  defaultOpen,
}: {
  label: string
  labels: typeof appearanceLabels
  current: keyof typeof appearanceLabels
  select: (value: string) => void
  defaultOpen?: boolean
}) {
  return createElement(DimensionSelect, {
    label,
    choices: appearanceValues.map((value) => ({
      value,
      label: labels[value],
      available: true,
      current: value === current,
    })),
    select,
    defaultOpen,
    popupClassName: "docs-control-menu docs-control-menu--appearance",
    leading: createElement(
      "svg",
      {
        width: 14,
        height: 14,
        viewBox: "0 0 24 24",
        "aria-hidden": true,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "data-docs-appearance-icon": "",
      },
      appearanceValues.map((value) =>
        createElement("path", {
          key: value,
          d: appearanceIcons[value],
          opacity: value === current ? 1 : 0,
        }),
      ),
    ),
  })
}

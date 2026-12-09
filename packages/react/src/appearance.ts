"use client"

import { createElement, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react"
import { useThemeControls } from "./theme-controls.js"
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle"
import {
  appearanceIcons,
  appearanceLabels,
  appearanceValues,
  createAppearance,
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

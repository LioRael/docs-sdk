"use client"

import { createElement, useMemo, type ReactNode } from "react"
import { Select, SelectContent, SelectList, SelectTrigger, SelectValue } from "@ui-sdk/react/select"
import type { EditionSwitcher, EditionText } from "@docs-sdk-dev/core/reader"
import {
  createDimensionSelectModel,
  editionSelectChoices,
  navigateToEdition,
  type DimensionSelectChoice,
} from "@docs-sdk-dev/web/dimension"

export function DimensionSelect({
  label,
  choices,
  select,
}: {
  label: string
  choices: readonly DimensionSelectChoice[]
  select(value: string): void
}): ReactNode {
  const model = useMemo(() => createDimensionSelectModel(choices), [choices])
  return createElement(
    Select<string>,
    {
      items: model.items,
      value: model.value,
      onValueChange(value: string | null) {
        model.select(value, select)
      },
    },
    createElement(SelectTrigger, { "aria-label": label }, createElement(SelectValue)),
    createElement(SelectContent, null, createElement(SelectList)),
  )
}

export function DimensionPicker({
  dimension,
  label,
  text,
  navigate,
}: {
  dimension: EditionSwitcher
  label: string
  text?: EditionText
  navigate(route: string): void
}): ReactNode {
  const choices = useMemo(() => editionSelectChoices(dimension, text), [dimension, text])
  return createElement(DimensionSelect, {
    label,
    choices,
    select: (value) => navigateToEdition(dimension, value, navigate),
  })
}

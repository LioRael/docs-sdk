"use client"

import {
  createElement,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import type { ContentScope } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"
import { englishEditionText, type EditionSwitcher, type EditionText } from "@docs-sdk-dev/core"
import { type Manifest, type RegisteredDimension } from "@docs-sdk-dev/reader"
import {
  contextDimensionChoices,
  createDimensionBehavior,
  createDimensionSelectModel,
  editionSelectChoices,
  navigateToEdition,
  type DimensionSelectChoice,
} from "@docs-sdk-dev/web/dimension"
import { contextParameter } from "@docs-sdk-dev/web/context-bridge"
import { useBoundContext, useContextSurface } from "./context.js"
import { DimensionLabel } from "./dimension-label.js"
import { DimensionSwitcher } from "./dimension-switcher.js"
import { useContextValue } from "./runtime.js"

export {
  createDimensionBehavior,
  createDimensionSelectModel,
  editionSelectChoices,
  navigateToEdition,
  type DimensionSelectChoice,
} from "@docs-sdk-dev/web/dimension"
export { DimensionSwitcher } from "./dimension-switcher.js"

type DimensionBehavior = ReturnType<typeof createDimensionBehavior>

export function useDimensionBehavior(manifest: Manifest) {
  const surface = useContextSurface()
  const requested = useMemo(() => {
    const aliases = surface?.contract.dimensionBindings ?? {}
    return (_page: Manifest["documents"][number], axes: readonly RegisteredDimension[] = []) => {
      const values = surface?.requested?.() ?? {}
      const query = surface?.persistence ? new URLSearchParams(location.search) : undefined
      const requested = Object.fromEntries(
        axes.flatMap((axis) => {
          const key = axis.contextKey ?? axis.name
          const value =
            aliases[key] === axis.id
              ? values[key]
              : axis.url !== false && query?.get(contextParameter(axis.name))
          return typeof value === "string" && axis.values.includes(value)
            ? [[axis.name, value]]
            : []
        }),
      )
      const locked = Object.fromEntries(
        axes.flatMap((axis) => {
          const id = axis.contextKey ?? axis.name
          const key = surface?.contract.keys.find((key) => key.id === id)
          return surface?.contract.locked?.includes(id) && typeof key?.default === "string"
            ? [[axis.name, key.default]]
            : []
        }),
      )
      return { requested, locked }
    }
  }, [surface])
  const fallback = useMemo(
    () => createDimensionBehavior(manifest, { requested }),
    [manifest, requested],
  )
  const [active, setActive] = useState<{
    manifest: Manifest
    surface: typeof surface
    behavior: DimensionBehavior
  }>()
  useEffect(() => {
    if (!surface?.persistence) return
    const behavior = createDimensionBehavior(manifest, {
      persistence: surface.persistence,
      requested,
      onSelect(page, dimension, value) {
        const axis = behavior.runtime.registry
          .definitions(page.identity)
          .find((axis) => axis.name === dimension)
        if (axis?.kind !== "preference" || axis.url === false) return
        const url = new URL(location.href)
        url.searchParams.set(contextParameter(dimension), value)
        if (url.href !== location.href) history.replaceState(history.state, "", url)
        queueMicrotask(() => surface.sync?.())
      },
    })
    setActive({ manifest, surface, behavior })
    return () => behavior.dispose()
  }, [surface, manifest, requested])
  return active?.manifest === manifest && active.surface === surface ? active.behavior : fallback
}

export function DimensionSelect({
  label,
  sidebarDimension,
  leading,
  defaultOpen,
  popupClassName,
  triggerClassName,
  placeholder,
  choices,
  select,
}: {
  label: string
  sidebarDimension?: string
  leading?: ReactNode
  defaultOpen?: boolean
  popupClassName?: string
  triggerClassName?: string
  placeholder?: string
  choices: readonly DimensionSelectChoice[]
  select(value: string, source: string): void
}): ReactNode {
  const model = useMemo(() => createDimensionSelectModel(choices), [choices])
  return createElement(
    Select<string>,
    {
      items: model.items,
      defaultOpen,
      value: model.value,
      onValueChange(value: string | null, details: { source: string }) {
        model.select(value, (selected) => select(selected, details.source))
      },
    },
    createElement(
      SelectTrigger,
      { className: triggerClassName, "aria-label": label, ...{ "data-docs-select-trigger": "" } },
      leading,
      sidebarDimension && createElement(DimensionLabel, { label }),
      createElement(SelectValue, { placeholder }),
    ),
    createElement(
      SelectContent,
      {
        align: "start",
        alignItemWithTrigger: false,
        sideOffset: 4,
        className: popupClassName,
        ...{ "data-docs-select-options": "" },
      },
      createElement(SelectList),
    ),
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

export function DocumentDimensionPicker({
  behavior,
  document,
  dimension,
  label,
  text = englishEditionText,
  navigate,
}: {
  behavior: DimensionBehavior
  document: Manifest["documents"][number]
  dimension: string
  label?: string
  text?: EditionText
  navigate(route: string): void
}): ReactNode {
  const revision = useSyncExternalStore(behavior.subscribe, behavior.revision, behavior.revision)
  const choices = useMemo(
    () => behavior.pickerChoices(document, dimension, text),
    [behavior, document, dimension, text, revision],
  )
  if (!choices.length) return null
  return createElement(DimensionSelect, {
    label: label ?? text.dimension(dimension),
    choices,
    select: (value) => {
      behavior.select(document, dimension, value, navigate)
    },
  })
}

type ContextDimensionProps = {
  name: string
  label: string
  valueLabel?(value: string): string
}

export function ContextDimensionPicker({
  context,
  name,
  label,
  valueLabel,
  initialValue,
}: ContextDimensionProps & {
  context: ContextController
  initialValue: string
}): ReactNode {
  const value = useContextValue(context, name, initialValue)
  const choices = contextDimensionChoices(context, name, value, valueLabel)
  if (!choices.length) return null
  return createElement(DimensionSelect, {
    label,
    choices,
    select: (value) => context.set(name, value),
  })
}

export function BoundDimensionPicker({
  grant,
  scope,
  fallback,
  initialValue,
  ...props
}: ContextDimensionProps & {
  grant: string
  scope?: ContentScope
  initialValue: string
  fallback?: ReactNode
}): ReactNode {
  const context = useBoundContext(grant, scope)
  return context?.canSet?.(props.name)
    ? createElement(ContextDimensionPicker, { context, initialValue, ...props })
    : fallback
}

export const DimensionSelectParts: {
  Root: typeof Select
  Trigger: typeof SelectTrigger
  Value: typeof SelectValue
  Content: typeof SelectContent
  Options: typeof SelectList
  Option: typeof SelectItem
} = {
  Root: Select,
  Trigger: SelectTrigger,
  Value: SelectValue,
  Content: SelectContent,
  Options: SelectList,
  Option: SelectItem,
}

export const Dimension: {
  Picker: typeof DimensionPicker
  Select: typeof DimensionSelect
  DocumentPicker: typeof DocumentDimensionPicker
  ContextPicker: typeof ContextDimensionPicker
  BoundPicker: typeof BoundDimensionPicker
  Switcher: typeof DimensionSwitcher
  Parts: typeof DimensionSelectParts
} = {
  Picker: DimensionPicker,
  Select: DimensionSelect,
  DocumentPicker: DocumentDimensionPicker,
  ContextPicker: ContextDimensionPicker,
  BoundPicker: BoundDimensionPicker,
  Switcher: DimensionSwitcher,
  Parts: DimensionSelectParts,
}

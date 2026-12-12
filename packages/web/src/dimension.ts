import {
  createEditions,
  editionChoiceText,
  editionParts,
  englishEditionText,
  type EditionSwitcher,
  type EditionText,
} from "@docs-sdk-dev/core/internal/reading"
import { documentKey, type Manifest, type RegisteredDimension } from "@docs-sdk-dev/reader"
import type { ContextController } from "@docs-sdk-dev/core/context"
import type { createReader, Identity } from "@docs-sdk-dev/reader"
import { createReadingPreferences } from "./reading.js"
import type { ResolvedDocument } from "./runtime.js"

type DimensionPage = Manifest["documents"][number]

type DimensionRequest = NonNullable<
  Parameters<ReturnType<typeof createEditions>["runtime"]["inspect"]>[1]
>

export interface DimensionBehaviorOptions {
  persistence?: NonNullable<Parameters<typeof createEditions>[1]>["persistence"]
  /** Current URL requests and host locks for a page. */
  requested?(page: DimensionPage, axes: readonly RegisteredDimension[]): DimensionRequest
  onSelect?(page: DimensionPage, dimension: string, value: string): void
}

export function createDimensionBehavior(
  manifest: Manifest,
  options: DimensionBehaviorOptions = {},
) {
  const policy = manifest.dimensionPolicy
  const editions = createEditions(manifest.documents, {
    dimensions: policy?.order,
    editions: policy,
    declarations: manifest.dimensionDeclarations,
    dimensionPlacements: manifest.dimensionPlacements,
    persistence: options.persistence,
  })
  const pages = new Map(manifest.documents.map((page) => [documentKey(page.identity), page]))
  function pageRequest(page: DimensionPage) {
    return options.requested?.(page, editions.runtime.registry.definitions(page.identity))
  }
  function request(identity: Identity, input?: DimensionRequest) {
    const page = pages.get(documentKey(identity))
    return page ? { ...pageRequest(page), ...input } : input
  }
  function pickerRequest(page: DimensionPage): DimensionRequest {
    return { ...pageRequest(page), edition: page.identity.dimensions }
  }
  return {
    runtime: editions.runtime,
    inspect: (identity: Identity, input?: DimensionRequest) =>
      editions.runtime.inspect(identity, request(identity, input)),
    choices: (identity: Identity, name: string, input?: DimensionRequest) =>
      editions.runtime.choices(identity, name, request(identity, input)),
    dispose: editions.runtime.dispose,
    subscribe: editions.runtime.subscribe,
    revision: editions.runtime.revision,
    state: editions.state,
    parts(page: DimensionPage, text?: EditionText) {
      return editionParts(editions.state(page), text, policy?.order)
    },
    pickerChoices(
      page: DimensionPage,
      dimension: string,
      text: EditionText = englishEditionText,
    ): readonly DimensionSelectChoice[] {
      const axes = editions.runtime.registry.definitions(page.identity)
      if (axes.find((axis) => axis.name === dimension)?.kind === "preference") {
        const input = pickerRequest(page)
        return editions.runtime.choices(page.identity, dimension, input).map((choice) => ({
          ...choice,
          available: choice.available && (!input.locked || !Object.hasOwn(input.locked, dimension)),
          label: text.value(dimension, choice.value),
        }))
      }
      const switcher = editions
        .state(page, editions.runtime.inspect(page.identity, pickerRequest(page)).effective)
        .dimensions.find((axis) => axis.dimension === dimension)
      const locked = pageRequest(page)?.locked
      if (!switcher) return []
      const choices = editionSelectChoices(switcher, text)
      return locked && Object.hasOwn(locked, dimension)
        ? choices.map((choice) => ({ ...choice, available: false }))
        : choices
    },
    select(
      page: DimensionPage,
      dimension: string,
      value: string,
      navigate: (route: string) => void,
    ) {
      const axis = editions.runtime.registry
        .definitions(page.identity)
        .find((axis) => axis.name === dimension)
      const input = pickerRequest(page)
      if (input.locked && Object.hasOwn(input.locked, dimension)) return { value, current: false }
      if (axis?.kind === "preference") {
        const choice = editions.runtime
          .choices(page.identity, dimension, input)
          .find((choice) => choice.value === value)
        if (choice?.available) {
          options.onSelect?.(page, dimension, value)
          editions.runtime.select(page.identity, dimension, value, input)
        }
        return { value, current: !!choice?.available }
      }
      const choice = editions.switch(
        page,
        dimension,
        value,
        editions.runtime.inspect(page.identity, input).effective,
      )
      if (choice.route) {
        if (axis?.values.includes(value))
          editions.runtime.select(page.identity, dimension, value, input)
        options.onSelect?.(page, dimension, value)
        navigate(choice.route)
      }
      return choice
    },
  }
}

export interface DimensionSelectChoice {
  value: string
  available: boolean
  current: boolean
  label?: string
}

export function contextDimensionChoices(
  context: ContextController,
  key: string,
  current: unknown,
  label: (value: string) => string = (value) => value,
): DimensionSelectChoice[] {
  const available = context.canSet?.(key) ?? true
  return (context.options(key) ?? []).flatMap((value) =>
    typeof value === "string"
      ? [{ value, label: label(value), available, current: current === value }]
      : [],
  )
}

export function createDimensionSelectModel(choices: readonly DimensionSelectChoice[]) {
  return {
    items: choices.map((choice) => ({
      value: choice.value,
      disabled: !choice.available,
      label: choice.label ?? choice.value,
    })),
    value: choices.find((choice) => choice.current)?.value,
    select(value: string | null, onSelect: (value: string) => void) {
      if (value !== null && choices.some((choice) => choice.value === value && choice.available))
        onSelect(value)
    },
  }
}

export function editionSelectChoices(
  dimension: EditionSwitcher,
  text?: EditionText,
): DimensionSelectChoice[] {
  return dimension.choices.map((choice) => ({
    ...choice,
    available: !!choice.route,
    label: editionChoiceText(dimension.role ?? dimension.dimension, choice, text),
  }))
}

export function navigateToEdition(
  dimension: EditionSwitcher,
  value: string,
  navigate: (route: string) => void,
) {
  const route = dimension.choices.find((choice) => choice.value === value)?.route
  if (route) navigate(route)
}

/** The host supplies the resolved axes and edition switchers from its current reading. */
export function dimensionControlNames(
  placement: string,
  name: string | undefined,
  definitions: readonly Pick<RegisteredDimension, "name">[],
  editions: readonly Pick<EditionSwitcher, "dimension">[],
) {
  if (name) return [name]
  if (placement !== "navigation.filters") return []
  return [
    ...new Set([
      ...definitions.map((axis) => axis.name),
      ...editions.map((axis) => axis.dimension),
    ]),
  ]
}

/** Icons beside a labeled sidebar selector, drawn as a 24px stroked path in every renderer. */
export const dimensionIconPaths = {
  locale: "m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1m6 19 5-11 5 11m-8-4h6",
  integration:
    "m10 13 4-4m-6 6-1 1a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0m0 10a3 3 0 0 0 4 0l5-5a3 3 0 0 0-4-4l-1 1",
  preference: "M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5",
} as const

export interface DimensionPreferenceProps {
  hideSingle?: boolean
  name: string
  label: string
  placement: string
  available?: boolean
  choices: readonly { value: string; current?: boolean; available?: boolean }[]
  valueLabel?(value: string): string
}

export type ReadingDimensionControl =
  | { kind: "preference"; props: DimensionPreferenceProps; key: string }
  | { kind: "edition"; switcher: EditionSwitcher; name: string }

/** Build controls from the axes and switchers already selected for this reading. */
export function createReadingDimensionControls({
  definitions,
  available,
  editions,
  text,
  choices,
}: {
  definitions: readonly RegisteredDimension[]
  available: Readonly<Record<string, readonly string[]>>
  editions: readonly EditionSwitcher[]
  text: EditionText
  choices(name: string): DimensionPreferenceProps["choices"]
}) {
  const definitionsByName = new Map(definitions.map((axis) => [axis.name, axis]))
  const editionsByName = new Map(editions.map((axis) => [axis.dimension, axis]))
  const preferenceChoices = new Map<string, DimensionPreferenceProps["choices"]>()
  return (placement: string, name?: string): ReadingDimensionControl[] =>
    dimensionControlNames(placement, name, definitions, editions).flatMap<ReadingDimensionControl>(
      (name) => {
        const axis = definitionsByName.get(name)
        if (axis?.kind === "preference") {
          let options = preferenceChoices.get(name)
          if (!options) {
            options = choices(name)
            preferenceChoices.set(name, options)
          }
          return [
            {
              kind: "preference",
              key: axis.id,
              props: {
                name,
                label: axis.label ?? text.dimension(name),
                placement,
                choices: options,
                available: !!available[name]?.length,
                valueLabel: (value: string) => axis.presentation?.valueLabels?.[value] ?? value,
              },
            },
          ]
        }
        const switcher = editionsByName.get(name)
        return switcher ? [{ kind: "edition", switcher, name }] : []
      },
    )
}

/** Prepare named controls for an independent document surface using its pinned reading and local setters. */
export function createDocumentDimensionControls(
  reader: Pick<ReturnType<typeof createReader>, "context">,
  page: Pick<ResolvedDocument, "document" | "reading" | "navigation">,
  text: EditionText,
  select: (id: string, value: string) => void,
) {
  const identity = page.document.identity
  const { locked, persisted, requested } = page.reading
  const request = {
    edition: identity.dimensions,
    locked,
    persisted,
    requested: { ...requested, ...page.reading.fallback },
  }
  const state = reader.context(identity, request)
  const axes = new Map(state.definitions.map((axis) => [axis.name, axis]))
  const controls = createReadingDimensionControls({
    ...state,
    editions: page.navigation.switchers,
    text,
    choices(name) {
      return (state.available[name] ?? []).map((value) => {
        const next = reader.context(identity, {
          ...request,
          requested: { ...request.requested, [name]: value },
        })
        return {
          value,
          current: state.effective[name] === value,
          available:
            !Object.hasOwn(locked ?? {}, name) && next.effective[name] === value && !!next.document,
        }
      })
    },
  })
  return (placement: string, name?: string) =>
    controls(placement, name).map((control) => {
      if (control.kind === "edition") return control
      const { name, label, valueLabel, choices, available } = control.props
      const axis = axes.get(name)!
      const behavior = createReadingPreferences(
        { [name]: { values: choices.map(({ value }) => value) } },
        {
          read: () => state.effective,
          change: (_name, value) => select(axis.id, value),
          allowed: (_name, value) =>
            choices.some((choice) => choice.value === value && choice.available),
        },
      )
      return {
        kind: "preference" as const,
        name,
        label,
        ...(valueLabel && { optionLabel: valueLabel }),
        available,
        behavior,
      }
    })
}

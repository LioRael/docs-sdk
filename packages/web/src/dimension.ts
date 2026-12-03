import {
  createEditions,
  editionChoiceText,
  editionParts,
  englishEditionText,
  type EditionSwitcher,
  type EditionText,
  type Manifest,
} from "@docs-sdk-dev/core/reader"
import type { ContextController } from "@docs-sdk-dev/core/context"

type DimensionPage = Manifest["documents"][number]

export function createDimensionBehavior(manifest: Manifest) {
  const policy = manifest.dimensionPolicy
  const editions = createEditions(manifest.documents, {
    dimensions: policy?.order,
    editions: policy,
    declarations: manifest.dimensionDeclarations,
    preferences: manifest.preferences,
  })
  return {
    runtime: editions.runtime,
    inspect: editions.runtime.inspect,
    choices: editions.runtime.choices,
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
        return editions.runtime
          .choices(page.identity, dimension, { edition: page.identity.dimensions })
          .map((choice) => ({
            ...choice,
            label: text.value(dimension, choice.value),
          }))
      }
      const switcher = editions.state(page).dimensions.find((axis) => axis.dimension === dimension)
      return switcher ? editionSelectChoices(switcher, text) : []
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
      if (axis?.kind === "preference") {
        const choice = editions.runtime
          .choices(page.identity, dimension, { edition: page.identity.dimensions })
          .find((choice) => choice.value === value)
        if (choice?.available)
          editions.runtime.select(page.identity, dimension, value, {
            edition: page.identity.dimensions,
          })
        return { value, current: !!choice?.available }
      }
      const choice = editions.switch(page, dimension, value)
      if (choice.route) {
        if (axis?.values.includes(value))
          editions.runtime.select(page.identity, dimension, value, {
            edition: page.identity.dimensions,
          })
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
    label: editionChoiceText(dimension.dimension, choice, text),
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

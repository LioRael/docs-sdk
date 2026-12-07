import { englishEditionText, type EditionText } from "@docs-sdk-dev/core/internal/reading"
import { fill, type Labels } from "./labels-runtime.js"

export * from "./labels-runtime.js"
export * from "./theme-labels.js"

export const editionTextFor = (labels: Labels): EditionText => ({
  ...englishEditionText,
  dimension: (name) =>
    name === "version"
      ? labels.editionVersion
      : name === "locale"
        ? labels.editionLocale
        : englishEditionText.dimension(name),
  unavailable: (value) => fill(labels.editionUnavailable, { value }),
  fallback: (value, original) => fill(labels.editionFallback, { value, target: original }),
  allEditions: labels.allEditions,
})

import { ReadingMode, ReadingPreference, ReadingProgress } from "./reading-controls.js"

export {
  createReadingPreferences,
  observeReadingProgress,
  createReadingProgressBehavior,
  type ReadingPreferenceHost,
} from "@docs-sdk-dev/web/reading"
export { useReadingProgress } from "./reading-controls.js"
export { ScrollSpy } from "./outline-binding.js"
export { RegisteredIslands, useIslands } from "./island-effects.js"

export const Reading = {
  Progress: ReadingProgress,
  Mode: ReadingMode,
  Preference: ReadingPreference,
}

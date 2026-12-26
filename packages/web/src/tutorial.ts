import {
  checkTutorial,
  defineTutorial,
  isTutorialDraft,
  type Tutorial,
  type TutorialResult,
} from "@docs-sdk-dev/core/tutorial"

type StorageAdapter = Pick<Storage, "getItem" | "setItem" | "removeItem">

export interface TutorialState {
  files: Readonly<Record<string, string>>
  step: string
  file: string
  busy: boolean
  saved: boolean
  storageError: boolean
  result?: TutorialResult
  error?: string
}

/** Keep a closed Markdown workspace. Recompute every check from the current drafts, including after restore. */
export function createTutorialSession(
  tutorial: Tutorial,
  options: {
    storage?: () => StorageAdapter
    key?: string
    delay?: number
  } = {},
) {
  defineTutorial(tutorial)
  const storageKey = JSON.stringify([
    options.key ?? "docs-tutorial",
    tutorial.id,
    tutorial.revision,
  ])
  const first = tutorial.steps[0]!
  const initial: TutorialState = {
    files: { ...tutorial.files },
    step: first.id,
    file: first.file,
    busy: false,
    saved: false,
    storageError: false,
  }
  let state = initial
  let timer: ReturnType<typeof setTimeout> | undefined
  let request = 0
  let disposed = false
  const listeners = new Set<() => void>()
  const publish = (patch: Partial<TutorialState>, persist = false) => {
    if (disposed) return
    state = { ...state, ...patch }
    if (persist && state.saved && options.storage) {
      const { files, file, step } = state
      try {
        options.storage().setItem(storageKey, JSON.stringify({ files, file, step }))
        state.storageError = false
      } catch {
        // The old entry could otherwise look like the latest draft on the next visit.
        state.storageError = true
        state.saved = false
        try {
          options.storage().removeItem(storageKey)
        } catch {
          /* Private storage may be unavailable. */
        }
      }
    }
    for (const listener of listeners) listener()
  }
  async function run() {
    if (disposed) return
    clearTimeout(timer)
    const token = ++request
    const files = state.files
    publish({ busy: true, error: undefined })
    try {
      const result = await checkTutorial(tutorial, files)
      if (token !== request || disposed) return
      publish({ result, busy: false })
      return result
    } catch (error) {
      if (token === request)
        publish({
          error: error instanceof Error ? error.message : String(error),
          result: undefined,
          busy: false,
        })
    }
  }
  function replace(files: TutorialState["files"], file = state.file) {
    clearTimeout(timer)
    request++
    publish({ files, file, busy: true, error: undefined }, true)
    timer = setTimeout(() => void run(), options.delay ?? 160)
  }
  function save(enabled: boolean) {
    if (!options.storage || disposed) return
    if (enabled) return publish({ saved: true, storageError: false }, true)
    try {
      options.storage().removeItem(storageKey)
      publish({ saved: false, storageError: false })
    } catch {
      publish({ saved: false, storageError: true })
    }
  }
  return {
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start() {
      if (options.storage && !disposed) {
        try {
          const value = options.storage().getItem(storageKey)
          if (value) {
            const data: unknown = JSON.parse(value)
            if (
              typeof data === "object" &&
              data &&
              "files" in data &&
              isTutorialDraft(tutorial, data.files) &&
              "step" in data &&
              typeof data.step === "string" &&
              tutorial.steps.some((step) => step.id === data.step) &&
              "file" in data &&
              typeof data.file === "string" &&
              Object.hasOwn(tutorial.files, data.file)
            ) {
              publish({ files: data.files, step: data.step, file: data.file, saved: true })
            } else save(false)
          }
        } catch {
          publish({ storageError: true })
        }
      }
      return run()
    },
    selectStep(id: string) {
      const step = tutorial.steps.find((step) => step.id === id)
      if (!step) throw new RangeError("Unknown tutorial step.")
      publish({ step: id, file: step.file }, true)
    },
    selectFile(file: string) {
      if (!Object.hasOwn(tutorial.files, file)) throw new RangeError("Unknown tutorial file.")
      publish({ file }, true)
    },
    edit(source: string) {
      replace({ ...state.files, [state.file]: source })
    },
    useSolution() {
      const step = tutorial.steps.find((step) => step.id === state.step)!
      replace({ ...state.files, [step.file]: step.solution }, step.file)
    },
    resetFile() {
      replace({ ...state.files, [state.file]: tutorial.files[state.file]! })
    },
    reset() {
      if (state.saved || state.storageError) save(false)
      publish({ ...initial, storageError: state.storageError, result: undefined, error: undefined })
      return run()
    },
    save,
    run,
    dispose() {
      disposed = true
      request++
      clearTimeout(timer)
      listeners.clear()
    },
  }
}

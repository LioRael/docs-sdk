import { createSignal } from "solid-js"
import { checkpoint } from "./studio-checkpoint.ts"

// The optional editor owns the native history and source bytes. Keep a lazy
// handle only while it is mounted, and never serialize on an ordinary keystroke.
export type StudioDraft = {
  file: string
  revision: string
  original: string
  read(): string | undefined
  restore(candidate: string): boolean
  transfer(): void
  append(node: HTMLElement, parts: (string | { code: string })[]): boolean
}

type Snapshot = { editor: StudioDraft; dirty: boolean }
const [inlineDraft, setInlineDraft] = createSignal<Snapshot>()
const [conflict, setConflict] = createSignal(false)
export { inlineDraft, conflict }
export const dismissConflict = () => setConflict(false)
export const inlineCopy = checkpoint()

export function publishDraft(value?: Snapshot, action?: "keep" | "clear" | "conflict") {
  if (action === "conflict") {
    setConflict(true)
    return
  }
  if (action === "keep" && !inlineCopy.keep()) return false
  if (!value || !value.dirty) {
    if (action === "clear" || value) inlineCopy.clear()
    else inlineCopy.keep()
    setConflict(false)
  } else {
    const { editor } = value
    const route = location.pathname
    inlineCopy.schedule(() => {
      const candidate = editor.read()
      if (candidate === undefined) return
      return { file: editor.file, original: editor.original, candidate, mode: "inline", route }
    })
  }
  setInlineDraft(value)
  return true
}

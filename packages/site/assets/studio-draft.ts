import { createSignal } from "solid-js"

// The optional editor owns the native history and source bytes. Keep a lazy
// handle only while it is mounted, and never serialize on an ordinary keystroke.
export type StudioDraft = {
  file: string
  revision: string
  read(): string | undefined
  append(node: HTMLElement, parts: (string | { code: string })[]): boolean
}

export const [inlineDraft, setInlineDraft] = createSignal<{ editor: StudioDraft; dirty: boolean }>()

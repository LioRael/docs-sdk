import { announce, definePrimitive, type SlotFactory } from "@ui-sdk/core"

type CopyStatus = "idle" | "copied" | "failed"
type CopyOptions = {
  text: string
  copied: string
  failed: string
  feedbackMs?: number
  write?(text: string): Promise<void>
  onCopied?(): void
}

type CopyState = { status: CopyStatus }
type CopyApi = { copy(): Promise<void> }
declare const copySlot: SlotFactory<CopyState, CopyApi>
type CopySlots = { root: ReturnType<typeof copySlot<{}, CopyState>> }

export const copyPrimitive: ReturnType<
  typeof definePrimitive<CopyOptions, CopyState, CopyApi, CopySlots>
> = definePrimitive({
  name: "docs-copy",
  options: {
    text: "string",
    copied: "string",
    failed: "string",
    feedbackMs: "number",
    write: "action",
    onCopied: "callback",
  },
  state: (_options: CopyOptions): { status: CopyStatus } => ({ status: "idle" }),
  api(context) {
    let timer: ReturnType<typeof setTimeout> | undefined
    let request = 0
    let currentText = context.options().text
    const reset = () => {
      clearTimeout(timer)
      request++
      context.store.set({ status: "idle" })
    }
    context.onOptions((options) => {
      if (options.text === currentText) return
      currentText = options.text
      reset()
    })
    context.onDestroy(() => {
      clearTimeout(timer)
      request++
    })
    return {
      async copy() {
        clearTimeout(timer)
        const id = ++request
        const { text, copied, failed, feedbackMs = 1500, write, onCopied } = context.options()
        let status: CopyStatus
        try {
          await (write ? write(text) : navigator.clipboard.writeText(text))
          status = "copied"
        } catch {
          status = "failed"
        }
        if (id !== request) return
        context.store.set({ status })
        const root = context.element("root")
        if (root) announce(status === "copied" ? copied : failed, { doc: root.ownerDocument })
        clearTimeout(timer)
        timer = setTimeout(reset, feedbackMs)
        if (status === "copied") onCopied?.()
      },
    }
  },
  slots: (slot) => ({
    root: slot<{}, { status: CopyStatus }>({
      state: ({ status }) => ({ status }),
      attrs: ({ status }) => ({ type: "button", "data-copy-status": status }),
      press: ({ api }) => {
        void api.copy()
      },
    }),
  }),
  agent: { actions: ["copy"] },
})

export const copyIcon = {
  viewBox: "0 0 24 24",
  confirm: "m20 6-11 11-5-5",
  outline: "M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2",
  front: { x: 8, y: 8, width: 12, height: 12, rx: 2 },
}

export function copyFeedback(status: CopyStatus, label: string, copied: string, failed: string) {
  return status === "copied" ? copied : status === "failed" ? failed : label
}

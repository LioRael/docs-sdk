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
  // Kubai Line Icons 0.21.1, Copy and Check at stroke width 2 (MIT, see LICENSE).
  motion: {
    back: "M4 8.05C4 6.378 4 5.318 4.659 4.659C5.318 4 6.378 4 8.05 4L10.95 4C12.622 4 13.682 4 14.341 4.659C15 5.318 15 6.378 15 8.05L15 10.95C15 12.622 15 13.682 14.341 14.341C13.682 15 12.622 15 10.95 15L8.05 15C6.378 15 5.318 15 4.659 14.341C4 13.682 4 12.622 4 10.95Z",
    front:
      "M9 13.05C9 11.378 9 10.318 9.659 9.659C10.318 9 11.378 9 13.05 9L15.95 9C17.622 9 18.682 9 19.341 9.659C20 10.318 20 11.378 20 13.05L20 15.95C20 17.622 20 18.682 19.341 19.341C18.682 20 17.622 20 15.95 20L13.05 20C11.378 20 10.318 20 9.659 19.341C9 18.682 9 17.622 9 15.95Z",
    confirm: "M4 11.785L9.617 17.402L20 5.998",
  },
}

export function playCopyIconHover(event: {
  pointerType: string
  currentTarget: HTMLButtonElement
}) {
  const button = event.currentTarget
  const { ownerDocument } = button
  if (
    event.pointerType === "touch" ||
    button.hasAttribute("data-copy-hover") ||
    !ownerDocument.defaultView?.matchMedia("(hover: hover) and (pointer: fine)").matches
  )
    return

  button.setAttribute("data-copy-hover", "")
  button.addEventListener("pointerleave", () => button.removeAttribute("data-copy-hover"), {
    once: true,
  })
}

export function copyFeedback(status: CopyStatus, label: string, copied: string, failed: string) {
  return status === "copied" ? copied : status === "failed" ? failed : label
}

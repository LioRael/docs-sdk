import { announce, definePrimitive, type SlotFactory } from "@ui-sdk/core"

/** Feedback shown by a copy button. */
type CopyStatus = "idle" | "copied" | "failed"
/** Clipboard text, accessible messages and optional clipboard writer. */
type CopyOptions = {
  disabled?: boolean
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

/**
 * Build a copy button with the host's slot prefix and a live status announcement.
 */
function createCopyPrimitive(
  name: string,
): ReturnType<typeof definePrimitive<CopyOptions, CopyState, CopyApi, CopySlots>> {
  return definePrimitive<CopyOptions, CopyState, CopyApi, CopySlots>({
    name,
    options: {
      disabled: "boolean",
      text: "string",
      copied: "string",
      failed: "string",
      feedbackMs: "number",
      write: "action",
      onCopied: "callback",
    },
    state: () => ({ status: "idle" }),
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
        if (options.text === currentText && !options.disabled) {
          return
        }
        currentText = options.text
        reset()
      })
      context.onDestroy(() => {
        clearTimeout(timer)
        request++
      })
      return {
        async copy() {
          if (context.options().disabled) {
            return
          }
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
          if (id !== request) {
            return
          }
          context.store.set({ status })
          const root = context.element("root")
          if (root) {
            announce(status === "copied" ? copied : failed, {
              doc: root.ownerDocument,
            })
          }
          clearTimeout(timer)
          timer = setTimeout(reset, feedbackMs)
          if (status === "copied") {
            onCopied?.()
          }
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
}
export { createCopyPrimitive, type CopyOptions, type CopyStatus }

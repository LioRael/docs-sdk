import { readClientLabels } from "@docs-sdk-dev/web/labels"

/**
 * Turn each image a theme marked for zoom into a control that opens it in a modal dialog. Linked images keep their
 * link. Escape, the close button or a click anywhere closes the dialog and returns focus to the image.
 */
export function mount(signal: AbortSignal) {
  const labels = readClientLabels()
  let dialog: HTMLDialogElement | undefined
  for (const wrapper of document.querySelectorAll<HTMLElement>("[data-docs-image-zoom]")) {
    const image = wrapper.querySelector("img")
    if (!image || wrapper.closest("a")) continue
    wrapper.tabIndex = 0
    wrapper.setAttribute("role", "button")
    wrapper.setAttribute(
      "aria-label",
      image.alt ? `${labels.enlargeImage}: ${image.alt}` : labels.enlargeImage,
    )
    wrapper.dataset.docsZoomReady = ""
    const open = () => {
      dialog ??= createDialog(labels.closeImage)
      const enlarged = dialog.querySelector("img")!
      enlarged.src = image.currentSrc || image.src
      enlarged.alt = image.alt
      dialog.setAttribute("aria-label", image.alt || labels.enlargeImage)
      dialog.showModal()
      dialog.addEventListener("close", () => wrapper.focus(), { once: true })
    }
    wrapper.addEventListener("click", open, { signal })
    wrapper.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        event.preventDefault()
        open()
      },
      { signal },
    )
  }
  signal.addEventListener("abort", () => dialog?.remove(), { once: true })
}

function createDialog(closeLabel: string) {
  const dialog = document.createElement("dialog")
  dialog.className = "docs-image-zoom-dialog"
  const close = document.createElement("button")
  close.type = "button"
  close.className = "docs-image-zoom-close"
  close.setAttribute("aria-label", closeLabel)
  close.textContent = "×"
  const image = document.createElement("img")
  dialog.append(close, image)
  // Any click, on the image, the backdrop or the button, closes the enlarged view.
  dialog.addEventListener("click", () => dialog.close())
  document.body.append(dialog)
  return dialog
}

/**
 * Turn each content image a theme marked with `data-docs-image-zoom` into a control that opens it in a modal dialog.
 * Linked images keep their link. Escape, the close button or a click anywhere closes the dialog and returns focus to
 * the image. Without JavaScript the image is unchanged.
 */

export interface ImageZoomLabels {
  enlargeImage: string
  closeImage: string
}

let active: { users: number; labels: ImageZoomLabels; controller: AbortController } | undefined
let dialog: HTMLDialogElement | undefined

/**
 * Enable zoom for every marked image in the document, including images this call has not seen before. Calls share
 * one dialog; it is removed and the images restored when every caller's signal has aborted.
 */
export function mountImageZoom(signal: AbortSignal, labels: ImageZoomLabels) {
  if (signal.aborted) return
  active ??= { users: 0, labels, controller: new AbortController() }
  active.users++
  prepare(active.labels, active.controller.signal)
  signal.addEventListener(
    "abort",
    () => {
      if (!active || --active.users > 0) return
      active.controller.abort()
      active = undefined
      dialog?.remove()
      dialog = undefined
    },
    { once: true },
  )
}

function prepare(labels: ImageZoomLabels, signal: AbortSignal) {
  for (const wrapper of document.querySelectorAll<HTMLElement>(
    "[data-docs-image-zoom]:not([data-docs-zoom-ready])",
  )) {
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
    signal.addEventListener(
      "abort",
      () => {
        wrapper.removeAttribute("tabindex")
        wrapper.removeAttribute("role")
        wrapper.removeAttribute("aria-label")
        delete wrapper.dataset.docsZoomReady
      },
      { once: true },
    )
  }
}

function createDialog(closeLabel: string) {
  const element = document.createElement("dialog")
  element.className = "docs-image-zoom-dialog"
  const close = document.createElement("button")
  close.type = "button"
  close.className = "docs-image-zoom-close"
  close.setAttribute("aria-label", closeLabel)
  close.textContent = "×"
  const image = document.createElement("img")
  element.append(close, image)
  // Any click, on the image, the backdrop or the button, closes the enlarged view.
  element.addEventListener("click", () => element.close())
  document.body.append(element)
  return element
}

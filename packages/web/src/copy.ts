import { createCopyPrimitive, type CopyStatus } from "./copy-primitive.js"

export const copyPrimitive: ReturnType<typeof createCopyPrimitive> =
  createCopyPrimitive("docs-copy")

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

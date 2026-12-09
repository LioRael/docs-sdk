import "@ui-sdk/web/dialog"
import "@ui-sdk/web/button"
import { imageZoomGestures } from "./image-zoom-gestures.js"

/** Accessible names for the shared image viewer and its optional gallery controls. */
export interface ImageZoomLabels {
  enlargeImage: string
  closeImage: string
  previousPage?: string
  nextPage?: string
}

const imageMarker = "[data-docs-image-zoom]"
const groupMarker = "[data-docs-image-zoom-group]"
const motionEasing = "cubic-bezier(0.22, 0.68, 0.26, 1)"
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const returnEasing = "cubic-bezier(0.24, 0.72, 0.25, 1)"
let active: { users: number; controller: AbortController } | undefined
let viewer: ReturnType<typeof createViewer> | undefined

/** Enable marked images. Calls share one viewer until every caller's signal has aborted. */
export function mountImageZoom(signal: AbortSignal, labels: ImageZoomLabels, scope?: ParentNode) {
  if (signal.aborted) return
  active ??= { users: 0, controller: new AbortController() }
  active.users++
  prepare(labels, scope ? signal : active.controller.signal, scope ?? document)
  signal.addEventListener(
    "abort",
    () => {
      if (!active || --active.users > 0) return
      active.controller.abort()
      active = undefined
      viewer?.destroy()
      viewer = undefined
    },
    { once: true },
  )
}

function prepare(labels: ImageZoomLabels, signal: AbortSignal, scope: ParentNode) {
  const selector = `${imageMarker}:not([data-docs-zoom-ready])`
  const wrappers =
    scope instanceof HTMLElement && scope.matches(selector)
      ? [scope]
      : scope.querySelectorAll<HTMLElement>(selector)
  for (const wrapper of wrappers) {
    const image = wrapper.querySelector("img")
    if (!image || wrapper.closest("a")) continue
    const original = ["tabindex", "role", "aria-label", "aria-haspopup"].map(
      (name) => [name, wrapper.getAttribute(name)] as const,
    )
    const alt = image.alt
    wrapper.tabIndex = 0
    wrapper.setAttribute("role", "button")
    wrapper.setAttribute("aria-haspopup", "dialog")
    wrapper.setAttribute("aria-label", alt ? `${labels.enlargeImage}: ${alt}` : labels.enlargeImage)
    wrapper.dataset.docsZoomReady = ""
    const open = () => {
      viewer ??= createViewer()
      viewer.open(wrapper, labels)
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
        for (const [name, value] of original) {
          if (value === null) wrapper.removeAttribute(name)
          else wrapper.setAttribute(name, value)
        }
        delete wrapper.dataset.docsZoomReady
      },
      { once: true },
    )
  }
}

function createViewer() {
  const root = document.createElement("ui-dialog")
  const dialog = document.createElement("ui-dialog-content")
  dialog.hidden = true
  dialog.className = "docs-image-zoom-dialog"
  const backdrop = document.createElement("div")
  backdrop.className = "docs-image-zoom-backdrop"
  const stage = document.createElement("div")
  stage.className = "docs-image-zoom-stage"
  const image = document.createElement("img")
  image.draggable = false
  const close = control("close", "M6 6l12 12M18 6 6 18")
  dialog.initialFocus = () => close.button
  dialog.finalFocus = () => (opener?.isConnected ? opener : undefined)
  const previous = control("previous", "m15 18-6-6 6-6", () => navigate(-1))
  const next = control("next", "m9 18 6-6-6-6", () => navigate(1))
  const count = document.createElement("span")
  count.className = "docs-image-zoom-count"
  count.setAttribute("role", "status")
  const actions = document.createElement("div")
  actions.className = "docs-image-zoom-actions"
  actions.append(previous.part, count, next.part, close.part)
  stage.append(image)
  dialog.append(backdrop, stage, actions)
  root.append(dialog)
  document.body.append(root)

  let opener: HTMLElement | undefined
  let hiddenSource: HTMLImageElement | undefined
  let items: HTMLImageElement[] = []
  let index = 0
  let label = ""
  let closing = false
  let commitClose = false
  let openingFrame = 0
  let animations: Animation[] = []
  const rtl = () => getComputedStyle(dialog).direction === "rtl"
  const gestures = imageZoomGestures(
    image,
    stage,
    backdrop,
    dismiss,
    (step) => navigate(rtl() ? -step : step),
    motionAllowed,
  )
  const resize = new ResizeObserver(() => gestures.resize())
  resize.observe(stage)
  resize.observe(image)

  function hideSource(source?: HTMLImageElement) {
    if (hiddenSource === source) return
    hiddenSource?.removeAttribute("data-docs-zoom-source")
    hiddenSource = source
    hiddenSource?.setAttribute("data-docs-zoom-source", "")
  }

  function showImage() {
    hideSource()
    const source = items[index]!
    image.src = source.currentSrc || source.src
    image.alt = source.alt
    image.width = source.naturalWidth || source.width
    image.height = source.naturalHeight || source.height
    dialog.setAttribute("aria-label", source.alt || label)
    gestures.reset()
    previous.part.toggleAttribute("disabled", index === 0)
    next.part.toggleAttribute("disabled", index === items.length - 1)
    count.textContent = `${index + 1} / ${items.length}`
  }

  function navigate(step: number) {
    if (closing || index + step < 0 || index + step >= items.length) return false
    stopMotion()
    index += step
    showImage()
    if (document.activeElement === previous.button && index === 0) next.button.focus()
    else if (document.activeElement === next.button && index === items.length - 1)
      previous.button.focus()
    return true
  }

  function stopMotion() {
    cancelAnimationFrame(openingFrame)
    openingFrame = 0
    dialog.removeAttribute("data-zoom-entering")
    for (const animation of animations) animation.cancel()
    animations = []
  }

  function origin() {
    const source = items[index]
    if (!source?.isConnected || !image.offsetWidth || !image.offsetHeight) return
    const bounds = source.getBoundingClientRect()
    const pane = source.closest("[data-docs-scroll-root]")?.getBoundingClientRect()
    if (
      !bounds.width ||
      !bounds.height ||
      Math.abs(bounds.width / bounds.height - image.offsetWidth / image.offsetHeight) > 0.05 ||
      bounds.top < (pane?.top ?? 0) ||
      bounds.bottom > (pane?.bottom ?? innerHeight)
    )
      return
    const size = stage.getBoundingClientRect()
    return {
      transform: `translate(${bounds.left + bounds.width / 2 - (size.left + size.width / 2)}px, ${bounds.top + bounds.height / 2 - (size.top + size.height / 2)}px) scale(${bounds.width / image.offsetWidth}, ${bounds.height / image.offsetHeight})`,
      borderRadius: getComputedStyle(source).borderRadius,
    }
  }

  function motionAllowed() {
    return !reducedMotion() && !document.documentElement.hasAttribute("data-docs-motion-reduced")
  }

  function reveal() {
    if (!root.open || closing) return
    if (dialog.hidden || !stage.offsetWidth) {
      openingFrame = requestAnimationFrame(reveal)
      return
    }
    openingFrame = 0
    dialog.removeAttribute("data-zoom-entering")
    if (!motionAllowed()) return
    const from = origin()
    if (from) hideSource(items[index])
    animations = [
      image.animate([from ?? { opacity: 0 }, { transform: "none", opacity: 1 }], {
        duration: 260,
        easing: motionEasing,
      }),
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 210,
        easing: motionEasing,
      }),
      actions.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180,
        delay: 50,
        fill: "backwards",
      }),
    ]
  }

  function dismiss() {
    if (!root.open || closing) return
    closing = true
    stage.inert = true
    const finish = () => {
      if (!root.isConnected) return
      commitClose = true
      dialog.setAttribute("data-zoom-handed-off", "")
      hideSource()
      root.api.close()
      commitClose = false
      stopMotion()
      closing = false
      stage.inert = false
      items = []
    }
    if (openingFrame || !motionAllowed()) {
      queueMicrotask(finish)
      return
    }
    const style = getComputedStyle(image)
    const start = {
      transform: style.transform,
      borderRadius: style.borderRadius,
      opacity: style.opacity,
    }
    const opacity = getComputedStyle(backdrop).opacity
    const actionsOpacity = getComputedStyle(actions).opacity
    stopMotion()
    const target = origin()
    hideSource(target ? items[index] : undefined)
    const duration = target ? 270 : 180
    animations = [
      image.animate([start, target ?? { opacity: 0 }], {
        duration,
        easing: returnEasing,
        fill: "forwards",
      }),
      backdrop.animate(
        [{ opacity }, { opacity: Number(opacity) * 0.65, offset: 0.52 }, { opacity: 0 }],
        { duration, easing: "ease-in-out", fill: "forwards" },
      ),
      actions.animate([{ opacity: actionsOpacity }, { opacity: 0 }], {
        duration: 90,
        easing: "ease-out",
        fill: "forwards",
      }),
    ]
    void Promise.all(animations.map((animation) => animation.finished)).then(finish, () => {})
  }

  root.addEventListener("openchange", (event) => {
    if (event.detail.value || commitClose) return
    event.preventDefault()
    dismiss()
  })
  root.addEventListener("openchangecomplete", (event) => {
    if (!event.detail.value && !root.open) opener = undefined
  })
  dialog.addEventListener("click", (event) => {
    if (event.target === stage || event.target === backdrop) dismiss()
  })
  dialog.addEventListener("keydown", (event) => {
    if (closing || event.altKey || event.metaKey || event.ctrlKey) return
    const shortcuts: Record<string, () => boolean> = {
      ArrowLeft: () => gestures.arrow(48, 0) || navigate(rtl() ? 1 : -1),
      ArrowRight: () => gestures.arrow(-48, 0) || navigate(rtl() ? -1 : 1),
      ArrowUp: () => gestures.arrow(0, 48),
      ArrowDown: () => gestures.arrow(0, -48),
      "+": () => (gestures.zoomBy(1.25), true),
      "=": () => (gestures.zoomBy(1.25), true),
      "-": () => (gestures.zoomBy(0.8), true),
      "0": () => (gestures.reset(), true),
    }
    if (Object.hasOwn(shortcuts, event.key) && shortcuts[event.key]?.()) event.preventDefault()
  })

  return {
    open(wrapper: HTMLElement, labels: ImageZoomLabels) {
      if (root.open) return
      const source = wrapper.querySelector("img")
      if (!source) return
      const group = wrapper.closest(groupMarker)
      items = group
        ? Array.from(group.querySelectorAll(imageMarker)).flatMap((item) => {
            const photo = item.querySelector("img")
            return photo && item.closest(groupMarker) === group && !item.closest("a") ? [photo] : []
          })
        : [source]
      index = items.indexOf(source)
      opener = wrapper
      label = labels.enlargeImage
      close.button.setAttribute("aria-label", labels.closeImage)
      previous.button.setAttribute("aria-label", labels.previousPage ?? "Previous image")
      next.button.setAttribute("aria-label", labels.nextPage ?? "Next image")
      previous.part.hidden = next.part.hidden = count.hidden = items.length < 2
      showImage()
      const animate = motionAllowed()
      dialog.removeAttribute("data-zoom-handed-off")
      dialog.toggleAttribute("data-zoom-entering", animate)
      void root.api.open()
      if (animate) openingFrame = requestAnimationFrame(reveal)
    },
    destroy() {
      hideSource()
      stopMotion()
      resize.disconnect()
      root.remove()
    },
  }
}

function control(name: string, path: string, press?: () => void) {
  const part = document.createElement(press ? "ui-button" : "ui-dialog-close")
  const button = document.createElement("button")
  button.type = "button"
  button.className = `docs-image-zoom-${name}`
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("aria-hidden", "true")
  const line = document.createElementNS(svg.namespaceURI, "path")
  line.setAttribute("d", path)
  svg.append(line)
  button.append(svg)
  if (press) part.addEventListener("action", press)
  part.append(button)
  return { part, button }
}

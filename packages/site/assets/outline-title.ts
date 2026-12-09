export function outlineTitle(label: HTMLElement) {
  let transition: { incoming: Animation; outgoing: Animation; previous: HTMLElement } | undefined
  const settle = () => {
    transition?.incoming.cancel()
    transition?.outgoing.cancel()
    transition?.previous.remove()
    transition = undefined
  }
  const update = (next: string, direction: number, animate: boolean) => {
    if (!animate) settle()
    let text = label.textContent
    if (text === next) return
    if (!animate || !text) {
      label.textContent = next
      return
    }
    const interrupted = !!transition
    let enter = {
      transform: `translateY(${direction * (interrupted ? 32 : 55)}%)`,
      opacity: 0.2,
    }
    let exit = { transform: "none", opacity: 1 }
    if (transition) {
      const frame = (node: HTMLElement) => {
        const style = getComputedStyle(node)
        return { transform: style.transform, opacity: Number(style.opacity) }
      }
      exit = frame(label)
      const previous = frame(transition.previous)
      if (transition.previous.textContent === next) {
        enter = previous
      } else {
        if (previous.opacity > exit.opacity) {
          text = transition.previous.textContent
          exit = previous
        }
        enter.opacity = Math.max(enter.opacity, 1 - exit.opacity)
      }
      settle()
    }
    const previous = document.createElement("span")
    previous.setAttribute("aria-hidden", "true")
    previous.textContent = text
    label.after(previous)
    label.textContent = next
    const easing =
      getComputedStyle(label).getPropertyValue("--islands-ease-out").trim() || "ease-out"
    const timing: KeyframeAnimationOptions = { duration: interrupted ? 125 : 170, fill: "both" }
    const incoming = label.animate(
      [
        { transform: enter.transform, offset: 0, easing },
        { opacity: enter.opacity, offset: 0 },
        { opacity: 1, offset: 0.62 },
        { transform: "none", opacity: 1 },
      ],
      timing,
    )
    const outgoing = previous.animate(
      [
        { transform: exit.transform, offset: 0, easing },
        { opacity: exit.opacity, offset: 0 },
        { opacity: 0, offset: 0.46 },
        { transform: `translateY(${-direction * (interrupted ? 28 : 40)}%)`, opacity: 0 },
      ],
      timing,
    )
    transition = { incoming, outgoing, previous }
    incoming.onfinish = () => {
      if (transition?.incoming === incoming) settle()
    }
  }
  return { update, settle }
}

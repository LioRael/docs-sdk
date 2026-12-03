import "./accent.css"

export function mount({ host }: { host: HTMLElement }) {
  const button = host.ownerDocument.createElement("button")
  button.className = "profile-feedback"
  button.textContent = "Accent profile"
  const signal = new AbortController()
  button.addEventListener(
    "click",
    () => {
      button.textContent = "Accent activated"
    },
    { signal: signal.signal },
  )
  host.append(button)
  return {
    dispose: () => {
      signal.abort()
      button.remove()
    },
  }
}

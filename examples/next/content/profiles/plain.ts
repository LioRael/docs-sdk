export function mount({ host }: { host: HTMLElement }) {
  const button = host.ownerDocument.createElement("button")
  button.textContent = "Plain profile"
  const signal = new AbortController()
  button.addEventListener(
    "click",
    () => {
      button.textContent = "Plain activated"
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

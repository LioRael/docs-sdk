import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { readClientLabels } from "./labels.ts"

export function mount() {
  const labels = readClientLabels()
  const status = document.createElement("span")
  status.className = "visually-hidden"
  status.setAttribute("role", "status")
  document.body.append(status)
  for (const block of document.querySelectorAll<HTMLPreElement>(".prose pre")) {
    const code = block.querySelector("code")?.textContent ?? block.textContent
    const host = document.createElement("span")
    block.append(host)
    block.classList.add("has-copy")
    render(() => {
      const [label, setLabel] = createSignal(labels.copyCode)
      let timer: ReturnType<typeof setTimeout>
      async function copy() {
        let message = labels.copied
        try { await navigator.clipboard.writeText(code) } catch { message = labels.copyFailed }
        status.textContent = message
        setLabel(message)
        clearTimeout(timer)
        timer = setTimeout(() => setLabel(labels.copyCode), 2000)
      }
      return <Button class="copy" onClick={copy}>{label()}</Button>
    }, host)
  }
}

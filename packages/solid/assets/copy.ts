import { readClientLabels } from "./labels.ts"

/**
 * A copy button for each code block. Plain DOM: no framework code loads for it. The button keeps its accessible name;
 * the result is announced through a polite live region so screen readers hear "Copied" without the focus moving.
 */
export function mount() {
  const labels = readClientLabels()
  const status = document.createElement("span")
  status.className = "visually-hidden"
  status.setAttribute("role", "status")
  document.body.append(status)
  for (const block of document.querySelectorAll<HTMLPreElement>(".prose pre")) {
    const button = document.createElement("button")
    button.type = "button"
    button.className = "copy"
    button.textContent = labels.copyCode
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(block.querySelector("code")?.textContent ?? block.textContent ?? "")
        status.textContent = button.textContent = labels.copied
      } catch {
        status.textContent = button.textContent = labels.copyFailed
      }
      setTimeout(() => { button.textContent = labels.copyCode }, 2000)
    })
    block.classList.add("has-copy")
    block.append(button)
  }
}

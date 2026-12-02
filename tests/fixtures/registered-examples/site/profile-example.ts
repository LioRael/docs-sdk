import "./profile-example.css"
export function mount({host}: {host: HTMLElement}) {
  const button = document.createElement("button")
  button.className = "profile-preview"
  button.textContent = "npm install widgets"
  button.onclick = () => button.textContent = "Copied npm install widgets"
  host.append(button)
  return {dispose() {button.remove(); window.dispatchEvent(new Event("profile-preview-dispose"))}}
}

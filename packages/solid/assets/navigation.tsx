import { render } from "@solidjs/web"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"

// Enhance the innermost folders first so the parent retains their live controls.
export function mount() {
  const folders = document.querySelectorAll<HTMLDetailsElement>("details.nav-folder, details.nav-mobile, details[data-slot=edition-list]")
  for (const folder of Array.from(folders).reverse()) {
    const summary = folder.querySelector(":scope > summary")
    if (!summary) continue
    const children = Array.from(folder.children).filter(node => node !== summary)
    const host = document.createElement("div")
    for (const attr of folder.attributes) if (attr.name !== "open") host.setAttribute(attr.name, attr.value)
    folder.replaceWith(host)
    render(() => <Collapsible defaultOpen={folder.open}>
      <CollapsibleTrigger>{summary.textContent}</CollapsibleTrigger>
      <CollapsiblePanel keepMounted><div ref={el => el.append(...children)} /></CollapsiblePanel>
    </Collapsible>, host)
  }
}

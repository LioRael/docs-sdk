import { render } from "@solidjs/web"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"

// Enhance the innermost folders first so the parent retains their live controls.
export function mount() {
  const folders = document.querySelectorAll<HTMLDetailsElement>("details.nav-folder, details.nav-mobile, details[data-slot=edition-list]")
  for (const folder of Array.from(folders).reverse()) {
    const summary = folder.querySelector(":scope > summary")
    // A button cannot contain another interactive control. Keep those summaries native.
    if (!summary || summary.querySelector("a[href], button, input, select, textarea, [tabindex], [contenteditable]")) continue
    const children = Array.from(folder.childNodes).filter(node => node !== summary)
    const host = document.createElement("div")
    for (const attr of folder.attributes) if (attr.name !== "open") host.setAttribute(attr.name, attr.value)
    const name = {
      "aria-label": summary.getAttribute("aria-label") ?? undefined,
      "aria-labelledby": summary.getAttribute("aria-labelledby") ?? undefined,
    }
    folder.replaceWith(host)
    render(() => <Collapsible {...name} defaultOpen={folder.open}>
      <CollapsibleTrigger {...name} aria-describedby={summary.getAttribute("aria-describedby") ?? undefined}
        ref={el => el.append(...summary.childNodes)} />
      <CollapsiblePanel keepMounted><div ref={el => el.append(...children)} /></CollapsiblePanel>
    </Collapsible>, host)
  }
}

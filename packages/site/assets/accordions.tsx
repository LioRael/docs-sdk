import { fragment } from "./fragment.ts"
import { render } from "@solidjs/web"
import { Accordion as Parts } from "@docs-sdk-dev/solid/content/choices"
const {
  Root: Accordion,
  Header: AccordionHeader,
  Item: AccordionItem,
  Panel: AccordionPanel,
  Trigger: AccordionTrigger,
} = Parts

export function mount(signal: AbortSignal) {
  for (const host of Array.from(
    document.querySelectorAll<HTMLElement>("[data-docs-accordions]"),
  ).reverse()) {
    const items = Array.from(host.querySelectorAll<HTMLDetailsElement>(":scope > details")).map(
      (detail, index) => {
        const summary = detail.querySelector(":scope > summary")!
        return {
          value: String(index),
          open: detail.open,
          title: summary.textContent,
          content: Array.from(detail.childNodes).filter((node) => node !== summary),
        }
      },
    )
    host.replaceChildren()
    const dispose = render(
      () => (
        <Accordion
          multiple={host.dataset.docsAccordions === "multiple"}
          defaultValue={items.filter((item) => item.open).map((item) => item.value)}
        >
          {items.map((item) => (
            <AccordionItem value={item.value}>
              <AccordionHeader>
                <AccordionTrigger>{item.title}</AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel keepMounted>
                <div ref={(el) => el.append(...item.content)} />
              </AccordionPanel>
            </AccordionItem>
          ))}
        </Accordion>
      ),
      host,
    )
    signal.addEventListener("abort", dispose, { once: true })
  }
  function revealTarget() {
    const target = document.getElementById(fragment())
    let item = target?.closest("[data-slot=accordion-item]")
    let opened = false
    while (item) {
      const trigger = item.querySelector<HTMLButtonElement>(
        ":scope > [data-slot=accordion-header] > [data-slot=accordion-trigger]",
      )
      if (trigger?.getAttribute("aria-expanded") === "false") {
        trigger.click()
        opened = true
      }
      item = item.parentElement?.closest("[data-slot=accordion-item]")
    }
    if (opened) target?.scrollIntoView()
  }
  revealTarget()
  window.addEventListener("hashchange", revealTarget, { signal })
}

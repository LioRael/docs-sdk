import { accordionPanelValue, watchContentPanelAnchor } from "@docs-sdk-dev/web/choices"
import { render } from "@solidjs/web"
import { Accordion as Parts, createAccordionBehavior } from "@docs-sdk-dev/solid/content/choices"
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
          id: detail.id || undefined,
          open: detail.open,
          title: summary.textContent,
          content: Array.from(detail.childNodes).filter((node) => node !== summary),
        }
      },
    )
    host.replaceChildren()
    const controller = createAccordionBehavior<string>()
    const dispose = render(
      () => (
        <Accordion
          controller={controller}
          multiple={host.dataset.docsAccordions === "multiple"}
          defaultValue={items.filter((item) => item.open).map((item) => item.value)}
        >
          {items.map((item) => (
            <AccordionItem value={item.value} id={item.id} data-docs-accordion-value={item.value}>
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
    watchContentPanelAnchor(
      host,
      (target) => accordionPanelValue(target, host),
      (value) => controller.isOpen(value) === true || controller.open(value) === true,
      signal,
    )
  }
}

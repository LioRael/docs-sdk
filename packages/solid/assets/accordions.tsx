import { render } from "@solidjs/web"
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@ui-sdk/solid/accordion"

export function mount() {
  for (const host of Array.from(document.querySelectorAll<HTMLElement>("[data-docs-accordions]")).reverse()) {
    const items = Array.from(host.querySelectorAll<HTMLDetailsElement>(":scope > details")).map((detail, index) => {
      const summary = detail.querySelector(":scope > summary")!
      return { value: String(index), open: detail.open, title: summary.textContent,
        content: Array.from(detail.childNodes).filter(node => node !== summary) }
    })
    host.replaceChildren()
    render(() => <Accordion multiple={host.dataset.docsAccordions === "multiple"} defaultValue={items.filter(item => item.open).map(item => item.value)}>
      {items.map(item => <AccordionItem value={item.value}>
        <AccordionHeader><AccordionTrigger>{item.title}</AccordionTrigger></AccordionHeader>
        <AccordionPanel keepMounted><div ref={el => el.append(...item.content)} /></AccordionPanel>
      </AccordionItem>)}
    </Accordion>, host)
  }
}

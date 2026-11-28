import { SectionSearch } from "@docs-sdk-dev/framework-solid/search-ui"
import { Dialog, DialogBackdrop, DialogContent, DialogShortcut, DialogTitle, DialogTrigger } from "@ui-sdk/solid/dialog"
import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import { fill, readClientLabels } from "./labels.ts"

function Search(props: { context: Record<string, string>; baseUrl: string }) {
  const labels = readClientLabels()
  const [open, setOpen] = createSignal(false)
  return (
    <Dialog open={open()} onOpenChange={next => setOpen(next)}>
      <DialogTrigger shortcut="mod+k">
        {labels.search}
        <DialogShortcut />
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{labels.searchTitle}</DialogTitle>
        <SectionSearch label={labels.searchQuery} placeholder={labels.searchPlaceholder}
          empty={query => query.trim() ? fill(labels.searchNoResults, { query }) : labels.searchHint} failure={labels.searchFailed}
          search={async text => (await import("./search-index.ts")).search(text, props.context, props.baseUrl)}
          navigate={route => { setOpen(false); location.assign(route) }}
          renderResult={result => <>
            <span data-search="title">{[result.title, result.heading, result.subheading].filter(Boolean).join(" › ")}</span>
            <span data-search="snippet">{result.snippet}</span>
          </>} />
      </DialogContent>
    </Dialog>
  )
}

export function mountSearch(container: HTMLElement) {
  const context = JSON.parse(container.dataset.docsContext ?? "{}") as Record<string, string>
  const baseUrl = container.dataset.docsSearchIndex ?? "/search/all/"
  // Pages without a locale edition, such as guides, still have a language; search in it.
  if (!context.locale && document.documentElement.lang) context.locale = document.documentElement.lang
  container.replaceChildren()
  render(() => <Search context={context} baseUrl={baseUrl} />, container)
}

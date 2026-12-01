import { SectionSearch } from "@docs-sdk-dev/framework-solid/search-ui"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogShortcut, DialogTitle, DialogTrigger } from "@ui-sdk/solid/dialog"
import { Toggle } from "@ui-sdk/solid/toggle"
import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import { fill, readClientLabels } from "./labels.ts"

function Search(props: { context: Record<string, string>; baseUrl: string; scope?: string; navigate: (route: string) => void; onMount: (close: () => void) => void }) {
  const labels = readClientLabels()
  const [open, setOpen] = createSignal(false)
  const [query, setQuery] = createSignal("")
  const [contextOnly, setContextOnly] = createSignal(false)
  props.onMount(() => setOpen(false))
  const preset = document.documentElement.dataset.docsPreset
  const fumadocs = preset === "fumadocs"
  const uiSdk = preset === "default"
  const reading = preset === "archive" || preset === "scrub"
  const icon = (className: string) => <svg class={className} width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
  function highlight(text: string) {
    const terms = query().trim().split(/\s+/).filter(Boolean)
    if (!terms.length) return text
    const pattern = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")
    return text.split(new RegExp(`(${pattern})`, "giu")).map((part, index) => index % 2 ? <mark>{part}</mark> : part)
  }
  return (
    <Dialog open={open()} onOpenChange={next => setOpen(next)}>
      <DialogTrigger shortcut="mod+k" class={fumadocs ? "search-trigger" : undefined} aria-label={fumadocs || uiSdk || reading ? labels.search : undefined}>
        {(fumadocs || uiSdk || reading) && icon(fumadocs ? "fumadocs-search-icon" : "search-icon")}
        <span class={fumadocs ? "search-trigger-label" : "search-label"}>{labels.search}</span>
        {uiSdk && <span class="search-label-wide">{labels.searchDocs}</span>}
        {fumadocs ? <span class="shortcut" aria-hidden="true"><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd></span> : <DialogShortcut />}
      </DialogTrigger>
      <DialogBackdrop class={fumadocs ? "search-backdrop" : uiSdk ? "ui-search-backdrop" : undefined} />
      <DialogContent class={fumadocs ? "search-dialog" : uiSdk ? "ui-search-dialog" : undefined} initialFocus="[data-slot='command-input']">
        {!fumadocs && <DialogTitle>{labels.searchTitle}</DialogTitle>}
        {uiSdk && <DialogClose class="ui-search-close" aria-label={labels.closeSearch}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </DialogClose>}
        <SectionSearch label={labels.searchQuery} placeholder={fumadocs ? labels.search : labels.searchPlaceholder}
          loading={fumadocs ? labels.searchLoading : undefined}
          renderInput={fumadocs ? (input, text, clear) => <div class="search-heading" ref={element => {
            element.addEventListener("keydown", event => {
              if (event.key !== "Escape" || event.isComposing) return
              event.preventDefault()
              event.stopPropagation()
              setOpen(false)
            }, { capture: true })
          }}>
            <DialogTitle>{labels.searchTitle}</DialogTitle>{icon("search-field-icon")}{input}
            <button type="button" class="search-clear" aria-label={labels.clearSearch} hidden={!text()} onClick={event => {
              clear()
              event.currentTarget.parentElement?.querySelector("input")?.focus()
            }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"
                aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg>
            </button>
            <DialogClose class="close-search" aria-label={labels.closeSearch}>×</DialogClose>
          </div> : undefined}
          renderFooter={fumadocs && props.scope ? (text, refresh) =>
            <div class="search-footer" hidden={!text().trim() && !contextOnly()}>
              <Toggle class="search-context-toggle" pressed={contextOnly()} onPressedChange={pressed => {
                setContextOnly(pressed)
                refresh()
              }}>{labels.searchCurrentContext}</Toggle>
            </div> : undefined}
          listClass={fumadocs ? "search-results" : undefined} emptyClass={fumadocs ? "search-status" : undefined}
          empty={query => query.trim() ? fill(labels.searchNoResults, { query }) : fumadocs ? "" : labels.searchHint}
          failure={labels.searchFailed}
          search={async text => {
            if (fumadocs) setQuery(text)
            return (await import("./search-index.ts")).search(text, props.context, props.baseUrl, contextOnly() ? props.scope : undefined)
          }}
          navigate={route => { setOpen(false); props.navigate(route) }}
          renderResult={result => fumadocs ? <>
            <strong data-search="title">{highlight(result.title)}</strong>
            {result.heading && <span data-search="heading">{highlight([result.heading, result.subheading].filter(Boolean).join(" › "))}</span>}
            <span data-search="snippet">{highlight(result.snippet)}</span>
          </> : <>
            <span data-search="title">{[result.title, result.heading, result.subheading].filter(Boolean).join(" › ")}</span>
            <span data-search="snippet">{result.snippet}</span>
          </>} />
      </DialogContent>
    </Dialog>
  )
}

export function mountSearch(container: HTMLElement, navigate: (route: string) => void) {
  function readContext() {
    const context = JSON.parse(container.dataset.docsContext ?? "{}") as Record<string, string>
    if (!context.locale && document.documentElement.lang) context.locale = document.documentElement.lang
    return { context, baseUrl: container.dataset.docsSearchIndex ?? "/search/all/", scope: container.dataset.docsSearchScope }
  }
  const [settings, setSettings] = createSignal(readContext())
  let close = () => {}
  container.replaceChildren()
  render(() => <Search context={settings().context} baseUrl={settings().baseUrl} scope={settings().scope}
    navigate={navigate} onMount={callback => { close = callback }} />, container)
  return { close: () => close(), update: () => setSettings(readContext()) }
}

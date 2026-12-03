import { scoped, pageContext } from "./package-manager.ts"
import type {
  Marked,
  SectionSearch,
  SearchFilterControls,
  SearchLanguage,
} from "./search-command.tsx"
import type { SearchFilters } from "./search-index.ts"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/solid/dialog"
import { Toggle } from "@ui-sdk/solid/toggle"
import { render } from "@solidjs/web"
import { createSignal, flush, Show } from "solid-js"
import { fill, readClientLabels } from "@docs-sdk-dev/web/labels"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"

const loadCommand = () => import("./search-command.tsx")
// Held once loaded, so a reset never loads the index only to empty it.
let searchIndex: typeof import("./search-index.ts") | undefined
const loadIndex = async () => (searchIndex = await import("./search-index.ts"))
type SearchCommand = {
  SectionSearch: typeof SectionSearch
  SearchLanguage: typeof SearchLanguage
  SearchFilterControls: typeof SearchFilterControls
  Marked: typeof Marked
}

function Search(props: {
  context: Record<string, string>
  baseUrl: string
  locales: string[]
  scope?: string
  product?: string
  productTitle?: string
  navigate: (route: string, context?: Record<string, string>) => void
  command?: SearchCommand
  onMount: (close: () => void) => void
}) {
  const labels = readClientLabels()
  const [open, setOpen] = createSignal(false)
  // The query and language the shown results answer, for marking their words.
  const [query, setQuery] = createSignal("")
  const [queryLocale, setQueryLocale] = createSignal<string>()
  const [filters, setFilters] = createSignal<SearchFilters>()
  const [section, setSection] = createSignal<string>()
  const [tags, setTags] = createSignal<string[]>([])
  const filterable = () =>
    !!filters() && (filters()!.sections.length > 1 || filters()!.tags.length > 0)
  const [contextOnly, setContextOnly] = createSignal(false)
  const [productOnly, setProductOnly] = createSignal(true)
  const [selectedLocale, setSelectedLocale] = createSignal<string>()
  const locale = () => selectedLocale() ?? props.context.locale
  const [command, setCommand] = createSignal(props.command)
  const [loadFailed, setLoadFailed] = createSignal(false)
  let input: HTMLInputElement | undefined
  let loaded = props.command
  let loading = false
  let composing = false
  let selection: [number | null, number | null, "forward" | "backward" | "none" | null] | undefined

  function installCommand() {
    if (!loaded || composing) return
    if (input && open() && document.activeElement === input)
      selection = [input.selectionStart, input.selectionEnd, input.selectionDirection]
    setCommand(loaded)
    flush()
  }

  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) {
      composing = false
      selection = undefined
      if (!command()) installCommand()
    } else if (!loaded && !loading) {
      loading = true
      setLoadFailed(false)
      void loadCommand()
        .then(
          (module) => {
            loaded = module
            installCommand()
          },
          () => setLoadFailed(true),
        )
        .finally(() => {
          loading = false
        })
    }
  }
  props.onMount(() => {
    changeOpen(false)
    setSelectedLocale(undefined)
    setProductOnly(true)
    setSection(undefined)
    setTags([])
  })
  const preset = document.documentElement.dataset.docsPreset
  const fumadocs = preset === "fumadocs"
  const uiSdk = preset === "default"
  const closeFromInput = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    changeOpen(false)
  }
  const icon = (className: string) => (
    <svg
      class={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  )
  return (
    <Dialog open={open()} onOpenChange={changeOpen}>
      <DialogTrigger
        shortcut={searchShortcut}
        class={fumadocs ? "search-trigger" : undefined}
        aria-label={fumadocs || uiSdk ? labels.search : undefined}
      >
        {(fumadocs || preset === "default") &&
          icon(fumadocs ? "fumadocs-search-icon" : "search-icon")}
        <span class={fumadocs ? "search-trigger-label" : "search-label"}>{labels.search}</span>
        {uiSdk && <span class="search-label-wide">{labels.searchDocs}</span>}
        {fumadocs ? (
          <DialogShortcut class="shortcut" aria-hidden="true">
            {({ text }) =>
              text && (
                <>
                  <kbd>{text.slice(0, -1).replace(/\+$/, "")}</kbd>
                  <kbd>{text.at(-1)}</kbd>
                </>
              )
            }
          </DialogShortcut>
        ) : (
          <DialogShortcut />
        )}
      </DialogTrigger>
      <DialogBackdrop
        class={fumadocs ? "search-backdrop" : uiSdk ? "ui-search-backdrop" : undefined}
      />
      <DialogContent
        class={fumadocs ? "search-dialog" : uiSdk ? "ui-search-dialog" : undefined}
        initialFocus="[data-slot='command-input']"
      >
        {!fumadocs && <DialogTitle>{labels.searchTitle}</DialogTitle>}
        {uiSdk && (
          <DialogClose class="ui-search-close" aria-label={labels.closeSearch}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </DialogClose>
        )}
        <Show
          when={command()}
          keyed
          fallback={
            <div data-slot="command">
              <input
                ref={(element) => {
                  input = element
                  if (uiSdk) element.addEventListener("keydown", closeFromInput, { capture: true })
                }}
                data-slot="command-input"
                role="combobox"
                aria-label={labels.searchQuery}
                aria-expanded="false"
                placeholder={labels.searchPlaceholder}
                autocomplete="off"
                onCompositionStart={() => {
                  composing = true
                }}
                onCompositionEnd={() => {
                  composing = false
                  requestAnimationFrame(() => {
                    if (!command()) installCommand()
                  })
                }}
                onInput={() => {
                  void loadIndex().catch(() => {})
                }}
              />
              <div data-slot="command-empty" data-empty="" role="status">
                {loadFailed() ? labels.searchFailed : labels.searchLoading}
              </div>
            </div>
          }
        >
          {(module) => (
            <module.SectionSearch
              label={labels.searchQuery}
              placeholder={fumadocs ? labels.search : labels.searchPlaceholder}
              initialQuery={input?.value}
              inputRef={(element) => {
                if (uiSdk) element.addEventListener("keydown", closeFromInput, { capture: true })
                const saved = selection
                selection = undefined
                if (saved)
                  queueMicrotask(() => {
                    if (!open() || !element.isConnected) return
                    element.focus()
                    element.setSelectionRange(saved[0], saved[1], saved[2] ?? undefined)
                  })
              }}
              loading={labels.searchLoading}
              renderInput={
                fumadocs
                  ? (input, text, clear) => (
                      <div
                        class="search-heading"
                        ref={(element) => {
                          element.addEventListener(
                            "keydown",
                            (event) => {
                              if (event.key !== "Escape" || event.isComposing) return
                              event.preventDefault()
                              event.stopPropagation()
                              setOpen(false)
                            },
                            { capture: true },
                          )
                        }}
                      >
                        <DialogTitle>{labels.searchTitle}</DialogTitle>
                        {icon("search-field-icon")}
                        {input}
                        <button
                          type="button"
                          class="search-clear"
                          aria-label={labels.clearSearch}
                          hidden={!text()}
                          onClick={(event) => {
                            clear()
                            event.currentTarget.parentElement?.querySelector("input")?.focus()
                          }}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            aria-hidden="true"
                          >
                            <path d="m3 3 10 10M13 3 3 13" />
                          </svg>
                        </button>
                        <DialogClose class="close-search" aria-label={labels.closeSearch}>
                          ×
                        </DialogClose>
                      </div>
                    )
                  : undefined
              }
              renderFooter={(text, refresh) => (
                <div
                  class={fumadocs ? "search-footer search-filters" : "search-filters"}
                  hidden={
                    !(
                      props.product ||
                      props.locales.length > 1 ||
                      (fumadocs && props.scope) ||
                      filterable()
                    ) ||
                    (!props.product &&
                      props.locales.length < 2 &&
                      !text().trim() &&
                      !contextOnly() &&
                      !section() &&
                      !tags().length)
                  }
                >
                  {props.product && (
                    <Toggle
                      class="docs-search-product"
                      pressed={productOnly()}
                      onPressedChange={(pressed) => {
                        setProductOnly(pressed)
                        flush()
                        refresh()
                      }}
                    >
                      {props.productTitle}
                    </Toggle>
                  )}
                  {props.locales.length > 1 && (
                    <module.SearchLanguage
                      locales={props.locales}
                      value={locale()}
                      label={labels.searchLanguage}
                      onChange={(value) => {
                        setSelectedLocale(value ?? undefined)
                        // Search reruns synchronously and needs the committed locale.
                        flush()
                        refresh()
                      }}
                    />
                  )}
                  {fumadocs && props.scope && (
                    <Toggle
                      class="search-context-toggle"
                      pressed={contextOnly()}
                      onPressedChange={(pressed) => {
                        setContextOnly(pressed)
                        refresh()
                      }}
                    >
                      {labels.searchCurrentContext}
                    </Toggle>
                  )}
                  {filterable() && (
                    <module.SearchFilterControls
                      filters={filters()!}
                      section={section()}
                      tags={tags()}
                      labels={{
                        section: labels.searchSection,
                        allSections: labels.searchAllSections,
                        tags: labels.searchTags,
                      }}
                      onSectionChange={(value) => {
                        setSection(value)
                        flush()
                        refresh()
                      }}
                      onTagsChange={(value) => {
                        setTags(value)
                        flush()
                        refresh()
                      }}
                    />
                  )}
                </div>
              )}
              listClass={fumadocs ? "search-results" : undefined}
              emptyClass={fumadocs ? "search-status" : undefined}
              empty={(query) =>
                query.trim()
                  ? fill(labels.searchNoResults, { query })
                  : fumadocs
                    ? ""
                    : labels.searchHint
              }
              failure={labels.searchFailed}
              search={async (text, signal) => {
                const language = locale()
                setQuery(text)
                setQueryLocale(language)
                const context = {
                  ...props.context,
                  ...pageContext(),
                  ...(language && { locale: language }),
                }
                const baseUrl =
                  scoped && !selectedLocale()
                    ? new URL("../all/", new URL(props.baseUrl, document.baseURI)).pathname
                    : language &&
                        !props.baseUrl.endsWith("/" + encodeURIComponent(language) + "/") &&
                        props.locales.includes(language)
                      ? new URL(
                          `../${encodeURIComponent(language)}/`,
                          new URL(props.baseUrl, document.baseURI),
                        ).pathname
                      : props.baseUrl
                const index = await loadIndex()
                signal.throwIfAborted()
                const results = await index.search(
                  text,
                  context,
                  baseUrl,
                  {
                    acceptRoute: scoped?.searchFilter(context),
                    ...(contextOnly() && props.scope ? { scope: props.scope } : {}),
                    product: productOnly() ? props.product : undefined,
                    section: section(),
                    tags: tags(),
                  },
                  signal,
                )
                // The index's filters arrive with its manifest, which the query has just read.
                const filters = await index.searchFilters(baseUrl)
                signal.throwIfAborted()
                setFilters(filters)
                return results
              }}
              navigate={(route) => {
                const context = pageContext()
                const language = selectedLocale()
                if (language) context.locale = language
                setOpen(false)
                props.navigate(route, context)
              }}
              renderResult={(result, model) => {
                const marked = (text: string) => (
                  <module.Marked text={text} query={query()} locale={queryLocale()} />
                )
                return fumadocs ? (
                  <>
                    <strong data-search="title">{marked(result.title)}</strong>
                    {result.heading && <span data-search="heading">{marked(model.section)}</span>}
                    <span data-search="snippet">{marked(result.snippet)}</span>
                  </>
                ) : uiSdk ? (
                  <span data-search="result">
                    <span data-search="title">
                      {marked(result.title)}
                      {result.heading && (
                        <span data-search="section">
                          {" › "}
                          {marked(model.section)}
                        </span>
                      )}
                    </span>
                    {result.snippet && (
                      <span data-search="snippet">
                        {" — "}
                        {marked(result.snippet)}
                      </span>
                    )}
                  </span>
                ) : (
                  <>
                    <span data-search="title">{marked(model.label)}</span>
                    <span data-search="snippet">{marked(result.snippet)}</span>
                  </>
                )
              }}
            />
          )}
        </Show>
      </DialogContent>
    </Dialog>
  )
}

export async function mountSearch(
  container: HTMLElement,
  navigate: (route: string, context?: Record<string, string>) => void,
  eager: boolean,
) {
  const command = eager ? await loadCommand() : undefined
  function readContext() {
    const context = pageContext()
    const locales = JSON.parse(container.dataset.docsSearchLocales ?? "[]") as string[]
    const pageLocale = context.locale ?? document.documentElement.lang
    if (pageLocale)
      context.locale ??= locales.length && !locales.includes(pageLocale) ? locales[0]! : pageLocale
    return {
      context,
      locales,
      baseUrl: container.dataset.docsSearchIndex ?? "/search/all/",
      scope: container.dataset.docsSearchScope,
      product: container.dataset.docsSearchProduct,
      productTitle: container.dataset.docsSearchProductTitle,
    }
  }
  const [settings, setSettings] = createSignal(readContext())
  let close = () => {}
  container.replaceChildren()
  render(
    () => (
      <Search
        context={settings().context}
        baseUrl={settings().baseUrl}
        locales={settings().locales}
        scope={settings().scope}
        product={settings().product}
        productTitle={settings().productTitle}
        navigate={navigate}
        command={command}
        onMount={(callback) => {
          close = callback
        }}
      />
    ),
    container,
  )
  return {
    close: () => close(),
    update: () => setSettings(readContext()),
    /** Forget loaded search indexes, which a `docs dev` rebuild may have replaced. */
    reset: () => searchIndex?.resetSearchIndex(),
  }
}

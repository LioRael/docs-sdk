import { scoped, pageContext } from "./package-manager.ts"
import { referenceSearch } from "./reference-search.ts"
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import type {
  Marked,
  SearchFilterControls,
  SearchLanguage,
  SearchChoice,
} from "./search-command.tsx"
import {
  mobileSearchMorphStyle,
  mobileSearchOrigin,
  readSearchProducts,
  readSearchFilterLayout,
  searchFilterEdges,
  type SearchProductOption,
} from "./search-morph.ts"
import { createSelectWidthTransition } from "./select-width.ts"
import { mountSearchResultsMotion } from "./search-results-motion.ts"
import { SearchIcon, SearchTriggerContent } from "./search-trigger.tsx"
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
import { createEffect, createSignal, flush, For, onCleanup, Show, untrack } from "solid-js"
import { fill, readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"

let commandModule: Promise<typeof import("./search-command.tsx")> | undefined
const loadCommand = () =>
  (commandModule ??= import("./search-command.tsx").catch((error) => {
    commandModule = undefined
    throw error
  }))

export function prepareSearchCommand() {
  return loadCommand().catch(() => undefined)
}

// Held once loaded, so a reset never loads the index only to empty it.
let searchIndex: typeof import("./search-index.ts") | undefined
const loadIndex = async () => (searchIndex = await import("./search-index.ts"))
type SearchCommand = {
  SearchLanguage: typeof SearchLanguage
  SearchChoice: typeof SearchChoice
  SearchFilterControls: typeof SearchFilterControls
  Marked: typeof Marked
}

type SearchDraft = {
  pending: HTMLDialogElement
  backdropSettled?: boolean
  query: string
  start: number | null
  end: number | null
  direction: "forward" | "backward" | "none" | null
  origin?: ReturnType<typeof mobileSearchOrigin>
}

function Search(props: {
  context: Record<string, string>
  localeDimension: string
  baseUrl: string
  locales: string[]
  scope?: string
  product?: string
  productTitle?: string
  products: SearchProductOption[]
  filterLayout: ReturnType<typeof readSearchFilterLayout>
  navigate: (route: string, context?: Record<string, string>) => void
  command?: SearchCommand
  draft?: SearchDraft
  islands: boolean
  delegated: boolean
  onMount: (close: () => void) => void
}) {
  const labels = readClientLabels()
  const catalog = referenceSearch()
  const [open, setOpen] = createSignal(false)
  const [morph, setMorph] = createSignal<{
    style: ReturnType<typeof mobileSearchMorphStyle>
    artwork: HTMLElement
  }>()
  const [handoff, setHandoff] = createSignal<"" | "settled">()
  const filterMotion = untrack(() => props.islands) ? createSelectWidthTransition() : undefined
  let filterBar: HTMLDivElement | undefined
  let refreshResults: (() => void) | undefined
  createEffect(
    () => props.context,
    () => {
      if (open()) refreshResults?.()
    },
  )
  onCleanup(() => filterMotion?.dispose())
  function updateFilter(filter: "product" | "section" | "locale", update: () => void) {
    if (!filterBar || !filterMotion) {
      update()
      return
    }
    const selector = {
      product: ".islands-search-product [data-slot=select-trigger], .search-section",
      section: ".search-section [data-slot=select-trigger]",
      locale:
        ".search-language:not(.islands-search-product, .search-section) [data-slot=select-trigger]",
    }[filter]
    filterMotion.change(filterBar.querySelectorAll<HTMLElement>(selector), update)
  }
  let trigger: HTMLButtonElement | undefined
  let dialog: HTMLElement | undefined
  let disposeResultsMotion: (() => void) | undefined
  function startResultsMotion() {
    if (
      dialog?.isConnected &&
      !disposeResultsMotion &&
      !document.documentElement.hasAttribute("data-docs-ui-motion-off")
    )
      disposeResultsMotion = mountSearchResultsMotion(dialog)
  }
  onCleanup(() => {
    dialog = undefined
    disposeResultsMotion?.()
  })
  let pending = untrack(() => props.draft)
  // The query and language the shown results answer, for marking their words.
  const [query, setQuery] = createSignal("")
  const [resultCount, setResultCount] = createSignal(0)
  const [queryLocale, setQueryLocale] = createSignal<string>()
  const [filters, setFilters] = createSignal<SearchFilters>()
  const [section, setSection] = createSignal<string>()
  const [tags, setTags] = createSignal<string[]>([])
  const [selectedProduct, setSelectedProduct] = createSignal<string>()
  const product = () => selectedProduct() ?? props.product
  const availableFilters = () => ({
    sections:
      props.islands && props.product
        ? (props.products.find(({ value }) => value === product())?.sections ?? [])
        : (filters()?.sections ?? []),
    tags: filters()?.tags ?? [],
  })
  const filterable = () =>
    availableFilters().sections.length > 1 || availableFilters().tags.length > 0
  const [contextOnly, setContextOnly] = createSignal(false)
  const [productOnly, setProductOnly] = createSignal(true)
  const [selectedLocale, setSelectedLocale] = createSignal<string>()
  const locale = () => selectedLocale() ?? props.context[props.localeDimension]
  const [command, setCommand] = createSignal(untrack(() => props.command))
  let loading = false
  let preparation = new AbortController()
  onCleanup(() => preparation.abort())

  function prepareCommand() {
    if (commandModule) return
    const signal = preparation.signal
    void import("@docs-sdk-dev/web/resource-scheduler")
      .then(({ scheduleResourceOperation }) => {
        if (signal.aborted || commandModule) return
        return scheduleResourceOperation(
          document,
          { key: "site:search-command", bytes: 48 * 1024, reason: "intent", signal },
          loadCommand,
        )
      })
      .catch(() => {})
  }

  function changeOpen(next: boolean) {
    if (next && props.islands && document.documentElement.dataset.docsSearchAvailability === "off")
      return
    if (next && !open() && props.islands) {
      const origin = pending?.origin ?? mobileSearchOrigin(trigger)
      setHandoff(pending && (pending.backdropSettled ? "settled" : ""))
      setMorph(
        origin
          ? {
              style: mobileSearchMorphStyle(origin),
              artwork: origin.artwork,
            }
          : undefined,
      )
      pending = undefined
    }
    setOpen(next)
    if (next && !command() && !loading) {
      loading = true
      void loadCommand()
        .then(setCommand, () => {})
        .finally(() => {
          loading = false
        })
    }
  }
  const resetOnNavigation = () => {
    preparation.abort()
    preparation = new AbortController()
    changeOpen(false)
    setSelectedLocale(undefined)
    setProductOnly(true)
    setSelectedProduct(undefined)
    setSection(undefined)
    setTags([])
  }
  untrack(() => props.onMount(resetOnNavigation))
  const skin = document.documentElement.dataset.docsSkin ?? "default"
  const fumadocs = skin === "fumadocs"
  const uiSdk = skin !== "fumadocs"
  const closeFromInput = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    changeOpen(false)
  }
  async function searchPublication(text: string, signal: AbortSignal) {
    const language = locale()
    setQuery(text)
    setResultCount(0)
    setQueryLocale(language)
    if (catalog) {
      const hits = await catalog.search(text, signal)
      signal.throwIfAborted()
      setResultCount(hits.length)
      return hits
    }
    const context = {
      ...props.context,
      ...pageContext(),
      ...(language && { [props.localeDimension]: language }),
    }
    if (props.islands && props.product) {
      const scope = product()
      if (scope) context.product = scope
      else delete context.product
    }
    const useActiveLocale = props.islands && props.locales.length > 1
    const baseUrl =
      scoped && !selectedLocale() && !useActiveLocale
        ? new URL("../all/", new URL(props.baseUrl, document.baseURI)).pathname
        : language &&
            !props.baseUrl.endsWith("/" + encodeURIComponent(language) + "/") &&
            props.locales.includes(language)
          ? new URL(`../${encodeURIComponent(language)}/`, new URL(props.baseUrl, document.baseURI))
              .pathname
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
        product: props.islands ? product() || undefined : productOnly() ? props.product : undefined,
        ...(props.islands && props.product
          ? { productSection: product() ? section() : undefined }
          : { section: section() }),
        tags: tags(),
      },
      signal,
      props.localeDimension,
    )
    // The index's filters arrive with its manifest, which the query has just read.
    const filters = await index.searchFilters(baseUrl)
    signal.throwIfAborted()
    setFilters(filters)
    setResultCount(results.length)
    return results
  }

  return (
    <Dialog
      open={open()}
      onOpenChange={changeOpen}
      onOpenChangeComplete={(next) => {
        if (next) startResultsMotion()
        else {
          disposeResultsMotion?.()
          disposeResultsMotion = undefined
        }
      }}
    >
      <DialogTrigger
        ref={(element) => {
          trigger = element
        }}
        shortcut={searchShortcut}
        style={props.delegated ? { display: "none" } : undefined}
        onPointerEnter={prepareCommand}
        onFocus={prepareCommand}
        class={fumadocs ? "search-trigger" : undefined}
        aria-label={catalog?.label ?? (fumadocs || uiSdk ? labels.search : undefined)}
      >
        <SearchTriggerContent
          search={labels.search}
          searchDocs={catalog?.label ?? labels.searchDocs}
          skin={skin}
        >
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
        </SearchTriggerContent>
      </DialogTrigger>
      <DialogBackdrop
        class={fumadocs ? "search-backdrop" : uiSdk ? "ui-search-backdrop" : undefined}
      />
      <DialogContent
        ref={(element) => {
          if (!props.islands) return
          if (dialog !== element) {
            disposeResultsMotion?.()
            disposeResultsMotion = undefined
          }
          dialog = element
          requestAnimationFrame(startResultsMotion)
        }}
        class={
          fumadocs
            ? "search-dialog"
            : props.islands
              ? "ui-search-dialog islands-search-dialog"
              : uiSdk
                ? "ui-search-dialog"
                : undefined
        }
        style={morph()?.style}
        data-mobile-search-morph={morph() ? "" : undefined}
        data-search-handoff={handoff()}
        initialFocus="[data-slot='command-input']"
      >
        {!fumadocs && <DialogTitle>{labels.searchTitle}</DialogTitle>}
        {uiSdk && !props.islands && (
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
        <SectionSearch
          label={labels.searchQuery}
          searchOnEmpty={!!catalog}
          placeholder={
            catalog?.placeholder ?? (fumadocs ? labels.search : labels.searchPlaceholder)
          }
          initialQuery={props.draft?.query}
          inputRef={(element) => {
            const draft = props.draft
            if (draft?.start != null && draft.end != null) {
              const { start, end, direction } = draft
              queueMicrotask(() => element.setSelectionRange(start, end, direction ?? undefined))
            }
            if (uiSdk) element.addEventListener("keydown", closeFromInput, { capture: true })
          }}
          loading={labels.searchLoading}
          renderInput={
            props.islands
              ? (input, text) => (
                  <>
                    <div class="islands-search-surface" aria-hidden="true">
                      {morph()?.artwork}
                    </div>
                    <div class="islands-search-heading">
                      <div class="islands-search-field">{input}</div>
                      <DialogClose class="ui-search-close" aria-label={labels.closeSearch} />
                    </div>
                    <Show when={text().trim() && resultCount() > 0}>
                      <div class="islands-search-count" aria-hidden="true">
                        {fill(
                          resultCount() === 1 ? labels.searchOneResult : labels.searchManyResults,
                          {
                            count: resultCount().toLocaleString(
                              document.documentElement.lang || undefined,
                            ),
                          },
                        )}
                      </div>
                    </Show>
                  </>
                )
              : fumadocs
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
                      <SearchIcon class="search-field-icon" />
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
          renderFooter={(text, refresh) => {
            refreshResults = refresh
            const productSelect = () =>
              props.product &&
              props.islands && (
                <Show when={command()} keyed>
                  {(module) => (
                    <module.SearchChoice
                      class="search-language islands-search-product"
                      islands
                      product
                      label={labels.searchProductScope}
                      items={props.products}
                      value={product()}
                      onChange={(value) => {
                        updateFilter("product", () => {
                          setSelectedProduct(value ?? "")
                          setSection(undefined)
                          flush()
                        })
                        refresh()
                      }}
                    />
                  )}
                </Show>
              )
            const language = () => (
              <Show when={props.locales.length > 1 && command()} keyed>
                {(module) => (
                  <module.SearchLanguage
                    islands={props.islands}
                    locales={props.locales}
                    value={locale()}
                    label={labels.searchLanguage}
                    onChange={(value) => {
                      updateFilter("locale", () => {
                        setSelectedLocale(value ?? undefined)
                        flush()
                      })
                      refresh()
                    }}
                  />
                )}
              </Show>
            )
            const sectionOrTags = (kind?: "section" | "tags") => (
              <Show when={(filterable() || (props.islands && !!props.product)) && command()} keyed>
                {(module) => (
                  <module.SearchFilterControls
                    filter={kind}
                    filters={availableFilters()}
                    keepSection={props.islands && !!props.product}
                    section={section()}
                    tags={tags()}
                    labels={{
                      section: labels.searchSection,
                      allSections: labels.searchAllSections,
                      tags: labels.searchTags,
                    }}
                    onSectionChange={(value) => {
                      updateFilter("section", () => {
                        setSection(value)
                        flush()
                      })
                      refresh()
                    }}
                    onTagsChange={(value) => {
                      setTags(value)
                      flush()
                      refresh()
                    }}
                  />
                )}
              </Show>
            )
            const controls = {
              product: productSelect,
              section: () => sectionOrTags("section"),
              tags: () => sectionOrTags("tags"),
              locale: language,
            }
            return (
              <div
                class={fumadocs ? "search-footer search-filters" : "search-filters"}
                ref={(element) => {
                  filterBar = element
                }}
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
                {props.islands ? (
                  <For each={searchFilterEdges}>
                    {(edge) => (
                      <div class="islands-search-filter-group" data-region={edge}>
                        <For each={props.filterLayout(edge)}>{(key) => controls[key]()}</For>
                      </div>
                    )}
                  </For>
                ) : (
                  <>
                    {props.product && !props.islands && (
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
                    {language()}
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
                    {sectionOrTags()}
                  </>
                )}
              </div>
            )
          }}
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
          search={searchPublication}
          navigate={(route) => {
            const context = pageContext()
            const language = selectedLocale()
            if (language) context[props.localeDimension] = language
            changeOpen(false)
            props.navigate(route, context)
          }}
          renderResult={(result, model) => {
            const marked = (text: string) => (
              <Show when={command()} keyed fallback={text}>
                {(module) => <module.Marked text={text} query={query()} locale={queryLocale()} />}
              </Show>
            )
            return fumadocs ? (
              <>
                <strong data-search="title">{marked(result.title)}</strong>
                {result.heading && <span data-search="heading">{marked(model.section)}</span>}
                <span data-search="snippet">{marked(result.snippet)}</span>
              </>
            ) : uiSdk ? (
              <>
                {props.islands && (
                  <svg
                    class="islands-search-result-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h8" />
                  </svg>
                )}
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
                      {!props.islands && " — "}
                      {marked(result.snippet)}
                    </span>
                  )}
                  {props.islands && result.category && (
                    <span data-search="category">{result.category}</span>
                  )}
                </span>
                {props.islands && (
                  <svg
                    class="islands-search-result-enter"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m9 10-5 5 5 5m-5-5h12a4 4 0 0 0 4-4V4" />
                  </svg>
                )}
              </>
            ) : (
              <>
                <span data-search="title">{marked(model.label)}</span>
                <span data-search="snippet">{marked(result.snippet)}</span>
              </>
            )
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

export async function mountSearch(
  container: HTMLElement,
  navigate: (route: string, context?: Record<string, string>) => void,
  eager: boolean,
  draft?: SearchDraft,
  islands = false,
) {
  const command = eager || islands ? await prepareSearchCommand() : undefined
  function readContext() {
    const context = pageContext()
    const locales = JSON.parse(container.dataset.docsSearchLocales ?? "[]") as string[]
    const localeDimension = container.dataset.docsLocaleDimension ?? "locale"
    const pageLocale = context[localeDimension] ?? document.documentElement.lang
    if (pageLocale)
      context[localeDimension] ??=
        locales.length && !locales.includes(pageLocale) ? locales[0]! : pageLocale
    return {
      context,
      localeDimension,
      locales,
      baseUrl: container.dataset.docsSearchIndex ?? "/search/all/",
      scope: container.dataset.docsSearchScope,
      product: container.dataset.docsSearchProduct,
      productTitle: container.dataset.docsSearchProductTitle,
      products: islands ? readSearchProducts(container, readClientLabels().searchAllProducts) : [],
      filterLayout: readSearchFilterLayout(container),
    }
  }
  const [settings, setSettings] = createSignal(readContext())
  let close = () => {}
  const pending = draft?.pending
  if (pending && (!pending.open || pending.hasAttribute("data-ending-style"))) return
  if (pending && draft) {
    draft.backdropSettled = getComputedStyle(document.body, "::after").opacity === "1"
    container.dataset.docsSearchHandoff = draft.backdropSettled ? "settled" : ""
    pending.close()
  }
  try {
    container.replaceChildren()
    render(
      () => (
        <Search
          context={settings().context}
          localeDimension={settings().localeDimension}
          baseUrl={settings().baseUrl}
          locales={settings().locales}
          scope={settings().scope}
          product={settings().product}
          productTitle={settings().productTitle}
          products={settings().products}
          filterLayout={settings().filterLayout}
          navigate={navigate}
          command={command}
          draft={draft}
          islands={islands}
          delegated={container.hasAttribute("data-docs-search-delegated")}
          onMount={(callback) => {
            close = callback
          }}
        />
      ),
      container,
    )
    if (draft) {
      flush()
      const trigger = container.querySelector<HTMLButtonElement>(
        'button[data-slot="dialog-trigger"]',
      )
      trigger?.focus({ preventScroll: true })
      trigger?.click()
      flush()
    }
  } finally {
    if (pending) requestAnimationFrame(() => delete container.dataset.docsSearchHandoff)
  }
  return {
    close: () => close(),
    update: () => setSettings(readContext()),
    /** Forget loaded search indexes, which a `docs dev` rebuild may have replaced. */
    reset: () => searchIndex?.resetSearchIndex(),
  }
}

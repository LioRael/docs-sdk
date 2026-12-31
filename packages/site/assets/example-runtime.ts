import { sources } from "virtual:docs-examples"
import { resolveContext } from "@docs-sdk-dev/reader"
import { encode, numberCodeLines } from "./code-lines.ts"
import { prepareSourceHighlight } from "./example-source-highlight.ts"
import { scoped, supportedChoice } from "./package-manager.ts"
import type { ExampleVariant } from "@docs-sdk-dev/core"

export type WebVariant = Omit<ExampleVariant, "markdown"> & { island?: string }
export type ExampleSource = { file: string; load(signal: AbortSignal): Promise<string> }

export function moduleSources(files: readonly string[]): readonly ExampleSource[] {
  return files
    .filter((file) => Object.hasOwn(sources, file))
    .map((file) => ({
      file,
      load: async () => (await sources[file]!()).default,
    }))
}

export async function formatSource(code: string, file: string, signal: AbortSignal) {
  const { docsSyntaxLight: light, docsSyntaxDark: dark } = document.documentElement.dataset
  const highlighted = await prepareSourceHighlight(code, file, { light, dark }, signal)
  return {
    ...(highlighted ?? numberCodeLines(encode(code.replaceAll("\r\n", "\n")))),
    highlighted: !!highlighted,
  }
}

function transferDetails(preview: Element, element: HTMLElement) {
  const selector = "summary, a[href]"
  const previous = [...preview.querySelectorAll(selector)]
  const next = [...element.querySelectorAll<HTMLElement>(`.example-body :is(${selector})`)]
  if (
    !previous.length ||
    previous.length !== next.length ||
    previous.some(
      (item, i) =>
        item.tagName !== next[i]!.tagName ||
        item.textContent !== next[i]!.textContent ||
        item.getAttribute("href") !== next[i]!.getAttribute("href"),
    )
  )
    return
  const focused = previous.findIndex((item) => item === document.activeElement)
  previous.forEach((item, i) => {
    if (item.parentElement instanceof HTMLDetailsElement && item.tagName === "SUMMARY") {
      const branch = next[i]!.parentElement
      if (branch instanceof HTMLDetailsElement) branch.open = item.parentElement.open
    }
  })
  return next[focused]
}

/** Retire the server snapshot once the corresponding live surface has settled. */
export function retireExamplePreview(element: HTMLElement, signal: AbortSignal) {
  const preview = element.parentElement?.querySelector(":scope > [data-docs-example-prerender]")
  if (!preview) return
  const live =
    "[data-docs-example-ready], [data-docs-mounted] [data-docs-component-root]:not(:empty), [data-docs-example-settled]"
  const observer = new MutationObserver(() => {
    if (!element.matches(live) && !element.querySelector(live)) return
    observer.disconnect()
    const focus = preview.hasAttribute("inert") ? undefined : transferDetails(preview, element)
    preview.remove()
    // Settle the live canvas before WebKit delivers a toolbar-only article size
    // and then the full height in the same ResizeObserver cycle.
    const canvas = element.querySelector<HTMLElement>("[data-docs-example-ready]")
    if (canvas) void canvas.offsetHeight
    focus?.focus({ preventScroll: true })
    signal.removeEventListener("abort", stop)
  })
  const stop = () => observer.disconnect()
  observer.observe(element, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-docs-example-ready", "data-docs-mounted", "data-docs-example-settled"],
  })
  signal.addEventListener("abort", stop, { once: true })
}
export function exampleChoices(
  variants: readonly WebVariant[],
  dimension: string,
  context: Record<string, string>,
) {
  const choices = scoped?.choices(dimension) ?? []
  const candidates = [...new Set(variants.flatMap((item) => item.context[dimension] ?? []))]
  const available = candidates.filter(
    (value) =>
      supportedChoice(dimension, value) &&
      resolveContext(variants, { ...context, [dimension]: value }).status === "exact",
  )
  return {
    label:
      scoped?.current()?.state.definitions.find((item) => item.name === dimension)?.label ??
      dimension,
    items: available.map((value) => ({
      value,
      label: choices.find((item) => item.value === value)?.label ?? value,
    })),
  }
}

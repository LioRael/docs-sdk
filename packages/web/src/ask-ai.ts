interface Answer {
  answer: string
  sources: { title: string; heading?: string; route: string }[]
}

const isAnswer = (value: unknown): value is Answer =>
  !!value &&
  typeof (value as Answer).answer === "string" &&
  Array.isArray((value as Answer).sources) &&
  (value as Answer).sources.every(
    (source) => typeof source?.title === "string" && typeof source.route === "string",
  )

export interface AskAiClientOptions {
  /** The page's reading context sent with each question, such as its language and chosen package manager. */
  context?: () => Record<string, string>
  /** The site's base path, prefixed to source links. Defaults to none. */
  base?: string
}

/**
 * Wire the Ask AI dialog that an Ask AI theme plugin renders: show its button, send each question with the page's
 * reading context to the theme's endpoint, and show the plain-text answer with links to its sources. A new question,
 * closing the dialog or leaving the page cancels the pending request.
 */
export function mountAskAi(signal: AbortSignal, options: AskAiClientOptions = {}) {
  const host = document.querySelector<HTMLElement>("[data-docs-ask-ai]")
  const endpoint = host?.dataset.docsAskAi
  const open = host?.querySelector<HTMLButtonElement>("[data-docs-ask-ai-open]")
  const dialog = host?.querySelector("dialog")
  const form = host?.querySelector<HTMLFormElement>("[data-docs-ask-ai-form]")
  const result = host?.querySelector<HTMLElement>("[data-docs-ask-ai-result]")
  if (!endpoint || !open || !dialog || !form || !result) return
  const field = form.querySelector("textarea")!
  const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!
  let pending: AbortController | undefined
  const cancel = () => {
    pending?.abort()
    pending = undefined
    submit.disabled = false
    result.removeAttribute("aria-busy")
  }

  open.hidden = false
  open.addEventListener(
    "click",
    () => {
      dialog.showModal()
      field.focus()
    },
    { signal },
  )
  host!
    .querySelector("[data-docs-ask-ai-close]")
    ?.addEventListener("click", () => dialog.close(), { signal })
  dialog.addEventListener(
    "close",
    () => {
      cancel()
      open.focus()
    },
    { signal },
  )
  // Enter sends the question; Shift+Enter starts a new line.
  field.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return
      event.preventDefault()
      form.requestSubmit()
    },
    { signal },
  )
  form.addEventListener(
    "submit",
    (event) => {
      event.preventDefault()
      const question = field.value.trim()
      if (!question) return
      cancel()
      const request = (pending = new AbortController())
      submit.disabled = true
      result.setAttribute("aria-busy", "true")
      result.replaceChildren(paragraph(result.dataset.loading ?? "", "docs-ask-ai-status"))
      void ask(endpoint, question, options.context?.() ?? {}, request.signal)
        .then((answer) => {
          if (request.signal.aborted) return
          show(result, answer, options.base ?? "")
        })
        .catch(() => {
          if (request.signal.aborted) return
          result.replaceChildren(paragraph(result.dataset.failed ?? "", "docs-ask-ai-status"))
          result.lastElementChild?.setAttribute("role", "alert")
        })
        .finally(() => {
          if (pending !== request) return
          pending = undefined
          submit.disabled = false
          result.removeAttribute("aria-busy")
        })
    },
    { signal },
  )
  signal.addEventListener(
    "abort",
    () => {
      cancel()
      if (dialog.open) dialog.close()
    },
    { once: true },
  )
}

async function ask(
  endpoint: string,
  question: string,
  context: Record<string, string>,
  signal: AbortSignal,
) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ question, context }),
    signal,
  })
  if (!response.ok) throw new Error("Ask AI returned " + response.status)
  const body: unknown = await response.json()
  if (!isAnswer(body)) throw new Error("Ask AI returned an unexpected body.")
  return body
}

function paragraph(text: string, className?: string) {
  const element = document.createElement("p")
  element.textContent = text
  if (className) element.className = className
  return element
}

// The answer is shown as text, never as HTML, so a model's output cannot inject markup into the page.
function show(container: HTMLElement, { answer, sources }: Answer, base: string) {
  const nodes: Node[] = answer
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => paragraph(block))
  const links = sources.filter((source) => source.route.startsWith("/"))
  if (links.length) {
    const heading = document.createElement("h3")
    heading.textContent = container.dataset.sources ?? ""
    const list = document.createElement("ul")
    const root = base.replace(/\/$/, "")
    for (const source of links) {
      const anchor = document.createElement("a")
      anchor.href = root + source.route
      anchor.textContent =
        source.heading && source.heading !== source.title
          ? `${source.title} › ${source.heading}`
          : source.title
      anchor.addEventListener("click", () => anchor.closest("dialog")?.close())
      const item = document.createElement("li")
      item.append(anchor)
      list.append(item)
    }
    nodes.push(heading, list)
  }
  container.replaceChildren(...nodes)
}

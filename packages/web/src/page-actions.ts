/**
 * Page actions: copy the page's published Markdown, or open it in an AI assistant. Framework-free, so the Site and
 * every native host offer the same actions with their own markup.
 */
export type PageActionTarget = "copy" | "chatgpt" | "claude"
export const pageActionTargets: readonly PageActionTarget[] = ["copy", "chatgpt", "claude"]

export type PageAction =
  | { id: "copy"; kind: "copy"; markdown: string }
  | { id: "chatgpt" | "claude"; kind: "link"; href: string }

const assistants = {
  chatgpt: (prompt: string) => `https://chatgpt.com/?hints=search&q=${encodeURIComponent(prompt)}`,
  claude: (prompt: string) => `https://claude.ai/new?q=${encodeURIComponent(prompt)}`,
}

/**
 * The actions a page offers. A page without public Markdown (such as one behind access control) offers none, and an
 * assistant link needs the Markdown's absolute URL, which only a site with `site.url` has: the assistant fetches it.
 */
export function pageActions(input: {
  /** The page's published Markdown, as a site path. */
  markdown?: string
  /** The same Markdown as an absolute URL. */
  absoluteMarkdown?: string
  targets?: readonly PageActionTarget[]
  /** The question the assistant starts with, given the Markdown URL. */
  prompt?: (url: string) => string
}): PageAction[] {
  if (!input.markdown) return []
  const prompt = input.prompt ?? ((url) => `Read ${url} so I can ask questions about it.`)
  return (input.targets ?? pageActionTargets).flatMap((target): PageAction[] => {
    if (target === "copy") return [{ id: "copy", kind: "copy", markdown: input.markdown! }]
    return input.absoluteMarkdown
      ? [{ id: target, kind: "link", href: assistants[target](prompt(input.absoluteMarkdown)) }]
      : []
  })
}

/**
 * Write a page's Markdown to the clipboard while the click's user activation lasts. Browsers that accept a pending
 * ClipboardItem (Safari requires it) receive the fetch as a promise; others fetch first, then write the text.
 */
export async function copyPageMarkdown(
  url: string,
  fetchText: (url: string) => Promise<string> = async (url) => {
    const response = await fetch(url, { credentials: "same-origin" })
    if (!response.ok)
      throw new Error(`The page's Markdown could not be loaded (${response.status}).`)
    return response.text()
  },
) {
  const ClipboardItemType = (globalThis as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem
  if (ClipboardItemType && navigator.clipboard?.write) {
    const blob = fetchText(url).then((text) => new Blob([text], { type: "text/plain" }))
    await navigator.clipboard.write([new ClipboardItemType({ "text/plain": blob })])
    return
  }
  await navigator.clipboard.writeText(await fetchText(url))
}

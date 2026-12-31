/**
 * Page actions: copy the page's published Markdown, or open it in an AI assistant. Framework-free, so the Site and
 * every native host offer the same actions with their own markup.
 */
export type PageActionTarget =
  "share" | "copy" | "chatgpt" | "claude" | "markdown" | "edit" | "back-to-top"
export const pageActionTargets: readonly PageActionTarget[] = ["copy", "chatgpt", "claude"]

export type PageAction =
  | { id: "share"; kind: "share"; url: string }
  | { id: "copy"; kind: "copy"; markdown: string }
  | { id: Exclude<PageActionTarget, "copy" | "share">; kind: "link"; href: string }

export const pageActionLabels = {
  chatgpt: "openInChatGpt",
  claude: "openInClaude",
  markdown: "openAsMarkdown",
  edit: "editPage",
  "back-to-top": "backToTop",
} as const satisfies Readonly<Record<Extract<PageAction, { kind: "link" }>["id"], string>>

export interface PageActionsOptions {
  /** Public Site URL, including any base path, for sharing and assistant links. */
  url?: string
  /** Where the host serves Markdown for the supplied route. */
  markdown?: (route: string) => string | undefined
  /** Where this document can be edited. */
  edit?: (route: string) => string | undefined
  /** The actions to offer, in order. Defaults to copy, chatgpt and claude. */
  targets?: readonly PageActionTarget[]
  /** Use the article header or the outline style for the actions. */
  placement?: "article-header" | "outline"
  /** The text an assistant link starts the conversation with, given the Markdown URL. */
  prompt?: (url: string) => string
  /** Replacements for the action names, by locale or language, such as `{ fr: { copyPage: "Copier" } }`. */
  labels?: Record<
    string,
    Partial<
      Record<
        | "sharePage"
        | "copyLink"
        | "copyPage"
        | (typeof pageActionLabels)[keyof typeof pageActionLabels],
        string
      >
    >
  >
}

export interface SharePageProps {
  url: string
  className: string
  label: string
  copyLink: string
  close: string
  copied: string
  failed: string
}

// Never derive a share link from a preview origin or a reader's current search parameters.
function publicPageUrl(value: string | undefined) {
  if (!value || !URL.canParse(value)) return
  const url = new URL(value)
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return
  url.search = ""
  url.hash = ""
  return url.href
}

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
  /** Absolute public page address, distinct from the Markdown endpoint. */
  pageUrl?: string
  targets?: readonly PageActionTarget[]
  edit?: string
  /** The question the assistant starts with, given the Markdown URL. */
  prompt?: (url: string) => string
}): PageAction[] {
  const prompt = input.prompt ?? ((url) => `Read ${url} so I can ask questions about it.`)
  return (input.targets ?? pageActionTargets).flatMap((target): PageAction[] => {
    if (target === "share") {
      const url = publicPageUrl(input.pageUrl)
      return input.markdown && url ? [{ id: target, kind: "share", url }] : []
    }
    if (target === "copy")
      return input.markdown ? [{ id: target, kind: "copy", markdown: input.markdown }] : []
    if (target === "back-to-top") return [{ id: target, kind: "link", href: "#" }]
    if (target === "markdown")
      return input.markdown ? [{ id: target, kind: "link", href: input.markdown }] : []
    if (target === "edit") return input.edit ? [{ id: target, kind: "link", href: input.edit }] : []
    return input.markdown && input.absoluteMarkdown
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

import { mountAskAi } from "@docs-sdk-dev/web/ask-ai"
import { pageContext } from "./package-manager.ts"

/** Wire the Ask AI dialog askAiTheme renders, sending the reading context of the page the reader is on. */
export function mount(signal: AbortSignal) {
  mountAskAi(signal, {
    context: () => pageContext(),
    base: document.documentElement.dataset.docsRoot ?? "/",
  })
}

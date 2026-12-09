import { highlightExampleSource } from "./highlight.ts"

type Request = Parameters<typeof highlightExampleSource>

self.addEventListener("message", (event: MessageEvent<Request>) => {
  self.postMessage(highlightExampleSource(...event.data))
})

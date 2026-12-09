import type { highlightExampleSource } from "./highlight.ts"

type Request = Parameters<typeof highlightExampleSource>
type Result = ReturnType<typeof highlightExampleSource>

function highlightInWorker(request: Request, signal: AbortSignal) {
  return new Promise<Result>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }
    const worker = new Worker(new URL("./example-source-worker.ts", import.meta.url), {
      type: "module",
    })
    function finish() {
      signal.removeEventListener("abort", abort)
      worker.terminate()
    }
    function abort() {
      finish()
      reject(signal.reason)
    }
    signal.addEventListener("abort", abort, { once: true })
    worker.addEventListener(
      "message",
      (event: MessageEvent<Result>) => {
        finish()
        resolve(event.data)
      },
      { once: true },
    )
    worker.addEventListener(
      "error",
      (event) => {
        finish()
        reject(event.error ?? new Error(event.message))
      },
      { once: true },
    )
    worker.postMessage(request)
  })
}

export async function prepareSourceHighlight(
  code: Request[0],
  file: Request[1],
  palette: Request[2],
  signal: AbortSignal,
) {
  try {
    return await highlightInWorker([code, file, palette], signal)
  } catch {
    if (signal.aborted) return
    const highlighter = await import("./highlight.ts").catch(() => undefined)
    if (!signal.aborted) return highlighter?.highlightExampleSource(code, file, palette)
  }
}

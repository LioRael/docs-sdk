import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import { mountCodeCopy } from "./code-copy.ts"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { render } from "@solidjs/web"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"

export function mount(signal: AbortSignal, source?: HTMLElement, onCopied?: () => void) {
  const labels = readClientLabels()
  mountCodeCopy(signal, source, (host, code, icon, feedbackMs) =>
    render(
      () =>
        icon ? (
          <CopyCodeIcon
            text={code}
            label={labels.copyCode}
            copied={labels.copied}
            failed={labels.copyFailed}
            feedbackMs={feedbackMs}
            onCopied={onCopied}
          />
        ) : (
          <CopyButton
            class="copy-button"
            text={code}
            onCopied={onCopied}
            copied={labels.copied}
            failed={labels.copyFailed}
            feedbackMs={feedbackMs}
            render={(props, state) => (
              <button
                {...props}
                aria-label={labels.copyCode}
                data-copy-idle={state.status === "idle" ? "" : undefined}
              >
                {copyFeedback(state.status, labels.copyCode, labels.copied, labels.copyFailed)}
              </button>
            )}
          />
        ),
      host,
    ),
  )
}

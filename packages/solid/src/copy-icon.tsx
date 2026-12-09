import { createUniqueId } from "solid-js"
import { copyFeedback, copyIcon, playCopyIconHover } from "@docs-sdk-dev/web/copy"
import { CopyButton } from "./copy.js"

export function CopyCodeIcon(props: {
  text: string
  label: string
  copied?: string
  failed?: string
  feedbackMs?: number
  class?: string
  disabled?: boolean
  onCopied?(): void
  write?(text: string): Promise<void>
}) {
  const maskId = `copy-front-${createUniqueId()}`
  const glyph = copyIcon.motion
  const copied = () => props.copied ?? "Copied"
  const failed = () => props.failed ?? "Copy failed"
  return (
    <CopyButton
      class={props.class ? `copy copy-icon ${props.class}` : "copy copy-icon"}
      text={props.text}
      disabled={props.disabled}
      copied={copied()}
      failed={failed()}
      feedbackMs={props.feedbackMs}
      onCopied={props.onCopied}
      write={props.write}
      render={(attributes, state) => (
        <button
          {...attributes}
          aria-label={copyFeedback(state.status, props.label, copied(), failed())}
          onPointerEnter={playCopyIconHover}
        >
          <svg
            aria-hidden="true"
            class="copy-glyph"
            width="14"
            height="14"
            viewBox={copyIcon.viewBox}
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                <rect width="24" height="24" fill="white" stroke="none" />
                <path class="copy-glyph-front" d={glyph.front} fill="black" stroke="black" />
              </mask>
            </defs>
            <g class="copy-glyph-idle">
              <g mask={`url(#${maskId})`}>
                <path class="copy-glyph-back" d={glyph.back} />
              </g>
              <path class="copy-glyph-front" d={glyph.front} />
            </g>
            <path class="copy-glyph-confirm" d={glyph.confirm} />
          </svg>
        </button>
      )}
    />
  )
}

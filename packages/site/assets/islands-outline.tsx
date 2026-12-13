import type { JSX } from "@solidjs/web"

export function ContentsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 4h12M2 8h8M2 12h4" stroke="currentColor" stroke-linecap="round" />
    </svg>
  )
}

export function IslandsOutline(props: {
  label: string
  children?: JSX.Element
  supplement?: JSX.Element
  actions?: JSX.Element
  viewportRange?: boolean
}) {
  return (
    <details class="islands-compact-outline" data-docs-compact-outline="">
      <summary data-docs-outline-label={props.label}>
        <ContentsIcon />
        <span class="islands-outline-title">
          <span data-docs-compact-outline-label="">{props.label}</span>
        </span>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-linecap="round" />
        </svg>
      </summary>
      <nav id="docs-compact-outline-panel" aria-label={props.label}>
        {props.children && (
          <div data-docs-toc="" data-docs-outline-range={props.viewportRange ? "" : undefined}>
            {props.children}
          </div>
        )}
        {props.supplement}
        {props.actions}
      </nav>
    </details>
  )
}

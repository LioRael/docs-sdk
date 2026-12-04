import type { JSX } from "@solidjs/web"

export function SearchIcon(props: { class: string }) {
  return (
    <svg
      class={props.class}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  )
}

export function SearchTriggerContent(props: {
  search: string
  searchDocs: string
  preset?: string
  children?: JSX.Element
}) {
  const fumadocs = () => props.preset === "fumadocs"
  const uiSdk = () => props.preset === "default"
  return (
    <>
      {(fumadocs() || uiSdk()) && (
        <SearchIcon class={fumadocs() ? "fumadocs-search-icon" : "search-icon"} />
      )}
      <span class={fumadocs() ? "search-trigger-label" : "search-label"}>{props.search}</span>
      {uiSdk() && <span class="search-label-wide">{props.searchDocs}</span>}
      {props.children}
    </>
  )
}

// Menus are mounted again after navigation, including a change of edition.
export function text(english: string, chinese: string, language = document.documentElement.lang) {
  return /^zh(?:$|-(?:CN|Hans|SG)\b)/i.test(language) ? chinese : english
}

const icons = {
  search: "M16 16l5 5M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0Z",
  close: "m6 6 12 12M18 6 6 18",
  folder: "M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  page: "M6 3h8l5 5v13H5V3zM14 3v6h5M9 13h6M9 17h4",
  source: "m7 6-5 6 5 6m10-12 5 6-5 6M14 4l-4 16",
  preview: "M12 17H3V4h17v4M8 17v3m-3 0h7m3-9h6v10h-6z",
  split: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM13 4v16",
  expand: "M4 10V4h6M14 4h6v6M4 14v6h6M14 20h6v-6",
  back: "M20 12H4m6 6-6-6 6-6",
  checks: "M3 6l1.6 1.6L8 4M11 6h10M3 13l1.6 1.6L8 11M11 13h10M11 20h10M4 20h1",
  check: "m4 12 5 5L20 6",
  refresh: "M4 11a8 8 0 1 1 1 6m-1-6V5m0 6h6",
  error: "M21 12A9 9 0 1 1 3 12a9 9 0 0 1 18 0ZM9 9l6 6M15 9l-6 6",
  warning: "M12 3 2 20h20L12 3Zm0 6v4m0 3v.25",
  info: "M21 12A9 9 0 1 1 3 12a9 9 0 0 1 18 0ZM12 11v5m0-9v.4",
  history: "M3.5 11A8.5 8.5 0 1 1 5 17M3 6v5h5M12 7v5l3.5 2",
  launch: "M14 4h6v6M20 4 9 15M10 5H4v15h15v-6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  up: "M12 20V4m-6 6 6-6 6 6",
  down: "M12 4v16m-6-6 6 6 6-6",
  play: "M6 4v16l13-8z",
  add: "M5 12h14M12 5v14",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  settings:
    "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  undo: "M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2",
  redo: "m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v2",
  eye: "M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
}

export function Icon(props: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={props.name === "more" ? 3.5 : 1.65}
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={icons[props.name]} />
    </svg>
  )
}

export function ActionLabel(props: { full: string; short: string }) {
  return (
    <>
      <span class="docs-studio-label">{props.full}</span>
      <span aria-hidden="true" class="docs-studio-short">
        {props.short}
      </span>
    </>
  )
}

export function FilePath(props: { value: string }) {
  return (
    <span class="docs-studio-source-file" title={props.value}>
      <bdi dir="ltr">{props.value}</bdi>
    </span>
  )
}

const paths = {
  viewport: "M6 2h12v20H6z M10 19h4",
  appearance: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18v18",
  fullscreen: "M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5",
  props: "M4 7h16M4 17h16M8 4v6m8 4v6",
  trace: "M3 12h4l3-6 4 12 3-6h4",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6",
} as const

export function ExampleToolIcon(props: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={paths[props.name]} />
    </svg>
  )
}

export function ExampleResetIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M3 4v4h4m-4 0a5 5 0 1 1 1.5 3.6" />
    </svg>
  )
}

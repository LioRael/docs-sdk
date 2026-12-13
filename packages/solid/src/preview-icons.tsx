import { previewIconPaths as paths } from "@docs-sdk-dev/web/internal/preview"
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

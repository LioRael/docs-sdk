import { dimensionIconPaths } from "@docs-sdk-dev/web/dimension"

export function DimensionLabel(props: { label: string; locale?: boolean; integration?: boolean }) {
  return (
    <span class="islands-dimension-label" aria-hidden="true">
      <DimensionIcon locale={props.locale} integration={props.integration} />
      {props.label}
    </span>
  )
}

export function DimensionIcon(props: { locale?: boolean; integration?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        d={
          props.locale
            ? dimensionIconPaths.locale
            : props.integration
              ? dimensionIconPaths.integration
              : dimensionIconPaths.preference
        }
      />
    </svg>
  )
}

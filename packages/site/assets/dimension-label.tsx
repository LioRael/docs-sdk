export function DimensionLabel(props: { label: string; locale?: boolean }) {
  return (
    <span class="islands-dimension-label" aria-hidden="true">
      <DimensionIcon locale={props.locale} />
      {props.label}
    </span>
  )
}

export function DimensionIcon(props: { locale?: boolean }) {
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
            ? "m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1m6 19 5-11 5 11m-8-4h6"
            : "M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5"
        }
      />
    </svg>
  )
}

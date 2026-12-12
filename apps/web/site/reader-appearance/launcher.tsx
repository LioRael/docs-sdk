import { settingsIconPath } from "./preferences.js"

// The native trigger reserves its final width while the optional panel loads.
export function ReaderSettingsLauncher(props: { locale: string; hidden?: boolean }) {
  return (
    <div data-official-reader-settings hidden={props.hidden} inert>
      <button
        type="button"
        class="reader-settings-trigger"
        data-slot="popover-trigger"
        aria-haspopup="dialog"
        aria-expanded="false"
      >
        <svg
          viewBox="0 0 20 20"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d={settingsIconPath} />
        </svg>
        <span data-docs-appearance-label>
          {props.locale.startsWith("zh") ? "外观" : "Appearance"}
        </span>
      </button>
    </div>
  )
}

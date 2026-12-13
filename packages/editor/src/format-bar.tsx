import { Tooltip, TooltipContent, TooltipTrigger, TooltipShortcut } from "@ui-sdk/solid/tooltip"
import { Toolbar, ToolbarButton } from "@ui-sdk/solid/toolbar"
import type { FormatAction, FormatState } from "./document-surface.ts"

const formats = {
  bold: { label: "Bold", key: "B", path: "M5 3h5a4 4 0 1 1 0 8H5m5 0h1a4.5 4.5 0 1 1 0 9H5V3" },
  italic: { label: "Italic", key: "I", path: "M10 4h9M5 20h9M14.5 4l-5 16" },
  strikeThrough: {
    label: "Strike through",
    path: "M18 6.3C17 4.8 15.1 4 12.2 4 8.7 4 6.6 5.6 6.6 7.8c0 1 .5 1.9 1.5 2.5M3 12h18m-7 1.5c2.8.9 3.7 1.8 3.7 3.2 0 2.2-2.4 3.5-5.7 3.5-3 0-5.3-1-6.4-2.7",
  },
} as const

export function FormatBar(props: {
  floating?: boolean
  state: FormatState
  busy: boolean
  toggle(kind: FormatAction): void
}) {
  const actions: FormatAction[] = props.floating
    ? ["bold", "italic", "strikeThrough"]
    : ["bold", "italic"]
  return (
    <Toolbar
      aria-label={props.floating ? "Selected text styles" : "Text formatting"}
      class="docs-dev-editor-format"
      data-docs-editor-format=""
    >
      {actions.map((kind) => {
        const icon = formats[kind]
        const key = "key" in icon ? icon.key : undefined
        return (
          <Tooltip type="description" closeDelay={120} shortcut={key && "mod+" + key.toLowerCase()}>
            <ToolbarButton
              render={(trigger) => <TooltipTrigger {...trigger} />}
              aria-label={icon.label + (props.floating ? " selection" : "")}
              aria-keyshortcuts={key && "Meta+" + key + " Control+" + key}
              aria-pressed={
                props.state[kind] === "mixed" ? "mixed" : props.state[kind] ? "true" : "false"
              }
              disabled={props.busy || props.state[kind] === undefined}
              onPointerDown={(event) => {
                if (event.button === 0) event.preventDefault()
              }}
              onClick={() => props.toggle(kind)}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="17"
                height="17"
                stroke="currentColor"
                fill="none"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width={kind === "bold" ? "3" : "2.15"}
              >
                <path d={icon.path} transform={kind === "bold" ? "translate(1 0.5)" : undefined} />
              </svg>
            </ToolbarButton>
            <TooltipContent sideOffset={8}>
              {icon.label}
              {key && (
                <>
                  {" "}
                  <TooltipShortcut />
                </>
              )}
            </TooltipContent>
          </Tooltip>
        )
      })}
    </Toolbar>
  )
}

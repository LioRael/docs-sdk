import { For, Show } from "solid-js"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/solid/alert-dialog"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import { Select } from "./control-select.ts"
import { PreviewDiff } from "./preview-diff.tsx"
import { request } from "./workbench-editor.tsx"

export type Settings = {
  project: string
  mode: "sdk" | "markdown"
  configured: boolean
  include: string[]
  ignore: string[]
  repositories: string[]
  provider?: string
  checks: number
  permissions: { agent: boolean; checks: boolean }
  basePath: string
  buildRevision: string
  editor: boolean
}

export function call<T>(action: string, params: unknown = {}, signal?: AbortSignal) {
  return request<T>("studio", { action, params }, signal)
}

export const titles = {
  inbox: "Findings",
  changes: "Changes",
  coverage: "Coverage",
  examples: "Examples",
  translations: "Translations",
  insights: "Insights",
}
export type View = keyof typeof titles

const icons = {
  launch: "M14 4h6v6M20 4 9 15M10 5H4v15h15v-6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  play: "M6 4v16l13-8z",
  add: "M5 12h14M12 5v14",
  more: "M5 12h.01M12 12h.01M19 12h.01",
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

export function Choice(props: {
  label: string
  value: string
  items: { value: string; label: string }[]
  change(value: string): void
  hiddenLabel?: boolean
}) {
  return (
    <Select
      label={props.label}
      showLabel={!props.hiddenLabel}
      items={props.items}
      value={props.value}
      popup={{ class: "docs-dev-select docs-control-menu", sideOffset: 4 }}
      onValueChange={(value) => {
        if (value !== null) props.change(value)
      }}
    />
  )
}

export function TextField(props: {
  label: string
  value: string
  change(value: string): void
  placeholder?: string
}) {
  return (
    <Field>
      <FieldLabel>{props.label}</FieldLabel>
      <Input
        value={props.value}
        onValueChange={props.change}
        placeholder={props.placeholder}
        spellcheck={false}
      />
    </Field>
  )
}

export function Check(props: { label: string; checked: boolean; change(value: boolean): void }) {
  return (
    <label class="docs-studio-check">
      <Checkbox checked={props.checked} onCheckedChange={(value) => props.change(value === true)}>
        <CheckboxIndicator>✓</CheckboxIndicator>
      </Checkbox>
      {props.label}
    </label>
  )
}

export function Confirm(props: {
  title: string
  description: string
  trigger: string
  confirm: string
  busy: boolean
  action(): void
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger disabled={props.busy} data-variant="solid">
        {props.trigger}
      </AlertDialogTrigger>
      <AlertDialogBackdrop class="docs-studio-backdrop" />
      <AlertDialogContent class="docs-studio docs-studio-confirm">
        <AlertDialogTitle>{props.title}</AlertDialogTitle>
        <AlertDialogDescription>{props.description}</AlertDialogDescription>
        <div class="docs-studio-actions">
          <AlertDialogClose>Cancel</AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            data-agent-confirm={props.description}
            data-variant="solid"
            disabled={props.busy}
            onClick={props.action}
          >
            {props.confirm}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function download(name: string, value: string) {
  const link = document.createElement("a")
  const url = URL.createObjectURL(new Blob([value], { type: "text/plain;charset=utf-8" }))
  link.href = url
  link.download = name.split("/").at(-1) || "document.md"
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function FileDiff(props: {
  file: string
  before: string | null
  after: string | null
  reasons?: string[]
}) {
  return (
    <section class="docs-studio-file-diff">
      <div class="docs-studio-row">
        <h3>{props.file}</h3>
        <Show when={props.after !== null}>
          <Button onClick={() => download(props.file, props.after!)}>
            Download {props.file.split("/").at(-1)}
          </Button>
        </Show>
      </div>
      <For each={props.reasons}>{(reason) => <p>{reason}</p>}</For>
      <PreviewDiff before={props.before} after={props.after} />
    </section>
  )
}

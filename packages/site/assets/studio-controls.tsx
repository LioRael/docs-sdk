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
import {
  Select,
  SelectContent,
  SelectLabel,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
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
  overview: "Overview",
  pages: "Pages",
  preview: "Design",
  inbox: "Inbox",
  changes: "Changes",
  runs: "Runs",
  coverage: "Coverage",
  examples: "Examples",
  translations: "Translations",
  insights: "Insights",
  knowledge: "Knowledge",
  settings: "Settings",
}
export type View = keyof typeof titles

const icons = {
  overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  pages: "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4",
  preview: "M3 4h18v14H3zM3 9h18M9 9v9M9 21h6",
  inbox: "m3 12 3-8h12l3 8v8H3zM3 12h5l2 3h4l2-3h5",
  changes:
    "M6 8v8M18 16V8M6 12h6a6 6 0 0 0 6-6M9 5a3 3 0 1 0-6 0 3 3 0 1 0 6 0M9 19a3 3 0 1 0-6 0 3 3 0 1 0 6 0M21 5a3 3 0 1 0-6 0 3 3 0 1 0 6 0M21 19a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
  runs: "M4 5v5h5M4 10a8.5 8.5 0 1 1 1 7M12 7v5l3 2",
  coverage: "M10 3a9 9 0 1 0 11 11H10zM14 3v7h7a9 9 0 0 0-7-7",
  examples: "m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16",
  translations: "M2 6h12M8 3v3m4 0c-1 5-4 9-10 12m3-9c2 4 4 6 7 7m0 5 5-12 5 12m-8-4h6",
  insights: "M4 20V9m8 11V4m8 16v-7",
  knowledge: "M12 6c-3-2-6-2-10-2v14c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v14",
  settings:
    "M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  launch: "M14 4h6v6M20 4 9 15M10 5H4v15h15v-6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  play: "M6 4v16l13-8z",
  add: "M5 12h14M12 5v14",
  check: "m4 12 5 5L20 6",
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
      stroke-width="1.65"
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
      items={props.items}
      value={props.value}
      onValueChange={(value) => {
        if (value !== null) props.change(value)
      }}
    >
      <SelectLabel class={props.hiddenLabel ? "visually-hidden" : undefined}>
        {props.label}
      </SelectLabel>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectList />
      </SelectContent>
    </Select>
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
    <label class="check">
      <Checkbox checked={props.checked} onCheckedChange={(value) => props.change(value === true)}>
        <CheckboxIndicator />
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
      <AlertDialogBackdrop />
      <AlertDialogContent class="confirm">
        <AlertDialogTitle>{props.title}</AlertDialogTitle>
        <AlertDialogDescription>{props.description}</AlertDialogDescription>
        <div class="actions">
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
    <section class="file-diff">
      <div class="row">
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

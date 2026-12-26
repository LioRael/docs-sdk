import { request } from "./workbench-request.ts"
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
import { Input, InputGroup, InputClear } from "@ui-sdk/solid/input"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/solid/progress"
import { text, Icon } from "./studio-elements.tsx"
import { Select } from "./control-select.ts"
import { PreviewDiff } from "./preview-diff.tsx"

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
  inbox: () => text("Findings", "审阅结果"),
  changes: () => text("Changes", "文件变更"),
  coverage: () => text("Coverage", "覆盖情况"),
  examples: () => text("Examples", "示例"),
  translations: () => text("Translations", "翻译"),
  insights: () => text("Insights", "读者反馈"),
}
export type View = keyof typeof titles

export function Pending(props: { label: string }) {
  return (
    <Progress value={null} class="docs-studio-pending">
      <ProgressLabel>{props.label}</ProgressLabel>
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </Progress>
  )
}

export function Search(props: {
  label: string
  placeholder: string
  value: string
  change(value: string): void
  input?(field: HTMLInputElement): void
  pick?(event: KeyboardEvent): void
}) {
  return (
    <InputGroup class="docs-studio-search">
      <Icon name="search" />
      <Input
        ref={(node) => props.input?.(node)}
        type="search"
        aria-label={props.label}
        value={props.value}
        autocomplete="off"
        spellcheck={false}
        placeholder={props.placeholder}
        onValueChange={props.change}
        onKeyDown={(event) => {
          if (event.isComposing) return
          if (event.key === "Escape" && props.value) {
            event.preventDefault()
            event.stopPropagation()
            props.change("")
          } else props.pick?.(event)
        }}
      />
      <InputClear aria-label={text("Clear search", "清空搜索")}>
        <Icon name="close" />
      </InputClear>
    </InputGroup>
  )
}

export function Choice(props: {
  label: string
  value: string
  items: { value: string; label: string }[]
  change(value: string): void
  hiddenLabel?: boolean
  disabled?: boolean
}) {
  return (
    <Select
      label={props.label}
      showLabel={!props.hiddenLabel}
      disabled={props.disabled}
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
  trigger?: string
  open?: boolean
  onOpenChange?(open: boolean): void
  confirm: string
  busy: boolean
  action(): void
  keepDraft?(): void
  destructive?: boolean
}) {
  return (
    <AlertDialog open={props.open} onOpenChange={props.onOpenChange}>
      <Show when={props.trigger}>
        <AlertDialogTrigger
          disabled={props.busy}
          data-variant={props.destructive ? "danger" : "solid"}
        >
          {props.trigger}
        </AlertDialogTrigger>
      </Show>
      <AlertDialogBackdrop class="docs-studio-backdrop" />
      <AlertDialogContent class="docs-studio docs-studio-confirm">
        <AlertDialogTitle>{props.title}</AlertDialogTitle>
        <AlertDialogDescription>{props.description}</AlertDialogDescription>
        <div class="docs-studio-actions" data-draft-actions={props.keepDraft ? "" : undefined}>
          <AlertDialogClose>
            {props.keepDraft ? text("Keep editing", "继续编辑") : text("Cancel", "取消")}
          </AlertDialogClose>
          <Show when={props.keepDraft}>
            <AlertDialogClose disabled={props.busy} onClick={() => props.keepDraft?.()}>
              {text("Keep draft", "保留草稿")}
            </AlertDialogClose>
          </Show>
          <AlertDialogClose
            value="confirm"
            data-agent-confirm={props.description}
            data-variant={props.destructive ? "danger" : "solid"}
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
            {text("Download", "下载")} {props.file.split("/").at(-1)}
          </Button>
        </Show>
      </div>
      <For each={props.reasons}>{(reason) => <p>{reason}</p>}</For>
      <PreviewDiff before={props.before} after={props.after} />
    </section>
  )
}

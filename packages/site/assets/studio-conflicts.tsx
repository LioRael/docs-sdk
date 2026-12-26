import { createSignal, createMemo, createUniqueId, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/solid/radio"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@ui-sdk/solid/scroll-area"
import { Textarea } from "@ui-sdk/solid/textarea"
import { ActionLabel, Icon, text } from "./studio-elements.tsx"
import { type mergeSource, type Resolution } from "./studio-merge.ts"
import { conflictWords } from "./source-diff.ts"
import type { MergeProgress } from "./studio-backups.ts"

function Passage(props: {
  id?: string
  lines: string[]
  original?: boolean
  words?: { value: string; changed: boolean }[]
}) {
  return (
    <code id={props.id} dir="auto">
      <Show
        when={props.lines.length}
        fallback={
          <em>{props.original ? text("No text", "原文为空") : text("Deleted", "已删除")}</em>
        }
      >
        <Show when={props.lines.join("\n").trim()} fallback={<em>{text("Blank line", "空行")}</em>}>
          {props.words?.map((part) => (part.changed ? <mark>{part.value}</mark> : part.value)) ??
            props.lines.join("\n")}
        </Show>
      </Show>
    </code>
  )
}

export function Conflicts(props: {
  file: string
  merge: ReturnType<typeof mergeSource>
  progress?: MergeProgress
  revision: string
  remember(progress: MergeProgress): void
  crlf: boolean
  busy: boolean
  cancel(): void
  accept(merged: string): void
}) {
  const merge = untrack(() => props.merge)
  const total = merge.conflicts.length
  const resume = untrack(() => {
    const progress = props.progress
    if (
      progress?.revision === props.revision &&
      progress.index < total &&
      progress.choices.length === total
    )
      return progress
  })
  const [index, setIndex] = createSignal(resume?.index ?? 0)
  const [choices, setChoices] = createSignal<(Resolution | undefined)[]>(
    Array.from({ length: total }, (_, i) => resume?.choices[i] ?? undefined),
  )
  const [original, setOriginal] = createSignal(false)
  const edits = new Map<number, string[]>()
  const item = () => merge.conflicts[index()]!
  const id = createUniqueId()
  const words = createMemo(() => conflictWords(item().mine, item().disk))
  let list!: HTMLElement
  const choice = createMemo(() => choices()[index()])
  const mode = () => {
    const current = choice()
    return typeof current === "object" ? "manual" : (current ?? null)
  }
  const remaining = createMemo(() => total - choices().filter(Boolean).length)
  const manual = () => {
    const picked = choice()
    return typeof picked === "object" ? picked.lines : undefined
  }
  let title!: HTMLElement
  let frame: number
  function focus() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      list.scrollTop = 0
      title.focus({ preventScroll: true })
      title.scrollIntoView({ block: "nearest" })
      if (manual()) list.querySelector("textarea")?.scrollIntoView({ block: "nearest" })
    })
  }
  focus()
  onCleanup(() => cancelAnimationFrame(frame))
  function remember(at: number, next: (Resolution | undefined)[]) {
    props.remember({
      revision: props.revision,
      index: at,
      choices: next.map((choice) => choice ?? null),
    })
  }
  function choose(option: Resolution) {
    const prior = manual()
    if (prior && typeof option !== "object") edits.set(index(), prior)
    const next = choices().slice()
    next[index()] = option
    setChoices(next)
    remember(index(), next)
  }
  function step(to: number) {
    setIndex(to)
    if (choices().some(Boolean)) remember(to, choices())
    setOriginal(false)
    focus()
  }
  function editManually(focusInput: boolean) {
    if (!manual())
      choose({ lines: edits.get(index()) ?? item()[choice() === "disk" ? "disk" : "mine"] })
    if (!focusInput) return
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const input = list.querySelector("textarea")
      input?.focus({ preventScroll: true })
      input?.scrollIntoView({ block: "nearest", behavior: "instant" })
    })
  }
  function continueMerge() {
    if (remaining()) {
      for (let offset = 1; offset <= total; offset++) {
        const next = (index() + offset) % total
        if (!choices()[next]) return step(next)
      }
    }
    const result = merge.resolve(choices())
    if (result !== undefined) props.accept(result)
  }
  return (
    <section
      class="docs-studio-conflicts"
      aria-label={text("Merge changes", "合并修改")}
      data-multiple={total > 1 ? "" : undefined}
    >
      <header>
        <div class="docs-studio-row">
          <h2
            ref={(node) => {
              title = node
            }}
            tabindex={-1}
          >
            {text("Resolve conflict", "解决冲突")}
            <Show when={total > 1}>
              <span>
                {" "}
                {index() + 1} / {total}
              </span>
            </Show>
          </h2>
          <Show when={total > 1}>
            <div class="docs-studio-actions">
              <Button
                class="docs-studio-icon"
                disabled={!index() || props.busy}
                onClick={() => step(index() - 1)}
                aria-label={text("Previous conflict", "上一个冲突")}
              >
                <Icon name="up" />
              </Button>
              <Button
                class="docs-studio-icon"
                disabled={index() + 1 === total || props.busy}
                onClick={() => step(index() + 1)}
                aria-label={text("Next conflict", "下一个冲突")}
              >
                <Icon name="down" />
              </Button>
            </div>
          </Show>
        </div>
        <div class="docs-studio-row docs-conflict-location">
          <small title={props.file}>
            <bdi dir="ltr">{props.file.split("/").at(-1)}</bdi>
            <span>{text("Line " + item().line, "第 " + item().line + " 行")}</span>
          </small>
          <Button
            aria-expanded={original() ? "true" : "false"}
            aria-controls={id + "-original"}
            onClick={() => {
              setOriginal(!original())
              list.scrollTop = 0
            }}
          >
            <Icon name="history" />
            <ActionLabel
              full={
                original() ? text("Hide original", "隐藏原文") : text("Show original", "查看原文")
              }
              short={original() ? text("Hide", "隐藏原文") : text("Original", "查看原文")}
            />
          </Button>
        </div>
      </header>
      <ScrollArea class="docs-conflict-list">
        <ScrollAreaViewport
          role="region"
          aria-label={text("Conflicting text", "冲突内容")}
          ref={(node) => {
            list = node
          }}
        >
          <ScrollAreaContent>
            <Show when={props.progress && !resume}>
              <small role="status">
                {text(
                  "The file changed again. Review the new conflicts.",
                  "文件再次更新，请重新核对冲突。",
                )}
              </small>
            </Show>
            <div id={id + "-original"} class="docs-conflict-original" hidden={!original()}>
              <Show when={original()}>
                <strong>{text("Original", "原文")}</strong>
                <Passage original lines={item().original} />
              </Show>
            </div>
            <RadioGroup<"mine" | "disk" | "manual">
              aria-label={text("Choose the text to keep", "选择要保留的内容")}
              disabled={props.busy}
              value={mode()}
              onValueChange={(next, details) => {
                if (next === "manual") editManually(details.reason === "item-press")
                else if (next) choose(next)
              }}
            >
              {(["mine", "disk"] as const).map((side) => (
                <label
                  class="docs-conflict-option"
                  onClick={(event) => {
                    // WebKit activates a label even when the click ended a text selection.
                    if (!(event.target instanceof Element && event.target.closest("code"))) return
                    const selection = window.getSelection()
                    if (
                      selection &&
                      !selection.isCollapsed &&
                      selection.containsNode(event.currentTarget, true)
                    )
                      event.preventDefault()
                  }}
                >
                  <Radio
                    value={side}
                    aria-labelledby={id + side}
                    aria-describedby={id + side + "-source"}
                  >
                    <RadioIndicator>
                      <Icon name="check" />
                    </RadioIndicator>
                  </Radio>
                  <strong id={id + side}>
                    {side === "mine"
                      ? text("Use draft", "采用草稿")
                      : text("Use disk", "采用磁盘版本")}
                  </strong>
                  <Passage
                    id={id + side + "-source"}
                    lines={item()[side]}
                    words={words()?.[side]}
                  />
                </label>
              ))}
              <label class="docs-conflict-option">
                <Radio value="manual">
                  <RadioIndicator>
                    <Icon name="check" />
                  </RadioIndicator>
                </Radio>
                <strong>{text("Edit manually", "手动合并")}</strong>
              </label>
            </RadioGroup>
            <Show when={manual()}>
              {(lines) => (
                <Textarea
                  aria-label={text("Merged text", "合并后的内容")}
                  spellcheck={false}
                  disabled={props.busy}
                  value={lines()
                    .map((line) => line.replace(/\r$/, ""))
                    .join("\n")}
                  onValueChange={(value) => {
                    const parts = value.split("\n")
                    const last = item().mine.at(-1) ?? item().disk.at(-1)
                    choose({
                      lines: !value
                        ? []
                        : parts.map((line, i) => {
                            const trailing =
                              i < parts.length - 1 ? props.crlf : last?.endsWith("\r")
                            return trailing ? line + "\r" : line
                          }),
                    })
                  }}
                />
              )}
            </Show>
          </ScrollAreaContent>
        </ScrollAreaViewport>
      </ScrollArea>
      <div class="docs-studio-actions docs-conflict-actions">
        <Button disabled={props.busy} onClick={props.cancel}>
          {text("Cancel", "取消")}
        </Button>
        <Button
          data-variant="solid"
          disabled={props.busy || (!choice() && remaining() > 0)}
          onClick={continueMerge}
        >
          {remaining() && total > 1
            ? text("Next unresolved", "处理下一处")
            : text("Use merged draft", "使用合并稿")}
        </Button>
      </div>
    </section>
  )
}

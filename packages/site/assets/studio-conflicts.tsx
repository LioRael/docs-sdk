import { createSignal, createMemo, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Textarea } from "@ui-sdk/solid/textarea"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { ActionLabel, Icon, text } from "./studio-elements.tsx"
import { type mergeSource, type Resolution } from "./studio-merge.ts"
import { inlineChange } from "./source-diff.ts"
import type { MergeProgress } from "./studio-backups.ts"

function Passage(props: { lines: string[]; other?: string[] }) {
  const difference = createMemo(() => props.other && inlineChange(props.other, props.lines))
  return (
    <Show when={props.lines.length} fallback={<small>{text("Deleted", "已删除")}</small>}>
      <pre dir="auto">
        <Show when={difference()} fallback={props.lines.join("\n") || text("Blank line", "空行")}>
          {(part) => (
            <>
              {part().prefix}
              <mark>{part().added}</mark>
              {part().suffix}
            </>
          )}
        </Show>
      </pre>
    </Show>
  )
}

export function Conflicts(props: {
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
  const choice = createMemo(() => choices()[index()])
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
      title?.focus({ preventScroll: true })
      title?.scrollIntoView({ block: "nearest" })
      if (manual())
        title?.closest("section")?.querySelector("textarea")?.scrollIntoView({ block: "nearest" })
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
  function editManually() {
    if (!manual())
      choose({ lines: edits.get(index()) ?? item()[choice() === "disk" ? "disk" : "mine"] })
    requestAnimationFrame(() => {
      const input = title.closest("section")?.querySelector("textarea")
      input?.focus({ preventScroll: true })
      input?.scrollIntoView({ block: "center", behavior: "instant" })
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
    <section class="docs-studio-conflicts" aria-label={text("Merge changes", "合并修改")}>
      <div class="docs-studio-row">
        <h2
          ref={(node) => {
            title = node
          }}
          tabindex={-1}
        >
          {text("Resolve conflict", "解决冲突")}
          {total > 1 && " " + (index() + 1) + " / " + total}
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
      <Show when={props.progress && !resume}>
        <small role="status">
          {text(
            "The file changed again. Review the new conflicts.",
            "文件再次更新，请重新核对冲突。",
          )}
        </small>
      </Show>
      <div class="docs-studio-row">
        <small>{text("Line " + item().line, "第 " + item().line + " 行")}</small>
        <div class="docs-studio-actions">
          <Button
            aria-pressed={original() ? "true" : "false"}
            onClick={() => setOriginal(!original())}
          >
            <ActionLabel
              full={
                original() ? text("Hide original", "隐藏原文") : text("Show original", "查看原文")
              }
              short={original() ? text("Hide", "隐藏原文") : text("Original", "查看原文")}
            />
          </Button>
          <Button
            disabled={props.busy}
            onClick={editManually}
            aria-pressed={manual() ? "true" : "false"}
          >
            <Show when={manual()}>
              <Icon name="check" />
            </Show>
            {text("Edit manually", "手动合并")}
          </Button>
        </div>
      </div>
      <Show when={original()}>
        <div class="docs-studio-original">
          <Passage lines={item().original} />
        </div>
      </Show>
      {(["mine", "disk"] as const).map((side) => (
        <div class="docs-studio-version" data-chosen={choice() === side || undefined}>
          <div class="docs-studio-row">
            <strong>
              {side === "mine" ? text("Your draft", "你的草稿") : text("On disk", "磁盘版本")}
            </strong>
            <Button
              aria-pressed={choice() === side ? "true" : "false"}
              disabled={props.busy}
              onClick={() => choose(side)}
            >
              <Show when={choice() === side}>
                <Icon name="check" />
              </Show>
              {side === "mine" ? text("Use draft", "采用草稿") : text("Use disk", "采用磁盘版本")}
            </Button>
          </div>
          <Passage lines={item()[side]} other={item()[side === "mine" ? "disk" : "mine"]} />
        </div>
      ))}
      <Show when={manual()}>
        {(lines) => (
          <Field>
            <FieldLabel>{text("Merged text", "合并后的内容")}</FieldLabel>
            <Textarea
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
                        const trailing = i < parts.length - 1 ? props.crlf : last?.endsWith("\r")
                        return trailing ? line + "\r" : line
                      }),
                })
              }}
            />
          </Field>
        )}
      </Show>
      <small role="status">
        {remaining()
          ? text(
              remaining() + " unresolved. Other edits are kept.",
              "还剩 " + remaining() + " 处，其他修改将自动保留。",
            )
          : text(
              "Review the result in your draft before saving.",
              "先在草稿中核对合并结果，再保存到文件。",
            )}
      </small>
      <div class="docs-studio-actions docs-studio-source-actions">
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

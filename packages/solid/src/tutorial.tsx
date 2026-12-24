import { createEffect, createMemo, createSignal, For, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/solid/progress"
import { Tabs, TabsList, TabsTab, TabsPanel } from "@ui-sdk/solid/tabs"
import { Textarea } from "@ui-sdk/solid/textarea"
import { tutorialGuide, type Tutorial } from "@docs-sdk-dev/core/tutorial"
import { createTutorialSession } from "@docs-sdk-dev/web/tutorial"
import { inertPreview } from "@docs-sdk-dev/web/internal/preview"
import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { SegmentedControl } from "./segmented-control.js"

export interface TutorialWorkspaceProps {
  tutorial: Tutorial
  locale?: "en" | "zh-CN"
  /** Offer local saving under this project key. No writes until the reader opts in. */
  storageKey?: string
  /** An optional host packager. The default download is a Markdown file for docs verify-guide. */
  archive?(files: Tutorial["files"], guide: string): Promise<Blob>
  /** Only explicit checks report a step. This callback never receives draft content. */
  onCheck?(result: { tutorial: string; step: string; passed: boolean }): void
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

/** Edit several pages, inspect local output and check a tutorial before taking it into a project. */
export function TutorialWorkspace(props: TutorialWorkspaceProps) {
  const tutorial = untrack(() => props.tutorial)
  const storageKey = untrack(() => props.storageKey)
  const zh = () => props.locale === "zh-CN"
  const session = createTutorialSession(
    tutorial,
    storageKey ? { storage: () => window.localStorage, key: storageKey } : {},
  )
  const [state, setState] = createSignal(session.snapshot())
  const [output, setOutput] = createSignal("preview")
  const [showAnswer, setShowAnswer] = createSignal(false)
  const [confirm, setConfirm] = createSignal(false)
  const [checking, setChecking] = createSignal(false)
  const [packing, setPacking] = createSignal(false)
  const [failedExport, setFailedExport] = createSignal(false)
  const [feedback, setFeedback] = createSignal<string>()
  const [undo, setUndo] = createSignal<{ file: string; source: string }>()
  const files = Object.keys(tutorial.files)
  let live = true
  onCleanup(session.subscribe(() => setState(session.snapshot())))
  onCleanup(() => {
    live = false
    session.dispose()
  })
  createEffect(
    () => undefined,
    () => {
      void session.start()
    },
  )

  const step = createMemo(() => tutorial.steps.find((step) => step.id === state().step)!)
  const stepIndex = () => tutorial.steps.indexOf(step())
  const result = () => state().result
  const checks = () => result()?.steps[stepIndex()]
  const issues = () => result()?.issues.filter((issue) => issue.file === step().file) ?? []
  const complete = () => result()?.steps.filter((step) => step.passed).length ?? 0
  const active = () => state().file
  const page = createMemo(() => result()?.pages.find((page) => page.file === active()))
  const source = () => state().files[active()]!
  const shortName = (file: string) => {
    const name = file.split("/").at(-1)!
    return files.filter((path) => path.endsWith("/" + name)).length > 1
      ? file.slice("content/pages/".length)
      : name
  }
  const preview = createMemo(() => {
    const current = page()
    return (
      current &&
      inertPreview(current.html, undefined, new Set(result()!.pages.map((page) => page.route)))
    )
  })
  const next = () => {
    const results = result()?.steps
    if (!results) return
    return (
      results.find((s, index) => index > stepIndex() && !s.passed) ?? results.find((s) => !s.passed)
    )
  }

  function clearActions() {
    setShowAnswer(false)
    setConfirm(false)
    setFeedback(undefined)
    setFailedExport(false)
  }
  function select(id: string) {
    clearActions()
    session.selectStep(id)
  }
  function replace(answer: boolean) {
    const file = answer ? step().file : active()
    setUndo({ file, source: state().files[file]! })
    clearActions()
    if (answer) session.useSolution()
    else session.resetFile()
  }
  function edit(value: string) {
    if (value === source()) return
    clearActions()
    setUndo(undefined)
    session.edit(value)
  }
  async function check() {
    const id = step().id
    const current = state().files
    setChecking(true)
    setFeedback(undefined)
    try {
      const report = await session.run()
      if (
        !live ||
        !report ||
        session.snapshot().step !== id ||
        current !== session.snapshot().files
      )
        return
      const passed = report.steps.find((step) => step.id === id)!.passed
      setFeedback(id)
      props.onCheck?.({ tutorial: tutorial.id, step: id, passed })
    } finally {
      if (live) setChecking(false)
    }
  }
  async function exportDraft() {
    const snapshot = session.snapshot()
    setFailedExport(false)
    setPacking(true)
    try {
      const guide = tutorialGuide(tutorial, snapshot.files)
      const archive = props.archive
      const blob = archive
        ? await archive(snapshot.files, guide)
        : new Blob([guide], { type: "text/markdown;charset=utf-8" })
      if (live && session.snapshot().files === snapshot.files)
        download(blob, tutorial.id + (archive ? ".zip" : ".md"))
    } catch {
      if (live) setFailedExport(true)
    } finally {
      if (live) setPacking(false)
    }
  }

  return (
    <section class="docs-tutorial" aria-label={tutorial.title}>
      <div class="tutorial-header">
        <Progress value={complete()} max={tutorial.steps.length}>
          <ProgressLabel>{tutorial.title}</ProgressLabel>
          <span aria-hidden="true">
            {complete()} / {tutorial.steps.length}
          </span>
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      <div class="tutorial-steps" role="group" aria-label={zh() ? "练习步骤" : "Tutorial steps"}>
        <For each={tutorial.steps}>
          {(item, index) => (
            <Button
              aria-current={step().id === item.id ? "step" : undefined}
              data-passed={result()?.steps[index()]?.passed ? "true" : undefined}
              onClick={() => select(item.id)}
            >
              <span aria-hidden="true">{result()?.steps[index()]?.passed ? "✓" : index() + 1}</span>
              {item.title}
            </Button>
          )}
        </For>
      </div>
      <div class="tutorial-task">
        <span>{step().instruction}</span>
        <Button class="tutorial-location" onClick={() => session.selectFile(step().file)}>
          {step().file}
        </Button>
      </div>
      <div data-docs-style-isolate="">
        <Tabs
          class="tutorial-files"
          value={active()}
          onValueChange={(value) => {
            if (value) session.selectFile(value)
          }}
        >
          <TabsList aria-label={zh() ? "项目文件" : "Project files"}>
            {files.map((path) => (
              <TabsTab value={path}>{shortName(path)}</TabsTab>
            ))}
          </TabsList>
          {files.map((path) => (
            <TabsPanel value={path}>
              <Show when={active() === path}>
                <Textarea
                  aria-label={path}
                  value={source()}
                  onValueChange={edit}
                  rows={8}
                  spellcheck={false}
                  autocapitalize="off"
                  autocorrect="off"
                />
              </Show>
            </TabsPanel>
          ))}
        </Tabs>
      </div>
      <div class="tutorial-tools">
        <Button disabled={source() === tutorial.files[active()]} onClick={() => replace(false)}>
          {zh() ? "重置此文件" : "Reset file"}
        </Button>
        <Show when={undo()}>
          {(previous) => (
            <Button
              onClick={() => {
                const { file, source } = previous()
                session.selectFile(file)
                session.edit(source)
                setUndo(undefined)
                clearActions()
              }}
            >
              {zh() ? "撤销" : "Undo"}
            </Button>
          )}
        </Show>
        <Button
          aria-expanded={showAnswer() ? "true" : "false"}
          onClick={() => setShowAnswer(!showAnswer())}
        >
          {showAnswer()
            ? zh()
              ? "收起答案"
              : "Hide solution"
            : zh()
              ? "查看答案"
              : "Show solution"}
        </Button>
        <Button class="tutorial-primary" disabled={checking()} onClick={check}>
          {zh() ? "检查这一步" : "Check step"}
        </Button>
      </div>
      <Show when={showAnswer()}>
        <div class="tutorial-answer">
          <pre>{step().solution}</pre>
          <Button onClick={() => replace(true)}>{zh() ? "应用答案" : "Use solution"}</Button>
        </div>
      </Show>
      <div aria-live="polite" class="tutorial-feedback">
        <Show when={state().error}>
          <span role="alert">{state().error}</span>
        </Show>
        <Show when={!state().busy && feedback() === step().id && checks() && !checks()?.passed}>
          <strong>{zh() ? "还需修改" : "Try again"}</strong>
          <For each={issues()}>{(issue) => <span>{issue.message}</span>}</For>
          <Show when={!issues().length}>
            <For each={checks()?.missing}>
              {(missing) => (
                <span>{missing.hint ?? (zh() ? "缺少内容 " : "Missing ") + missing.contains}</span>
              )}
            </For>
          </Show>
        </Show>
        <Show when={!state().busy && checks()?.passed}>
          <span data-success="">
            {result()?.passed
              ? zh()
                ? "全部通过，可以下载项目。"
                : "All checks passed. Your work is ready to download."
              : zh()
                ? "这一步已通过。"
                : "Step passed."}
          </span>
          <Show when={next()}>
            {(item) => (
              <Button onClick={() => select(item().id)}>{zh() ? "下一步" : "Next step"} →</Button>
            )}
          </Show>
        </Show>
      </div>
      <div class="tutorial-output" aria-busy={state().busy ? "true" : "false"}>
        <div class="tutorial-output-bar">
          <SegmentedControl.Root
            aria-label={zh() ? "查看输出" : "Output view"}
            value={output()}
            onValueChange={(value) => value && setOutput(value)}
          >
            <SegmentedControl.Item value="preview">
              {zh() ? "预览" : "Preview"}
            </SegmentedControl.Item>
            <SegmentedControl.Item value="markdown">Markdown</SegmentedControl.Item>
          </SegmentedControl.Root>
          <Show when={page()}>{(current) => <span>{current().route}</span>}</Show>
        </div>
        <For each={result()?.issues.filter((issue) => issue.file === active())}>
          {(issue) => <span class="tutorial-error">{issue.message}</span>}
        </For>
        <Show when={page()}>
          {(current) => (
            <Show
              when={output() === "preview"}
              fallback={
                <div class="tutorial-markdown">
                  <pre>{current().markdown}</pre>
                  <CopyCodeIcon
                    text={current().markdown}
                    label={zh() ? "复制 Markdown" : "Copy Markdown"}
                  />
                </div>
              }
            >
              <div
                class="tutorial-document"
                role="region"
                aria-label={zh() ? "实时预览" : "Live preview"}
              >
                <strong>{current().title}</strong>
                <div
                  innerHTML={preview() ?? ""}
                  onClick={(event) => {
                    const target =
                      event.target instanceof Element &&
                      event.target.closest<HTMLAnchorElement>("a[data-tutorial-route]")
                    if (!target) return
                    event.preventDefault()
                    const page = result()?.pages.find(
                      (page) => page.route === target.dataset.tutorialRoute,
                    )
                    if (page) session.selectFile(page.file)
                  }}
                />
              </div>
            </Show>
          )}
        </Show>
      </div>
      <div class="tutorial-footer">
        <Show when={storageKey}>
          <label>
            <Checkbox
              checked={state().saved}
              onCheckedChange={(checked) => session.save(checked === true)}
            >
              <CheckboxIndicator>✓</CheckboxIndicator>
            </Checkbox>
            {zh() ? "在此设备保存进度" : "Save on this device"}
          </label>
        </Show>
        <Show
          when={!confirm()}
          fallback={
            <>
              <span>
                {zh() ? "清除全部草稿和已保存的进度？" : "Discard all drafts and saved progress?"}
              </span>
              <Button onClick={() => setConfirm(false)}>{zh() ? "取消" : "Cancel"}</Button>
              <Button
                data-agent-confirm={zh() ? "清除草稿" : "Discard drafts"}
                onClick={() => {
                  clearActions()
                  setUndo(undefined)
                  void session.reset()
                }}
              >
                {zh() ? "确认重置" : "Confirm reset"}
              </Button>
            </>
          }
        >
          <Button onClick={() => setConfirm(true)}>{zh() ? "重新开始" : "Start over"}</Button>
          <Button
            disabled={state().busy || packing() || !!state().error || !!result()?.issues.length}
            onClick={exportDraft}
          >
            {props.archive
              ? zh()
                ? "下载项目"
                : "Download project"
              : zh()
                ? "下载指南"
                : "Download guide"}{" "}
            ↓
          </Button>
        </Show>
      </div>
      <Show when={state().storageError}>
        <span role="alert">
          {zh()
            ? "无法访问本地存储，请下载项目。"
            : "Local storage is unavailable. Download your work instead."}
        </span>
      </Show>
      <Show when={failedExport()}>
        <span role="alert">
          {zh()
            ? "下载失败，请检查文件后重试。"
            : "Could not export. Check the files and try again."}
        </span>
      </Show>
    </section>
  )
}

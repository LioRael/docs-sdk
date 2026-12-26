import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { DetailDialog } from "./studio-detail.tsx"
import { request } from "./workbench-request.ts"
import { createEffect, createMemo, createSignal, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"
import type { AutopilotReview, AutopilotSummary } from "@docs-sdk-dev/node/internal/authoring"
import { text, Icon } from "./studio-elements.tsx"
import { studioLabels } from "./studio-labels.ts"
import { mountDevToolbar, type StudioPanel } from "./dev-toolbar.tsx"
import { Workbench, type Page } from "./workbench-editor.tsx"
import {
  call,
  Choice,
  Confirm,
  download,
  Pending,
  titles,
  type Settings,
  type View,
} from "./studio-controls.tsx"
import { Changes, Checks, Findings, RunDialog, Runs, time } from "./studio-review.tsx"
import { Pages } from "./studio-pages.tsx"
import { publishDraft } from "./studio-draft.ts"
import { DockPreview } from "./studio-preview.tsx"
import { SettingsTrigger, SettingsOverlay, arranging } from "./studio-settings.tsx"
import { InlineReview, openEdition, setPageReview, resumeReview } from "./studio-inline.tsx"
import { firstEdition, reviewTasks, type References, type ReviewTask } from "./studio-tasks.ts"

type History = { runs: AutopilotSummary[]; total: number }
type Tab = "page" | "review" | "history" | "project"
const reportViews: View[] = ["inbox", "changes", "coverage", "examples", "translations", "insights"]

// Keep the user's place while the panel is closed without taking over page URLs or anchors.
let lastTab: Tab = "page"
let lastView: View = "inbox"
let lastReview: string | undefined

function reveal(line?: number) {
  if (!line || !Number.isSafeInteger(line) || line < 1) return
  requestAnimationFrame(() => {
    const targets = document.querySelectorAll<HTMLElement>(
      `#main [data-docs-editor-source$=":${line}"]`,
    )
    const target = targets.length === 1 ? targets[0] : undefined
    if (!target) return
    target.scrollIntoView({ block: "center", behavior: "instant" })
    if (!target.isContentEditable) return
    target.closest<HTMLElement>('[contenteditable="true"]')?.focus({ preventScroll: true })
    const range = document.createRange()
    range.selectNodeContents(target)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  })
}

function SetupCommand(props: { command: string; copyLabel: string }) {
  return (
    <div class="docs-studio-command">
      <pre>{props.command}</pre>
      <CopyCodeIcon
        text={props.command}
        label={props.copyLabel}
        copied={text("Copied", "已复制")}
        failed={text("Copy failed", "复制失败")}
      />
    </div>
  )
}

const Studio: StudioPanel = (props) => {
  const [tab, setTab] = createSignal<Tab>(lastTab)
  const [view, setView] = createSignal<View>(lastView)
  const [settings, setSettings] = createSignal<Settings>()
  const [pages, setPages] = createSignal<Page[]>([])
  const current = createMemo(() => pages().find((page) => page.route === location.pathname))
  const [source, setSource] = createSignal<{ page: Page; from: Tab; trigger?: HTMLElement }>()
  const [visitedReview, setVisitedReview] = createSignal(lastTab === "review")
  const list = { query: "", filter: "all", limit: 30, scroll: 0 }
  const [history, setHistory] = createSignal<History>({ runs: [], total: 0 })
  const [run, setRun] = createSignal<AutopilotReview>()
  const [progress, setProgress] = createSignal("")
  const [notice, setNotice] = createSignal("")
  const [error, setError] = createSignal("")
  const [opening, setOpening] = createSignal(true)
  const [loadingReviews, setLoadingReviews] = createSignal(true)
  const [reviewIssue, setReviewIssue] = createSignal("")
  const reads = new AbortController()
  const busy = () => !!progress()
  const [references, setReferences] = createSignal<References>()
  const [referenceIssue, setReferenceIssue] = createSignal(false)
  const tasks = createMemo(() => {
    const current = run()
    return current ? reviewTasks(current, pages(), references()) : []
  })
  const issues = createMemo(
    () => tasks().filter((task) => task.item.severity !== "info" && !task.confirmed).length,
  )
  createEffect(run, (current) => {
    setReferences(undefined)
    setReferenceIssue(false)
    if (!current?.findings.some((item) => item.kind === "reference" && item.severity === "warning"))
      return
    const controller = new AbortController()
    void call<References>("references", { review: current.review }, controller.signal)
      .then((state) => {
        if (!controller.signal.aborted) setReferences(state)
      })
      .catch(() => {
        if (!controller.signal.aborted) setReferenceIssue(true)
      })
    return () => controller.abort()
  })
  const [blocked, setBlocked] = createSignal<string>()
  let checkDraft: (() => string | undefined) | undefined
  let reserved = false
  let stale = false
  let navigating = false
  const guard = (check: () => string | undefined) => {
    checkDraft = check
    return () => {
      if (checkDraft === check) {
        checkDraft = undefined
        setBlocked(undefined)
      }
    }
  }
  // A warning belongs to the draft that blocked navigation, not to later edits.
  createEffect(
    () => blocked() && blocked() !== checkDraft?.(),
    (resolved) => {
      if (resolved) setBlocked(undefined)
    },
  )
  function canLeave() {
    if (busy()) return false
    const reason = checkDraft?.()
    if (reason) setBlocked(reason)
    return !reason
  }
  function protect(event: Event) {
    if (navigating) return
    if (canLeave()) {
      if (event.type === "docs:before-page-change") {
        navigating = true
        props.close()
      }
      return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  // The native editor keeps its revision pinned until it closes. Never let a second
  // writer replace an open draft. Reload once when the reviewed edits are finished.
  function writable(handoff?: Page["handoff"]) {
    if (reserved) return true
    if (
      !window.dispatchEvent(
        new CustomEvent("docs:before-layout-write", { cancelable: true, detail: handoff }),
      )
    ) {
      setError(
        text("Save or discard your changes on the page first.", "请先保存或放弃正文中的修改。"),
      )
      return false
    }
    return true
  }
  function reserve(handoff?: Page["handoff"]) {
    if (!writable(handoff)) return false
    if (!reserved) {
      reserved = true
      window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: true }))
    }
    return true
  }
  function release() {
    if (!reserved || (stale && !navigating)) return
    reserved = false
    window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: false }))
  }
  untrack(() => props.guard(canLeave))
  window.addEventListener("beforeunload", protect)
  window.addEventListener("docs:before-page-change", protect, true)
  onCleanup(() => {
    props.guard()
    lastTab = source()?.from ?? tab()
    lastView = view()
    lastReview = run()?.review ?? lastReview
    reads.abort()
    window.removeEventListener("beforeunload", protect)
    window.removeEventListener("docs:before-page-change", protect, true)
    controller?.abort()
    if (stale && !navigating) props.refresh()
    else release()
  })
  function navigate(next: Tab) {
    if (next === "review") setVisitedReview(true)
    setSource(undefined)
    release()
    setTab(next)
    setError("")
    setNotice("")
  }
  function report(next: View) {
    setView(next)
    navigate("review")
  }
  function openSource(page: Page, trigger?: HTMLElement, line = page.line) {
    if (!canLeave() || !reserve(page.handoff)) return
    setSource({ page: { ...page, line }, from: tab(), trigger })
    setTab("page")
    setNotice("")
    setError("")
  }
  function backToList() {
    const previous = source()
    if (!previous || !canLeave()) return
    navigate(previous.from)
    requestAnimationFrame(() => {
      if (previous.trigger?.isConnected) previous.trigger.focus({ preventScroll: true })
      else
        document
          .querySelector<HTMLElement>(
            previous.from === "review"
              ? ".docs-studio-finding button[data-primary]"
              : ".docs-studio-page-tools [data-source]",
          )
          ?.focus({ preventScroll: true })
    })
  }
  function go(page: Page, line?: number) {
    const target = new URL(page.route, location.href)
    if (target.origin !== location.origin) throw new Error("Choose a local page.")
    if (settings()?.editor && (props.editing || page.file?.match(/\.mdx?$/))) {
      target.searchParams.set("__docs_edit", "1")
      if (line) target.searchParams.set("__docs_line", String(line))
    }
    navigating = true
    location.assign(target.href)
  }
  function edit(page: Page, line?: number) {
    if (!canLeave() || !writable()) return
    if (page.route !== location.pathname || stale) return go(page, line)
    props.close()
    if (settings()?.editor && page.file?.match(/\.mdx?$/) && !props.editing)
      void props.edit().then(() => reveal(line))
    else reveal(line)
  }
  function reviewInPage(task: ReviewTask) {
    const id = run()?.review
    const target = firstEdition(task.editions)
    if (!id || !target || !task.change || !canLeave() || !writable()) return
    const session = {
      review: id,
      change: task.change,
      editions: task.editions,
      editor: !!settings()?.editor,
    }
    if (target.page.route !== location.pathname || stale) {
      navigating = true
      openEdition(session, target)
      return
    }
    props.close()
    if (session.editor && !props.editing) void props.edit().then(() => setPageReview(session))
    else setPageReview(session)
  }

  let controller: AbortController | undefined
  const [cancellable, setCancellable] = createSignal(false)
  async function perform(message: string, action: () => Promise<void>) {
    if (untrack(busy)) return
    setProgress(message)
    setError("")
    setNotice("")
    try {
      await action()
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      setProgress("")
    }
  }

  async function refresh() {
    const [project, items] = await Promise.all([
      call<Settings>("settings", {}, reads.signal),
      request<Page[]>("pages", {}, reads.signal),
    ])
    setSettings(project)
    setPages(items)
    return items
  }
  async function changed(file?: string) {
    const items = await refresh()
    const next = (file ? items.find((page) => page.file === file) : undefined) ?? items[0]
    if (next) go(next)
    else {
      navigating = true
      location.assign("/__docs/studio")
    }
  }
  async function recent() {
    const result = await call<History>("history", { limit: 100 }, reads.signal)
    setHistory(result)
    return result.runs.find((row) => row.review === lastReview) ?? result.runs[0]
  }
  async function load() {
    setError("")
    setOpening(true)
    try {
      const items = await refresh()
      const target = props.source
      if (target && !reads.signal.aborted) {
        if (items.some((page) => page.key === target.key && page.file === target.file))
          openSource(target)
        else setError(text("This page has changed. Check it again.", "页面已变化，请重新核对。"))
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      setOpening(false)
    }
  }
  // A slow or unavailable history must not keep the page tools from opening.
  async function loadReviews() {
    setLoadingReviews(true)
    setReviewIssue("")
    try {
      const row = await recent()
      if (row) setRun(await call<AutopilotReview>("show", { review: row.review }, reads.signal))
    } catch (error) {
      setReviewIssue(error instanceof Error ? error.message : String(error))
    } finally {
      setLoadingReviews(false)
    }
  }
  function reviewStatus() {
    return (
      <div class="docs-studio-empty">
        <Show
          when={!loadingReviews()}
          fallback={<Pending label={text("Loading reviews…", "正在加载审阅…")} />}
        >
          <p role="alert">{reviewIssue()}</p>
          <Button onClick={loadReviews} disabled={busy()}>
            {text("Retry", "重试")}
          </Button>
        </Show>
      </div>
    )
  }
  void untrack(load)
  void loadReviews()
  function start(params: unknown) {
    if (!canLeave()) return
    void perform(text("Checking documentation…", "正在检查文档…"), async () => {
      controller = new AbortController()
      setCancellable(true)
      try {
        const review = await call<AutopilotReview>("run", params, controller.signal)
        setRun(review)
        setReviewIssue("")
        await recent()
        report(review.files.length ? "changes" : "inbox")
        if (review.status === "fail")
          setError(
            text(
              "A check failed. Review the findings before making another proposal.",
              "检查未通过。请先查看结果，再提交新的修改。",
            ),
          )
      } catch (error) {
        if (controller.signal.aborted) setNotice(text("Review stopped.", "已停止审阅。"))
        else throw error
      } finally {
        controller = undefined
        setCancellable(false)
      }
    })
  }
  function open(review: string) {
    void perform(text("Loading the review…", "正在打开审阅记录…"), async () => {
      const item = await call<AutopilotReview>("show", { review })
      setRun(item)
      report(item.files.length ? "changes" : "inbox")
    })
  }
  function write(action: "apply" | "revert") {
    if (busy() || !reserve()) return
    const review = run()?.review
    void perform(
      action === "apply"
        ? text("Saving files…", "正在保存文件…")
        : text("Restoring files…", "正在还原文件…"),
      async () => {
        try {
          await call(action, { review })
          stale = true
        } finally {
          release()
        }
        setRun(await call<AutopilotReview>("show", { review }))
        await Promise.all([recent(), refresh()])
        setNotice(
          action === "apply"
            ? text("Saved reviewed files.", "已保存审阅过的文件。")
            : text("Restored original files.", "已还原原始文件。"),
        )
      },
    )
  }
  function build() {
    if (!canLeave()) return
    void perform(text("Building the site…", "正在构建站点…"), async () => {
      const result = await call<{ directory: string; documents: number; buildRevision: string }>(
        "build",
      )
      setNotice(
        text(
          `Built ${result.documents} documents in ${result.directory}.`,
          `已将 ${result.documents} 篇文档构建到 ${result.directory}。`,
        ),
      )
    })
  }

  return (
    <Tabs
      class="docs-dev-config-tabs docs-studio"
      value={tab()}
      activation="manual"
      onValueChange={(next, details) => {
        if (
          !canLeave() ||
          (next !== "page" && next !== "review" && next !== "history" && next !== "project")
        )
          details.cancel()
        else navigate(next)
      }}
    >
      <TabsList class="docs-dev-tabs" aria-label={text("Studio tools", "Studio 工具")}>
        <TabsIndicator />
        <TabsTab value="page">{text("Page", "页面")}</TabsTab>
        <TabsTab
          value="review"
          aria-label={text("Review", "审阅") + (issues() ? " · " + issues() : "")}
          aria-description={
            issues() ? text("Unresolved errors and warnings", "未处理的错误和警告") : undefined
          }
        >
          {text("Review", "审阅")}
          <Show when={issues()}>
            <span
              class="docs-studio-count"
              aria-hidden="true"
              title={text("Errors and warnings", "错误和警告")}
            >
              {(issues() ?? 0) > 99 ? "99+" : issues()}
            </span>
          </Show>
        </TabsTab>
        <TabsTab value="history">{text("History", "历史")}</TabsTab>
        <TabsTab value="project">{text("Project", "项目")}</TabsTab>
      </TabsList>
      <div role="status" aria-live="polite">
        <Show when={progress() || notice()}>
          <div class="docs-studio-notice">
            <Show when={busy()} fallback={<span>{notice()}</span>}>
              <Pending label={progress()} />
            </Show>
            <Show when={cancellable()}>
              <Button onClick={() => controller?.abort()}>{text("Stop review", "停止审阅")}</Button>
            </Show>
          </div>
        </Show>
      </div>
      <Show when={blocked() || error()}>
        <div role="alert" class="docs-studio-notice">
          <span>{blocked() || error()}</span>
          <Button onClick={() => (blocked() ? setBlocked(undefined) : setError(""))}>
            {text("Dismiss", "关闭提示")}
          </Button>
        </div>
      </Show>
      <Show
        when={settings()}
        fallback={
          <Show
            when={!opening()}
            fallback={
              <div class="docs-studio-empty">
                <Pending label={text("Opening the project…", "正在打开项目…")} />
              </div>
            }
          >
            <div class="docs-studio-empty">
              <Button onClick={load}>{text("Retry", "重试")}</Button>
            </div>
          </Show>
        }
      >
        {(project) => (
          <>
            <TabsPanel value="page" class="docs-dev-editor">
              <div class="docs-studio-stack">
                <Show
                  when={source()}
                  fallback={
                    <Pages
                      list={list}
                      dismissPanel={props.close}
                      pages={pages()}
                      page={current()}
                      settings={project()}
                      editing={props.editing}
                      source={openSource}
                      edit={edit}
                      guard={guard}
                      reserve={reserve}
                      release={release}
                      refresh={changed}
                    />
                  }
                >
                  {(selected) => (
                    <>
                      <div class="docs-studio-row docs-studio-back">
                        <Button onClick={backToList}>
                          <Icon name="back" />
                          {selected().from === "review"
                            ? text("Back to review", "返回审阅")
                            : text("Back to page", "返回页面")}
                        </Button>
                        <strong>{selected().page.title}</strong>
                      </div>
                      <Workbench
                        studio={{
                          initial: selected().page,
                          back: backToList,
                          guard,
                          download,
                          saved: () => {
                            stale = true
                          },
                        }}
                      />
                    </>
                  )}
                </Show>
              </div>
            </TabsPanel>
            <TabsPanel value="review" keepMounted={visitedReview()} class="docs-dev-editor">
              <div class="docs-studio-stack">
                <div class="docs-studio-row docs-studio-section">
                  <Choice
                    label={text("Review section", "审阅分类")}
                    hiddenLabel
                    value={view()}
                    items={reportViews.map((value) => ({ value, label: titles[value]() }))}
                    change={(value) => {
                      const next = reportViews.find((id) => id === value)
                      if (next) setView(next)
                    }}
                  />
                  <div class="docs-studio-actions">
                    <Button disabled={busy() || loadingReviews()} onClick={() => start({})}>
                      {text("Check now", "立即检查")}
                    </Button>
                    <RunDialog
                      settings={project()}
                      start={start}
                      busy={busy() || loadingReviews()}
                    />
                  </div>
                </div>
                <Show
                  when={run()}
                  fallback={
                    <Show when={!loadingReviews() && !reviewIssue()} fallback={reviewStatus()}>
                      <div class="docs-studio-empty">
                        <Icon name="check" />
                        <strong>{text("No reviews yet", "还没有审阅记录")}</strong>
                        <p>
                          {text(
                            "Choose Check now to review saved pages, or New run to compare changes.",
                            "点「立即检查」检查已保存的页面，或点「新建审阅」比较代码变更。",
                          )}
                        </p>
                      </div>
                    </Show>
                  }
                >
                  {(current) => (
                    <>
                      <div class="docs-studio-row docs-studio-review-title">
                        <div>
                          <strong>
                            {current().request || text("Documentation review", "文档审阅")}
                          </strong>
                          <small>
                            {time(current().at)} ·{" "}
                            {text(
                              `${current().documents} documents`,
                              `${current().documents} 篇文档`,
                            )}
                          </small>
                        </div>
                        <Show
                          when={
                            view() !== "changes" && (current().checks.length > 0 || current().agent)
                          }
                        >
                          <DetailDialog
                            trigger={text(
                              `Checks (${current().checks.length})`,
                              `${current().checks.length} 项检查`,
                            )}
                            title={text("Review checks", "审阅检查项")}
                            icon={
                              current().checks.some((check) => check.status === "fail")
                                ? "error"
                                : "checks"
                            }
                          >
                            <Checks run={current()} />
                          </DetailDialog>
                        </Show>
                        <Show when={view() === "changes" || current().files.length > 0}>
                          <Button
                            onClick={() => setView(view() === "changes" ? "inbox" : "changes")}
                          >
                            {view() === "changes"
                              ? text("View findings", "查看结果")
                              : text("Review changes", "查看变更")}
                          </Button>
                        </Show>
                      </div>
                      <Show
                        when={view() === "changes"}
                        fallback={
                          <>
                            <Show when={referenceIssue()}>
                              <small role="alert">
                                {text(
                                  "Couldn’t check current references. Reopen Studio to retry.",
                                  "暂时无法核对引用，请重新打开 Studio 重试。",
                                )}
                              </small>
                            </Show>
                            <Findings
                              view={view()}
                              run={current()}
                              tasks={tasks()}
                              review={reviewInPage}
                              edit={edit}
                              source={openSource}
                            />
                          </>
                        }
                      >
                        <Changes run={current()} busy={busy()} act={write} />
                      </Show>
                    </>
                  )}
                </Show>
              </div>
            </TabsPanel>
            <TabsPanel value="history" class="docs-dev-editor">
              <div class="docs-studio-stack">
                <div class="docs-studio-row">
                  <strong>
                    {text("Local reviews", "本地审阅记录")}{" "}
                    <span class="docs-studio-meta">
                      {history().runs.length === history().total
                        ? history().total
                        : history().runs.length + " / " + history().total}
                    </span>
                  </strong>
                  <Button
                    disabled={busy() || loadingReviews()}
                    onClick={() =>
                      reviewIssue()
                        ? void loadReviews()
                        : void perform(text("Refreshing runs…", "正在刷新记录…"), async () => {
                            await recent()
                          })
                    }
                  >
                    <Icon name="refresh" />
                    {text("Refresh runs", "刷新记录")}
                  </Button>
                </div>
                <Show
                  when={!loadingReviews() && (!reviewIssue() || history().runs.length)}
                  fallback={reviewStatus()}
                >
                  <Runs items={history().runs} active={run()?.review} busy={busy()} open={open} />
                </Show>
              </div>
            </TabsPanel>
            <TabsPanel value="project" class="docs-dev-editor">
              <div class="docs-studio-stack">
                <div class="docs-studio-row docs-studio-project">
                  <div>
                    <h2>{project().project}</h2>
                    <small>
                      {text(`${pages().length} pages`, `${pages().length} 个页面`)}
                      <Show when={project().mode !== "sdk" || project().project !== "Docs SDK"}>
                        {" "}
                        · {project().mode === "sdk" ? "Docs SDK" : "Markdown"}
                      </Show>
                    </small>
                  </div>
                  <Confirm
                    busy={busy()}
                    trigger={text("Build site", "构建站点")}
                    confirm={text("Build locally", "本地构建")}
                    title={text("Build the local site?", "构建本地站点？")}
                    description={text(
                      "Replace dist/site with a new build of the saved files. Nothing will be deployed.",
                      "使用已保存的文件重新生成 dist/site 中的内容。此操作只在本地执行。",
                    )}
                    action={build}
                  />
                </div>
                <section class="docs-studio-stack docs-studio-project">
                  <div class="docs-studio-row">
                    <h3>Autopilot</h3>
                    <Show when={!project().configured} fallback={<code>docs.autopilot.json</code>}>
                      <Button
                        disabled={busy()}
                        data-agent-confirm={text(
                          "Creates docs.autopilot.json",
                          "创建 docs.autopilot.json",
                        )}
                        onClick={() =>
                          void perform(text("Saving defaults…", "正在保存默认设置…"), async () => {
                            await call("init")
                            await refresh()
                            setNotice(
                              text("Saved docs.autopilot.json.", "已保存 docs.autopilot.json。"),
                            )
                          })
                        }
                      >
                        {text("Save default settings", "保存默认设置")}
                      </Button>
                    </Show>
                  </div>
                  <dl>
                    <dt>{text("Include", "文档目录")}</dt>
                    <dd>{project().include.join(", ")}</dd>
                    <dt>{text("Ignore", "忽略")}</dt>
                    <dd>{project().ignore.join(", ") || text("None", "无")}</dd>
                    <dt>{text("External code", "外部代码")}</dt>
                    <dd>{project().repositories.join(", ") || text("None", "无")}</dd>
                  </dl>
                </section>
                <section class="docs-studio-stack docs-studio-project">
                  <div class="docs-studio-row">
                    <h3>{text("Local tools", "本地工具")}</h3>
                    <DetailDialog
                      icon="info"
                      trigger={text("Setup", "启用说明")}
                      title={text("Enable optional tools", "启用可选工具")}
                    >
                      <div class="docs-studio-stack">
                        <p>
                          {text(
                            "Check docs.autopilot.json, then run the command you need from the project directory to restart Studio. Each run still asks for permission.",
                            "核对 docs.autopilot.json 后，在项目目录下选择一条命令重启 Studio。每次运行仍需单独授权。",
                          )}
                        </p>
                        <div>
                          <strong>{text("Use the configured agent", "使用已配置的 Agent")}</strong>
                          <SetupCommand
                            command="docs studio --agent"
                            copyLabel={text("Copy agent command", "复制 Agent 命令")}
                          />
                        </div>
                        <div>
                          <strong>{text("Run project checks", "运行项目检查")}</strong>
                          <SetupCommand
                            command="docs studio --allow-execute"
                            copyLabel={text("Copy project checks command", "复制项目检查命令")}
                          />
                        </div>
                      </div>
                    </DetailDialog>
                  </div>
                  <dl>
                    <dt>{text("Inline editor", "正文编辑")}</dt>
                    <dd>
                      {project().editor
                        ? text("Installed", "已安装")
                        : text("Not installed", "未安装")}
                    </dd>
                    <dt>Agent</dt>
                    <dd>
                      {project().provider ?? text("Not configured", "未配置")} ·{" "}
                      {project().permissions.agent
                        ? text("Available", "可用")
                        : text("Off", "已关闭")}
                    </dd>
                    <dt>{text("Project checks", "项目检查")}</dt>
                    <dd>
                      {text(`${project().checks} configured`, `已配置 ${project().checks} 项`)} ·{" "}
                      {project().permissions.checks
                        ? text("Available", "可用")
                        : text("Off", "已关闭")}
                    </dd>
                  </dl>
                  <div class="docs-studio-build">
                    <span>{text("Preview build", "预览版本")}</span>
                    <code title={project().buildRevision}>
                      {project().buildRevision.slice(0, 10)}
                    </code>
                    <CopyCodeIcon
                      text={project().buildRevision}
                      label={text("Copy full build ID", "复制完整版本号")}
                      copied={text("Copied", "已复制")}
                      failed={text("Copy failed", "复制失败")}
                    />
                  </div>
                </section>
              </div>
            </TabsPanel>
          </>
        )}
      </Show>
    </Tabs>
  )
}

if (window === window.top) {
  const location = new URL(window.location.href)
  const enterEditMode = location.searchParams.get("__docs_edit") === "1"
  const line = Number(location.searchParams.get("__docs_line"))
  const review = location.searchParams.get("__docs_review")
  const finding = location.searchParams.get("__docs_finding")
  const position = Number(location.searchParams.get("__docs_location"))
  if (enterEditMode || review) {
    location.searchParams.delete("__docs_edit")
    location.searchParams.delete("__docs_line")
    location.searchParams.delete("__docs_review")
    location.searchParams.delete("__docs_finding")
    location.searchParams.delete("__docs_location")
    window.history.replaceState(window.history.state, "", location.href)
  }
  mountDevToolbar({
    panel: Studio,
    labels: studioLabels,
    enterEditMode,
    ready: () => {
      if (review && /^[a-f0-9]{64}$/.test(review) && finding && /^\d+$/.test(finding)) {
        lastTab = "review"
        lastReview = review
        void resumeReview(review, Number(finding), enterEditMode, position)
      } else if (enterEditMode) reveal(line)
    },
    draft: publishDraft,
    arranging,
    overlay: (props) => (
      <>
        <InlineReview
          panelOpen={props.panelOpen || arranging()}
          editing={props.editing}
          edit={props.edit}
          open={props.open}
        />
        <SettingsOverlay panelOpen={props.panelOpen} open={props.open} refresh={props.refresh} />
      </>
    ),
    preview: (props) => (
      <>
        <SettingsTrigger active={props.active} />
        <DockPreview active={props.active} />
      </>
    ),
  })
}

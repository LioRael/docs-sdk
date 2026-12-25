import { createEffect, createMemo, createSignal, For, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import type {
  AutopilotLocation,
  AutopilotReview,
  AutopilotParameter,
} from "@docs-sdk-dev/node/internal/authoring"
import type { inlineWorkbenchSource } from "@docs-sdk-dev/node/internal/site-build"
import { request } from "./workbench-request.ts"
import type { Page } from "./workbench-editor.tsx"
import { call } from "./studio-controls.tsx"
import { Icon, text } from "./studio-elements.tsx"
import { Evidence } from "./studio-review.tsx"
import { DetailDialog } from "./studio-detail.tsx"
import {
  editionName,
  reviewTasks,
  type Edition,
  type PageReview,
  type References,
} from "./studio-tasks.ts"
import { locate, mark, markRelated, revealReference } from "./studio-marker.ts"
import { inlineDraft } from "./studio-draft.ts"

const [pageReview, setPageReview] = createSignal<PageReview>()
export { setPageReview }
const [loadError, setLoadError] = createSignal(false)

export function openEdition(session: PageReview, edition: Edition, position = 0) {
  const target = new URL(edition.page.route, location.href)
  if (target.origin !== location.origin) throw new Error("Choose a local page.")
  if (session.editor) target.searchParams.set("__docs_edit", "1")
  target.searchParams.set("__docs_review", session.review)
  target.searchParams.set("__docs_finding", String(edition.index))
  if (position > 0) target.searchParams.set("__docs_location", String(position))
  location.assign(target.href)
}

export async function resumeReview(
  review: string,
  finding: number,
  editor: boolean,
  position: number,
) {
  const route = location.pathname
  try {
    const [run, pages, state] = await Promise.all([
      call<AutopilotReview>("show", { review }),
      request<Page[]>("pages", {}),
      call<References>("references", { review }),
    ])
    if (route !== location.pathname) return
    const task = reviewTasks(run, pages, state).find((task) =>
      task.editions.some(
        (entry) => entry.index === finding && entry.page.route === route && entry.reference,
      ),
    )
    if (task?.change) {
      setPageReview({ review, editor, change: task.change, editions: task.editions, position })
      return
    }
  } catch {
    // The selected report may have been removed while switching editions.
  }
  if (route === location.pathname) setLoadError(true)
}

function supplement(parameter: AutopilotParameter) {
  const parts: (string | { code: string })[] = [
    text(" The ", "参数 "),
    { code: parameter.name },
    text(" parameter is optional", " 可省略"),
  ]
  if (parameter.initial)
    parts.push(text(" and defaults to ", "，默认值为 "), { code: parameter.initial })
  parts.push(text(".", "。"))
  return parts
}

function kind(hit: AutopilotLocation) {
  switch (hit.kind) {
    case "prose":
      return text("Explanation", "正文说明")
    case "api":
      return text("API reference", "API 引用")
    case "example":
      return hit.arguments === undefined
        ? text("Code example", "代码示例")
        : text("Example call", "调用示例")
  }
}

function note(hit: AutopilotLocation, parameter?: AutopilotParameter) {
  if (!parameter) return
  if (hit.kind === "prose") return text(`${parameter.name} is optional`, `可省略 ${parameter.name}`)
  if (hit.arguments === undefined) return
  return hit.arguments >= parameter.position
    ? text("Includes the new argument", "已传入新增参数")
    : text("Omits the optional argument", "省略了可选参数")
}

// Borrow the outline's space and leave the article and the navigation tree
// mounted. Sites without a visible rail get the same controls in a short tray.
function place(panel: HTMLElement, setOverlay: (over: boolean) => void, reposition: () => void) {
  const article = document.getElementById("main")
  const outline = document.querySelector<HTMLElement>(
    '[data-docs-page-region="outline"] [data-slot="docs-outline"], aside[data-docs-page-region="outline"]',
  )
  const dock = document.querySelector<HTMLElement>(".docs-dev-dock")
  const viewport = window.visualViewport
  function update() {
    const rect = outline?.getBoundingClientRect()
    const rail =
      rect && rect.width >= 232 && rect.height >= 320 && rect.left >= 0 && rect.right <= innerWidth
    // A tablet can still have its navigation rail open. Use the space left
    // after that rail, not the width of the whole screen, to fit a third column.
    const start = !rail && article ? Math.max(0, article.getBoundingClientRect().left) : 0
    const available = innerWidth - start
    const wide =
      !rail && innerHeight >= 600 && innerWidth >= 560 && available >= 512 && available < 720
    outline?.toggleAttribute("data-docs-review-covered", !!rail)
    panel.toggleAttribute("data-compact", !rail)
    panel.toggleAttribute("data-wide", wide)
    if (wide) panel.style.setProperty("--review-start", start + "px")
    setOverlay(!rail && (wide || innerWidth < 560))
    if (rect && rail) {
      panel.style.setProperty("--review-width", rect.width + "px")
      panel.style.setProperty("--review-left", rect.left + "px")
      panel.style.setProperty("--review-top", Math.max(0, rect.top) + "px")
      panel.style.setProperty(
        "--review-height",
        Math.min(rect.bottom, innerHeight) - Math.max(0, rect.top) + "px",
      )
    }
    panel.toggleAttribute("data-above", Number(dock?.dataset.dock ?? "4") < 3)
    if (!rail && article) {
      const keyboard =
        viewport?.scale === 1 ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0
      panel.style.setProperty("--review-keyboard", keyboard + "px")
      const box = panel.getBoundingClientRect()
      const overlaps = box.left < article.getBoundingClientRect().right
      article.style.setProperty(
        "--docs-review-clearance",
        (overlaps ? innerHeight - box.top : 72) + "px",
      )
    } else article?.style.removeProperty("--docs-review-clearance")
  }
  function resize() {
    update()
    reposition()
  }
  let frame = 0
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  })
  if (outline) observer.observe(outline)
  observer.observe(panel)
  const position = new MutationObserver(resize)
  if (dock) position.observe(dock, { attributeFilter: ["data-dock"] })
  window.addEventListener("resize", resize)
  window.addEventListener("scroll", update, { passive: true })
  viewport?.addEventListener("resize", resize)
  viewport?.addEventListener("scroll", update)
  update()
  onCleanup(() => {
    window.removeEventListener("resize", resize)
    window.removeEventListener("scroll", update)
    viewport?.removeEventListener("resize", resize)
    viewport?.removeEventListener("scroll", update)
    observer.disconnect()
    cancelAnimationFrame(frame)
    position.disconnect()
    outline?.removeAttribute("data-docs-review-covered")
    article?.style.removeProperty("--docs-review-clearance")
  })
}

export function InlineReview(props: { panelOpen: boolean; open(source?: Page): void }) {
  const close = () => {
    setPageReview(undefined)
    setLoadError(false)
  }
  function back(page?: Page) {
    close()
    props.open(page)
  }
  window.addEventListener("docs:before-page-commit", close)
  onCleanup(() => window.removeEventListener("docs:before-page-commit", close))
  return (
    <Show when={!props.panelOpen}>
      <Show when={loadError()}>
        <div class="docs-studio docs-review-tray" data-compact="" role="alert">
          {text("The reference is unavailable. Check again.", "当前引用已失效，请重新检查。")}
          <Button onClick={() => back()}>{text("Back to review", "返回审阅")}</Button>
        </div>
      </Show>
      <Show when={pageReview()}>
        {(current) => <ReviewRail session={current()} back={back} close={close} />}
      </Show>
    </Show>
  )
}

function ReviewRail(props: { session: PageReview; back(page?: Page): void; close(): void }) {
  const session = untrack(() => props.session)
  const change = session.change
  const active = session.editions.find((entry) => entry.page.route === location.pathname)!
  const reference = active.reference!
  const { locations, parameter } = reference
  const [current, setCurrent] = createSignal(
    session.position && locations[session.position] ? session.position : 0,
  )
  const [preview, setPreview] = createSignal(false)
  const [overlay, setOverlay] = createSignal(false)
  const [manual, setCollapsed] = createSignal<boolean>()
  const [confirmed, setConfirmed] = createSignal(reference.confirmed)
  const [pending, setPending] = createSignal(false)
  const [notice, setNotice] = createSignal("")
  const [found, setFound] = createSignal(true)
  const [canAppend, setCanAppend] = createSignal(false)
  const [source, setSource] = createSignal<Awaited<ReturnType<typeof inlineWorkbenchSource>>>()
  const [reveal, setReveal] = createSignal(0)
  const [applied, setApplied] = createSignal(false)
  const dirty = createMemo(() => inlineDraft()?.dirty)
  const collapsed = () => manual() ?? (overlay() && !!dirty())
  createEffect(dirty, () => {
    setCollapsed(undefined)
  })
  const revision = createMemo(() => inlineDraft()?.editor.revision)
  const parts = parameter && supplement(parameter)
  const addition = parts?.map((part) => (typeof part === "string" ? part : part.code)).join("")
  const done = (entry: Edition) => (entry === active ? confirmed() : !!entry.reference?.confirmed)
  const count = () => session.editions.filter(done).length
  const next = () =>
    session.editions.find((entry) => entry !== active && entry.reference && !done(entry))
  const hit = createMemo(() => locations[current()]!)
  let panel!: HTMLElement
  let disposed = false
  const controller = new AbortController()
  onCleanup(() => {
    disposed = true
    controller.abort()
  })
  // A public Starter can review and edit a source draft without installing
  // the optional inline editor. Require the same literal paragraph and bytes.
  if (!session.editor && parameter && active.page.file?.match(/\.mdx?$/))
    void request<Awaited<ReturnType<typeof inlineWorkbenchSource>>>(
      "inline-source",
      {
        route: active.page.route,
      },
      controller.signal,
    )
      .then((page) => {
        if (!disposed && page.file === active.page.file && page.revision === reference.revision)
          setSource(page)
      })
      .catch(() => {
        /* The source line remains available for manual review. */
      })
  function paragraph(block: HTMLElement) {
    if (block.tagName !== "P") return
    return source()?.prose.find(
      (entry) =>
        entry.line === hit().blockLine &&
        !entry.depth &&
        !entry.quote &&
        entry.value === block.textContent,
    )
  }
  function select(index: number, scroll = true) {
    setNotice("")
    setPreview(false)
    setCurrent(index)
    if (scroll) setReveal((value) => value + 1)
  }
  function navigate(event: KeyboardEvent, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing)
      return
    const next =
      event.key === "ArrowDown"
        ? Math.min(locations.length - 1, index + 1)
        : event.key === "ArrowUp"
          ? Math.max(0, index - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? locations.length - 1
              : undefined
    if (next === undefined) return
    event.preventDefault()
    select(next)
    panel.querySelectorAll<HTMLElement>(".docs-review-places > button")[next]?.focus()
  }
  function exit() {
    props.close()
    document
      .querySelector<HTMLElement>(
        ".docs-dev-dock[data-editing] .docs-dev-editor-host .docs-dev-studio-trigger, .docs-dev-dock:not([data-editing]) .docs-dev-expanded .docs-dev-studio-trigger",
      )
      ?.focus({ preventScroll: true })
  }
  function canLeave() {
    if (window.dispatchEvent(new Event("docs:before-layout-write", { cancelable: true })))
      return true
    setNotice(text("Save or discard the page draft first.", "请先保存或放弃正文草稿。"))
    return false
  }
  function choose(entry: Edition) {
    if (entry === active || !entry.reference || pending() || !canLeave()) return
    // Match the author's current place by usage, not by translated line number.
    // A new edition reached by confirming a decision still starts at the top.
    const same = (item: AutopilotLocation) =>
      item.kind === hit().kind && (item.arguments === undefined) === (hit().arguments === undefined)
    const ordinal = locations.slice(0, current()).filter(same).length
    const matches = entry.reference.locations
      .map((item, index) => (same(item) ? index : -1))
      .filter((index) => index >= 0)
    openEdition(session, entry, matches[ordinal] ?? matches[0])
  }
  async function decide() {
    if (pending() || !canLeave()) return
    setPending(true)
    setNotice("")
    try {
      const result = await call<{ confirmed: boolean }>(
        "acknowledge",
        {
          review: session.review,
          finding: active.index,
          fingerprint: reference.fingerprint,
          undo: confirmed(),
        },
        controller.signal,
      )
      if (disposed) return
      reference.confirmed = result.confirmed
      setConfirmed(result.confirmed)
      const other = next()
      if (result.confirmed && other && !dirty() && canLeave()) openEdition(session, other)
    } catch {
      setNotice(
        text(
          "Couldn’t confirm this version. Recheck the page and code.",
          "无法确认此版本，请重新检查页面和代码。",
        ),
      )
    } finally {
      if (!disposed) setPending(false)
    }
  }
  function togglePreview(show: boolean) {
    setPreview(show)
    requestAnimationFrame(() => {
      if (!disposed && preview() === show)
        panel
          .querySelector<HTMLElement>(".docs-review-actions button")
          ?.focus({ preventScroll: true })
    })
  }
  function accept() {
    const target = locate(reference, hit())
    const draft = inlineDraft()
    if (target && parts && !draft && !session.editor) {
      const entry = paragraph(target.block)
      if (entry && canLeave()) {
        const markdown = parts
          .map((part) => (typeof part === "string" ? part : "`" + part.code + "`"))
          .join("")
        props.back({
          ...active.page,
          line: hit().line,
          note: {
            revision: reference.revision,
            offset: entry.range[1],
            markdown,
          },
        })
        return
      }
    }
    if (
      !target ||
      !parts ||
      !draft ||
      draft.dirty ||
      draft.editor.revision !== reference.revision
    ) {
      togglePreview(false)
      setNotice(text("The passage changed. Check it again.", "段落已变化，请重新核对。"))
      return
    }
    setPreview(false)
    if (draft.editor.append(target.block, parts)) setApplied(true)
    else setNotice(text("The passage changed. Check it again.", "段落已变化，请重新核对。"))
  }
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing ||
        pending() ||
        document.querySelector(
          '[role="dialog"][data-open], [role="alertdialog"], [role="menu"][data-open]',
        )
      )
        return
      event.preventDefault()
      if (preview()) togglePreview(false)
      else exit()
    },
    { signal: controller.signal },
  )
  // A new editor or language can invalidate an effect before its first paint.
  // Count only completed reveals, so the replacement still scrolls into view.
  let revealed: number | undefined
  let showing = false
  createEffect(
    () => ({
      current: hit(),
      dirty: dirty(),
      revision: revision(),
      source: source(),
      preview: preview(),
      step: reveal(),
    }),
    (value) => {
      let clear: (() => void) | undefined
      let clearRelated: (() => void) | undefined
      const frame = requestAnimationFrame(() => {
        const target = locate(reference, value.current)
        if (!value.dirty) {
          setApplied(false)
          clearRelated = markRelated(reference, value.current, (index) => select(index, false))
        }
        setFound(!!target)
        const editable =
          value.current.kind === "prose" &&
          !!parameter &&
          !value.dirty &&
          target &&
          !target.block.innerText.includes(parameter.name) &&
          (value.revision
            ? value.revision === reference.revision &&
              target.block.dataset.docsEditorField === "paragraph" &&
              target.block.dataset.docsEditorSource ===
                reference.revision + ":" + value.current.blockLine
            : !!value.source && !!paragraph(target.block))
        setCanAppend(!!editable)
        if (!editable) setPreview(false)
        if (!target) return
        clear = mark(target, value.preview && editable ? addition : undefined)
        panel
          .querySelector('[aria-current="location"]')
          ?.scrollIntoView({ block: "nearest", behavior: "instant" })
        if (revealed !== value.step || (value.preview && !showing)) {
          revealReference(target, panel)
        }
        revealed = value.step
        showing = value.preview
      })
      return () => {
        cancelAnimationFrame(frame)
        clear?.()
        clearRelated?.()
      }
    },
  )
  return (
    <section
      class="docs-studio docs-review-tray"
      aria-label={text("In-page review", "原位审阅")}
      data-collapsed={collapsed() || undefined}
      ref={(element) => {
        panel = element
        place(element, setOverlay, () => {
          if (!dirty() && !collapsed()) setReveal((value) => value + 1)
        })
        requestAnimationFrame(() => {
          if (!disposed)
            panel
              .querySelector<HTMLElement>('[aria-current="location"]')
              ?.focus({ preventScroll: true })
        })
      }}
    >
      <header>
        <Button onClick={() => props.back()} aria-label={text("Back to review", "返回审阅")}>
          <Icon name="back" />
          {text("Review", "审阅")}
        </Button>
        <span role="status">
          {collapsed() && dirty()
            ? applied()
              ? text("Added to draft", "已加入草稿")
              : text("Editing draft", "正在编辑草稿")
            : text(
                `${count()}/${session.editions.length} checked`,
                `已核对 ${count()}/${session.editions.length}`,
              )}
        </span>
        <Button
          class="docs-review-collapse"
          aria-expanded={collapsed() ? "false" : "true"}
          aria-label={
            collapsed() ? text("Expand review", "展开审阅") : text("Minimize review", "收起审阅")
          }
          onClick={() => {
            if (collapsed()) setReveal((value) => value + 1)
            setCollapsed(!collapsed())
          }}
        >
          <Icon name={collapsed() ? "up" : "down"} />
        </Button>
        <Button aria-label={text("Close review", "关闭审阅")} onClick={exit}>
          <Icon name="close" />
        </Button>
      </header>
      <div class="docs-review-body">
        <div class="docs-review-evidence">
          <small>{text("Code change", "代码变更")}</small>
          <h2 dir="auto">{change.name}</h2>
          <DetailDialog
            icon="source"
            wide
            title={text("Code evidence", "代码依据")}
            trigger={
              (change.file.split("/").at(-1) ?? change.file) +
              " · " +
              text(`Line ${reference.line}`, `第 ${reference.line} 行`)
            }
          >
            <Evidence change={{ ...change, line: reference.line }} />
          </DetailDialog>
          <Show
            when={parameter}
            fallback={
              <>
                <Show when={change.before}>
                  <code data-change="remove">− {change.before}</code>
                </Show>
                <Show when={change.after} fallback={<small>{text("Removed", "已移除")}</small>}>
                  <code data-change="add">+ {change.after}</code>
                </Show>
              </>
            }
          >
            {(param) => (
              <>
                <span>{text("Added optional parameter", "新增可选参数")}</span>
                <code data-change="add">+ {param().declaration}</code>
              </>
            )}
          </Show>
        </div>
        <div class="docs-review-places">
          <div class="docs-review-locations">
            <small>
              {text("On this page", "本页引用")} · {locations.length}
            </small>
            <Show when={session.editions.length > 1}>
              <SegmentedControl
                data-docs-segmented-control=""
                aria-label={text("Review language", "审阅语言")}
                value={String(active.index)}
                onValueChange={(value) => {
                  const entry = session.editions.find((entry) => String(entry.index) === value)
                  if (entry) choose(entry)
                }}
              >
                <SegmentedControlIndicator />
                <For each={session.editions}>
                  {(entry) => (
                    <SegmentedControlItem
                      value={String(entry.index)}
                      disabled={!entry.reference || pending() || !!dirty()}
                    >
                      {editionName(entry)}
                      <Show when={done(entry)}>
                        <Icon name="check" />
                      </Show>
                    </SegmentedControlItem>
                  )}
                </For>
              </SegmentedControl>
            </Show>
          </div>
          <For each={locations}>
            {(item, index) => (
              <Button
                aria-current={item === hit() ? "location" : undefined}
                onKeyDown={(event) => navigate(event, index())}
                onClick={() => select(index())}
              >
                <Icon name={item.kind === "prose" ? "page" : "source"} />
                <span>
                  {kind(item)}
                  <Show when={note(item, parameter)}>{(label) => <small>{label()}</small>}</Show>
                </span>
                <small>{text(`L${item.line}`, `${item.line} 行`)}</small>
              </Button>
            )}
          </For>
        </div>
      </div>
      <footer>
        <Show when={!found()}>
          <small role="status">
            {text(
              "No exact match on this page. Check the source line.",
              "当前页面找不到确切位置，请核对源文件行号。",
            )}
          </small>
        </Show>
        <Show when={preview()}>
          <span class="docs-review-announcement" role="status">
            {addition}
          </span>
        </Show>
        <Show when={notice()}>
          <small role="alert">{notice()}</small>
        </Show>
        <Show
          when={!dirty()}
          fallback={
            <small role="status">
              {applied()
                ? text(
                    "Added to the draft. Save the page or undo in the editor.",
                    "补充已加入草稿。可保存页面或在正文中撤销。",
                  )
                : text(
                    "Save or discard the draft before confirming.",
                    "请先保存或放弃草稿，再确认审阅。",
                  )}
            </small>
          }
        >
          <div class="docs-review-actions">
            <Show
              when={preview()}
              fallback={
                <>
                  <Show when={canAppend() && !confirmed()}>
                    <Button onClick={() => togglePreview(true)} disabled={pending()}>
                      {text("Preview note", "预览补充")}
                    </Button>
                  </Show>
                  <Show when={!canAppend() && !confirmed() && active.page.file}>
                    <Button
                      disabled={pending()}
                      onClick={() => {
                        if (canLeave()) props.back({ ...active.page, line: hit().line })
                      }}
                    >
                      {text("Edit source", "编辑此处")}
                    </Button>
                  </Show>
                  <Button
                    data-primary={!confirmed() || undefined}
                    onClick={decide}
                    disabled={pending() || (!confirmed() && !found())}
                    aria-busy={pending() ? "true" : "false"}
                  >
                    <Icon name={confirmed() ? "refresh" : "check"} />
                    {confirmed()
                      ? text("Undo confirmation", "撤销确认")
                      : text("No change needed", "无需修改")}
                  </Button>
                </>
              }
            >
              <Button onClick={() => togglePreview(false)}>{text("Dismiss", "撤回补充")}</Button>
              <Button data-primary="" onClick={accept}>
                <Icon name="check" />
                {text("Add to draft", "确认补充")}
              </Button>
            </Show>
          </div>
        </Show>
      </footer>
    </section>
  )
}

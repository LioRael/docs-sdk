import { createEffect, createMemo, createSignal, onCleanup, Show, untrack, For } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Tooltip, TooltipTrigger, TooltipContent } from "@ui-sdk/solid/tooltip"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { Menu, MenuTrigger, MenuItem, MenuContent } from "@ui-sdk/solid/menu"
import { Icon, text } from "./studio-elements.tsx"
import { Confirm, Pending, download } from "./studio-controls.tsx"
import { inlineDraft } from "./studio-draft.ts"
import { checkpoint, forget, storageIssue } from "./studio-checkpoint.ts"
import type { Backup } from "./studio-backups.ts"
import { PreviewDiff } from "./preview-diff.tsx"
import { Preview } from "./studio-preview.tsx"
import type { Page } from "./workbench-editor.tsx"
import { request } from "./workbench-request.ts"
import { place, revealPicked } from "./studio-rail.ts"
import {
  type ComponentTarget,
  type Properties,
  type PageValues,
  arrange,
  readValues,
  validateValues,
  componentFields,
  propKey,
} from "./studio-arrangement.ts"
import { sections, type Section, SettingsFields } from "./studio-settings-fields.tsx"
import { pageBindings, projectPage } from "./studio-project-page.ts"

type Target = { route: string; page?: Page; trigger?: HTMLElement; copy?: Backup }
const [target, setTarget] = createSignal<Target>()
export const arranging = () => !!target()
const title = () => text("Page settings", "页面设置")

export function openSettings(trigger?: HTMLElement, page?: Page, copy?: Backup) {
  if (
    arranging() ||
    !window.dispatchEvent(new Event("docs:before-layout-write", { cancelable: true }))
  )
    return false
  window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: true }))
  setTarget({ route: location.pathname, trigger, page, copy })
  return true
}

function closeSettings(restoreFocus = true) {
  const button = target()?.trigger
  setTarget(undefined)
  window.dispatchEvent(new CustomEvent("docs:layout-writing", { detail: false }))
  if (restoreFocus)
    requestAnimationFrame(() => {
      const trigger =
        button?.isConnected && button.offsetWidth && !button.closest("[inert]")
          ? button
          : document.querySelector<HTMLElement>(
              ":is(.docs-dev-editor-host,.docs-dev-expanded):not([inert]) .docs-dev-studio-trigger, .docs-dev-launch:not([inert])",
            )
      trigger?.focus({ preventScroll: true })
    })
}

export function SettingsTrigger(props: { active: boolean }) {
  const blocked = () => inlineDraft()?.dirty
  return (
    <Show when={inlineDraft()}>
      <Tooltip type="description" closeDelay={120}>
        <Button
          class="docs-arrange-trigger"
          aria-label={title()}
          focusableWhenDisabled
          render={(trigger) => <TooltipTrigger {...trigger} />}
          disabled={!props.active || !!blocked()}
          onClick={(event) => {
            openSettings(event.currentTarget)
          }}
        >
          <Icon name="settings" />
        </Button>
        <TooltipContent sideOffset={8}>
          {blocked() ? text("Save or keep your draft first", "请先保存或保留正文草稿") : title()}
        </TooltipContent>
      </Tooltip>
    </Show>
  )
}

type Host = { open(page?: Page): void; refresh(): void }
export function SettingsOverlay(props: Host & { panelOpen: boolean }) {
  // Keep the inspector bound to the same DOM nodes across a rebuild, even
  // without the optional inline editor. A handoff to Merge must finish first.
  let pending = false
  const updates = new AbortController()
  const { signal } = updates
  window.addEventListener(
    "docs:dev-update",
    () => {
      if (arranging()) pending = true
    },
    { signal, capture: true },
  )
  window.addEventListener(
    "docs:before-dev-update-commit",
    (event) => {
      if (!arranging()) return
      event.preventDefault()
      pending = true
    },
    { signal },
  )
  window.addEventListener(
    "docs:before-page-commit",
    () => {
      pending = false
    },
    { signal },
  )
  onCleanup(() => updates.abort())
  createEffect(
    () => arranging() || props.panelOpen,
    (open) => {
      if (open || !pending) return
      const frame = requestAnimationFrame(() => {
        if (pending) props.refresh()
        pending = false
      })
      return () => cancelAnimationFrame(frame)
    },
  )
  return (
    <Show when={target()} keyed>
      {(session) => <Load session={session} open={props.open} refresh={props.refresh} />}
    </Show>
  )
}

function Load(props: Host & { session: Target }) {
  const session = untrack(() => props.session)
  const [loaded, setLoaded] = createSignal<Properties>()
  const [error, setError] = createSignal("")
  const controller = new AbortController()
  const { signal } = controller
  const article = document.getElementById("main")
  function release() {
    closeSettings(false)
  }
  window.addEventListener("docs:before-page-commit", release, { signal })
  window.addEventListener("docs:before-layout-write", (event) => event.preventDefault(), { signal })
  onCleanup(() => controller.abort())
  async function load() {
    setError("")
    try {
      const model = await request<Properties>(
        "page-settings",
        { route: session.route, key: session.page?.key },
        signal,
      )
      if (signal.aborted || session.route !== location.pathname) return
      if (!article || (session.page && session.page.file !== model.file))
        throw new Error(text("The page changed. Open it again.", "页面已变化，请重新打开。"))
      const copy = session.copy
      if (copy) {
        const original = readValues(model)
        if (
          copy.file !== model.file ||
          copy.original !== model.source ||
          !copy.values ||
          Object.keys(original).some((key) => typeof copy.values?.[key] !== "string") ||
          arrange(model, original, copy.values) !== copy.candidate
        ) {
          closeSettings(false)
          props.open({ ...model.page, recover: copy })
          return
        }
      }
      setLoaded(model)
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : String(cause))
    }
  }
  void untrack(load)
  return (
    <Show
      when={loaded()}
      keyed
      fallback={
        <div class="docs-studio docs-studio-recall">
          <Show
            when={error()}
            fallback={<Pending label={text("Opening page settings…", "正在读取页面设置…")} />}
          >
            <span role="alert">{error()}</span>
            <Button onClick={() => void load()}>{text("Retry", "重试")}</Button>
          </Show>
          <Button
            class="docs-studio-icon"
            aria-label={text("Close page settings", "关闭页面设置")}
            onClick={() => closeSettings()}
          >
            <Icon name="close" />
          </Button>
        </div>
      }
    >
      {(model) => (
        <Inspector
          model={model}
          article={article!}
          initial={session.copy}
          open={props.open}
          refresh={props.refresh}
        />
      )}
    </Show>
  )
}

function Inspector(props: Host & { model: Properties; article: HTMLElement; initial?: Backup }) {
  const model = untrack(() => props.model)
  const article = untrack(() => props.article)
  const recovered = untrack(() => props.initial)
  const original = readValues(model)
  const bindings = pageBindings(model, article)
  const [values, setValues] = createSignal<PageValues>(recovered?.values ?? original)
  const errors = createMemo(() => validateValues(model, values(), original))
  const candidate = createMemo(() => arrange(model, original, values()))
  const dirty = () => candidate() !== model.source || errors().size > 0
  const [viewing, setViewing] = createSignal(false)
  const changed = (key: string) => recovered?.values && recovered.values[key] !== original[key]
  const resumed =
    recovered &&
    model.components.find((item) =>
      componentFields(item).some((field) => changed(propKey(item, field))),
    )
  const [section, setSection] = createSignal<Section>(
    resumed ? "components" : ["sidebar", "toc", "outlineActions"].some(changed) ? "layout" : "page",
  )
  const [selected, setSelected] = createSignal<ComponentTarget | undefined>(resumed)
  const [confirm, setConfirm] = createSignal(false)
  const [composing, setComposing] = createSignal(false)
  const [checking, setChecking] = createSignal(false)
  const [saving, setSaving] = createSignal(false)
  const busy = () => checking() || saving()
  const [review, setReview] = createSignal<string>()
  const [error, setError] = createSignal("")
  const [stale, setStale] = createSignal(false)
  const copy = checkpoint()
  copy.listen()
  const events = new AbortController()
  const { signal } = events
  let panel: HTMLElement | undefined
  let toggle: HTMLElement | undefined
  let previous: PageValues[] = []
  let next: PageValues[] = []
  const [hasUndo, setHasUndo] = createSignal(false)
  const [hasRedo, setHasRedo] = createSignal(false)
  let last: { key: string; time: number } | undefined
  let checkingRequest: AbortController | undefined
  let committed = false
  const before = article.getAttribute("contenteditable")
  if (before === "true") article.setAttribute("contenteditable", "false")
  onCleanup(() => {
    events.abort()
    checkingRequest?.abort()
    if (before === "true") article.setAttribute("contenteditable", before)
  })
  createEffect(values, (current) => projectPage(model, original, current, article, bindings))
  function remember(state: PageValues) {
    if (Object.keys(original).every((key) => original[key] === state[key])) return copy.clear()
    copy.schedule(() => {
      if (untrack(composing)) return
      return {
        route: model.page.route,
        file: model.file,
        mode: "settings",
        original: model.source,
        candidate: arrange(model, original, state),
        values: state,
      }
    })
  }
  if (recovered?.values) {
    remember(recovered.values)
    if (copy.flush()) forget(recovered)
  }
  function edit(state: PageValues) {
    setHasUndo(!!previous.length)
    setHasRedo(!!next.length)
    setValues(state)
    setError("")
    setReview(undefined)
    remember(state)
  }
  function change(key: string, value: string) {
    const time = performance.now()
    if (last?.key !== key || time - last.time > 650) {
      previous.push(values())
      if (previous.length > 60) previous.shift()
    }
    next = []
    last = { key, time }
    edit({ ...values(), [key]: value })
  }
  function history(redo: boolean) {
    const prior = (redo ? next : previous).pop()
    if (!prior) return
    const stack = redo ? previous : next
    stack.push(values())
    last = undefined
    edit(prior)
  }
  function focusPanel() {
    requestAnimationFrame(() => {
      panel?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true })
      panel?.querySelector(".docs-arrange-body")?.scrollTo({ top: 0 })
    })
  }
  function close() {
    if (saving()) return
    if (checking()) stopReview()
    else if (dirty()) setConfirm(true)
    else closeSettings()
  }
  function stopReview() {
    checkingRequest?.abort()
    setChecking(false)
    setReview(undefined)
    setError("")
    focusPanel()
  }
  function showPage() {
    if (viewing()) focusPanel()
    else toggle?.focus({ preventScroll: true })
    setViewing(!viewing())
  }
  function keepDraft() {
    if (copy.keep()) closeSettings()
    else
      requestAnimationFrame(() =>
        panel?.querySelector('[role="alert"]')?.scrollIntoView({ block: "nearest" }),
      )
  }
  function source() {
    if (busy() || composing()) return
    const recover = dirty() && copy.keep()
    if (dirty() && !recover) return
    closeSettings(false)
    props.open({ ...model.page, ...(recover && { recover }) })
  }
  function protect(event: Event) {
    if (committed || (!dirty() && !busy() && !composing())) return
    event.preventDefault()
    if (event.type === "docs:before-page-change") {
      setViewing(false)
      setConfirm(true)
    }
  }
  window.addEventListener("beforeunload", protect, { signal })
  window.addEventListener("docs:before-page-change", protect, { signal, capture: true })
  // The inline editor guards Save on window. Let the active inspector handle
  // the shortcut first, after fields and popup controls have seen it.
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        confirm() ||
        !(event.target instanceof Element) ||
        event.target.closest(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
        )
      )
        return
      if (event.key === "Escape") {
        if (saving()) return
        event.preventDefault()
        if (viewing()) showPage()
        else if (review() || checking()) stopReview()
        else if (selected() && section() === "components") setSelected(undefined)
        else close()
      } else if (
        event.key.toLowerCase() === "s" &&
        event.metaKey !== event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault()
        if (!review() && dirty() && !busy() && !composing()) check()
      } else if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.target.closest("input,textarea,[contenteditable=true]") &&
        !busy() &&
        !comparing()
      ) {
        const key = event.key.toLowerCase()
        if (key === "z" || (key === "y" && event.ctrlKey)) {
          event.preventDefault()
          history(key === "y" || event.shiftKey)
        }
      }
    },
    { signal },
  )
  function input() {
    return { file: model.file, expected: model.revision, candidate: candidate() }
  }
  async function failed(cause: unknown) {
    if (signal.aborted) return
    const disk = await request<{ revision: string }>("source", { file: model.file }, signal).catch(
      () => undefined,
    )
    if (signal.aborted) return
    if (disk && disk.revision !== model.revision) {
      setStale(true)
      setReview(undefined)
      setError(
        text(
          "The file changed on disk. Merge your changes before saving.",
          "磁盘上的文件已更新，请先合并修改。",
        ),
      )
    } else setError(cause instanceof Error ? cause.message : String(cause))
  }
  async function preview() {
    if (!dirty() || busy() || composing() || errors().size) return
    setViewing(false)
    setChecking(true)
    setError("")
    focusPanel()
    const controller = (checkingRequest = new AbortController())
    try {
      const result = await request<{ review: string }>("preview", input(), controller.signal)
      if (!controller.signal.aborted) setReview(result.review)
    } catch (cause) {
      if (!controller.signal.aborted) await failed(cause)
    } finally {
      if (!controller.signal.aborted) setChecking(false)
    }
  }
  async function save() {
    if (busy() || !review()) return
    setSaving(true)
    setError("")
    try {
      await request("apply", { ...input(), review: review() })
      committed = true
      copy.clear()
      props.refresh()
    } catch (cause) {
      setSaving(false)
      await failed(cause)
    }
  }
  const comparing = () => !!review() || checking()
  const toggleTitle = () => (viewing() ? title() : text("View page", "查看页面"))
  const focus = () => panel?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  function check() {
    const first = errors().keys().next().value
    if (!first) return void preview()
    const component = model.components.find((item) => first.startsWith(item.offset + "."))
    setViewing(false)
    setSection(component ? "components" : "page")
    setSelected(component)
    requestAnimationFrame(focus)
  }

  return (
    <>
      <Show when={!viewing()}>
        <aside
          class="docs-studio docs-arrange"
          aria-label={title()}
          ref={(node) => {
            panel = node
            place(node, undefined, () => revealPicked(node))
            focusPanel()
          }}
        >
          <header>
            <h2 tabindex={-1}>{comparing() ? text("Review changes", "核对修改") : title()}</h2>
            <Menu
              onAction={(id) => {
                if (id === "source") source()
                if (id === "keep") keepDraft()
                if (id === "download") download(model.file, candidate())
              }}
            >
              <MenuTrigger
                class="docs-studio-icon"
                disabled={busy()}
                aria-label={text("Settings actions", "设置操作")}
              >
                <Icon name="more" />
              </MenuTrigger>
              <MenuContent
                class="docs-control-menu docs-control-menu--actions"
                align="end"
                sideOffset={4}
              >
                <MenuItem value="source">
                  {dirty()
                    ? text("Continue in source", "在源码中继续")
                    : text("View source", "查看源码")}
                </MenuItem>
                <Show when={dirty()}>
                  <MenuItem value="keep">{text("Keep draft and exit", "保留草稿并退出")}</MenuItem>
                  <MenuItem value="download">{text("Download draft", "下载草稿")}</MenuItem>
                </Show>
              </MenuContent>
            </Menu>
            <Button
              class="docs-studio-icon"
              aria-label={text("Close page settings", "关闭页面设置")}
              disabled={saving()}
              onClick={close}
            >
              <Icon name="close" />
            </Button>
          </header>
          <Show when={!comparing()}>
            <SegmentedControl
              data-docs-segmented-control=""
              aria-label={text("Page controls", "页面选项")}
              value={section()}
              onValueChange={(value) => {
                if (value === "page" || value === "layout" || value === "components") {
                  setSection(value)
                  panel?.querySelector(".docs-arrange-body")?.scrollTo({ top: 0 })
                }
              }}
            >
              <SegmentedControlIndicator />
              <For each={Object.entries(sections)}>
                {([name, label]) => (
                  <SegmentedControlItem value={name}>{label()}</SegmentedControlItem>
                )}
              </For>
            </SegmentedControl>
          </Show>
          <div
            class="docs-arrange-body"
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => {
              setComposing(false)
              queueMicrotask(() => remember(values()))
            }}
          >
            <Show
              when={comparing()}
              fallback={
                <SettingsFields
                  section={section()}
                  model={model}
                  values={values()}
                  original={original}
                  selected={selected()}
                  select={setSelected}
                  errors={errors()}
                  bindings={bindings}
                  change={change}
                  dirty={!!dirty()}
                  editLayout={(button) => {
                    if (dirty() || busy()) return
                    closeSettings(false)
                    requestAnimationFrame(() => {
                      if (!button.isConnected) return
                      button.focus({ preventScroll: true })
                      button.scrollIntoView({ block: "nearest", behavior: "instant" })
                      button.click()
                    })
                  }}
                />
              }
            >
              <Show
                when={checking()}
                fallback={
                  <p class="docs-arrange-checked">
                    <Icon name="check" />
                    {text("Checks passed", "检查通过")}
                  </p>
                }
              >
                <Pending label={text("Checking pages and links…", "正在检查页面和链接…")} />
              </Show>
              <PreviewDiff before={model.source} after={candidate()} />
            </Show>
            <Show when={error() || storageIssue()}>
              <p role="alert">{error() || storageIssue()}</p>
            </Show>
          </div>
          <footer>
            <Show
              when={comparing()}
              fallback={
                <>
                  <Show when={dirty() && !errors().size && !stale()}>
                    <Preview
                      route={model.page.route}
                      source={() => ({
                        dirty: true,
                        file: model.file,
                        expected: model.revision,
                        read: candidate,
                      })}
                    />
                  </Show>
                  <Show
                    when={!stale()}
                    fallback={
                      <Button data-variant="solid" onClick={source}>
                        {text("Merge changes", "合并修改")}
                      </Button>
                    }
                  >
                    <Button
                      data-variant="solid"
                      disabled={!dirty() || busy() || composing()}
                      onClick={check}
                    >
                      {errors().size
                        ? text("Check fields", "检查字段")
                        : text("Preview changes", "预览修改")}
                    </Button>
                  </Show>
                </>
              }
            >
              <Button disabled={saving()} onClick={stopReview}>
                {text("Back", "返回")}
              </Button>
              <Button
                data-variant="solid"
                data-agent-confirm={text(
                  "Writes the reviewed page settings",
                  "写入已审阅的页面设置",
                )}
                disabled={!review() || busy()}
                onClick={() => void save()}
              >
                {saving() ? text("Saving…", "正在保存…") : text("Save changes", "保存修改")}
              </Button>
            </Show>
          </footer>
        </aside>
      </Show>
      <div
        class="docs-studio docs-arrange-dock"
        role="group"
        aria-label={text("Page editing", "调整页面")}
      >
        <Button
          ref={(node) => {
            toggle = node
          }}
          onClick={showPage}
          disabled={busy()}
          aria-pressed={viewing() ? "true" : "false"}
        >
          <Icon name={viewing() ? "settings" : "eye"} />
          {toggleTitle()}
        </Button>
        <span aria-hidden="true" />
        <Button
          class="docs-studio-icon"
          aria-label={text("Undo setting", "撤销设置")}
          disabled={busy() || comparing() || !hasUndo()}
          onClick={() => history(false)}
        >
          <Icon name="undo" />
        </Button>
        <Button
          class="docs-studio-icon"
          aria-label={text("Redo setting", "重做设置")}
          disabled={busy() || comparing() || !hasRedo()}
          onClick={() => history(true)}
        >
          <Icon name="redo" />
        </Button>
        <Show when={dirty()}>
          <small role="status">
            {copy.backedUp() ? text("Local draft", "本地草稿") : text("Unsaved", "未保存")}
          </small>
        </Show>
      </div>
      <Confirm
        open={confirm()}
        onOpenChange={setConfirm}
        title={text("Leave page settings?", "退出页面设置？")}
        description={text(
          "Keep a draft in this browser to finish later, or discard your changes. The file on disk will stay unchanged.",
          "可以在此浏览器中保留草稿，稍后继续，也可以放弃修改。磁盘上的文件保持不变。",
        )}
        keepDraft={keepDraft}
        confirm={text("Discard changes", "放弃修改")}
        destructive
        busy={busy()}
        action={() => {
          copy.clear()
          closeSettings()
        }}
      />
    </>
  )
}

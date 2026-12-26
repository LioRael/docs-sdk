import { createEffect, createSignal, For, Show, onCleanup, untrack } from "solid-js"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { Button } from "@ui-sdk/solid/button"
import { Choice } from "./studio-controls.tsx"
import { text, Icon } from "./studio-elements.tsx"
import {
  componentFields,
  propKey,
  type PageField,
  type PageValues,
  type Problem,
  type Properties,
  type ComponentTarget,
} from "./studio-arrangement.ts"
import { type pageBindings, pickOnPage } from "./studio-project-page.ts"
import { revealPicked } from "./studio-rail.ts"

export const sections = {
  page: () => text("Page", "页面"),
  layout: () => text("Layout", "布局"),
  components: () => text("Components", "组件"),
}
export type Section = keyof typeof sections

function LayoutLinks(props: { dirty: boolean; open(button: HTMLButtonElement): void }) {
  const [buttons, setButtons] = createSignal<HTMLButtonElement[]>([])
  const picker = () => buttons().find((button) => button.closest("[data-layout-picker]"))
  function refresh() {
    const nodes = document.querySelectorAll<HTMLButtonElement>(
      ".docs-dev-layout-mount[data-layout-region] button.docs-dev-layout-add, .docs-dev-layout-item-tools button.docs-dev-layout-item-menu",
    )
    setButtons(
      [...nodes].filter((node) => node.getClientRects().length && node.getAttribute("aria-label")),
    )
  }
  const frame = requestAnimationFrame(refresh)
  window.addEventListener("docs:layout-ready", refresh)
  window.addEventListener("resize", refresh)
  onCleanup(() => {
    cancelAnimationFrame(frame)
    window.removeEventListener("docs:layout-ready", refresh)
    window.removeEventListener("resize", refresh)
  })
  return (
    <Show when={buttons().length}>
      <div class="docs-arrange-rule" />
      <div class="docs-studio-row docs-arrange-site-title">
        <h3>{text("Site layout", "全站布局")}</h3>
        <Show when={!props.dirty && picker()}>
          {(add) => (
            <Button onClick={() => props.open(add())}>
              <Icon name="add" />
              {text("Add item", "添加项目")}
            </Button>
          )}
        </Show>
      </div>
      <Show
        when={props.dirty}
        fallback={
          <div class="docs-arrange-links">
            <For each={buttons().filter((button) => button !== picker())}>
              {(button) => (
                <Button
                  onClick={() => props.open(button)}
                  aria-label={
                    button.dataset.layoutItem
                      ? (button.getAttribute("aria-label") ?? undefined)
                      : undefined
                  }
                >
                  <Show
                    when={button.dataset.layoutItem}
                    fallback={
                      <>
                        <Icon name="add" />
                        {button.getAttribute("aria-label")}
                      </>
                    }
                  >
                    {(name) => (
                      <>
                        <span>{name()}</span>
                        <small>{button.dataset.layoutPlacement}</small>
                        <Icon name="more" />
                      </>
                    )}
                  </Show>
                </Button>
              )}
            </For>
          </div>
        }
      >
        <small>
          {text(
            "Save or keep this draft before changing the site layout.",
            "先保存本页或保留草稿，再调整全站布局。",
          )}
        </small>
      </Show>
    </Show>
  )
}

const labels: Record<string, () => string> = {
  title: () => text("Title", "标题"),
  description: () => text("Description", "描述"),
  order: () => text("Navigation order", "导航顺序"),
  hidden: () => text("Automatic navigation", "自动导航"),
  sidebar: () => text("Sidebar", "侧栏"),
  toc: () => text("Table of contents", "页内目录"),
  outlineActions: () => text("Outline actions", "目录下方的操作"),
  name: () => text("Name", "名称"),
  href: () => text("Link address", "链接地址"),
  date: () => text("Date", "日期"),
  version: () => text("Version", "版本"),
  type: () => text("Callout type", "提示类型"),
}
const problems: Record<Problem, () => string> = {
  required: () => text("Enter a value for this field.", "请填写这个字段。"),
  order: () => text("Enter a number.", "请输入数字。"),
  heading: () =>
    text("Use a plain heading without markup or trailing #.", "请输入纯文本标题，末尾不能是 #。"),
  date: () => text("Use a valid date in YYYY-MM-DD format.", "请输入有效日期，格式为 YYYY-MM-DD。"),
  link: () =>
    text(
      "Use a relative link, HTTPS, HTTP, mailto or tel.",
      "请使用相对链接、HTTPS、HTTP、mailto 或 tel。",
    ),
  multiline: () => text("Use a single line of text.", "请使用单行文本。"),
}

export function SettingsFields(props: {
  section: Section
  model: Properties
  values: PageValues
  original: PageValues
  errors: Map<string, Problem>
  selected?: ComponentTarget
  bindings: ReturnType<typeof pageBindings>
  select(item?: ComponentTarget): void
  change(key: string, value: string): void
  dirty: boolean
  editLayout(button: HTMLButtonElement): void
}) {
  const model = untrack(() => props.model)
  const value = (key: string) => props.values[key] ?? ""
  const label = (key: string) => labels[key]?.() ?? key
  const inherited = new Map<string, string>()
  for (const { target, label } of untrack(() => props.bindings)) {
    const key = propKey(target, "title")
    if (target.component === "Tab" && !untrack(() => props.original[key]) && label?.textContent)
      inherited.set(key, label.textContent)
  }
  function setting(key: string, name: string) {
    const error = () => props.errors.get(key)
    const id = "docs-arrange-" + key
    return (
      <Field>
        <FieldLabel>{label(name)}</FieldLabel>
        {name === "description" ? (
          <Textarea
            rows={3}
            value={value(key)}
            onValueChange={(next) => props.change(key, next)}
            aria-invalid={error() ? "true" : undefined}
            aria-describedby={error() ? id : undefined}
          />
        ) : (
          <Input
            value={value(key)}
            onValueChange={(next) => props.change(key, next)}
            autocomplete="off"
            inputmode={name === "order" ? "decimal" : undefined}
            placeholder={
              name === "order"
                ? text("Automatic", "自动")
                : name === "date"
                  ? "YYYY-MM-DD"
                  : inherited.get(key)
            }
            aria-invalid={error() ? "true" : undefined}
            aria-describedby={error() ? id : undefined}
          />
        )}
        <Show when={error()}>
          {(problem) => (
            <small id={id} role="alert">
              {problems[problem()]()}
            </small>
          )}
        </Show>
      </Field>
    )
  }
  function locked(key: PageField) {
    return (
      <small>
        {label(key)} · {text("Edit in source", "请在源码中修改")}
      </small>
    )
  }
  function inherit(key: PageField) {
    const slot = model.fields[key]
    return !props.original[key] || (slot?.kind === "replace" && slot.remove)
      ? [{ value: "inherit", label: text("Inherit", "沿用站点设置") }]
      : []
  }
  function visibility(key: "hidden" | "toc" | "outlineActions") {
    const show = key === "hidden" ? "false" : "true"
    return model.fields[key] ? (
      <Choice
        label={label(key)}
        value={value(key) || "inherit"}
        items={[
          ...inherit(key),
          { value: show, label: text("Show", "显示") },
          { value: show === "false" ? "true" : "false", label: text("Hide", "隐藏") },
        ]}
        change={(next) => props.change(key, next === "inherit" ? "" : next)}
      />
    ) : (
      locked(key)
    )
  }
  function calloutType(key: string) {
    const types = [
      ["note", text("Note", "备注")],
      ["tip", text("Tip", "提示")],
      ["important", text("Important", "重要")],
      ["warning", text("Warning", "警告")],
      ["danger", text("Danger", "危险")],
    ] as const
    const current = props.original[key]
    return (
      <Choice
        label={label("type")}
        value={value(key) || "default"}
        items={[
          { value: "default", label: text("Default", "默认") },
          ...types.map(([value, label]) => ({ value, label })),
          ...(current && !types.some(([name]) => name === current)
            ? [{ value: current, label: current }]
            : []),
        ]}
        change={(next) => props.change(key, next === "default" ? "" : next)}
      />
    )
  }
  function sidebar() {
    if (!model.fields.sidebar) return locked("sidebar")
    const authored = props.original.sidebar
    const views = new Set(["sidebar", ...(model.views ?? [])])
    if (authored?.startsWith("view:")) views.add(authored.slice(5))
    return (
      <Choice
        label={label("sidebar")}
        value={value("sidebar") || "inherit"}
        items={[
          ...inherit("sidebar"),
          ...[...views].map((name) => ({
            value: "view:" + name,
            label: name === "sidebar" ? text("Main sidebar", "主侧栏") : name,
          })),
          { value: "false", label: text("Hide", "隐藏") },
        ]}
        change={(next) => props.change("sidebar", next === "inherit" ? "" : next)}
      />
    )
  }
  function componentName(item: ComponentTarget) {
    return (
      value(propKey(item, "title")) ||
      inherited.get(propKey(item, "title")) ||
      value(propKey(item, "name")) ||
      value(propKey(item, "version")) ||
      value(propKey(item, "type")) ||
      item.component
    )
  }
  function choose(item: ComponentTarget) {
    setHover(undefined)
    setFocused(undefined)
    props.select(item)
  }
  const [hover, setHover] = createSignal<ComponentTarget>()
  const [focused, setFocused] = createSignal<ComponentTarget>()
  createEffect(
    () => props.section === "components" && !props.selected && (hover() ?? focused()),
    (item) => {
      const element = props.bindings.find((binding) => binding.target === item)?.element
      if (!element) return
      element.dataset.docsPickHint = ""
      return () => {
        delete element.dataset.docsPickHint
      }
    },
  )
  function move(event: KeyboardEvent) {
    if (
      !(event.currentTarget instanceof HTMLElement) ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return
    const buttons = [...parent!.querySelectorAll<HTMLElement>("[data-offset]")]
    const index = buttons.indexOf(event.currentTarget)
    const next =
      event.key === "ArrowDown"
        ? index + 1
        : event.key === "ArrowUp"
          ? index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? buttons.length - 1
              : undefined
    if (next === undefined) return
    event.preventDefault()
    setHover(undefined)
    buttons[Math.max(0, Math.min(next, buttons.length - 1))]?.focus()
  }
  const lines = new Map<number, number>()
  let start = 0
  let line = 1
  for (const item of model.components) {
    line += model.source.slice(start, item.offset).split("\n").length - 1
    start = item.offset
    lines.set(item.offset, line)
  }
  const location = (item: ComponentTarget) =>
    text("Line " + lines.get(item.offset), "第 " + lines.get(item.offset) + " 行")
  let parent: HTMLElement | undefined
  let frame: number
  createEffect(
    () => props.section === "components",
    (active) => {
      if (active) return pickOnPage(props.bindings, props.select)
    },
  )
  createEffect(
    () => props.section === "components" && props.selected,
    (item, prior) => {
      if (item === false) return
      const element = props.bindings.find((binding) => binding.target === item)?.element
      if (element) element.dataset.docsPicked = ""
      frame = requestAnimationFrame(() => {
        if (!parent?.isConnected) return
        const panel = item && parent.closest<HTMLElement>(".docs-arrange")
        if (panel) revealPicked(panel)
        if (parent.querySelector("input:focus, textarea:focus, [role=combobox]:focus")) return
        parent.closest(".docs-arrange-body")?.scrollTo({ top: 0 })
        if (item) {
          parent.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true })
        } else if (prior)
          parent.querySelector<HTMLElement>('[data-offset="' + prior.offset + '"]')?.focus()
      })
      return () => {
        cancelAnimationFrame(frame)
        if (element) delete element.dataset.docsPicked
      }
    },
  )
  onCleanup(() => cancelAnimationFrame(frame))

  return (
    <>
      <Show when={props.section === "page"}>
        {model.fields.title ? setting("title", "title") : locked("title")}
        {model.fields.description ? setting("description", "description") : locked("description")}
        <div class="docs-arrange-rule" />
        {visibility("hidden")}
        {model.fields.order ? setting("order", "order") : locked("order")}
        <small>
          {text(
            "Lower numbers come first. An explicit sidebar list takes priority.",
            "数字越小越靠前。侧栏指定了顺序时，以侧栏为准。",
          )}
        </small>
      </Show>
      <Show when={props.section === "layout"}>
        {sidebar()}
        {visibility("toc")}
        {visibility("outlineActions")}
        <small>
          {text(
            "View page hides these controls. New sidebar content and restored sections load after saving.",
            "点“查看页面”可收起面板。切换侧栏或恢复隐藏的区域后，保存即可看到新内容。",
          )}
        </small>
        <LayoutLinks dirty={props.dirty} open={props.editLayout} />
      </Show>
      <Show when={props.section === "components"}>
        <section
          class="docs-arrange-blocks"
          ref={(node) => {
            parent = node
          }}
        >
          <Show
            when={props.selected}
            keyed
            fallback={
              <>
                <Show when={props.bindings.length}>
                  <small>
                    {text(
                      "Select a component on the page or in this list.",
                      "在正文或下方列表中选择组件。",
                    )}
                  </small>
                </Show>
                <For each={model.components}>
                  {(item) => (
                    <Button
                      class="docs-arrange-block"
                      data-offset={item.offset}
                      onClick={() => choose(item)}
                      onPointerEnter={(event) => {
                        if (event.pointerType === "mouse") setHover(item)
                      }}
                      onPointerLeave={() => setHover(undefined)}
                      onFocus={() => setFocused(item)}
                      onBlur={() => setFocused(undefined)}
                      onKeyDown={move}
                    >
                      <div>
                        <strong>{componentName(item)}</strong>
                        <small>
                          {item.component} · {location(item)}
                        </small>
                      </div>
                      <Icon name="arrow" />
                    </Button>
                  )}
                </For>
                <Show when={!model.components.length}>
                  <p>
                    {model.unsupported
                      ? text(
                          "This page uses custom MDX. Edit the component in source.",
                          "此页含有自定义 MDX，请在源码中编辑组件。",
                        )
                      : text("No editable components on this page.", "本页没有可直接配置的组件。")}
                  </p>
                  <small>
                    {text(
                      "In MDX you can adjust callouts, cards, tabs and more.",
                      "MDX 页可调整提示框、卡片、标签页等组件。",
                    )}
                  </small>
                </Show>
              </>
            }
          >
            {(item) => (
              <>
                <div class="docs-studio-row">
                  <Button
                    class="docs-studio-icon"
                    onClick={() => props.select()}
                    aria-label={text("All components", "全部组件")}
                  >
                    <Icon name="back" />
                  </Button>
                  <h3 tabindex={-1}>{item.component}</h3>
                  <small>{location(item)}</small>
                </div>
                <Show when={!props.bindings.some((binding) => binding.target === item)}>
                  <small>
                    {text(
                      "Check this component in the draft preview.",
                      "请在草稿预览中核对该组件。",
                    )}
                  </small>
                </Show>
                {componentFields(item).map((name) =>
                  name === "type"
                    ? calloutType(propKey(item, name))
                    : setting(propKey(item, name), name),
                )}
              </>
            )}
          </Show>
        </section>
      </Show>
    </>
  )
}

import { createEffect, createSignal } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import {
  mountDocumentSurface,
  mountIslandsCaret,
  FormatBar,
  selectionToolbar,
  type EditSource,
  type FormatState,
} from "@docs-sdk-dev/editor/internal/playground"
import "@docs-sdk-dev/editor/editor.css"
import "./playground-editor.css"

function example(zh: boolean) {
  const rows = zh
    ? [
        "## 一份周末路线",
        "从江边出发，沿着老街走到山顶。",
        "",
        "- 带上一瓶水",
        "- 找一家喜欢的咖啡店",
        "",
        "在这里继续写。",
      ]
    : [
        "## A weekend route",
        "Start by the river, then follow the old road up the hill.",
        "",
        "- Pack some water",
        "- Find a good coffee shop",
        "",
        "Keep writing here.",
      ]
  let offset = 0
  const revision = "playground"
  const targets = rows.map((row, index) => {
    const start = offset
    offset += row.length + 1
    const prefix = row.startsWith("## ") ? 3 : row.startsWith("- ") ? 2 : 0
    return {
      line: index + 1,
      range: [start + prefix, start + row.length] as const,
      blockRange: [start, start + row.length] as const,
      value: row.slice(prefix),
    }
  })
  return {
    file: "weekend.md",
    source: rows.join("\n") + "\n",
    revision,
    bodySections: ["body"],
    prose: [{ ...targets[0]!, depth: 2 }, targets[1]!, targets[6]!],
    listItems: [targets[3]!, targets[4]!].map((item) => ({ ...item, syntax: "list" })),
  } satisfies EditSource
}

export function PlaygroundEditor(props: { zh: boolean }) {
  const seed = example(props.zh)
  const [status, setStatus] = createSignal("")
  const [formats, setFormats] = createSignal<FormatState>({})
  let region!: HTMLElement
  let article!: HTMLElement
  let popover!: HTMLDivElement
  let surface: ReturnType<typeof mountDocumentSurface>
  let close: () => void = () => {}
  const stamp = (line: number) => seed.revision + ":" + line

  function reset(focus = false) {
    close()
    setStatus("")
    setFormats({})
    const body = region.cloneNode(true) as HTMLElement
    body.id = "body"
    article.replaceChildren(body)
    const toolbar = selectionToolbar(article, popover)
    surface = mountDocumentSurface(article, seed, {
      change() {},
      notice: setStatus,
      busy: () => false,
      formatState(state) {
        setFormats(state)
        toolbar.schedule()
      },
    })
    const caret = surface && mountIslandsCaret(article, () => {})
    close = () => {
      toolbar.dispose()
      caret?.dispose()
      surface?.dispose()
    }
    if (!surface) setStatus(props.zh ? "暂时无法开启编辑。" : "The editor could not start.")
    if (focus && surface) article.focus()
  }

  createEffect(
    () => undefined,
    () => {
      reset()
      return () => close()
    },
  )

  return (
    <section class="pg-live-editor" aria-label={props.zh ? "编辑器试玩" : "Editor playground"}>
      <div class="pg-bar">
        <strong>{props.zh ? "编辑器试玩" : "Editor playground"}</strong>
        <Button onClick={() => reset(true)}>{props.zh ? "重置示例" : "Reset example"}</Button>
      </div>
      <div class="pg-editor-scroll">
        <p class="pg-editor-hint">
          {props.zh
            ? "直接编辑下面的文章。试试井号加空格、Tab / Shift+Tab，或选中文字。离开即清空。"
            : "Edit the article below. Try # and a space, Tab / Shift+Tab, or select some text. Changes are discarded when you leave."}
        </p>
        <article class="pg-editor-article" ref={article} />
        <output role="status">{status()}</output>
      </div>
      <div hidden>
        <section ref={region}>
          <div class="prose">
            <h2 data-docs-editor-source={stamp(1)}>{seed.prose[0]!.value}</h2>
            <p data-docs-editor-source={stamp(2)}>{seed.prose[1]!.value}</p>
            <ul>
              <li data-docs-editor-source={stamp(4)}>{seed.listItems[0]!.value}</li>
              <li data-docs-editor-source={stamp(5)}>{seed.listItems[1]!.value}</li>
            </ul>
            <p data-docs-editor-source={stamp(7)}>{seed.prose[2]!.value}</p>
          </div>
        </section>
      </div>
      <div class="docs-dev-tools pg-editor-tools">
        <div
          ref={popover}
          popover="manual"
          class="docs-dev-selection-tools docs-dev-edit-popover"
          data-docs-editor-format=""
        >
          <FormatBar
            floating
            state={formats()}
            busy={false}
            toggle={(action) => surface?.toggleFormat(action)}
          />
        </div>
      </div>
    </section>
  )
}

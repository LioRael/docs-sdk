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
        "## 计数器指南",
        "用一个按钮和一段状态实现计数器。",
        "",
        "- 初始化计数状态",
        "- 给按钮绑定点击事件",
        "",
        "在这里继续写。",
      ]
    : [
        "## Counter guide",
        "Start with a button and a piece of state.",
        "",
        "- Initialize the count",
        "- Add a click handler",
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
    file: "counter.md",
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
      <div class="pg-editor-intro">
        <p class="pg-editor-hint">
          {props.zh
            ? "在示例中原位编辑，不会改动左侧源码。"
            : "Edit the example in place. The source pane stays unchanged."}
        </p>
        <Button class="pg-editor-reset" onClick={() => reset(true)}>
          {props.zh ? "重置示例" : "Reset example"}
        </Button>
      </div>
      <article class="pg-editor-article" ref={article} />
      <output role="status">{status()}</output>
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
            text={(english, chinese) => (props.zh ? chinese : english)}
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

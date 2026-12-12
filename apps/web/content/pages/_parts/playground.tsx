import { createEffect, createMemo, createSignal, For, Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Textarea } from "@ui-sdk/solid/textarea"
import { FileInput, FileInputTrigger } from "@ui-sdk/solid/file-input"
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/solid/segmented-control"
import { inferProjectContext } from "@docs-sdk-dev/core/project-context"
import type { Publication } from "./playground-compiler"
import {
  draftURL,
  examples,
  frameworks,
  managers,
  maxInput,
  names,
  readDraft,
  sources,
  views,
  type Framework,
  type Language,
  type Manager,
  type Source,
  type View,
} from "./playground-model"
import "./playground.css"

function Choices<T extends string>(props: {
  label: string
  items: readonly T[]
  value: T
  choose(value: T): void
  labels?: Record<T, string>
}) {
  return (
    <SegmentedControl<T>
      aria-label={props.label}
      value={props.value}
      onValueChange={(next) => next && props.choose(next)}
    >
      {props.items.map((item) => (
        <SegmentedControlItem value={item}>{props.labels?.[item] ?? item}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

function Counter(props: { framework: Framework }) {
  const [count, setCount] = createSignal(0)
  let host!: HTMLDivElement
  const [failed, setFailed] = createSignal(false)
  createEffect(
    () => props.framework,
    (framework) => {
      if (framework !== "react") return
      const lifetime = new AbortController()
      let unmount: (() => void) | undefined
      setFailed(false)
      void import("./playground-react")
        .then(async ({ adapter, ReactCounter }) => {
          if (lifetime.signal.aborted) return
          const instance = await adapter.mount({
            host,
            signal: lifetime.signal,
            children: [],
            inline: false,
            props: {},
            module: ReactCounter,
          })
          if (lifetime.signal.aborted) instance.dispose()
          else unmount = () => instance.dispose()
        })
        .catch(() => {
          if (!lifetime.signal.aborted) setFailed(true)
        })
      return () => {
        lifetime.abort()
        unmount?.()
      }
    },
  )
  return (
    <div class="pg-counter">
      <Show when={props.framework === "solid"}>
        <Button onClick={() => setCount((n) => n + 1)}>Solid · +1 · {count()}</Button>
      </Show>
      <div ref={host} hidden={props.framework !== "react"} />
      <Show when={failed() && props.framework === "react"}>React unavailable</Show>
    </div>
  )
}

// A shared draft must not make requests, activate custom elements or target the surrounding page.
function inertPreview(html: string) {
  const fragment = document.createElement("template")
  fragment.innerHTML = html
  for (const element of fragment.content.querySelectorAll("*")) {
    if (
      !/^(H[1-6]|P|STRONG|EM|DEL|PRE|CODE|UL|OL|LI|HR|BR|BLOCKQUOTE|TABLE|THEAD|TBODY|TD|TH|TR)$/.test(
        element.tagName,
      ) ||
      element.namespaceURI !== "http://www.w3.org/1999/xhtml"
    ) {
      element.replaceWith(element.textContent ?? "")
    } else {
      for (const name of element.getAttributeNames()) element.removeAttribute(name)
    }
  }
  return fragment.innerHTML
}

export function Playground(props: { language: Language }) {
  const zh = props.language === "zh-CN"
  const home = zh ? "/zh-CN/" : "/"
  const initial = examples(props.language)
  const [source, setSource] = createSignal<Source>("markdown")
  const [drafts, setDrafts] = createSignal(initial)
  const [view, setView] = createSignal<View>("preview")
  const [framework, setFramework] = createSignal<Framework>("solid")
  const [manager, setManager] = createSignal<Manager>("npm")
  const [note, setNote] = createSignal("")
  const [fallback, setFallback] = createSignal("")
  const [failure, setFailure] = createSignal("")
  const [ready, setReady] = createSignal(false)
  const [embed, setEmbed] = createSignal(false)
  const [result, setResult] = createSignal<Publication>()
  const [busy, setBusy] = createSignal(false)
  const text = () => drafts()[source()]
  const draft = createMemo(() => ({
    source: source(),
    text: text(),
    framework: framework(),
    packageManager: manager(),
  }))

  createEffect(
    () => undefined,
    () => {
      setEmbed(window.self !== window.top)
      const restore = () => {
        try {
          const input = readDraft(new URL(location.href), initial)
          setSource(input.source)
          setDrafts((previous) => ({ ...previous, [input.source]: input.text }))
          setFramework(input.framework)
          setManager(input.packageManager)
          setView(input.view)
        } catch {
          setNote(zh ? "无法打开分享链接。" : "Could not read the shared draft.")
        }
        setReady(true)
      }
      restore()
      window.addEventListener("hashchange", restore)
      return () => window.removeEventListener("hashchange", restore)
    },
  )

  createEffect(
    () => (ready() ? draft() : undefined),
    (input) => {
      if (!input) return
      let current = true
      setFailure("")
      setFallback("")
      setBusy(true)
      const timer = setTimeout(() => {
        void import("./playground-compiler")
          .then(({ compile }) => compile(input, props.language))
          .then((next) => {
            if (!current) return
            setResult(next)
            setBusy(false)
          })
          .catch((error) => {
            if (!current) return
            setResult(undefined)
            setFailure(error instanceof Error ? error.message : String(error))
            setBusy(false)
          })
      }, 120)
      return () => {
        current = false
        clearTimeout(timer)
      }
    },
  )

  function update(text: string) {
    setDrafts((prev) => ({ ...prev, [source()]: text }))
    setNote("")
  }

  async function inspect(file: File) {
    try {
      const { context } = inferProjectContext(JSON.parse(await file.text()))
      const host = frameworks.find((item) => item === context.framework)
      const pm = managers.find((item) => item === context.packageManager)
      if (host) setFramework(host)
      if (pm) setManager(pm)
      setNote(
        host
          ? zh
            ? "已从本地项目读取偏好。"
            : "Read preferences from the local project."
          : zh
            ? "未识别到唯一支持的框架，请手动选择。"
            : "Choose a framework manually. No single supported match found.",
      )
    } catch {
      setNote(zh ? "请选择有效的 package.json。" : "Choose a valid package.json file.")
    }
  }

  async function share() {
    const link = draftURL(new URL(location.href), draft(), view())
    try {
      await navigator.clipboard.writeText(link)
      setNote(zh ? "已复制包含当前草稿的链接。" : "Copied a link to the active draft.")
    } catch {
      setFallback(link)
      setNote(zh ? "复制下方的链接。" : "Copy the link below.")
    }
  }

  async function download() {
    const output = result()
    if (!output || busy()) return
    const input = draft()
    try {
      const { starter } = await import("./playground-compiler")
      const bytes = await starter(input, output)
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/zip" }),
      )
      const link = document.createElement("a")
      link.href = url
      link.download = "docs-playground.zip"
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      setNote(zh ? "无法打包项目。" : "Could not prepare the starter.")
    }
  }

  return (
    <div class="docs-playground" data-embedded={embed() ? "true" : "false"}>
      <header class="pg-header">
        <a href={home}>
          <img src="/favicon.svg" width="22" height="22" alt="" />
          Docs SDK
        </a>
        <h1>{zh ? "在线演练" : "Playground"}</h1>
        <a href={home + "get-started/installation/"}>{zh ? "安装指南" : "Installation"} ↗</a>
      </header>
      <div class="pg-actions">
        <div>
          <Choices
            label={zh ? "框架" : "Framework"}
            items={frameworks}
            labels={names}
            value={framework()}
            choose={setFramework}
          />
          <Choices
            label={zh ? "包管理器" : "Package manager"}
            items={managers}
            value={manager()}
            choose={setManager}
          />
        </div>
        <div>
          <FileInput
            accept={[".json"]}
            maxSize={512000}
            value={[]}
            onValueChange={(files) => {
              if (files[0]) void inspect(files[0])
            }}
            onReject={() =>
              setNote(zh ? "请选择小于 500 KB 的 JSON 文件。" : "Choose a JSON file up to 500 KB.")
            }
          >
            <FileInputTrigger title={zh ? "仅在此浏览器内读取" : "Read only in this browser"}>
              {zh ? "导入" : "Import"} package.json
            </FileInputTrigger>
          </FileInput>
          <Button onClick={share}>{zh ? "分享草稿" : "Share draft"}</Button>
          <Button class="pg-primary" disabled={busy() || !result()} onClick={download}>
            {zh ? "下载项目" : "Download starter"} ↓
          </Button>
        </div>
      </div>
      <div class="pg-panes">
        <section class="pg-source">
          <div class="pg-bar">
            <Choices
              label={zh ? "源格式" : "Source format"}
              items={sources}
              labels={{ markdown: "Markdown", json: "JSON", template: zh ? "模板" : "Template" }}
              value={source()}
              choose={setSource}
            />
            <Button onClick={() => update(initial[source()])}>{zh ? "重置" : "Reset"}</Button>
          </div>
          <Textarea
            aria-label={zh ? "源内容" : "Source text"}
            spellcheck={false}
            autocapitalize="off"
            value={text()}
            maxlength={maxInput}
            onValueChange={update}
          />
        </section>
        <section class="pg-output" aria-label={zh ? "编译结果" : "Compiler output"}>
          <div class="pg-bar">
            <Choices
              label={zh ? "输出视图" : "Output view"}
              items={views}
              labels={{
                preview: zh ? "预览" : "Preview",
                agent: "Agent",
                semantic: zh ? "语义" : "Semantic",
              }}
              value={view()}
              choose={setView}
            />
          </div>
          <div class="pg-scroll" aria-busy={busy() ? "true" : "false"}>
            <Show when={!ready()}>
              <p>
                {zh
                  ? "启用 JavaScript 来编辑和编译文档。"
                  : "Enable JavaScript to edit and compile documents."}
              </p>
              <pre>{initial.markdown}</pre>
            </Show>
            <Show when={failure()}>
              <p role="alert">{failure()}</p>
            </Show>
            <Show when={result()}>
              {(output) => (
                <Show when={view() !== "semantic"} fallback={<pre>{output().semantic}</pre>}>
                  <For each={output().pages}>
                    {(page) => (
                      <Show when={view() === "preview"} fallback={<pre>{page.markdown}</pre>}>
                        <article>
                          <h2>{page.title}</h2>
                          <div innerHTML={inertPreview(page.html)} />
                        </article>
                      </Show>
                    )}
                  </For>
                </Show>
              )}
            </Show>
            <Show when={view() === "preview" && source() !== "template" && !failure()}>
              <Counter framework={framework()} />
            </Show>
          </div>
        </section>
      </div>
      <footer>
        <span>
          {zh
            ? "项目文件只在本机读取。分享链接包含当前草稿和选项。"
            : "Project files stay local. Shared links include the active draft and preferences."}
        </span>
        <output>{note()}</output>
      </footer>
      <Show when={fallback()}>
        <Textarea readonly aria-label={zh ? "分享链接" : "Share link"} value={fallback()} />
      </Show>
    </div>
  )
}

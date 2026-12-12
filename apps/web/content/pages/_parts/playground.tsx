import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Textarea } from "@ui-sdk/solid/textarea"
import { FileInput, FileInputTrigger } from "@ui-sdk/solid/file-input"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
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

const icons = {
  check: "M4 12l5 5L20 6",
  reset: "M3 5v6h6M3 11a9 9 0 1 1 2.6 7.4",
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  download: "M12 3v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8",
  open: "M5 19 19 5M6 5h13v13",
  copy: "M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2ZM4 15q-1 0-1-2V5q0-2 2-2h8q2 0 2 2",
}

function Icon(props: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={icons[props.name]} />
    </svg>
  )
}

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
      <SegmentedControlIndicator />
      {props.items.map((item) => (
        <SegmentedControlItem value={item}>{props.labels?.[item] ?? item}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

// Keep editing native. Only the non-interactive mirror paints line numbers and bindings.
function SourceEditor(props: { label: string; value: string; update: (value: string) => void }) {
  let mirror!: HTMLPreElement
  return (
    <div class="pg-editor">
      <pre ref={mirror} aria-hidden="true" data-highlighted="">
        <For each={props.value.split("\n")}>
          {(line) => (
            <span class="pg-line">
              {line
                .split(/(\{\{[\w.]+\}\}|^#{1,6}(?= )|"(?:[^"\\]|\\.)*"(?=\s*:))/g)
                .map((part, i) =>
                  i % 2 ? (
                    <span data-docs-token={part.startsWith("{") ? "0" : "4"}>{part}</span>
                  ) : (
                    part
                  ),
                )}
            </span>
          )}
        </For>
      </pre>
      <Textarea
        aria-label={props.label}
        spellcheck={false}
        autocapitalize="off"
        autocorrect="off"
        value={props.value}
        maxlength={maxInput}
        onValueChange={props.update}
        onScroll={(event) => {
          mirror.scrollTop = event.currentTarget.scrollTop
        }}
      />
    </div>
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
function inertPreview(html: string, install: string) {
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
  for (const paragraph of fragment.content.querySelectorAll("p")) {
    if (paragraph.textContent !== install) continue
    const block = document.createElement("pre")
    block.textContent = install
    paragraph.replaceWith(block)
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

  const [copied, setCopied] = createSignal(false)
  let copyTimer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(copyTimer))
  const copyLabel = () =>
    view() === "semantic"
      ? zh
        ? "复制 JSON"
        : "Copy JSON"
      : zh
        ? "复制 Markdown"
        : "Copy Markdown"

  async function copyOutput() {
    const output = result()
    if (!output) return
    const content =
      view() === "semantic" ? output.semantic : output.pages.map((page) => page.markdown).join("\n")
    try {
      await navigator.clipboard.writeText(content)
      clearTimeout(copyTimer)
      setCopied(true)
      copyTimer = setTimeout(() => setCopied(false), 1600)
    } catch {
      setNote(
        zh
          ? "无法访问剪贴板，请手动复制。"
          : "Clipboard unavailable. Select the output to copy it.",
      )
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
      <aside class="pg-rail">
        <header class="pg-header">
          <a href={home} aria-label="Docs SDK" target={embed() ? "_top" : undefined}>
            <img src="/favicon.svg" width="24" height="24" alt="" />
            <span>Docs SDK</span>
          </a>
          <h1>{zh ? "在线演练" : "Playground"}</h1>
        </header>
        <div class="pg-context">
          <div>
            <span>{zh ? "框架" : "Framework"}</span>
            <Choices
              label={zh ? "框架" : "Framework"}
              items={frameworks}
              labels={names}
              value={framework()}
              choose={setFramework}
            />
          </div>
          <div>
            <span>{zh ? "包管理器" : "Package manager"}</span>
            <Choices
              label={zh ? "包管理器" : "Package manager"}
              items={managers}
              value={manager()}
              choose={setManager}
            />
          </div>
        </div>
        <div class="pg-actions">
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
            <FileInputTrigger
              aria-label={zh ? "导入 package.json" : "Import package.json"}
              title={zh ? "仅在此浏览器内读取" : "Read only in this browser"}
            >
              <Icon name="upload" />
              <span>{zh ? "导入" : "Import"} package.json</span>
            </FileInputTrigger>
          </FileInput>
          <Button
            onClick={share}
            aria-label={zh ? "分享草稿" : "Share draft"}
            title={zh ? "分享草稿" : "Share draft"}
          >
            <Icon name="link" />
            <span>{zh ? "分享草稿" : "Share draft"}</span>
          </Button>
          <Button
            disabled={busy() || !result()}
            onClick={download}
            aria-label={zh ? "下载项目" : "Download starter"}
            title={zh ? "下载项目" : "Download starter"}
          >
            <Icon name="download" />
            <span>{zh ? "下载项目" : "Download starter"}</span>
          </Button>
        </div>
        <output>{note()}</output>
        <Show when={fallback()}>
          <Textarea readonly aria-label={zh ? "分享链接" : "Share link"} value={fallback()} />
        </Show>
        <footer>
          <p>
            {zh
              ? "项目文件只在本机读取。分享链接包含当前草稿和选项。"
              : "Project files stay local. Shared links include the active draft and preferences."}
          </p>
          <a
            href={home + "get-started/installation/"}
            target={embed() ? "_top" : undefined}
            title={zh ? "安装指南" : "Installation"}
            aria-label={zh ? "安装指南" : "Installation"}
          >
            <span>{zh ? "安装指南" : "Installation"}</span>
            <Icon name="open" />
          </a>
        </footer>
      </aside>
      <section class="pg-source">
        <div class="pg-bar">
          <Choices
            label={zh ? "源格式" : "Source format"}
            items={sources}
            labels={{ markdown: "Markdown", json: "JSON", template: zh ? "模板" : "Template" }}
            value={source()}
            choose={setSource}
          />
          <Button
            aria-label={zh ? "重置" : "Reset"}
            title={zh ? "重置" : "Reset"}
            onClick={() => update(initial[source()])}
          >
            <Icon name="reset" />
          </Button>
        </div>
        <SourceEditor label={zh ? "源内容" : "Source text"} value={text()} update={update} />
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
          <Button
            disabled={!result() || busy()}
            onClick={copyOutput}
            aria-label={copied() ? (zh ? "已复制" : "Copied") : copyLabel()}
            title={copyLabel()}
          >
            <Icon name={copied() ? "check" : "copy"} />
          </Button>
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
                      <article class="prose">
                        <h2 class="pg-title">{page.title}</h2>
                        <div innerHTML={inertPreview(page.html, output().install)} />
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
  )
}

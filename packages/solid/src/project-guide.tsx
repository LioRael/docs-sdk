import { createMemo, createSignal, For, Show, onCleanup, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { FileInput, FileInputTrigger } from "@ui-sdk/solid/file-input"
import {
  Select,
  SelectContent,
  SelectLabel,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import {
  adaptProject,
  guidePackages,
  projectGuideURL,
  type ProjectGuide,
  type ProjectReading,
} from "@docs-sdk-dev/core/adaptive"
import { inferProjectContext, type ProjectContext } from "@docs-sdk-dev/core/project-context"
import { SegmentedControl } from "./segmented-control.js"
import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"

/** In-memory state for hosts that replace an article when Context changes. Never holds the file. */
export interface ProjectGuideDraft {
  profile?: ProjectContext
  host: string
  manager: string
  applied: boolean
}

export interface ProjectGuidePickerProps {
  initial?: ProjectGuideDraft
  onDispose?(draft: ProjectGuideDraft): void
  guides: readonly ProjectGuide[]
  /** Each option explicitly replaces the inferred host. Omitting a choice keeps detection active. */
  hosts?: readonly { label: string; context: Record<string, string> }[]
  locale?: "en" | "zh-CN"
  /** A reader can follow this page to resolve a version conflict. */
  upgrade?: string
  verify?: string
  /** Return an action only for selections the current document supports. */
  apply?(reading: ProjectReading): (() => void) | undefined
}

const managers = ["npm", "pnpm", "yarn", "bun"] as const

/** Match a local manifest to a guide. The reader chooses whether to follow the link or apply preferences. */
export function ProjectGuidePicker(props: ProjectGuidePickerProps) {
  const zh = () => props.locale === "zh-CN"
  const initial = untrack(() => props.initial)
  const [profile, setProfile] = createSignal<ProjectContext | undefined>(initial?.profile)
  const [host, setHost] = createSignal(initial?.host ?? "")
  const [manager, setManager] = createSignal(initial?.manager ?? "")
  const [error, setError] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  const [notice, setNotice] = createSignal<"applied" | "failed" | undefined>(
    initial?.applied ? "applied" : undefined,
  )
  let generation = 0
  onCleanup(() => {
    generation++
    props.onDispose?.({
      profile: profile(),
      host: host(),
      manager: manager(),
      applied: notice() === "applied",
    })
  })
  const selection = () => props.hosts?.find((item) => item.label === host())?.context
  const reading = createMemo(() =>
    adaptProject(profile() ?? { context: {}, dependencies: {}, warnings: [] }, props.guides, {
      ...selection(),
      ...(manager() && { packageManager: manager() }),
    }),
  )
  const action = createMemo(() => props.apply?.(reading()))
  const status = () =>
    zh()
      ? {
          match: "符合要求",
          conflict: "版本不兼容",
          review: "需核对实际版本",
          unmatched: "请选择宿主",
        }
      : {
          match: "Requirements met",
          conflict: "Version conflict",
          review: "Verify the installed versions",
          unmatched: "Choose a host",
        }
  const sources = () =>
    zh()
      ? { installed: "已安装", declared: "声明", unresolved: "无法判断", missing: "未声明" }
      : {
          installed: "Installed",
          declared: "Declared",
          unresolved: "Unknown version",
          missing: "Missing",
        }
  const choices = createMemo(() => [
    { value: "", label: zh() ? "自动识别" : "Detect from file" },
    ...(props.hosts ?? []).map(({ label }) => ({ label, value: label })),
  ])
  function reset(failed = false) {
    generation++
    setNotice(undefined)
    setProfile(undefined)
    setHost("")
    setManager("")
    setError(failed)
    setBusy(false)
  }
  async function inspect(file: File) {
    reset()
    const request = generation
    setBusy(true)
    try {
      const text = await file.text()
      if (request !== generation) return
      const next = inferProjectContext(JSON.parse(text), guidePackages(props.guides))
      setProfile(next)
      setBusy(false)
    } catch {
      if (request === generation) reset(true)
    }
  }
  return (
    <section
      class="docs-project-guide"
      aria-label={zh() ? "匹配项目指南" : "Match a project"}
      aria-busy={busy() ? "true" : "false"}
    >
      <div class="project-import">
        <FileInput
          accept={[".json"]}
          maxSize={2 ** 20}
          value={[]}
          onValueChange={(files) => {
            if (files[0]) void inspect(files[0])
          }}
          onReject={() => reset(true)}
        >
          <FileInputTrigger>{zh() ? "选择 package.json" : "Choose package.json"}</FileInputTrigger>
        </FileInput>
        <span>{zh() ? "文件仅在当前页面读取。" : "The file stays on this page."}</span>
        <Show when={profile() || error() || busy() || host() || manager()}>
          <Button onClick={() => reset()}>{zh() ? "清除" : "Reset"}</Button>
        </Show>
      </div>
      <Show when={error()}>
        <span role="alert">
          {zh()
            ? "请选择不超过 1 MiB 的有效 package.json 文件。"
            : "Choose a valid package.json file up to 1 MiB."}
        </span>
      </Show>
      <div class="project-choices">
        <Show when={props.hosts?.length}>
          <div>
            <Select
              items={choices()}
              value={host()}
              onValueChange={(value) => {
                setHost(value ?? "")
                setNotice(undefined)
              }}
            >
              <SelectLabel>{zh() ? "应用宿主" : "Application host"}</SelectLabel>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent class="docs-control-menu docs-project-menu">
                <SelectList />
              </SelectContent>
            </Select>
          </div>
        </Show>
        <div>
          <span>{zh() ? "包管理器" : "Package manager"}</span>
          <SegmentedControl.Root
            aria-label={zh() ? "包管理器" : "Package manager"}
            value={reading().context.packageManager ?? ""}
            onValueChange={(item) => {
              setManager(item ?? "")
              setNotice(undefined)
            }}
          >
            {managers.map((name) => (
              <SegmentedControl.Item value={name}>{name}</SegmentedControl.Item>
            ))}
          </SegmentedControl.Root>
        </div>
      </div>
      <div aria-live="polite" class="project-match">
        <Show when={profile() && !reading().guide}>
          <span>
            {zh() ? "未识别出唯一宿主，请手动选择。" : "No single host matched. Choose one above."}
          </span>
        </Show>
        <Show when={reading().guide}>
          {(guide) => (
            <>
              <a href={projectGuideURL(guide().href, reading().context)}>
                {guide().title} <span aria-hidden="true">→</span>
              </a>
              <Show when={guide().description}>
                <span>{guide().description}</span>
              </Show>
              <Show when={reading().checks.length}>
                <details open={reading().status !== "match"}>
                  <summary data-status={reading().status}>
                    {status()[reading().status]} · {reading().checks.length}
                  </summary>
                  <For each={reading().checks}>
                    {(check) => (
                      <div class="project-check" data-status={check.status}>
                        <strong>{check.package}</strong>
                        <span>
                          {sources()[check.source]} {check.observed}
                        </span>
                        <span>
                          {zh() ? "需要" : "Requires"} {check.required}
                        </span>
                        <span>{status()[check.status]}</span>
                      </div>
                    )}
                  </For>
                </details>
              </Show>
              <Show when={reading().status === "conflict" && props.upgrade}>
                {(href) => (
                  <a href={projectGuideURL(href(), reading().context)}>
                    {zh() ? "查看升级步骤" : "Review upgrade steps"} →
                  </a>
                )}
              </Show>
              <Show when={reading().status === "review"}>
                <span>
                  {props.verify ??
                    (zh()
                      ? "请用包管理器核对本地安装的版本。"
                      : "Check the installed versions with your package manager.")}
                </span>
              </Show>
              <Show when={reading().command}>
                {(command) => (
                  <div class="project-install">
                    <code>{command()}</code>
                    <CopyCodeIcon
                      label={zh() ? "复制安装命令" : "Copy install command"}
                      text={command()}
                      copied={zh() ? "已复制" : "Copied"}
                      failed={zh() ? "复制失败" : "Copy failed"}
                    />
                  </div>
                )}
              </Show>
              <Show when={action()}>
                {(apply) => (
                  <div class="project-apply">
                    <Button
                      onClick={() => {
                        try {
                          apply()()
                          setNotice("applied")
                        } catch {
                          setNotice("failed")
                        }
                      }}
                    >
                      {zh() ? "应用到本页示例" : "Apply to examples"}
                    </Button>
                    <Show when={notice()}>
                      <span>
                        {notice() === "failed"
                          ? zh()
                            ? "该选项不可用，请使用指南链接。"
                            : "Unavailable here. Open the guide instead."
                          : zh()
                            ? "已更新阅读偏好。"
                            : "Reading preferences updated."}
                      </span>
                    </Show>
                  </div>
                )}
              </Show>
            </>
          )}
        </Show>
      </div>
    </section>
  )
}

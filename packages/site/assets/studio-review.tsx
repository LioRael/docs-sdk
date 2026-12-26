import { DetailDialog } from "./studio-detail.tsx"
import { createMemo, createSignal, For, Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@ui-sdk/solid/scroll-area"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { text, Icon } from "./studio-elements.tsx"
import { Textarea } from "@ui-sdk/solid/textarea"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
  DialogTrigger,
  DialogBackdrop,
} from "@ui-sdk/solid/dialog"
import type {
  AutopilotReview,
  AutopilotSummary,
  AutopilotFinding,
  AutopilotCodeChange,
} from "@docs-sdk-dev/node/internal/authoring"
import {
  Check,
  Choice,
  Confirm,
  download,
  FileDiff,
  Search,
  TextField,
  titles,
  type Settings,
  type View,
} from "./studio-controls.tsx"
import type { Page } from "./workbench-editor.tsx"
import { editionName, firstEdition, type ReviewTask } from "./studio-tasks.ts"

export const time = (stamp: string) =>
  new Date(stamp).toLocaleString(document.documentElement.lang || undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
const state = (run: AutopilotReview | AutopilotSummary) =>
  run.state === "planned" ? run.status : run.state

function stateLabel(run: AutopilotReview | AutopilotSummary) {
  return {
    clear: text("Passed", "已通过"),
    review: text("Needs review", "待审阅"),
    ready: text("Ready", "待应用"),
    fail: text("Failed", "未通过"),
    applied: text("Applied", "已应用"),
    reverted: text("Reverted", "已撤销"),
    pending: text("Pending", "处理中"),
  }[state(run)]
}

export function RunDialog(props: {
  settings: Settings
  busy: boolean
  start(params: unknown): void
}) {
  const [open, setOpen] = createSignal(false)
  const [task, setTask] = createSignal("")
  const [since, setSince] = createSignal("")
  const [repo, setRepo] = createSignal("")
  const [insights, setInsights] = createSignal("")
  const [agent, useAgent] = createSignal(false)
  const [execute, enableChecks] = createSignal(false)
  const [examples, verifyExamples] = createSignal(false)
  function start() {
    setOpen(false)
    props.start({
      ...(task().trim() && { request: task().trim() }),
      ...(since().trim() && { since: since().trim() }),
      ...(repo() && { code: [repo()] }),
      ...(insights().trim() && { insights: insights().trim() }),
      ...(agent() && { agent: true }),
      ...((execute() || examples()) && { allowExecute: true }),
      ...(examples() && { examples: true }),
    })
  }
  return (
    <Dialog
      open={open()}
      onOpenChange={(next) => {
        // A prior run (including a cancelled one) grants no permissions to the next.
        if (next) {
          useAgent(false)
          enableChecks(false)
          verifyExamples(false)
        }
        setOpen(next)
      }}
    >
      <DialogTrigger data-variant="solid" disabled={props.busy}>
        <Icon name="play" />
        {text("New run", "新建审阅")}
      </DialogTrigger>
      <DialogBackdrop class="docs-studio-backdrop" />
      <DialogContent class="docs-studio docs-studio-run">
        <div class="docs-studio-stack">
          <DialogTitle>{text("Run Autopilot", "运行 Autopilot")}</DialogTitle>
          <DialogDescription>
            {text(
              "Review saved files locally. You can apply the reviewed changes afterward.",
              "检查已保存的文件。审阅结果保留在本机，确认后才会写入修改。",
            )}
          </DialogDescription>
          <Field>
            <FieldLabel>{text("Request", "审阅要求")}</FieldLabel>
            <Textarea
              value={task()}
              onValueChange={setTask}
              placeholder={text("What should we check?", "例如，检查新版安装说明")}
            />
          </Field>
          <TextField
            label={text("Git baseline", "Git 比较基准")}
            value={since()}
            change={setSince}
            placeholder={text("Tag or commit, e.g. HEAD^", "标签或提交，如 HEAD^")}
          />
          <Choice
            label={text("Code source", "代码来源")}
            value={repo()}
            change={setRepo}
            items={[
              {
                value: "",
                label: since().trim()
                  ? text("Changes in this project", "本项目的变更")
                  : text("Documentation only", "仅文档"),
              },
              {
                value: ".",
                label: since().trim()
                  ? text("This project", "本项目")
                  : text("Inventory this project", "扫描本项目"),
              },
              ...props.settings.repositories
                .filter((value) => value !== ".")
                .map((value) => ({ value, label: value })),
            ]}
          />
          <Show when={props.settings.mode === "sdk"}>
            <TextField
              label={text("Insights file", "读者反馈文件")}
              value={insights()}
              change={setInsights}
              placeholder={text("e.g. insights.json", "例如 insights.json")}
            />
          </Show>
          <Show when={props.settings.permissions.checks}>
            <Show when={!!props.settings.checks}>
              <Check
                label={text("Run configured project checks", "执行已配置的项目检查")}
                checked={execute()}
                change={enableChecks}
              />
            </Show>
            <Show when={props.settings.mode === "sdk"}>
              <Check
                label={text(
                  "Verify current examples and run configured checks",
                  "验证当前示例并执行项目检查",
                )}
                checked={examples()}
                change={verifyExamples}
              />
            </Show>
          </Show>
          <Show when={props.settings.permissions.agent}>
            <Check
              label={text(
                "Send selected pages and evidence to " + props.settings.provider,
                "将选中的页面和依据发送给 " + props.settings.provider,
              )}
              checked={agent()}
              change={useAgent}
            />
          </Show>
          <div class="docs-studio-actions">
            <DialogClose>{text("Cancel", "取消")}</DialogClose>
            <Button
              data-variant="solid"
              data-agent-confirm={
                agent() || execute() || examples()
                  ? "Invokes the selected local commands or agent"
                  : undefined
              }
              disabled={props.busy}
              onClick={start}
            >
              {text("Start review", "开始审阅")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function Runs(props: {
  items: AutopilotSummary[]
  active?: string
  busy: boolean
  open(id: string): void
}) {
  return (
    <ScrollArea class="docs-studio-list">
      <ScrollAreaViewport
        class="docs-studio-history"
        role="region"
        aria-label={text("Review history", "审阅记录")}
      >
        <ScrollAreaContent>
          <For
            each={props.items}
            fallback={
              <div class="docs-studio-empty">
                <Icon name="history" />
                <strong>{text("No review history", "还没有审阅记录")}</strong>
                <p>
                  {text(
                    "Run a check in Review to see the results here.",
                    "在「审阅」中运行检查，即可在这里查看记录。",
                  )}
                </p>
              </div>
            }
          >
            {(run) => (
              <Button
                class="docs-studio-open-review"
                disabled={props.busy}
                onClick={() => props.open(run.review)}
                aria-current={props.active === run.review ? "true" : undefined}
                aria-label={text(
                  "Open review " +
                    run.review.slice(0, 10) +
                    " · " +
                    (run.request || time(run.at)) +
                    " · " +
                    stateLabel(run),
                  "打开审阅 " +
                    run.review.slice(0, 10) +
                    " · " +
                    (run.request || time(run.at)) +
                    " · " +
                    stateLabel(run),
                )}
              >
                <span>
                  <span class="docs-studio-inline">
                    <strong>{run.request || time(run.at)}</strong>
                    <span class="docs-studio-status" data-status={state(run)}>
                      {stateLabel(run)}
                    </span>
                  </span>
                  <small>
                    {run.request && time(run.at) + " · "}
                    {text(
                      `${run.findings} ${run.findings === 1 ? "finding" : "findings"}`,
                      `${run.findings} 条结果`,
                    )}
                    {run.files
                      ? " · " +
                        text(
                          `${run.files} ${run.files === 1 ? "file" : "files"}`,
                          `${run.files} 个文件`,
                        )
                      : ""}{" "}
                    · <code>{run.review.slice(0, 10)}</code>
                  </small>
                </span>
                <Icon name={props.active === run.review ? "check" : "arrow"} />
              </Button>
            )}
          </For>
        </ScrollAreaContent>
      </ScrollAreaViewport>
    </ScrollArea>
  )
}

function checkName(name: string) {
  const names: Record<string, string> = {
    "Semantic comparison": "语义对比",
    "SDK diagnostics": "SDK 诊断",
    "Markdown links": "Markdown 链接",
    "Current examples": "当前示例",
    "Project checks": "项目检查",
  }
  return text(name, names[name] ?? name.replace(/^Project check (\d+)$/, "项目检查 $1"))
}

function checkDetail(detail: string) {
  if (detail === "complete") return text("Full coverage", "已覆盖全部变更")
  if (detail === "conservative") return text("Conservative estimate", "已扩大检查范围")
  if (detail === "Review configured commands, then use --allow-execute.")
    return text(detail, "请先核对配置的命令，然后使用 --allow-execute 重启 Studio。")
  return text(
    detail,
    detail.replace(/^(\d+) errors$/, "$1 个错误").replace(/^(\d+) examples$/, "$1 个示例"),
  )
}

export function Checks(props: { run: AutopilotReview }) {
  return (
    <div class="docs-studio-item-list">
      <For each={props.run.checks}>
        {(check) => (
          <div class="docs-studio-item">
            <div>
              <strong>{checkName(check.name)}</strong>
              <Show when={check.detail}>{(detail) => <small>{checkDetail(detail())}</small>}</Show>
            </div>
            <span class="docs-studio-status" data-status={check.status}>
              {text(check.status, { pass: "通过", fail: "失败", skipped: "已跳过" }[check.status])}
            </span>
          </div>
        )}
      </For>
      <Show when={props.run.agent}>
        {(agent) => (
          <div class="docs-studio-item">
            <div>
              <strong>
                {agent().provider} ·{" "}
                {text(`${agent().attempts} attempts`, `尝试 ${agent().attempts} 次`)}
              </strong>
              <small>
                {agent().bytes.toLocaleString()} {text("input bytes", "输入字节")}
                {agent().tokens !== undefined && " · " + agent().tokens + " tokens"} ·{" "}
                {text(
                  `${agent().omittedPages} pages omitted`,
                  `省略 ${agent().omittedPages} 个页面`,
                )}
              </small>
              <p>{agent().summary}</p>
              <strong>
                {text("Pages sent", "已发送页面")} ({agent().sources.length})
              </strong>
              <Show when={agent().sources.length}>
                <pre>{agent().sources.join("\n")}</pre>
              </Show>
            </div>
          </div>
        )}
      </Show>
    </div>
  )
}

export function Evidence(props: { change: AutopilotCodeChange }) {
  return (
    <section class="docs-studio-evidence">
      <strong>{props.change.name}</strong>
      <small>
        {props.change.repository}/{props.change.file}:{props.change.line}
      </small>
      <Show when={props.change.before !== undefined}>
        <pre data-change="remove">− {props.change.before}</pre>
      </Show>
      <Show when={props.change.after !== undefined}>
        <pre data-change="add">+ {props.change.after}</pre>
      </Show>
    </section>
  )
}
const findingKinds = {
  contract: "契约",
  translation: "翻译",
  diagnostic: "诊断",
  impact: "变更影响",
  coverage: "覆盖情况",
  reference: "引用",
  feedback: "读者反馈",
  request: "审阅要求",
  example: "示例",
  link: "链接",
  question: "问题",
}
const filteredKinds: Partial<Record<View, AutopilotFinding["kind"][]>> = {
  coverage: ["coverage", "reference", "contract", "impact"],
  examples: ["example"],
  translations: ["translation"],
  insights: ["feedback"],
}

function message(item: AutopilotFinding, change?: AutopilotCodeChange) {
  if (!change) return item.message
  const { name, before, after, kind } = change
  if (item.kind === "coverage" && before === undefined)
    return text(item.message, "所选页面未提及 " + name + "。请确认是否需要补充说明。")
  if (item.kind !== "reference") return item.message
  if (kind === "version" && before && after)
    return text(
      item.message,
      "安装示例中的 " + name + " 从 " + before + " 更新到了 " + after + "。请确认新版本已发布。",
    )
  const label = { version: "版本", engine: "运行环境要求", declaration: "声明", endpoint: "接口" }[
    kind
  ]
  return text(
    item.message,
    name + " 的" + label + (after === undefined ? "已移除" : "已变更") + "，请核对此处的说明。",
  )
}

const batch = 50
export function Findings(props: {
  view: View
  run: AutopilotReview
  tasks: ReviewTask[]
  review(task: ReviewTask): void
  edit(page: Page, line?: number): void
  source(page: Page, trigger: HTMLElement, line?: number): void
}) {
  const [term, setTerm] = createSignal("")
  const [severity, setSeverity] = createSignal("all")
  const [limit, setLimit] = createSignal(batch)
  let results: HTMLDivElement | undefined
  const matches = createMemo(() => {
    const query = term().trim().toLowerCase()
    const kinds = filteredKinds[props.view]
    const order = { error: 0, warning: 1, info: 2 }
    return props.tasks
      .filter(
        ({ item, change, editions }) =>
          (!kinds || kinds.includes(item.kind)) &&
          (!query ||
            [
              item.message,
              message(item, change),
              item.file,
              item.target,
              item.code,
              item.kind,
              findingKinds[item.kind],
              change?.file,
              change?.name,
              ...editions.flatMap(({ page }) => [
                page.file,
                page.title,
                page.identity.dimensions.locale,
              ]),
            ]
              .join(" ")
              .toLowerCase()
              .includes(query)),
      )
      .sort(
        (a, b) =>
          Number(a.confirmed) - Number(b.confirmed) ||
          order[a.item.severity] - order[b.item.severity],
      )
  })
  const items = createMemo(() =>
    matches().filter(({ item, confirmed }) =>
      confirmed ? severity() === "confirmed" : severity() === "all" || item.severity === severity(),
    ),
  )
  const counts = createMemo(() => {
    const result = { error: 0, warning: 0, info: 0, confirmed: 0 }
    for (const task of matches()) result[task.confirmed ? "confirmed" : task.item.severity]++
    return result
  })
  // Stop the first batch at the end of actionable results in a long mixed report.
  // A search or a severity choice always shows its matches directly.
  const visible = createMemo(() => {
    const selected = items()
    const important = selected.length - counts().info
    if (
      !term().trim() &&
      severity() === "all" &&
      limit() === batch &&
      selected.length > batch &&
      important > 0 &&
      important < batch
    )
      return selected.slice(0, important)
    return selected.slice(0, limit())
  })
  const verified = () => props.run.checks.find((check) => check.name === "Current examples")
  const questions = () => props.run.feedback?.dataset.questions
  return (
    <>
      <Show when={props.view === "examples"}>
        <div class="docs-studio-panel">
          <Show
            when={verified()}
            fallback={
              <p>
                {text(
                  "Examples weren’t checked. Restart Studio with --allow-execute and select example verification in a new run.",
                  "此次未检查示例。使用 --allow-execute 重启 Studio，再新建审阅并勾选验证示例。",
                )}
              </p>
            }
          >
            {(check) => (
              <div class="docs-studio-row">
                <strong>{check().detail}</strong>
                <span class="docs-studio-status" data-status={check().status}>
                  {check().status}
                </span>
              </div>
            )}
          </Show>
        </div>
      </Show>
      <Show when={props.view === "insights"}>
        <div class="docs-studio-panel">
          <Show
            when={questions()}
            fallback={
              <p>
                {text(
                  "Choose an insights file in a new run to see missed results and reader feedback.",
                  "新建审阅时选择读者反馈文件，即可查看检索遗漏和读者反馈。",
                )}
              </p>
            }
          >
            {(list) => (
              <>
                <div class="docs-studio-row">
                  <h2>
                    {text("Regression questions", "回归问题")} ({list().length})
                  </h2>
                  <Button
                    onClick={() =>
                      download(
                        "retrieval.json",
                        JSON.stringify(props.run.feedback?.dataset, null, 2) + "\n",
                      )
                    }
                  >
                    {text("Download dataset", "下载数据集")}
                  </Button>
                </div>
                <For each={list()}>{(item) => <p>{item.question}</p>}</For>
              </>
            )}
          </Show>
        </div>
      </Show>
      <Show when={props.view === "coverage"}>
        <div class="docs-studio-panel">
          <h2>{text("Evidence from code", "代码依据")}</h2>
          <p>
            {text(
              `Checked ${props.run.changes.length} declarations, versions and endpoints. Confirm which ones are public before documenting them.`,
              `已检查 ${props.run.changes.length} 项声明、版本和接口。编写文档前请确认哪些需要公开。`,
            )}
          </p>
          <For each={props.run.comparisons}>
            {(comparison) => (
              <small>
                {comparison.repository} · {comparison.base} ·{" "}
                {text(`${comparison.files.length} files`, `${comparison.files.length} 个文件`)}
              </small>
            )}
          </For>
          <Show when={props.run.changes.length}>
            <DetailDialog
              icon="source"
              wide
              trigger={text("Inspect code evidence", "查看代码依据")}
            >
              <For each={props.run.changes}>{(change) => <Evidence change={change} />}</For>
            </DetailDialog>
          </Show>
        </div>
      </Show>
      <div class="docs-studio-row docs-studio-filters">
        <Search
          label={text("Search " + titles[props.view](), "搜索" + titles[props.view]())}
          value={term()}
          placeholder={text("Filter findings", "搜索结果")}
          change={(value) => {
            setTerm(value)
            setLimit(batch)
          }}
        />
        <Choice
          label={text("Severity", "严重程度")}
          hiddenLabel
          value={severity()}
          change={(value) => {
            setSeverity(value)
            setLimit(batch)
          }}
          items={[
            {
              value: "all",
              label: text("All", "全部") + " (" + (matches().length - counts().confirmed) + ")",
            },
            { value: "error", label: text("Errors", "错误") + " (" + counts().error + ")" },
            { value: "warning", label: text("Warnings", "警告") + " (" + counts().warning + ")" },
            { value: "info", label: text("Info", "提示") + " (" + counts().info + ")" },
            ...(counts().confirmed || severity() === "confirmed"
              ? [
                  {
                    value: "confirmed",
                    label: text("Confirmed", "已核对") + " (" + counts().confirmed + ")",
                  },
                ]
              : []),
          ]}
        />
      </div>
      <Show when={counts().confirmed && severity() === "all"}>
        <Button
          class="docs-studio-confirmed"
          onClick={() => {
            setSeverity("confirmed")
            setLimit(batch)
          }}
        >
          <Icon name="check" />{" "}
          {text(
            `View confirmed (${counts().confirmed})`,
            `查看已核对的项目（${counts().confirmed}）`,
          )}
        </Button>
      </Show>
      <div
        class="docs-studio-item-list docs-studio-results"
        ref={(element) => {
          results = element
        }}
      >
        <For
          each={visible()}
          fallback={
            <div class="docs-studio-empty">
              <Show
                when={term() || severity() !== "all"}
                fallback={
                  <>
                    <Icon name="check" />
                    <strong>{text("No findings in this section", "此分类下没有审阅结果")}</strong>
                  </>
                }
              >
                <Icon name="search" />
                <strong>{text("No matching findings", "没有匹配的结果")}</strong>
                <Button
                  onClick={() => {
                    setTerm("")
                    setSeverity("all")
                    setLimit(batch)
                  }}
                >
                  {text("Clear filters", "清除筛选")}
                </Button>
              </Show>
            </div>
          }
        >
          {(task) => {
            const item = task.item
            const page = () => task.page
            const first = firstEdition(task.editions)
            const line = (target: Page) =>
              item.file && item.file === target.file
                ? (task.editions.find((entry) => entry.page === target)?.reference?.locations[0]
                    ?.line ?? item.line)
                : undefined
            const change = () =>
              item.change !== undefined ? props.run.changes[item.change] : undefined
            return (
              <div
                class="docs-studio-item docs-studio-finding"
                data-severity={task.confirmed ? "confirmed" : item.severity}
                tabindex={-1}
              >
                <div class="docs-studio-inline">
                  <span
                    class="docs-studio-status"
                    data-status={task.confirmed ? "pass" : item.severity}
                  >
                    <Icon name={task.confirmed ? "check" : item.severity} />
                    {task.confirmed
                      ? text("Confirmed", "已核对")
                      : text(
                          { error: "Error", warning: "Warning", info: "Info" }[item.severity],
                          { error: "错误", warning: "警告", info: "提示" }[item.severity],
                        )}
                  </span>
                  <span>
                    {text(
                      item.kind[0]!.toUpperCase() + item.kind.slice(1),
                      findingKinds[item.kind],
                    )}
                  </span>
                  <Show when={task.editions.length > 1}>
                    <For each={task.editions}>
                      {(edition) => (
                        <span class="docs-studio-locale">
                          {edition.reference?.confirmed ? "✓ " : ""}
                          {editionName(edition)}
                        </span>
                      )}
                    </For>
                  </Show>
                  <Show when={task.editions.length <= 1 && page()?.identity.dimensions.locale}>
                    {(locale) => <span class="docs-studio-locale">{locale()}</span>}
                  </Show>
                  <Show when={item.code}>
                    <code>{item.code}</code>
                  </Show>
                </div>
                <p>{message(item, change())}</p>
                <Show when={item.file || item.target}>
                  <small>
                    {task.editions.length > 1 ? page()?.title : item.file}
                    {task.editions.length > 1 ? "" : item.line ? ":" + item.line : ""}
                    {item.target ? (item.file ? " · " : "") + item.target : ""}
                  </small>
                </Show>
                <Show when={task.editions.some((edition) => edition.outdated)}>
                  <small>
                    {text(
                      "Some references changed. Run the check again.",
                      "部分引用已变化，请重新检查。",
                    )}
                  </small>
                </Show>
                <Show when={change()}>
                  {(evidence) => (
                    <DetailDialog
                      icon="source"
                      title={text("Code evidence", "代码依据")}
                      wide
                      trigger={
                        evidence().name +
                        " · " +
                        evidence().file.split("/").at(-1) +
                        ":" +
                        evidence().line
                      }
                    >
                      <Evidence change={evidence()} />
                    </DetailDialog>
                  )}
                </Show>
                <Show when={page()}>
                  {(target) => (
                    <div class="docs-studio-actions">
                      <Show when={first}>
                        <Button data-primary="" onClick={() => props.review(task)}>
                          <Icon name="checks" /> {text("Review in page", "原位审阅")}
                        </Button>
                      </Show>
                      <Button onClick={() => props.edit(target(), line(target()))}>
                        {text("Open page", "打开页面")} <Icon name="arrow" />
                      </Button>
                      <Show when={target().file}>
                        <Button
                          onClick={(event) =>
                            props.source(target(), event.currentTarget, line(target()))
                          }
                        >
                          <Icon name="source" /> {text("View source", "查看源码")}
                        </Button>
                      </Show>
                    </div>
                  )}
                </Show>
              </div>
            )
          }}
        </For>
      </div>
      <Show when={items().length > visible().length}>
        <Button
          class="docs-studio-more"
          onClick={() => {
            const index = visible().length
            setLimit(index + batch)
            requestAnimationFrame(() => {
              results?.querySelectorAll<HTMLElement>(".docs-studio-finding")[index]?.focus()
            })
          }}
        >
          {visible().length < limit()
            ? text(
                `Show informational findings (${counts().info})`,
                `查看提示（共 ${counts().info} 条）`,
              )
            : text(
                `Show more (${items().length - visible().length} left)`,
                `显示更多（剩余 ${items().length - visible().length} 条）`,
              )}
        </Button>
      </Show>
    </>
  )
}

export function Changes(props: {
  run: AutopilotReview
  busy: boolean
  act(action: "apply" | "revert"): void
}) {
  return (
    <>
      <Checks run={props.run} />
      <div class="docs-studio-stack">
        <For
          each={props.run.files}
          fallback={
            <p class="docs-studio-empty">
              {text("No edits were proposed in this run.", "本次审阅没有提出文件修改。")}
            </p>
          }
        >
          {(file) => <FileDiff {...file} />}
        </For>
        <Show when={props.run.status === "ready"}>
          <div class="docs-studio-row">
            <span class="docs-studio-status" data-status={state(props.run)}>
              {stateLabel(props.run)}
            </span>
            <div class="docs-studio-actions">
              <Show when={props.run.state !== "planned" && props.run.state !== "reverted"}>
                <Confirm
                  busy={props.busy}
                  title={text("Restore the original files?", "还原原始文件？")}
                  description={text(
                    "Undo this review while the project still matches its saved state.",
                    "若项目仍与保存时的状态一致，将撤销这次审阅的修改。",
                  )}
                  trigger={text("Revert changes", "撤销变更")}
                  confirm={text("Restore originals", "还原原始文件")}
                  action={() => props.act("revert")}
                />
              </Show>
              <Show when={props.run.state !== "applied"}>
                <Confirm
                  busy={props.busy}
                  title={text("Write these changes?", "写入这些变更？")}
                  description={text(
                    "Save the reviewed files and rebuild the local preview. This does not deploy the site.",
                    "保存已审阅的文件并重新构建本地预览，不会部署站点。",
                  )}
                  trigger={text("Apply changes", "应用变更")}
                  confirm={text("Write files", "写入文件")}
                  action={() => props.act("apply")}
                />
              </Show>
            </div>
          </div>
        </Show>
      </div>
    </>
  )
}

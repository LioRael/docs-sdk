import { createMemo, createSignal, For, Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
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
  Icon,
  TextField,
  titles,
  type Settings,
  type View,
} from "./studio-controls.tsx"
import type { Page } from "./workbench-editor.tsx"

export const time = (stamp: string) =>
  new Date(stamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
const state = (run: AutopilotReview | AutopilotSummary) =>
  run.state === "planned" ? run.status : run.state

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
        New run
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent class="docs-studio docs-studio-run">
        <div class="docs-studio-stack">
          <DialogTitle>Run Autopilot</DialogTitle>
          <DialogDescription>
            Check current files and save a review locally. Applying the changes is a separate step.
          </DialogDescription>
          <Field>
            <FieldLabel>Request</FieldLabel>
            <Textarea
              value={task()}
              onValueChange={setTask}
              placeholder="What changed for readers?"
            />
          </Field>
          <TextField
            label="Git baseline"
            value={since()}
            change={setSince}
            placeholder="Optional tag or commit, e.g. HEAD^"
          />
          <Choice
            label="Code source"
            value={repo()}
            change={setRepo}
            items={[
              {
                value: "",
                label: since().trim() ? "Changes in this project" : "Documentation only",
              },
              { value: ".", label: since().trim() ? "This project" : "Inventory this project" },
              ...props.settings.repositories
                .filter((value) => value !== ".")
                .map((value) => ({ value, label: value })),
            ]}
          />
          <Show when={props.settings.mode === "sdk"}>
            <TextField
              label="Insights file"
              value={insights()}
              change={setInsights}
              placeholder="Optional project-relative JSON path"
            />
          </Show>
          <Show when={props.settings.permissions.checks}>
            <Show when={!!props.settings.checks}>
              <Check
                label="Run configured project checks"
                checked={execute()}
                change={enableChecks}
              />
            </Show>
            <Show when={props.settings.mode === "sdk"}>
              <Check
                label="Verify current examples and run configured checks"
                checked={examples()}
                change={verifyExamples}
              />
            </Show>
          </Show>
          <Show when={props.settings.permissions.agent}>
            <Check
              label={"Send selected pages and evidence to " + props.settings.provider}
              checked={agent()}
              change={useAgent}
            />
          </Show>
          <div class="docs-studio-actions">
            <DialogClose>Cancel</DialogClose>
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
              Start review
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
    <div class="docs-studio-item-list">
      <For
        each={props.items}
        fallback={
          <p class="docs-studio-empty">Start a run to see its checks and proposed changes here.</p>
        }
      >
        {(run) => (
          <div class="docs-studio-item">
            <div>
              <div class="docs-studio-inline">
                <span class="docs-studio-status" data-status={state(run)}>
                  {state(run)}
                </span>
                <strong>{run.request || "Documentation review"}</strong>
              </div>
              <small>
                {time(run.at)} · {run.findings} {run.findings === 1 ? "finding" : "findings"} ·{" "}
                {run.files} {run.files === 1 ? "file" : "files"} · {run.review.slice(0, 10)}
              </small>
            </div>
            <Button
              class="docs-studio-open-review"
              disabled={props.busy}
              onClick={() => props.open(run.review)}
              aria-label={"Open review " + run.review.slice(0, 10)}
            >
              {props.active === run.review ? "Viewing" : "Open"}
              <Icon name="arrow" />
            </Button>
          </div>
        )}
      </For>
    </div>
  )
}

export function Checks(props: { run: AutopilotReview }) {
  return (
    <div class="docs-studio-item-list">
      <For each={props.run.checks}>
        {(check) => (
          <div class="docs-studio-item">
            <div>
              <strong>{check.name}</strong>
              <small>{check.detail}</small>
            </div>
            <span class="docs-studio-status" data-status={check.status}>
              {check.status}
            </span>
          </div>
        )}
      </For>
      <Show when={props.run.agent}>
        {(agent) => (
          <div class="docs-studio-item">
            <div>
              <strong>
                {agent().provider} · {agent().attempts} attempts
              </strong>
              <small>
                {agent().bytes.toLocaleString()} input bytes
                {agent().tokens !== undefined && " · " + agent().tokens + " tokens"} ·{" "}
                {agent().omittedPages} pages omitted
              </small>
              <p>{agent().summary}</p>
              <details>
                <summary>Pages sent ({agent().sources.length})</summary>
                <pre>{agent().sources.join("\n")}</pre>
              </details>
            </div>
          </div>
        )}
      </Show>
    </div>
  )
}

function Evidence(props: { change: AutopilotCodeChange }) {
  return (
    <details class="docs-studio-evidence">
      <summary>
        {props.change.name} · {props.change.repository}/{props.change.file}:{props.change.line}
      </summary>
      <Show when={props.change.before !== undefined}>
        <pre>− {props.change.before}</pre>
      </Show>
      <Show when={props.change.after !== undefined}>
        <pre>+ {props.change.after}</pre>
      </Show>
    </details>
  )
}
const filteredKinds: Partial<Record<View, AutopilotFinding["kind"][]>> = {
  coverage: ["coverage", "reference", "contract", "impact"],
  examples: ["example"],
  translations: ["translation"],
  insights: ["feedback"],
}

export function Findings(props: {
  view: View
  run: AutopilotReview
  pages: Page[]
  edit(page: Page, line?: number): void
  source(page: Page, line?: number): void
}) {
  const [term, setTerm] = createSignal("")
  const [severity, setSeverity] = createSignal("all")
  const [limit, setLimit] = createSignal(50)
  const destinations = createMemo(() => {
    const targets = new Map<string, Page>()
    const files = new Map<string, Page | undefined>()
    for (const page of props.pages) {
      targets.set(page.key, page)
      for (const [id, query] of Object.entries(page.reviewQueries ?? {})) {
        targets.set(id, query ? { ...page, route: page.route + query } : page)
      }
      // Generated pages and coverage gaps can both lack a source. Only
      // fall back to a file when it identifies one page unambiguously.
      if (page.file) files.set(page.file, files.has(page.file) ? undefined : page)
    }
    return (item: AutopilotFinding) =>
      (item.target && targets.get(item.target)) || (item.file ? files.get(item.file) : undefined)
  })
  const matches = createMemo(() => {
    const query = term().trim().toLowerCase()
    const kinds = filteredKinds[props.view]
    const order = { error: 0, warning: 1, info: 2 }
    return props.run.findings
      .filter(
        (item) =>
          (!kinds || kinds.includes(item.kind)) &&
          (!query ||
            [item.message, item.file, item.target, item.code, item.kind]
              .join(" ")
              .toLowerCase()
              .includes(query)),
      )
      .sort((a, b) => order[a.severity] - order[b.severity])
  })
  const items = createMemo(() =>
    severity() === "all" ? matches() : matches().filter((item) => item.severity === severity()),
  )
  const counts = createMemo(() => {
    const result = { error: 0, warning: 0, info: 0 }
    for (const item of matches()) result[item.severity]++
    return result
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
                Examples were not checked in this run. Start Studio with{" "}
                <code>--allow-execute</code> and select example verification in a new run.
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
                Provide a public insights batch in a new run to see retrieval misses and reader
                feedback.
              </p>
            }
          >
            {(list) => (
              <>
                <div class="docs-studio-row">
                  <h2>Regression questions ({list().length})</h2>
                  <Button
                    onClick={() =>
                      download(
                        "retrieval.json",
                        JSON.stringify(props.run.feedback?.dataset, null, 2) + "\n",
                      )
                    }
                  >
                    Download dataset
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
          <h2>Evidence from code</h2>
          <p>
            {props.run.changes.length} changed or inventoried declarations, versions and endpoints.
            Check which unmentioned names belong to the public API before documenting them.
          </p>
          <For each={props.run.comparisons}>
            {(comparison) => (
              <small>
                {comparison.repository} · {comparison.base} · {comparison.files.length} files
              </small>
            )}
          </For>
          <details>
            <summary>Inspect code evidence</summary>
            <For each={props.run.changes}>{(change) => <Evidence change={change} />}</For>
          </details>
        </div>
      </Show>
      <div class="docs-studio-row">
        <Input
          type="search"
          aria-label={"Search " + titles[props.view]}
          value={term()}
          placeholder="Find a file, topic or check"
          onValueChange={setTerm}
        />
        <Choice
          label="Severity"
          hiddenLabel
          value={severity()}
          change={setSeverity}
          items={[
            { value: "all", label: "All severities (" + matches().length + ")" },
            { value: "error", label: "Errors (" + counts().error + ")" },
            { value: "warning", label: "Warnings (" + counts().warning + ")" },
            { value: "info", label: "Information (" + counts().info + ")" },
          ]}
        />
      </div>
      <div class="docs-studio-item-list">
        <For
          each={items().slice(0, limit())}
          fallback={<p class="docs-studio-empty">No matching findings in this review.</p>}
        >
          {(item) => {
            const page = () => destinations()(item)
            const line = (target: Page) =>
              item.file && item.file === target.file ? item.line : undefined
            const change = () =>
              item.change !== undefined ? props.run.changes[item.change] : undefined
            return (
              <div class="docs-studio-item docs-studio-finding">
                <div>
                  <div class="docs-studio-inline">
                    <span class="docs-studio-status" data-status={item.severity}>
                      {item.severity}
                    </span>
                    <strong>{item.kind}</strong>
                    <small>{item.code}</small>
                  </div>
                  <p>{item.message}</p>
                  <small>
                    {item.file}
                    {item.line ? ":" + item.line : ""}
                    {item.target ? " · " + item.target : ""}
                  </small>
                  <Show when={change()}>{(evidence) => <Evidence change={evidence()} />}</Show>
                </div>
                <Show when={page()}>
                  {(target) => (
                    <div class="docs-studio-actions">
                      <Button onClick={() => props.edit(target(), line(target()))}>
                        Open page
                      </Button>
                      <Show when={target().file}>
                        <Button onClick={() => props.source(target(), line(target()))}>
                          View source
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
      <Show when={items().length > limit()}>
        <Button onClick={() => setLimit((n) => n + 50)}>
          Show more ({items().length - limit()} left)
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
          fallback={<p class="docs-studio-empty">No edits were proposed in this run.</p>}
        >
          {(file) => <FileDiff {...file} />}
        </For>
        <Show when={props.run.status === "ready"}>
          <div class="docs-studio-row">
            <span class="docs-studio-status" data-status={state(props.run)}>
              {state(props.run)}
            </span>
            <div class="docs-studio-actions">
              <Show when={props.run.state !== "planned" && props.run.state !== "reverted"}>
                <Confirm
                  busy={props.busy}
                  title="Restore the original files?"
                  description="Undo this review while the project still matches its saved state."
                  trigger="Revert changes"
                  confirm="Restore originals"
                  action={() => props.act("revert")}
                />
              </Show>
              <Show when={props.run.state !== "applied"}>
                <Confirm
                  busy={props.busy}
                  title="Write these changes?"
                  description="Save the reviewed files and rebuild the local preview. This does not deploy the site."
                  trigger="Apply changes"
                  confirm="Write files"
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

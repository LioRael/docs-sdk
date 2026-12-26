import { DetailDialog } from "./studio-detail.tsx"
import { createMemo, For, Show } from "solid-js"
import { compareSource } from "./source-diff.ts"
import { text } from "./studio-elements.tsx"

export function PreviewDiff(props: { before: string | null; after: string | null }) {
  const before = createMemo(() => props.before)
  const after = createMemo(() => props.after)
  const changes = createMemo(() => compareSource(before(), after()))
  return (
    <div class="review-diff">
      <For each={changes()} fallback={<small>{text("No text changes", "文本无变化")}</small>}>
        {(change) => (
          <>
            <small>
              {before() === null
                ? text("New file", "新文件")
                : after() === null
                  ? text("File removed", "移除文件")
                  : text(`Line ${change.beforeLine}`, `第 ${change.beforeLine} 行`)}
              <Show when={change.beforeLine !== change.afterLine}>
                {" → "}
                {text(`Line ${change.afterLine}`, `第 ${change.afterLine} 行`)}
              </Show>
            </small>
            <pre class="diff">
              <Show when={change.contextBefore}>
                <span class="docs-studio-context">{change.contextBefore}</span>
              </Show>
              <Show when={change.removed.length}>
                <mark data-change="remove" aria-label={text("Before", "修改前")}>
                  <Show when={change.inline} fallback={change.removed.join("\n")}>
                    {(part) => (
                      <>
                        {part().prefix}
                        <span>{part().removed}</span>
                        {part().suffix}
                      </>
                    )}
                  </Show>
                </mark>
              </Show>
              <Show when={change.added.length}>
                <mark data-change="add" aria-label={text("After", "修改后")}>
                  <Show when={change.inline} fallback={change.added.join("\n")}>
                    {(part) => (
                      <>
                        {part().prefix}
                        <span>{part().added}</span>
                        {part().suffix}
                      </>
                    )}
                  </Show>
                </mark>
              </Show>
              <Show when={change.contextAfter}>
                <span class="docs-studio-context">{change.contextAfter}</span>
              </Show>
            </pre>
          </>
        )}
      </For>
      <Show when={changes().length && before() !== null && after() !== null}>
        <DetailDialog icon="source" wide trigger={text("Full source", "完整源码")}>
          <div class="docs-studio-comparison">
            <div>
              <strong>{text("Before", "修改前")}</strong>
              <pre>{before()}</pre>
            </div>
            <div>
              <strong>{text("After", "修改后")}</strong>
              <pre>{after()}</pre>
            </div>
          </div>
        </DetailDialog>
      </Show>
    </div>
  )
}

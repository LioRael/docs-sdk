import { createMemo, Show } from "solid-js"

export function PreviewDiff(props: { before: string | null; after: string | null }) {
  const diff = createMemo(() => {
    const before = props.before?.split("\n") ?? []
    const after = props.after?.split("\n") ?? []
    const length = Math.min(before.length, after.length)
    let head = 0,
      tail = 0
    while (head < length && before[head] === after[head]) head++
    while (tail < length - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++
    const from = Math.max(0, head - 2)
    const hidden = Math.max(0, tail - 2)
    function region(lines: string[]) {
      return {
        start: lines
          .slice(from, head)
          .map((line) => line + "\n")
          .join(""),
        changed: lines.slice(head, lines.length - tail).join("\n"),
        end: lines
          .slice(lines.length - tail, lines.length - hidden)
          .map((line) => "\n" + line)
          .join(""),
      }
    }
    return { old: region(before), next: region(after), expand: !!(from || hidden), line: head + 1 }
  })
  return (
    <div class="review-diff">
      <small>First change at line {diff().line}</small>
      <div class="diff">
        <div>
          <strong>Before</strong>
          <pre>
            {diff().old.start}
            <mark>{props.before === null ? "(new file)" : diff().old.changed}</mark>
            {diff().old.end}
          </pre>
        </div>
        <div>
          <strong>After</strong>
          <pre>
            {diff().next.start}
            <mark>{props.after === null ? "(removed)" : diff().next.changed}</mark>
            {diff().next.end}
          </pre>
        </div>
      </div>
      <Show when={diff().expand}>
        <details>
          <summary>Full source</summary>
          <div class="diff">
            <div>
              <pre>{props.before}</pre>
            </div>
            <div>
              <pre>{props.after}</pre>
            </div>
          </div>
        </details>
      </Show>
    </div>
  )
}

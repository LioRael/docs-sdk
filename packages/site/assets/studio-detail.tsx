import type { JSX } from "@solidjs/web"
import { Show } from "solid-js"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/solid/dialog"
import { Icon, text } from "./studio-elements.tsx"

export function DetailDialog(props: {
  trigger: string
  title?: string
  icon?: "info" | "source" | "checks" | "error" | "page"
  wide?: boolean
  children: JSX.Element
}) {
  return (
    <Dialog>
      <DialogTrigger class="docs-studio-inspect" data-icon={props.icon}>
        <Show when={props.icon}>{(name) => <Icon name={name()} />}</Show>
        <span>{props.trigger}</span>
      </DialogTrigger>
      <DialogBackdrop class="docs-studio-backdrop" />
      <DialogContent class="docs-studio docs-studio-detail" data-wide={props.wide || undefined}>
        <div class="docs-studio-detail-head">
          <DialogTitle>{props.title ?? props.trigger}</DialogTitle>
          <DialogClose aria-label={text("Close details", "关闭详情")}>
            <Icon name="close" />
          </DialogClose>
        </div>
        <div class="docs-studio-detail-body" tabindex={0}>
          {props.children}
        </div>
      </DialogContent>
    </Dialog>
  )
}

import { createSignal, createMemo, onCleanup, For, Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@ui-sdk/solid/menu"
import { Confirm, download } from "./studio-controls.tsx"
import { Icon, text, FilePath } from "./studio-elements.tsx"
import { copies, forget, storageIssue, startRecovery } from "./studio-checkpoint.ts"
import {
  conflict,
  dismissConflict,
  inlineCopy,
  inlineDraft,
  type StudioDraft,
} from "./studio-draft.ts"
import type { Backup, DraftCopy } from "./studio-backups.ts"
import { request } from "./workbench-request.ts"
import { openSettings } from "./studio-settings.tsx"
import type { Page } from "./workbench-editor.tsx"

function date(copy: Backup) {
  return new Date(copy.time).toLocaleString(document.documentElement.lang || undefined, {
    dateStyle: "short",
    timeStyle: "short",
  })
}

function restoreInline(copy: Backup) {
  const state = inlineDraft()
  if (
    !state ||
    state.dirty ||
    copy.mode !== "inline" ||
    state.editor.file !== copy.file ||
    copy.original !== state.editor.original ||
    !state.editor.restore(copy.candidate)
  )
    return false
  if (inlineCopy.flush()) forget(copy)
  return true
}

export function LocalDrafts(props: {
  pages: Page[]
  source(page: Page, trigger: HTMLElement): void
  close(): void
}) {
  const [deleting, setDeleting] = createSignal<Backup>()
  return (
    <Show when={copies().length}>
      <section class="docs-studio-copies">
        <h3>{text("Drafts in this browser", "此浏览器中的草稿")}</h3>
        <For each={copies()}>
          {(copy) => {
            const page = () =>
              props.pages.find((item) => item.file === copy.file && item.route === copy.route) ??
              props.pages.find((item) => item.file === copy.file)
            return (
              <div class="docs-studio-copy">
                <div>
                  <strong>{page()?.title ?? text("Source unavailable", "源码不可用")}</strong>
                  <small>
                    {date(copy)} · <FilePath value={copy.file} />
                  </small>
                </div>
                <Show
                  when={page()}
                  fallback={
                    <Button onClick={() => download(copy.file, copy.candidate)}>
                      {text("Download", "下载")}
                    </Button>
                  }
                >
                  {(target) => (
                    <Button
                      onClick={(event) => {
                        const page = target()
                        if (
                          page.route === location.pathname &&
                          (restoreInline(copy) ||
                            (copy.mode === "settings" &&
                              openSettings(event.currentTarget, page, copy)))
                        ) {
                          props.close()
                          return
                        }
                        props.source({ ...page, recover: copy }, event.currentTarget)
                      }}
                    >
                      {text("Restore", "恢复")}
                    </Button>
                  )}
                </Show>
                <Menu
                  onAction={(value) => {
                    if (value === "download") download(copy.file, copy.candidate)
                    if (value === "delete") setDeleting(copy)
                  }}
                >
                  <MenuTrigger
                    class="docs-studio-icon"
                    aria-label={text("Draft actions", "草稿操作")}
                  >
                    <Icon name="more" />
                  </MenuTrigger>
                  <MenuContent
                    class="docs-control-menu docs-control-menu--actions"
                    align="end"
                    sideOffset={4}
                  >
                    <MenuItem value="download">{text("Download draft", "下载草稿")}</MenuItem>
                    <MenuItem value="delete">{text("Delete draft…", "删除草稿…")}</MenuItem>
                  </MenuContent>
                </Menu>
              </div>
            )
          }}
        </For>
        <Confirm
          open={!!deleting()}
          onOpenChange={(open) => {
            if (!open) setDeleting(undefined)
          }}
          title={text("Delete this draft?", "删除这份草稿？")}
          description={text(
            "Only the browser copy will be removed. The file on disk will stay unchanged.",
            "只删除浏览器中的草稿，磁盘上的文件保持不变。",
          )}
          confirm={text("Delete draft", "删除草稿")}
          busy={false}
          destructive
          action={() => {
            const copy = deleting()
            if (copy) forget(copy)
          }}
        />
      </section>
    </Show>
  )
}

export function RecoveryTray(props: {
  hidden: boolean
  editing: boolean
  edit(): Promise<void>
  open(source?: Page): void
}) {
  startRecovery()
  inlineCopy.listen()
  const [route, setRoute] = createSignal(location.pathname)
  const [later, setLater] = createSignal<string>()
  const [error, setError] = createSignal("")
  const [busy, setBusy] = createSignal(false)
  const current = createMemo(() => copies().find((copy) => copy.route === route()))
  const change = () => {
    setRoute(location.pathname)
    setLater(undefined)
    setError("")
  }
  window.addEventListener("docs:page-change", change)
  onCleanup(() => window.removeEventListener("docs:page-change", change))

  async function recover(copy?: Backup) {
    if (busy()) return
    setBusy(true)
    setError("")
    try {
      const pages = await request<Page[]>("pages", {})
      if (props.hidden || route() !== location.pathname) return
      const page = pages.find((item) => item.route === route())
      if (!page?.file || (copy && page.file !== copy.file)) {
        props.open()
        return
      }
      if (copy?.mode === "settings" && openSettings(undefined, page, copy)) return
      if (copy && copy.mode === "inline") {
        if (
          !props.editing &&
          document.getElementById("docs-dev-toolbar")?.hasAttribute("data-page-editing")
        )
          await props.edit()
        const state = inlineDraft()
        if (props.hidden || page.route !== location.pathname || state?.dirty) return
        if (restoreInline(copy)) return
      }
      let handoff: StudioDraft | undefined
      let recover: DraftCopy | undefined = copy
      if (!copy) {
        const state = inlineDraft()
        if (!state?.dirty || state.editor.file !== page.file) return
        handoff = state.editor
        const candidate = handoff.read()
        if (candidate === undefined) return
        recover = {
          file: page.file,
          route: page.route,
          mode: "inline",
          original: handoff.original,
          candidate,
        }
      }
      props.open({ ...page, recover, handoff })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Show
      when={
        !props.hidden &&
        (conflict() ||
          (storageIssue()
            ? later() !== storageIssue()
            : current() && later() !== current()?.id && !inlineDraft()?.dirty))
      }
    >
      <section
        class="docs-studio docs-studio-recall"
        aria-label={text("Draft recovery", "草稿恢复")}
      >
        <Icon name={storageIssue() || conflict() ? "warning" : "history"} />
        <div role="status">
          <strong>
            {error() ||
              (conflict()
                ? text("This file changed on disk.", "磁盘上的文件已更新")
                : storageIssue() || text("Unsaved draft", "有一份未保存的草稿"))}
          </strong>
          <Show when={!storageIssue() && !error()}>
            <small>
              {conflict()
                ? text("Your edits are still here.", "你的修改仍保留在本页。")
                : current() && date(current()!)}
            </small>
          </Show>
        </div>
        <Show when={!storageIssue() || conflict()}>
          <Button
            data-variant="solid"
            disabled={busy()}
            onClick={() => void recover(conflict() ? undefined : current())}
          >
            {busy()
              ? text("Opening…", "正在打开…")
              : conflict()
                ? text("Merge changes", "合并修改")
                : text("Restore draft", "恢复草稿")}
          </Button>
        </Show>
        <Button
          class="docs-studio-icon"
          aria-label={text("Remind me later", "稍后提醒")}
          disabled={busy()}
          onClick={() => {
            if (conflict()) dismissConflict()
            else setLater(storageIssue() || current()?.id)
            setError("")
          }}
        >
          <Icon name="close" />
        </Button>
      </section>
    </Show>
  )
}

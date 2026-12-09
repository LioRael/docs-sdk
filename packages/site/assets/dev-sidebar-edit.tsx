import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { createSignal, Show } from "solid-js"

type Request = <T>(operation: string, payload: unknown) => Promise<T>
type Creation = { review: string; file: string; route: string }

export function mountSidebarEditor(request: Request, route: string, rename: () => boolean) {
  const sidebar = Array.from(document.querySelectorAll('[data-docs-nav="sidebar"]')).find((node) =>
    node.querySelector('a[aria-current="page"]'),
  )
  if (!sidebar) return
  const container = document.createElement("div")
  container.className = "docs-dev-tools docs-dev-sidebar-edit"
  sidebar.prepend(container)
  const dispose = render(
    () => <SidebarEditor request={request} route={route} rename={rename} />,
    container,
  )
  return () => {
    dispose()
    container.remove()
  }
}

function SidebarEditor(props: { request: Request; route: string; rename(): boolean }) {
  const [open, setOpen] = createSignal(false)
  const [title, setTitle] = createSignal("")
  const [slug, setSlug] = createSignal("")
  const [reviewed, setReviewed] = createSignal<Creation>()
  const [busy, setBusy] = createSignal(false)
  const [notice, setNotice] = createSignal("")
  const updateTitle = (value: string) => {
    setTitle(value)
    setReviewed(undefined)
  }
  const updateSlug = (value: string) => {
    setSlug(value)
    setReviewed(undefined)
  }

  async function create() {
    if (busy() || !title().trim() || !slug().trim()) return
    if (location.pathname !== props.route) {
      setNotice("Return to the originating page before creating a sibling page.")
      return
    }
    const review = reviewed()
    setBusy(true)
    setNotice("")
    try {
      const input = { route: props.route, title: title(), slug: slug() }
      if (review) {
        await props.request("sidebar-create-apply", { ...input, review: review.review })
        setReviewed(undefined)
        setOpen(false)
        setTitle("")
        setSlug("")
        setNotice(
          "Page created. Close Edit page to refresh the sidebar once the local rebuild finishes.",
        )
      } else setReviewed(await props.request<Creation>("sidebar-create-preview", input))
    } catch (error) {
      if (review) setReviewed(undefined)
      setNotice(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Edit sidebar">
      <div class="docs-dev-sidebar-actions">
        <Button
          aria-expanded={open() ? "true" : "false"}
          disabled={busy()}
          onClick={() => {
            setOpen(!open())
            setNotice("")
            setReviewed(undefined)
          }}
        >
          {open() ? "Cancel new page" : "New page"}
        </Button>
        <Button
          disabled={busy()}
          onClick={() => {
            if (!props.rename())
              setNotice("This page does not have an editable title. Open its source in Workbench.")
          }}
        >
          Rename title
        </Button>
      </div>
      <Show when={open()}>
        <div class="docs-dev-sidebar-form">
          <p>Create a Markdown page in the current page’s group.</p>
          <Field class="docs-dev-field">
            <FieldLabel>New page title</FieldLabel>
            <Input value={title()} readonly={busy()} onValueChange={updateTitle} />
          </Field>
          <Field class="docs-dev-field">
            <FieldLabel>Page URL name</FieldLabel>
            <Input value={slug()} readonly={busy()} onValueChange={updateSlug} />
          </Field>
          <Show when={reviewed()}>
            {(plan) => (
              <p>
                Creates <code>{plan().file}</code> at <code>{plan().route}</code>.
              </p>
            )}
          </Show>
          <Button
            data-variant="solid"
            disabled={busy() || !slug().trim() || !title().trim()}
            onClick={() => void create()}
          >
            {reviewed() ? "Create page" : "Review new page"}
          </Button>
        </div>
      </Show>
      <Show when={notice()}>
        <p role="status">{notice()}</p>
      </Show>
    </section>
  )
}

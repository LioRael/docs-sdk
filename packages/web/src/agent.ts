import { createAgent } from "@ui-sdk/core/agent"

type AgentOptions = NonNullable<Parameters<typeof createAgent>[0]>
type Action = Parameters<NonNullable<AgentOptions["allow"]>>[0]

/** Access to the document's read UI. Host callbacks that send requests or edit sources need their own policy. */
export function readingAction(
  action: Action,
  labels: { searchQuery: string; searchLanguage: string },
) {
  if (action.confirm) return false
  switch (action.component) {
    case "collapsible":
    case "dialog":
      return ["setOpen", "open", "close", "toggle"].includes(action.action)
    case "tabs":
    case "accordion":
      return action.action === "setValue"
    case "command":
      return action.label === labels.searchQuery && ["setQuery", "run"].includes(action.action)
    case "select":
      return action.label === labels.searchLanguage && action.action === "setValue"
    default:
      return false
  }
}

/** An independent host supplies its read context and the exact actions it authorizes. */
export function createDocsAgent<Context>(options: {
  context(): Context
  allow: NonNullable<AgentOptions["allow"]>
}) {
  return Object.assign(createAgent({ allow: options.allow }), { context: options.context })
}

export interface DocumentTarget {
  href: string
  label: string
  kind: "document" | "outline"
}

/** Resolve against the current authorized host view for every action, including after soft navigation. */
export function createDocumentNavigationActions(
  targets: () => readonly DocumentTarget[],
  navigate: (href: string) => void,
) {
  return {
    list: targets,
    open(href: string) {
      const target = targets().find((target) => target.href === href)
      if (!target) return { ok: false as const, reason: "unavailable" as const }
      navigate(target.href)
      return { ok: true as const }
    },
  }
}

type Playground = {
  name: string
  active(): boolean
  controls: import("@docs-sdk-dev/core").ExampleControls["props"]
  behavior: Pick<
    ReturnType<typeof import("./playground.js").createPlaygroundStore>,
    "values" | "set" | "reset"
  >
}
type PlaygroundAccess = {
  ref: string
  name: string
  action: "inspect" | "set" | "reset"
  field?: string
}

/** Expose declared playground props in mounted, open views. Hosts retain action-time authorization. */
export function createPlaygroundActions(allow: (request: PlaygroundAccess) => boolean) {
  const registered = new Map<string, Playground>()
  let sequence = 0
  function get(ref: string, action: PlaygroundAccess["action"], field?: string) {
    const item = registered.get(ref)
    return item?.active() &&
      allow({ ref, name: item.name, action: "inspect" }) &&
      (action === "inspect" || allow({ ref, name: item.name, action, field }))
      ? item
      : undefined
  }
  return {
    register(item: Playground) {
      const ref = "playground-" + ++sequence
      registered.set(ref, item)
      return () => {
        registered.delete(ref)
      }
    },
    actions: {
      list() {
        return [...registered.keys()].flatMap((ref) => {
          const item = get(ref, "inspect")
          return item
            ? [
                {
                  ref,
                  name: item.name,
                  controls: item.controls.map(({ name, kind, options }) => ({
                    name,
                    kind,
                    options,
                    value: item.behavior.values()[name],
                  })),
                },
              ]
            : []
        })
      },
      set(ref: string, name: string, value: string | number | boolean | undefined) {
        return { ok: get(ref, "set", name)?.behavior.set(name, value) ?? false }
      },
      reset(ref: string) {
        const item = get(ref, "reset")
        if (item) item.behavior.reset()
        return { ok: !!item }
      },
    },
  }
}

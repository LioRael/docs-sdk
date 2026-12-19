"use client"

import {
  createElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react"
import { Button } from "@ui-sdk/react/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import type {
  ContentScope,
  Context,
  ExampleControls,
  ExamplePreview,
  IslandPreload,
  IslandResource,
} from "@docs-sdk-dev/core"
import type { ContextScopeIdentity } from "@docs-sdk-dev/core/context"
import { resolveContext } from "@docs-sdk-dev/reader"
import { createPlaygroundStore, type PlaygroundValue } from "@docs-sdk-dev/web/playground"
import { useVariantSelection } from "./context.js"

type Example = ComponentType<Record<string, unknown>>
type PlaygroundVariant = {
  id: string
  context: Context
  controls: ExampleControls
  theme?: ExamplePreview["theme"]
  preload?: IslandPreload
  resources?: IslandResource
  load(): Promise<Example>
}

export function VariantPlayground({
  name,
  variants,
  initialContext,
  scope,
  identity,
}: {
  name: string
  variants: readonly PlaygroundVariant[]
  initialContext?: Context
  scope?: ContentScope
  identity?: ContextScopeIdentity
}) {
  const { context, ready } = useVariantSelection(variants, initialContext, scope, identity)
  const selected = resolveContext(variants, context)
  if (selected.status !== "exact")
    return createElement(
      "p",
      { role: "status" },
      selected.status === "ambiguous"
        ? "More than one example matches this context."
        : "Example unavailable for this context.",
    )
  const variant = selected.value
  const key = JSON.stringify([
    variant.id,
    Object.entries(variant.context).sort(([a], [b]) => a.localeCompare(b)),
  ])
  return createElement(Playground, {
    key,
    name,
    controls: variant.controls,
    theme: variant.theme,
    load: variant.load,
    preload: variant.preload,
    resources: ready ? variant.resources : undefined,
  })
}

export function usePlaygroundBehavior(controls?: ExampleControls) {
  const store = useMemo(() => createPlaygroundStore(() => controls), [controls])
  const values = useSyncExternalStore(store.subscribe, store.values, store.serverSnapshot)
  return { values, set: store.set, reset: store.reset }
}

export function Playground({
  name,
  controls,
  load,
  preload,
  resources,
  inline = false,
  theme,
}: {
  name: string
  controls: ExampleControls
  load(): Promise<Example>
  preload?: IslandPreload
  resources?: IslandResource
  inline?: boolean
  theme?: ExamplePreview["theme"]
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const element = trigger.current
    if (!resources || !element || preload === "none") return
    const lifetime = new AbortController()
    void import("@docs-sdk-dev/web/islands")
      .then(({ createIslandPreloader }) => {
        if (lifetime.signal.aborted) return
        const preloader = createIslandPreloader(element.ownerDocument, { signal: lifetime.signal })
        preloader.watch(element, resources, preload, "interaction")
        if (
          (preload === undefined || preload === "auto" || preload === "intent") &&
          element.ownerDocument.activeElement === element
        )
          preloader.preload(resources, "intent")
      })
      .catch(() => {
        // The example's activation loader remains available if optional speculation cannot start.
      })
    return () => lifetime.abort()
  }, [resources, preload])
  const { values, set: setValue, reset } = usePlaygroundBehavior(controls)
  const [expanded, setOpen] = useState(false)
  const [attempt, retry] = useState(0)
  const open = inline || expanded
  const [example, setExample] = useState<{ load: typeof load; component: Example }>()
  const [failed, setFailed] = useState(false)
  const Component = example?.load === load ? example.component : undefined
  useEffect(() => {
    if (!open || Component) return
    let current = true
    setFailed(false)
    void load().then(
      (component) => {
        if (current) setExample({ load, component })
      },
      () => {
        if (current) setFailed(true)
      },
    )
    return () => {
      current = false
    }
  }, [load, open, Component, attempt])
  const body =
    open &&
    createElement(
      "div",
      { className: "example-body", "aria-busy": !Component && !failed },
      Component
        ? createElement(
            "div",
            {
              "data-docs-style-isolate": theme === "inherit" ? undefined : "",
              style: { display: "contents" },
            },
            createElement(Component, { ...controls.fixed, ...values }),
          )
        : createElement(
            "p",
            { role: "status" },
            failed && inline
              ? createElement(Button, { onClick: () => retry(attempt + 1) }, "Retry example")
              : failed
                ? "The example failed to load. Close and reopen it to retry."
                : "Loading example…",
          ),
      Component &&
        controls.props.length > 0 &&
        createElement(
          "fieldset",
          { className: "playground-controls" },
          createElement("legend", null, "Props"),
          ...controls.props.map((control) => {
            const value = values[control.name]
            const set = (next: PlaygroundValue) => setValue(control.name, next)
            if (control.kind === "boolean")
              return createElement(
                "label",
                { key: control.name, className: "control" },
                control.name,
                createElement(
                  Switch,
                  { checked: value === true, onCheckedChange: set },
                  createElement(SwitchThumb),
                ),
              )
            if (control.kind === "select")
              return createElement(
                Select,
                {
                  key: control.name,
                  value: typeof value === "string" ? value : null,
                  onValueChange: (next) => set(typeof next === "string" ? next : undefined),
                },
                createElement(SelectLabel, null, control.name),
                createElement(SelectTrigger, null, createElement(SelectValue)),
                createElement(
                  SelectContent,
                  null,
                  control.options?.map((option) =>
                    createElement(SelectItem, { value: option, key: option }, option),
                  ),
                ),
              )
            return createElement(
              Field,
              { key: control.name, className: "control" },
              createElement(FieldLabel, null, control.name),
              createElement(Input, {
                type: control.kind === "number" ? "number" : "text",
                value: value === undefined ? "" : String(value),
                onValueChange: (next) =>
                  set(control.kind === "number" ? (next === "" ? undefined : Number(next)) : next),
              }),
            )
          }),
          createElement(Button, { className: "playground-reset", onClick: reset }, "Reset props"),
        ),
    )
  return inline
    ? body
    : createElement(
        Collapsible,
        { open, onOpenChange: setOpen },
        createElement(CollapsibleTrigger, { ref: trigger }, "Run " + name),
        createElement(CollapsiblePanel, null, body),
      )
}

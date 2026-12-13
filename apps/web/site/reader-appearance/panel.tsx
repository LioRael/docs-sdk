import { appearanceValues, createAppearance } from "@docs-sdk-dev/web/appearance"
import { Button } from "@ui-sdk/solid/button"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/solid/popover"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch"
import { render } from "@solidjs/web"
import { createSignal, Show } from "solid-js"
import type { Choices, Labels } from "./client.js"
import { settingsIconPath } from "./preferences.js"

type Update = (value: Choices, reset?: boolean) => void

function ThemeChoice(props: { text: Labels; settings: () => Choices; update: Update }) {
  return (
    <SegmentedControl
      aria-label={props.text.theme}
      value={props.settings().theme ?? "islands"}
      onValueChange={(theme) => {
        if (theme === "islands" || theme === "uisdk") props.update({ ...props.settings(), theme })
      }}
    >
      <SegmentedControlIndicator />
      <SegmentedControlItem value="islands">Islands</SegmentedControlItem>
      <SegmentedControlItem value="uisdk">UI SDK</SegmentedControlItem>
    </SegmentedControl>
  )
}

export function openReaderPanel(
  host: HTMLElement,
  text: Labels,
  initial: readonly (string | null)[],
  choices: Choices,
  compact: boolean,
  update: Update,
) {
  const [settings, setSettings] = createSignal(choices)
  const [mobile, setMobile] = createSignal(compact)
  const footerVisible = () =>
    settings().footer ?? ["fixed", "scroll"].includes(initial[mobile() ? 2 : 1] ?? "")
  const root = host.ownerDocument.documentElement
  const scheme = createAppearance(
    appearanceValues.find((value) => value === root.dataset.docsAppearanceDefault),
  )
  const [schemeValue, setScheme] = createSignal(scheme.get().value)
  const stopApplying = scheme.applyTo(root)
  const stopWatching = scheme.subscribe(({ value }) => setScheme(value))
  const dispose = render(
    () => (
      <Popover defaultOpen>
        <PopoverTrigger class="reader-settings-trigger" aria-label={text.trigger}>
          <svg
            viewBox="0 0 20 20"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d={settingsIconPath} />
          </svg>
          <span data-docs-appearance-label>{text.trigger}</span>
        </PopoverTrigger>
        <PopoverContent
          class="docs-control-menu reader-settings-panel"
          align="start"
          sideOffset={4}
        >
          <div class="reader-settings-heading docs-preference-heading">
            <div>
              <PopoverTitle class="docs-preference-title">{text.title}</PopoverTitle>
              <PopoverDescription>{text.description}</PopoverDescription>
            </div>
            <PopoverClose
              aria-label={text.close}
              class="reader-settings-close docs-preference-action"
            >
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path
                  d="m5 5 6 6m0-6-6 6"
                  fill="none"
                  stroke="currentColor"
                  stroke-linecap="round"
                />
              </svg>
            </PopoverClose>
          </div>
          <div class="reader-settings-theme docs-preference-group">
            <div class="reader-settings-row docs-preference-row">
              <span>{text.scheme}</span>
              <SegmentedControl
                aria-label={text.scheme}
                value={schemeValue()}
                onValueChange={(value) => scheme.select(value)}
              >
                <SegmentedControlIndicator />
                {appearanceValues.map((value) => (
                  <SegmentedControlItem value={value}>{text[value]}</SegmentedControlItem>
                ))}
              </SegmentedControl>
            </div>
            <div class="reader-settings-row docs-preference-row">
              <span>{text.theme}</span>
              <ThemeChoice text={text} settings={settings} update={update} />
            </div>
          </div>
          <div class="reader-settings-options docs-preference-group">
            <Show when={!mobile()}>
              <label class="reader-settings-row docs-preference-row">
                {text.header}
                <Switch
                  checked={settings().pageHeader ?? initial[0] === "top"}
                  onCheckedChange={(pageHeader) => update({ ...settings(), pageHeader })}
                >
                  <SwitchThumb />
                </Switch>
              </label>
            </Show>
            <label class="reader-settings-row docs-preference-row">
              {text.footer}
              <Switch
                checked={footerVisible()}
                onCheckedChange={(footer) => update({ ...settings(), footer })}
              >
                <SwitchThumb />
              </Switch>
            </label>
          </div>
          <div class="reader-settings-options docs-preference-group">
            <div class="reader-settings-row docs-preference-row">
              <span>{text.sections}</span>
              <SegmentedControl
                aria-label={text.sections}
                value={
                  settings().sections ?? (initial[5] === "vertical" ? "vertical" : "horizontal")
                }
                onValueChange={(sections) => {
                  if (sections === "horizontal" || sections === "vertical")
                    update({ ...settings(), sections })
                }}
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="horizontal">{text.horizontal}</SegmentedControlItem>
                <SegmentedControlItem value="vertical">{text.vertical}</SegmentedControlItem>
              </SegmentedControl>
            </div>
            <label class="reader-settings-row docs-preference-row">
              {text.group}
              <Switch
                checked={settings().group ?? initial[3] === "group"}
                onCheckedChange={(group) => update({ ...settings(), group })}
              >
                <SwitchThumb />
              </Switch>
            </label>
          </div>
          <div class="reader-settings-actions docs-preference-actions">
            <Button
              class="reader-settings-reset docs-preference-action"
              onClick={() => {
                scheme.set(scheme.defaultValue)
                update({}, true)
              }}
            >
              {text.reset}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    ),
    host,
  )
  return {
    sync(value: Choices, compact: boolean) {
      setSettings(value)
      setMobile(compact)
    },
    dispose() {
      dispose()
      stopWatching()
      stopApplying()
    },
  }
}

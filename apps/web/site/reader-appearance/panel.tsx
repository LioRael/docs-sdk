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
import { Show } from "solid-js"
import type { Choices, Labels } from "./client.js"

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

export function mountFooterTheme(
  host: HTMLElement,
  text: Labels,
  settings: () => Choices,
  update: Update,
) {
  return render(
    () => (
      <div class="reader-footer-theme-controls">
        <span>{text.theme}</span>
        <ThemeChoice text={text} settings={settings} update={update} />
      </div>
    ),
    host,
  )
}

export function openReaderPanel(
  host: HTMLElement,
  text: Labels,
  initial: readonly (string | null)[],
  settings: () => Choices,
  mobile: () => boolean,
  update: Update,
  footerVisible = () =>
    settings().footer ?? ["fixed", "scroll"].includes(initial[mobile() ? 2 : 1] ?? ""),
) {
  return render(
    () => (
      <Popover defaultOpen>
        <PopoverTrigger class="reader-settings-trigger">
          <svg
            viewBox="0 0 20 20"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M3 5h5m3 0h6M3 10h9m3 0h2M3 15h3m3 0h8M8 3v4m4 1v4m-6 1v4" />
          </svg>
          <span>{text.trigger}</span>
        </PopoverTrigger>
        <PopoverContent
          class="reader-settings-panel"
          side="top"
          align="end"
          sideOffset={6}
          collisionPadding={12}
        >
          <div class="reader-settings-heading">
            <div>
              <PopoverTitle>{text.title}</PopoverTitle>
              <PopoverDescription>{text.description}</PopoverDescription>
            </div>
            <PopoverClose aria-label={text.close} class="reader-settings-close">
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
          <Show when={!footerVisible()}>
            <div class="reader-settings-row reader-settings-theme">
              <span>{text.theme}</span>
              <ThemeChoice text={text} settings={settings} update={update} />
            </div>
          </Show>
          <div class="reader-settings-options">
            <label class="reader-settings-row">
              {text.header}
              <Switch
                checked={settings().header ?? initial[0] !== "hidden"}
                onCheckedChange={(header) => update({ ...settings(), header })}
              >
                <SwitchThumb />
              </Switch>
            </label>
            <label class="reader-settings-row">
              {text.footer}
              <Switch
                checked={footerVisible()}
                onCheckedChange={(footer) => update({ ...settings(), footer })}
              >
                <SwitchThumb />
              </Switch>
            </label>
          </div>
          <div class="reader-settings-options">
            <div class="reader-settings-row">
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
            <label class="reader-settings-row">
              {text.group}
              <Switch
                checked={settings().group ?? initial[3] === "group"}
                onCheckedChange={(group) => update({ ...settings(), group })}
              >
                <SwitchThumb />
              </Switch>
            </label>
          </div>
          <div class="reader-settings-actions">
            <Button class="reader-settings-reset" onClick={() => update({}, true)}>
              {text.reset}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    ),
    host,
  )
}

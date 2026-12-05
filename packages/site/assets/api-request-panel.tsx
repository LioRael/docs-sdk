import "@docs-sdk-dev/web/internal/api-request.css"

import { For, Show, untrack } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/solid/password-input"
import { Textarea } from "@ui-sdk/solid/textarea"
import {
  createApiRequestBehavior,
  parseRequestPanel,
  requestPanelFields,
  type PanelProps,
} from "@docs-sdk-dev/solid/content/api-request"

function Secret(props: {
  label: string
  show: string
  value: string
  set: (value: string) => void
}) {
  return (
    <Field class="api-request-field">
      <FieldLabel>{props.label}</FieldLabel>
      <PasswordInput autoComplete="off" value={props.value} onValueChange={props.set}>
        <PasswordInputControl spellcheck={false} />
        <PasswordInputToggle>{props.show}</PasswordInputToggle>
      </PasswordInput>
    </Field>
  )
}

/**
 * A "Try it" panel: fields for the operation's parameters, credentials and body, sent with `fetch` from the reader's
 * browser. Credentials live only in this component's signals; nothing is stored, and leaving the page drops them.
 */
function Panel(props: { data: PanelProps; signal: AbortSignal }) {
  // The request state and its credentials live for this island mount.
  const { data, signal } = untrack(() => props)
  const text = data.text
  const fields = requestPanelFields(data)
  let bodyControl: HTMLTextAreaElement | undefined
  const request = createApiRequestBehavior(data, {
    signal,
    fetch,
    onInvalid: () => bodyControl?.focus(),
  })
  const { set, value, pending, status, result, bodyError } = request
  function send(event: SubmitEvent) {
    event.preventDefault()
    void request.send()
  }

  return (
    <Collapsible class="api-request">
      <CollapsibleTrigger class="api-request-trigger">{text.tryIt}</CollapsibleTrigger>
      <CollapsiblePanel class="api-request-panel">
        <p class="api-request-note">{fields.note}</p>
        <form class="api-request-form" onSubmit={send}>
          <For each={fields.groups}>
            {(group) => (
              <fieldset class="api-request-group">
                <legend>{group.label}</legend>
                <For each={group.fields}>
                  {(field) => (
                    <Field class="api-request-field">
                      <FieldLabel>
                        <code>{field.label}</code>
                      </FieldLabel>
                      <Input
                        required={field.required}
                        spellcheck={false}
                        value={value(field.key)}
                        onValueChange={set(field.key)}
                      />
                      <FieldDescription>{field.description}</FieldDescription>
                      <FieldError />
                    </Field>
                  )}
                </For>
              </fieldset>
            )}
          </For>
          {fields.credentials && (
            <fieldset class="api-request-group">
              <legend>{text.authentication}</legend>
              <For each={fields.credentials}>
                {(field) =>
                  field.secret ? (
                    <Secret
                      label={field.label}
                      show={text.showSecret}
                      value={value(field.key)}
                      set={set(field.key)}
                    />
                  ) : (
                    <Field class="api-request-field">
                      <FieldLabel>{field.label}</FieldLabel>
                      <Input
                        autocomplete="off"
                        spellcheck={false}
                        value={value(field.key)}
                        onValueChange={set(field.key)}
                      />
                    </Field>
                  )
                }
              </For>
            </fieldset>
          )}
          {data.body && (
            <Field
              class="api-request-field api-request-body"
              invalid={bodyError() ? true : undefined}
            >
              <FieldLabel>
                {text.bodyLabel} <code>{data.body.contentType}</code>
              </FieldLabel>
              <Textarea
                ref={(element) => {
                  bodyControl = element
                }}
                rows={fields.bodyRows}
                spellcheck={false}
                required={data.body.required}
                value={value("body")}
                onValueChange={set("body")}
              />
              <FieldError>{(state) => bodyError() || state.message}</FieldError>
            </Field>
          )}
          <Button type="submit" class="api-request-send" disabled={pending()} focusableWhenDisabled>
            <span class="api-request-method">{data.method}</span>{" "}
            {pending() ? text.sending : text.send}
          </Button>
        </form>
        <p class="api-request-status" role="status">
          {status()}
        </p>
        <Show when={result()}>
          {(current) => (
            <section class="api-request-response" aria-label={text.response}>
              <details class="api-request-headers">
                <summary>{text.responseHeaders}</summary>
                <dl>
                  <For each={current().headers}>
                    {([name, header]) => (
                      <>
                        <dt>{name}</dt>
                        <dd>{header}</dd>
                      </>
                    )}
                  </For>
                </dl>
              </details>
              {current().body ? (
                <pre class="api-request-output" tabindex="0" aria-label={text.responseBody}>
                  <code>{current().body}</code>
                </pre>
              ) : (
                <p>{text.emptyBody}</p>
              )}
            </section>
          )}
        </Show>
      </CollapsiblePanel>
    </Collapsible>
  )
}

export function mount(signal: AbortSignal) {
  for (const element of document.querySelectorAll<HTMLElement>(
    '[data-docs-widget="api-request"]',
  )) {
    const data = parseRequestPanel(element.dataset.docsProps ?? "")
    if (!data) continue
    const dispose = render(() => <Panel data={data} signal={signal} />, element)
    signal.addEventListener("abort", dispose, { once: true })
  }
}

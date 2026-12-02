import { createSignal, For, onCleanup, Show } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/solid/password-input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { buildRequest, credentialKey, formatBody, initialValues, parameterKey, type PanelParameter, type PanelProps } from "./api-request.ts"

/** Longer response bodies are cut, so a large download cannot stall the page. */
const shownBody = 100_000
type Result = { status: string; headers: [string, string][]; body: string }

function Secret(props: { label: string; show: string; value: string; set: (value: string) => void }) {
  return <Field class="api-request-field">
    <FieldLabel>{props.label}</FieldLabel>
    <PasswordInput autoComplete="off" value={props.value} onValueChange={props.set}>
      <PasswordInputControl spellcheck={false} />
      <PasswordInputToggle>{props.show}</PasswordInputToggle>
    </PasswordInput>
  </Field>
}

/**
 * A "Try it" panel: fields for the operation's parameters, credentials and body, sent with `fetch` from the reader's
 * browser. Credentials live only in this component's signals; nothing is stored, and leaving the page drops them.
 */
function Panel(props: { data: PanelProps; signal: AbortSignal }) {
  const data = props.data
  const text = data.text
  const [values, setValues] = createSignal<Record<string, string>>(initialValues(data))
  const set = (key: string) => (value: string) => setValues(current => ({ ...current, [key]: value }))
  const value = (key: string) => values()[key] ?? ""
  const [pending, setPending] = createSignal(false)
  const [status, setStatus] = createSignal("")
  const [result, setResult] = createSignal<Result>()
  const [bodyError, setBodyError] = createSignal("")
  let controller: AbortController | undefined
  let bodyControl: HTMLTextAreaElement | undefined
  onCleanup(() => controller?.abort())

  async function send(event: SubmitEvent) {
    event.preventDefault()
    let request: ReturnType<typeof buildRequest>
    try { request = buildRequest(data, values()) } catch (error) {
      setBodyError((error as Error).message)
      setStatus((error as Error).message)
      bodyControl?.focus()
      return
    }
    controller?.abort()
    const own = controller = new AbortController()
    const stop = () => own.abort()
    props.signal.addEventListener("abort", stop, { once: true })
    setPending(true)
    setResult(undefined)
    setStatus(text.sending)
    const started = performance.now()
    try {
      const response = await fetch(request.url, { method: request.method, headers: request.headers, body: request.body,
        signal: own.signal, credentials: "omit", cache: "no-store" })
      const received = await response.text()
      if (own.signal.aborted) return
      const line = `${response.status} ${response.statusText}`.trim()
      const formatted = formatBody(received, response.headers.get("content-type"))
      setResult({ status: line, headers: [...response.headers], body: formatted.length > shownBody ? formatted.slice(0, shownBody) + "\n…" : formatted })
      setStatus(`${line} · ${Math.round(performance.now() - started)} ms`)
    } catch {
      if (!own.signal.aborted) setStatus(text.requestFailed)
    } finally {
      props.signal.removeEventListener("abort", stop)
      if (controller === own) setPending(false)
    }
  }

  const parameterField = (parameter: PanelParameter) => <Field class="api-request-field">
    <FieldLabel><code>{parameter.name}</code></FieldLabel>
    <Input required={parameter.required} spellcheck={false} value={value(parameterKey(parameter))} onValueChange={set(parameterKey(parameter))} />
    <FieldDescription>{[parameter.type, parameter.description].filter(Boolean).join(" · ")}</FieldDescription>
    <FieldError />
  </Field>
  const group = (legend: string, location: PanelParameter["in"]) => {
    const parameters = data.parameters.filter(parameter => parameter.in === location)
    return parameters.length ? <fieldset class="api-request-group"><legend>{legend}</legend>
      <For each={parameters}>{parameterField}</For>
    </fieldset> : undefined
  }

  return <Collapsible class="api-request">
    <CollapsibleTrigger class="api-request-trigger">{text.tryIt}</CollapsibleTrigger>
    <CollapsiblePanel class="api-request-panel">
      <p class="api-request-note">{text.tryItNote.replace("{server}", data.server)} {data.credentials ? text.tryItCredentials : ""}</p>
      <form class="api-request-form" onSubmit={send}>
        {group(text.pathParameters, "path")}
        {group(text.queryParameters, "query")}
        {group(text.headerParameters, "header")}
        {data.credentials && <fieldset class="api-request-group"><legend>{text.authentication}</legend>
          <For each={data.credentials}>{credential => credential.kind === "basic" ? <>
            <Field class="api-request-field">
              <FieldLabel>{text.username}</FieldLabel>
              <Input autocomplete="off" spellcheck={false} value={value(credentialKey(credential))} onValueChange={set(credentialKey(credential))} />
            </Field>
            <Secret label={text.password} show={text.showSecret} value={value(credentialKey(credential, "password"))}
              set={set(credentialKey(credential, "password"))} />
          </> : <Secret label={credential.kind === "bearer" ? `${text.token} (${credential.scheme})` : `${credential.parameter} (${credential.scheme})`}
            show={text.showSecret} value={value(credentialKey(credential))} set={set(credentialKey(credential))} />}</For>
        </fieldset>}
        {data.body && <Field class="api-request-field api-request-body" invalid={bodyError() ? true : undefined}>
          <FieldLabel>{text.bodyLabel} <code>{data.body.contentType}</code></FieldLabel>
          <Textarea ref={element => { bodyControl = element }} rows={Math.min(16, Math.max(4, data.body.value.split("\n").length + 1))}
            spellcheck={false} required={data.body.required} value={value("body")}
            onValueChange={next => { setBodyError(""); set("body")(next) }} />
          <FieldError>{state => bodyError() || state.message}</FieldError>
        </Field>}
        <Button type="submit" class="api-request-send" disabled={pending()} focusableWhenDisabled>
          <span class="api-request-method">{data.method}</span> {pending() ? text.sending : text.send}
        </Button>
      </form>
      <p class="api-request-status" role="status">{status()}</p>
      <Show when={result()}>{current => <section class="api-request-response" aria-label={text.response}>
        <details class="api-request-headers">
          <summary>{text.responseHeaders}</summary>
          <dl><For each={current().headers}>{([name, header]) => <><dt>{name}</dt><dd>{header}</dd></>}</For></dl>
        </details>
        {current().body
          ? <pre class="api-request-output" tabindex="0" aria-label={text.responseBody}><code>{current().body}</code></pre>
          : <p>{text.emptyBody}</p>}
      </section>}</Show>
    </CollapsiblePanel>
  </Collapsible>
}

export function mount(signal: AbortSignal) {
  for (const element of document.querySelectorAll<HTMLElement>('[data-docs-widget="api-request"]')) {
    let data: PanelProps
    try { data = JSON.parse(element.dataset.docsProps ?? "") as PanelProps } catch { continue }
    const dispose = render(() => <Panel data={data} signal={signal} />, element)
    signal.addEventListener("abort", dispose, { once: true })
  }
}

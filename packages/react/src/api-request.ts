"use client"

import {
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react"
import { Button } from "@ui-sdk/react/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input"
import { Textarea } from "@ui-sdk/react/textarea"
import {
  createApiRequestBehavior,
  requestPanelFields,
  type PanelProps,
} from "@docs-sdk-dev/web/api-request"

export { parseRequestPanel } from "@docs-sdk-dev/web/api-request"

type RequestOptions = Parameters<typeof createApiRequestBehavior>[1]

export function useApiRequestBehavior(
  data: PanelProps,
  { fetch, signal, onInvalid }: RequestOptions,
) {
  const request = useMemo(
    () => createApiRequestBehavior(data, { fetch, signal, onInvalid }),
    [data, fetch, signal, onInvalid],
  )
  useEffect(() => request.dispose, [request])
  const state = useSyncExternalStore(request.subscribe, request.snapshot, request.serverSnapshot)
  return { request, state }
}

export function ApiRequestPanel({
  data,
  transport = globalThis.fetch,
  signal,
}: {
  data: PanelProps
  transport?: RequestOptions["fetch"]
  signal?: AbortSignal
}) {
  const text = data.text
  const fields = useMemo(() => requestPanelFields(data), [data])
  const body = useRef<HTMLTextAreaElement>(null)
  const onInvalid = useCallback(() => body.current?.focus(), [])
  const {
    request,
    state: { values, pending, status, result, bodyError },
  } = useApiRequestBehavior(data, { fetch: transport, signal, onInvalid })
  const input = (key: string) => ({
    value: values[key] ?? "",
    onValueChange: request.set(key),
    spellCheck: false,
  })
  return createElement(
    Collapsible,
    { className: "api-request" },
    createElement(CollapsibleTrigger, { className: "api-request-trigger" }, text.tryIt),
    createElement(
      CollapsiblePanel,
      { className: "api-request-panel" },
      createElement("p", { className: "api-request-note" }, fields.note),
      createElement(
        "form",
        {
          className: "api-request-form",
          onSubmit(event) {
            event.preventDefault()
            void request.send()
          },
        },
        fields.groups.map((group) =>
          createElement(
            "fieldset",
            { className: "api-request-group", key: group.location },
            createElement("legend", null, group.label),
            group.fields.map((field) =>
              createElement(
                Field,
                { className: "api-request-field", key: field.key },
                createElement(FieldLabel, null, createElement("code", null, field.label)),
                createElement(Input, { ...input(field.key), required: field.required }),
                createElement(FieldDescription, null, field.description),
                createElement(FieldError),
              ),
            ),
          ),
        ),
        fields.credentials &&
          createElement(
            "fieldset",
            { className: "api-request-group" },
            createElement("legend", null, text.authentication),
            fields.credentials.map((field) =>
              createElement(
                Field,
                { key: field.key, className: "api-request-field" },
                createElement(FieldLabel, null, field.label),
                field.secret
                  ? createElement(
                      PasswordInput,
                      { autoComplete: "off", ...input(field.key) },
                      createElement(PasswordInputControl, { spellCheck: false }),
                      createElement(PasswordInputToggle, null, text.showSecret),
                    )
                  : createElement(Input, { autoComplete: "off", ...input(field.key) }),
              ),
            ),
          ),
        data.body &&
          createElement(
            Field,
            {
              className: "api-request-field api-request-body",
              invalid: bodyError ? true : undefined,
            },
            createElement(
              FieldLabel,
              null,
              text.bodyLabel + " ",
              createElement("code", null, data.body.contentType),
            ),
            createElement(Textarea, {
              ...input("body"),
              ref: body,
              rows: fields.bodyRows,
              required: data.body.required,
            }),
            createElement(FieldError, { children: (state) => bodyError || state.message }),
          ),
        createElement(
          Button,
          {
            type: "submit",
            className: "api-request-send",
            disabled: pending,
            focusableWhenDisabled: true,
          },
          createElement("span", { className: "api-request-method" }, data.method),
          " ",
          pending ? text.sending : text.send,
        ),
      ),
      createElement("p", { className: "api-request-status", role: "status" }, status),
      result &&
        createElement(
          "section",
          { className: "api-request-response", "aria-label": text.response },
          createElement(
            "details",
            { className: "api-request-headers" },
            createElement("summary", null, text.responseHeaders),
            createElement(
              "dl",
              null,
              result.headers.map(([name, value]) =>
                createElement(
                  Fragment,
                  { key: name },
                  createElement("dt", null, name),
                  createElement("dd", null, value),
                ),
              ),
            ),
          ),
          result.body
            ? createElement(
                "pre",
                { className: "api-request-output", tabIndex: 0, "aria-label": text.responseBody },
                createElement("code", null, result.body),
              )
            : createElement("p", null, text.emptyBody),
        ),
    ),
  )
}

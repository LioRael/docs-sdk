import { Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { ApiReference, createApiRequestBehavior } from "@docs-sdk-dev/solid/content"
import "./_shared/demo.css"

const text = {
  tryIt: "Try it",
  tryItNote: "This reads a public file.",
  tryItCredentials: "Credentials",
  pathParameters: "Path parameters",
  queryParameters: "Query parameters",
  headerParameters: "Headers",
  authentication: "Authentication",
  token: "Token",
  username: "Username",
  password: "Password",
  showSecret: "Show secret",
  bodyLabel: "Body",
  send: "Send",
  sending: "Sending…",
  response: "Response",
  responseHeaders: "Headers",
  responseBody: "Body",
  requestFailed: "The request failed.",
  invalidJson: "Enter valid JSON.",
  emptyBody: "A body is required.",
}

export default function ApiRequestExample(props: { locale?: string } = {}) {
  const request = createApiRequestBehavior(
    {
      method: "GET",
      server: globalThis.location?.origin ?? "",
      path: "/manifest.json",
      parameters: [],
      text,
    },
    {
      fetch: (input, init) => {
        if (new URL(String(input)).pathname !== "/manifest.json")
          throw new Error("Unexpected request path")
        return fetch(input, init)
      },
    },
  )
  return (
    <div class="framework-demo">
      <ApiReference.Request
        onSubmit={(event) => {
          event.preventDefault()
          void request.send()
        }}
      >
        <Button type="submit" disabled={request.pending()}>
          {props.locale === "zh-CN" ? "读取清单" : "Read manifest"}
        </Button>
      </ApiReference.Request>
      <ApiReference.Response aria-live="polite">
        {request.status() || "GET /manifest.json"}
      </ApiReference.Response>
      <Show when={request.result()}>{(result) => <pre>{result().body.slice(0, 600)}</pre>}</Show>
    </div>
  )
}

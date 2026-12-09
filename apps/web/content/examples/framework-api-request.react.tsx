/** @jsxImportSource react */
"use client"

import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { ApiReference, useApiRequestBehavior } from "@docs-sdk-dev/react/content/client"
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

function requestManifest(input: RequestInfo | URL, init?: RequestInit) {
  if (new URL(String(input)).pathname !== "/manifest.json")
    throw new Error("Unexpected request path")
  return fetch(input, init)
}

export default function ApiRequestExample() {
  const [data] = useState(() => ({
    method: "GET",
    server: globalThis.location?.origin ?? "",
    path: "/manifest.json",
    parameters: [],
    text,
  }))
  const { request, state } = useApiRequestBehavior(data, { fetch: requestManifest })
  return (
    <div className="framework-demo">
      <ApiReference.Request
        onSubmit={(event) => {
          event.preventDefault()
          void request.send()
        }}
      >
        <Button type="submit" disabled={state.pending}>
          Read manifest
        </Button>
      </ApiReference.Request>
      <ApiReference.Response aria-live="polite">
        {state.status || "GET /manifest.json"}
      </ApiReference.Response>
      {state.result && <pre>{state.result.body.slice(0, 600)}</pre>}
    </div>
  )
}

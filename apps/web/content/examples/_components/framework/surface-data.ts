import { createDocsRuntime, type LoadOptions } from "@docs-sdk-dev/web/runtime"
import type { ContextController } from "@docs-sdk-dev/core/context"
import type { Manifest } from "@docs-sdk-dev/reader"
import type { PanelProps } from "@docs-sdk-dev/web/api-request"

export const framework = "/framework/hosts/"
export const codeBlock = "/framework/components/code/code-block/"
export const tabs = "/framework/components/disclosure/tabs/"

export function openRuntime(signal?: AbortSignal) {
  const readText = async (path: string, options?: LoadOptions) => {
    const request = options?.signal
    const lifetime = signal && request ? AbortSignal.any([signal, request]) : (signal ?? request)
    const response = await fetch("/" + path, { signal: lifetime })
    if (!response.ok) throw new Error("Publication artifact unavailable")
    return response.text()
  }
  return readText("manifest.json").then((text) =>
    createDocsRuntime({ reader: { manifest: JSON.parse(text) as Manifest, readText } }),
  )
}

export function exampleDimensions() {
  return { locale: globalThis.document?.documentElement.lang === "zh-CN" ? "zh-CN" : "en" }
}

export type PreviewContextProps = { docsContext?: ContextController }

export function exampleContext(context?: ContextController) {
  const framework = context?.get("framework")
  const integration = context?.get("integration")
  return {
    ...exampleDimensions(),
    ...(typeof framework === "string" && { framework }),
    ...(typeof integration === "string" && { integration }),
  }
}

export const view = {
  name: "reference",
  context: {},
  reads: [],
  nodes: [
    {
      id: "guides",
      kind: "group",
      title: "Framework",
      children: [
        {
          id: "code",
          kind: "document",
          title: "Code Block",
          document: "framework/components/code/code-block",
          route: codeBlock,
        },
        {
          id: "tabs",
          kind: "document",
          title: "Tabs",
          document: "framework/components/disclosure/tabs",
          route: tabs,
        },
      ],
    },
  ],
}

export const requestText: PanelProps["text"] = {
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

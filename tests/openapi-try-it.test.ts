import { readCollection } from "./fixtures/read-collection.ts"
import { inlineSource } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { createCompiler, DocsError, documentMarkdown, type Document } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { apiReference, canTryOperation } from "../packages/openapi/src/index.ts"
import {
  buildRequest,
  formatBody,
  initialValues,
  type PanelProps,
} from "@docs-sdk-dev/solid/content/api-request"
import { createApiRequestBehavior } from "@docs-sdk-dev/web/api-request"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const files = new Map<string, string>()
const read = async (path: string) => {
  const text = files.get(path)
  if (text === undefined) throw new Error(`missing ${path}`)
  return { text, revision: digest(text) }
}

files.set(
  "shop.json",
  JSON.stringify(
    {
      openapi: "3.1.0",
      info: { title: "Shop", version: "1" },
      servers: [
        { url: "https://{region}.shop.example/api/", variables: { region: { default: "eu" } } },
      ],
      components: {
        securitySchemes: {
          key: { type: "apiKey", in: "header", name: "X-Api-Key" },
          session: { type: "apiKey", in: "cookie", name: "sid" },
          token: { type: "http", scheme: "bearer" },
          login: { type: "http", scheme: "basic" },
        },
      },
      paths: {
        "/orders/{id}": {
          patch: {
            operationId: "updateOrder",
            summary: "Update an order",
            security: [{ key: [], session: [] }],
            parameters: [
              {
                name: "id",
                in: "path",
                required: true,
                schema: { type: "string" },
                example: "o-1",
              },
              {
                name: "dryRun",
                in: "query",
                required: true,
                schema: { type: "boolean" },
                description: "Validate only.",
              },
              { name: "X-Trace", in: "header", schema: { type: "string" } },
              { name: "theme", in: "cookie", schema: { type: "string" } },
            ],
            requestBody: {
              required: true,
              content: {
                "application/json": { schema: { type: "object" }, example: { paid: true } },
              },
            },
            responses: { "200": { description: "Updated." } },
          },
        },
        "/me": {
          get: {
            operationId: "me",
            security: [{}, { token: [] }, { login: [] }],
            responses: { "200": { description: "You." } },
          },
        },
        "/upload": {
          post: {
            operationId: "upload",
            security: [{ login: [] }],
            requestBody: { content: { "multipart/form-data": { schema: { type: "object" } } } },
            responses: { "204": { description: "Stored." } },
          },
        },
        "/health": {
          servers: [{ url: "/relative" }],
          get: { operationId: "health", responses: { "200": { description: "Up." } } },
        },
        "/{tenant}/ping": {
          servers: [{ url: "https://{tenant}.example" }],
          get: { operationId: "ping", responses: { "200": { description: "Pong." } } },
        },
      },
    },
    null,
    2,
  ),
)

const compile = async (options: { tryIt?: boolean } = {}) => {
  const collection = apiReference({ id: "shop", scope: "shop", spec: "shop.json", ...options })
  return createCompiler(read).collection(collection, await readCollection(collection, read), {
    definitionRevision: "d",
  })
}
const overview = (document: Document) =>
  document.sections.find((section) => section.id === "overview")!.artifacts[0]!
const panelOf = (document: Document): PanelProps | undefined => {
  const match = /<div data-docs-widget="api-request" data-docs-props="([^"]*)"><\/div>/.exec(
    overview(document).html,
  )
  return match
    ? (JSON.parse(
        match[1]!
          .replaceAll("&quot;", '"')
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">")
          .replaceAll("&amp;", "&"),
      ) as PanelProps)
    : undefined
}

test("API pages with an absolute server get a web-only request panel built from the operation's facts", async () => {
  const [update, me, upload, health, ping] = await compile()
  const panel = panelOf(update!)!
  assert.equal(panel.method, "PATCH")
  assert.equal(
    panel.server,
    "https://eu.shop.example/api",
    "server variables take their defaults and the trailing slash goes",
  )
  assert.equal(panel.path, "/orders/{id}")
  assert.deepEqual(
    panel.parameters.map((parameter) => [
      parameter.name,
      parameter.in,
      parameter.required,
      parameter.value ?? null,
    ]),
    [
      ["id", "path", true, "o-1"],
      ["dryRun", "query", true, null],
      ["X-Trace", "header", false, null],
    ],
    "cookie parameters are left out",
  )
  assert.deepEqual(
    panel.credentials,
    [{ scheme: "key", kind: "apiKey", in: "header", parameter: "X-Api-Key" }],
    "a cookie key cannot be sent",
  )
  assert.deepEqual(panel.body, {
    contentType: "application/json",
    required: true,
    json: true,
    value: '{\n  "paid": true\n}',
  })
  assert.equal(panel.text.tryIt, "Try it")
  assert.deepEqual(
    panelOf(me!)!.credentials,
    [{ scheme: "token", kind: "bearer" }],
    "the first alternative that needs credentials",
  )
  assert.equal(panelOf(upload!)!.body, undefined, "a multipart body is not edited as text")
  assert.deepEqual(panelOf(upload!)!.credentials, [{ scheme: "login", kind: "basic" }])
  assert.equal(
    panelOf(health!),
    undefined,
    "a relative server cannot be called from another origin",
  )
  assert.equal(panelOf(ping!), undefined, "an unresolved server variable cannot be called")
  assert.deepEqual(overview(update!).losses, [
    {
      target: "markdown",
      kind: "interactive-example",
      severity: "info",
      source: "shop.json",
      message: "The interactive API request panel appears on the web only.",
    },
  ])
  assert.equal(overview(health!).losses, undefined)
})

test("the panel adds nothing to Markdown or entities, and tryIt: false turns it off", async () => {
  const [withPanel, without] = [await compile(), await compile({ tryIt: false })]
  for (const [index, document] of withPanel.entries()) {
    assert.equal(documentMarkdown(document), documentMarkdown(without[index]!))
    assert.doesNotMatch(documentMarkdown(document), /Try it|Send request|CORS/)
    assert.deepEqual(document.entities, without[index]!.entities)
  }
  assert.ok(without.every((document) => !panelOf(document) && !overview(document).losses))
})

test("French pages write the panel's text in French, and projects can override it", async () => {
  const collection = apiReference({
    id: "shop",
    scope: "shop",
    spec: "shop.json",
    context: { locale: "fr" },
    text: { fr: { send: "Lancer" } },
  })
  const [update] = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )
  const panel = panelOf(update!)!
  assert.equal(panel.text.tryIt, "Essayer")
  assert.equal(panel.text.send, "Lancer")
})

test("canTryOperation accepts only absolute http(s) servers", () => {
  assert.equal(canTryOperation({ server: "https://api.example/v1" }), true)
  assert.equal(canTryOperation({ server: "http://127.0.0.1:8080" }), true)
  assert.equal(canTryOperation({ server: "/v1" }), false)
  assert.equal(canTryOperation({ server: "ftp://files.example" }), false)
  assert.equal(canTryOperation({}), false)
})

test("a widget needs a valid name and text around it, and its props are escaped in the attribute", async () => {
  const compileWidget = async (fragment: {
    markdown: string
    widget: { name: string; props: Record<string, unknown>; description: string }
  }) => {
    const template = defineTemplate<null>({
      id: "w",
      source: "w.ts",
      sections: [{ id: "body", build: () => fragment }],
    })
    const collection = defineCollection({
      id: "w",
      scope: "w",
      template,
      from: inlineSource(() => [{ id: "page", title: "Page", data: null }]),
    })
    return createCompiler(read).collection(collection, await readCollection(collection, read), {
      definitionRevision: "d",
    })
  }
  const [page] = await compileWidget({
    markdown: "Text.",
    widget: { name: "demo-panel", props: { quote: `"<b>&</b>"` }, description: "demo" },
  })
  assert.match(
    page!.sections[0]!.artifacts[0]!.html,
    /data-docs-props="\{&quot;quote&quot;:&quot;\\&quot;&lt;b&gt;&amp;&lt;\/b&gt;\\&quot;&quot;\}"/,
  )
  await assert.rejects(
    compileWidget({
      markdown: "Text.",
      widget: { name: "Bad Name", props: {}, description: "demo" },
    }),
    (error: unknown) => error instanceof DocsError && error.code === "DOCS_TEMPLATE_INVALID_CONFIG",
  )
  await assert.rejects(
    compileWidget({ markdown: " ", widget: { name: "demo", props: {}, description: "demo" } }),
    (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
  )
})

const text = Object.fromEntries(
  [
    "tryIt",
    "tryItNote",
    "tryItCredentials",
    "pathParameters",
    "queryParameters",
    "headerParameters",
    "authentication",
    "token",
    "username",
    "password",
    "showSecret",
    "bodyLabel",
    "send",
    "sending",
    "response",
    "responseHeaders",
    "responseBody",
    "requestFailed",
    "emptyBody",
  ].map((key) => [key, key]),
) as PanelProps["text"]
const props: PanelProps = {
  method: "patch",
  server: "https://api.example/v1",
  path: "/orders/{id}/items/{item}",
  parameters: [
    { name: "id", in: "path", required: true, type: "string", value: "a/b" },
    { name: "item", in: "path", required: true, type: "integer" },
    { name: "q", in: "query", required: false, type: "string", value: "x y" },
    { name: "empty", in: "query", required: false, type: "string" },
    { name: "X-Trace", in: "header", required: false, type: "string", value: "t-1" },
  ],
  credentials: [
    { scheme: "login", kind: "basic" },
    { scheme: "key", kind: "apiKey", in: "query", parameter: "api_key" },
    { scheme: "token", kind: "bearer" },
  ],
  body: { contentType: "application/json", required: true, json: true, value: '{"a":1}' },
  text: { ...text, invalidJson: "Bad JSON." },
}

test("the browser request fills the path, query, headers, credentials and body the reader entered", () => {
  const values = {
    ...initialValues(props),
    "param:path:item": "7",
    "credential:login": "ana",
    "credential:login:password": "pässword",
    "credential:key": "k&1",
  }
  assert.deepEqual(buildRequest(props, values), {
    method: "PATCH",
    url: "https://api.example/v1/orders/a%2Fb/items/7?q=x+y&api_key=k%261",
    headers: [
      ["X-Trace", "t-1"],
      ["Authorization", "Basic " + Buffer.from("ana:pässword").toString("base64")],
      ["Content-Type", "application/json"],
    ],
    body: '{"a":1}',
  })
  assert.throws(
    () => buildRequest(props, { ...values, body: "{" }),
    (error: Error & { field?: string }) => error.field === "body" && error.message === "Bad JSON.",
  )
  const get = buildRequest(
    { ...props, method: "GET" },
    { ...values, "credential:login": "", "credential:login:password": "", "credential:token": "t" },
  )
  assert.equal(get.body, undefined, "GET sends no body")
  assert.deepEqual(
    get.headers,
    [
      ["X-Trace", "t-1"],
      ["Authorization", "Bearer t"],
    ],
    "empty credentials are not sent",
  )
  assert.equal(formatBody('{"a":[1]}', "application/problem+json"), '{\n  "a": [\n    1\n  ]\n}')
  assert.equal(formatBody("{oops", "application/json"), "{oops")
  assert.equal(formatBody('{"a":1}', "text/plain"), '{"a":1}')
})

test("API request state cancels superseded work and ignores late responses", async () => {
  const queue: { signal: AbortSignal; complete(response: Response): void }[] = []
  const lifetime = new AbortController()
  let focused = 0
  const request = createApiRequestBehavior(props, {
    signal: lifetime.signal,
    onInvalid: () => {
      focused++
    },
    fetch: async (_url, init) =>
      new Promise((resolve) => {
        queue.push({ signal: init!.signal!, complete: resolve })
      }),
  })
  const server = request.serverSnapshot()
  assert.equal(request.snapshot(), server)
  const first = request.send()
  assert.equal(request.pending(), true)
  request.set("body")("{")
  await request.send()
  assert.equal(queue[0]!.signal.aborted, true)
  assert.equal(request.bodyError(), "Bad JSON.")
  assert.equal(request.pending(), false)
  assert.equal(focused, 1)
  queue[0]!.complete(new Response("Stale"))
  await first
  assert.equal(request.status(), "Bad JSON.")
  assert.equal(request.result(), undefined)

  request.set("body")("{}")
  assert.equal(request.bodyError(), "")
  const second = request.send()
  queue[1]!.complete(
    new Response('{"ok":true}', {
      status: 200,
      statusText: "OK",
      headers: { "content-type": "application/json" },
    }),
  )
  await second
  assert.equal(request.pending(), false)
  assert.equal(request.result()?.body, '{\n  "ok": true\n}')
  assert.equal(server.pending, false)

  const third = request.send()
  lifetime.abort()
  assert.equal(request.pending(), false)
  assert.equal(queue[2]!.signal.aborted, true)
  queue[2]!.complete(new Response("Stale again"))
  await third
  assert.equal(request.result(), undefined)
})

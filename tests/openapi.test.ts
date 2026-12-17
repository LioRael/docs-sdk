import { readCollection } from "./fixtures/read-collection.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { stringify } from "yaml"
import {
  buildSemanticIndex,
  createCompiler,
  DocsError,
  documentMarkdown,
  encodeSemanticShards,
} from "@docs-sdk-dev/core"
import { checkContracts } from "@docs-sdk-dev/core"
import {
  createSemanticLoader,
  createSemanticReader,
  semanticOutline,
  type Manifest,
} from "@docs-sdk-dev/reader"
import {
  apiEntities,
  openApiEntities,
  apiReference,
  apiTextFor,
  extractOpenApi,
} from "../packages/openapi/src/index.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const spec = "content/api/components.openapi.json"
const files = new Map<string, string>()
const read = async (path: string) => {
  const text =
    files.get(path) ?? (await readFile(path === spec ? "apps/playground/" + path : path, "utf8"))
  return { text, revision: digest(text) }
}

test("extraction keeps document order, resolves local schema references and records line ranges", async () => {
  const api = await extractOpenApi(read, spec)
  assert.deepEqual(
    api.operations.map(
      (operation) => `${operation.method} ${operation.path} ${operation.operationId}`,
    ),
    [
      "GET /components listComponents",
      "GET /components/{id} getComponent",
      "PUT /components/{id} updateComponent",
    ],
  )
  const update = api.operations[2]!
  assert.deepEqual(update.requestBody, {
    required: true,
    contentType: "application/json",
    schema: "ComponentInput",
  })
  assert.deepEqual(
    update.responses.map((response) => [response.status, response.schema ?? null]),
    [
      ["200", "Component"],
      ["401", null],
    ],
  )
  assert.deepEqual(api.operations[0]!.responses[0]!.schema, "Component[]")
  assert.deepEqual(
    api.operations[0]!.parameters.map((parameter) => [
      parameter.name,
      parameter.in,
      parameter.type,
      parameter.required,
    ]),
    [
      ["framework", "query", "string", false],
      ["limit", "query", "integer", false],
    ],
  )
  const lines = (await readFile("apps/playground/" + spec, "utf8")).split("\n")
  assert.match(lines[update.range.start - 1]!, /^\s*"put": \{/)
  const input = api.schemas.find((schema) => schema.name === "ComponentInput")!
  assert.match(lines[input.fields[1]!.range.start - 1]!, /^\s*"deprecated":/)
  assert.deepEqual(
    input.fields.map((field) => [field.name, field.required]),
    [
      ["name", true],
      ["deprecated", false],
    ],
  )
})

test("a YAML document extracts the same facts as its JSON form, with line ranges into the YAML", async () => {
  const yaml = stringify(JSON.parse(await readFile("apps/playground/" + spec, "utf8")))
  files.set("components.openapi.yaml", yaml)
  const fromJson = await extractOpenApi(read, spec)
  const fromYaml = await extractOpenApi(read, "components.openapi.yaml")
  const facts = (api: typeof fromJson) =>
    JSON.stringify(api, (key, value: unknown) =>
      key === "range" || key === "source" || key === "revision" ? undefined : value,
    )
  assert.equal(facts(fromYaml), facts(fromJson))
  const lines = yaml.split("\n")
  const update = fromYaml.operations[2]!
  assert.match(lines[update.range.start - 1]!, /^\s*put:$/)
  assert.ok(update.range.end > update.range.start && lines[update.range.end - 1]!.trim() !== "")
  const field = fromYaml.schemas.find((schema) => schema.name === "ComponentInput")!.fields[1]!
  assert.match(lines[field.range.start - 1]!, /^\s*deprecated:$/)
  assert.match(lines[fromYaml.operations[0]!.range.start - 1]!, /^\s*get:$/)
})

test("schemas can live in other project files, resolved relative to the file that refers to them", async () => {
  files.set(
    "split/api.yaml",
    [
      "openapi: 3.1.0",
      "info:",
      "  title: Pets",
      "  version: 1.0.0",
      "paths:",
      "  /pets/{id}:",
      "    get:",
      "      operationId: getPet",
      "      responses:",
      '        "200":',
      "          description: The pet.",
      "          content:",
      "            application/json:",
      "              schema:",
      "                $ref: ./shared.yaml#/components/schemas/Pet",
      "    put:",
      "      operationId: putPet",
      "      requestBody:",
      "        content:",
      "          application/json:",
      "            schema:",
      "              $ref: models/Tag.yaml",
      "      responses:",
      '        "204":',
      "          description: Saved.",
      "",
    ].join("\n"),
  )
  files.set(
    "split/shared.yaml",
    [
      "components:",
      "  schemas:",
      "    Pet:",
      "      type: object",
      "      required: [name]",
      "      properties:",
      "        name:",
      "          type: string",
      "          description: The name.",
      "        tags:",
      "          type: array",
      "          items:",
      "            $ref: models/Tag.yaml",
      "",
    ].join("\n"),
  )
  files.set(
    "split/models/Tag.yaml",
    [
      "type: object",
      "properties:",
      "  label:",
      "    type: string",
      "    description: Shown on the pet.",
      "",
    ].join("\n"),
  )
  const api = await extractOpenApi(read, "split/api.yaml")
  assert.deepEqual(
    api.operations.map((operation) => [
      operation.operationId,
      operation.requestBody?.schema ?? null,
      operation.responses[0]!.schema ?? null,
    ]),
    [
      ["getPet", null, "Pet"],
      ["putPet", "Tag", null],
    ],
  )
  assert.deepEqual(
    api.schemas.map((schema) => [
      schema.name,
      schema.source,
      schema.range.start,
      schema.fields.map((field) => `${field.name}:${field.type}`),
    ]),
    [
      ["Pet", "split/shared.yaml", 3, ["name:string", "tags:Tag[]"]],
      ["Tag", "split/models/Tag.yaml", 1, ["label:string"]],
    ],
  )
  const { entities } = apiEntities(api, api.operations[0]!, { scope: "pets" })
  const pet = entities.find((entity) => entity.id === "schema:pets/Pet")!
  assert.deepEqual(
    [pet.provenance[0]!.source, pet.provenance[0]!.revision],
    ["split/shared.yaml", digest(files.get("split/shared.yaml")!)],
  )
  assert.equal(
    entities.find((entity) => entity.id === "field:pets/Pet#name")!.provenance[0]!.range!.start,
    7,
  )

  const failures: [string, string, number][] = [
    ["https://example.com/pet.yaml", "split/api.yaml", 14],
    ["../../outside.yaml", "split/api.yaml", 14],
    ["./missing.yaml#/components/schemas/Pet", "split/api.yaml", 14],
    ["./shared.yaml#/definitions/Pet", "split/api.yaml", 14],
    ["./shared.yaml#/components/schemas/Cat", "split/api.yaml", 14],
  ]
  for (const [ref, at, line] of failures) {
    files.set(
      "split/bad.yaml",
      files.get("split/api.yaml")!.replace("./shared.yaml#/components/schemas/Pet", ref),
    )
    await assert.rejects(
      extractOpenApi(read, "split/bad.yaml"),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_OPENAPI_REF" &&
        error.location.source === at.replace("api", "bad") &&
        error.location.line === line,
      ref,
    )
  }
  files.set("split/models/Pet.yaml", "type: object\n")
  files.set(
    "split/bad.yaml",
    files.get("split/api.yaml")!.replace("models/Tag.yaml", "models/Pet.yaml"),
  )
  await assert.rejects(
    extractOpenApi(read, "split/bad.yaml"),
    /Two different schemas are named Pet/,
  )
})

test("parameters, responses and request bodies follow references, here or in another file", async () => {
  files.set(
    "parts/api.yaml",
    [
      "openapi: 3.1.0",
      "info:",
      "  title: Parts",
      "  version: 1.0.0",
      "paths:",
      "  /parts:",
      "    parameters:",
      '      - $ref: "#/components/parameters/Region"',
      "    post:",
      "      operationId: createPart",
      "      parameters:",
      "        - $ref: common.yaml#/components/parameters/Limit",
      "      requestBody:",
      '        $ref: "#/components/requestBodies/NewPart"',
      "      responses:",
      '        "404":',
      "          $ref: common.yaml#/components/responses/NotFound",
      "components:",
      "  parameters:",
      "    Region:",
      "      name: region",
      "      in: header",
      "      required: true",
      "      schema:",
      "        type: string",
      "  requestBodies:",
      "    NewPart:",
      "      required: true",
      "      content:",
      "        application/json:",
      "          schema:",
      "            $ref: common.yaml#/components/schemas/Part",
      "",
    ].join("\n"),
  )
  files.set(
    "parts/common.yaml",
    [
      "components:",
      "  parameters:",
      "    Limit:",
      "      name: limit",
      "      in: query",
      "      description: At most this many.",
      "      schema:",
      "        type: integer",
      "  responses:",
      "    NotFound:",
      "      description: No such part.",
      "      content:",
      "        application/json:",
      "          schema:",
      '            $ref: "#/components/schemas/Problem"',
      "  schemas:",
      "    Part:",
      "      type: object",
      "    Problem:",
      "      type: object",
      "",
    ].join("\n"),
  )
  const api = await extractOpenApi(read, "parts/api.yaml")
  const [operation] = api.operations
  assert.deepEqual(
    operation!.parameters.map((parameter) => [
      parameter.name,
      parameter.in,
      parameter.type,
      parameter.required,
      parameter.description,
    ]),
    [
      ["region", "header", "string", true, ""],
      ["limit", "query", "integer", false, "At most this many."],
    ],
  )
  assert.deepEqual(operation!.requestBody, {
    required: true,
    contentType: "application/json",
    schema: "Part",
  })
  assert.deepEqual(operation!.responses, [
    {
      status: "404",
      description: "No such part.",
      contentType: "application/json",
      schema: "Problem",
    },
  ])
  assert.deepEqual(
    operation!.components.map((item) => `${item.source}#${item.pointer}@${item.range.start}`),
    [
      "parts/api.yaml#/components/parameters/Region@20",
      "parts/common.yaml#/components/parameters/Limit@3",
      "parts/api.yaml#/components/requestBodies/NewPart@27",
      "parts/common.yaml#/components/responses/NotFound@10",
    ],
  )
  const { entities } = apiEntities(api, operation!, { scope: "parts" })
  const sources = entities
    .find((entity) => entity.id === "api:parts/createPart")!
    .provenance.map((item) => item.source)
  assert.deepEqual([...new Set(sources)], ["parts/api.yaml", "parts/common.yaml"])
  assert.equal((entities[0]!.data as Record<string, unknown>).components, undefined)

  files.set(
    "parts/standalone.yaml",
    files
      .get("parts/api.yaml")!
      .replace("#/components/requestBodies/NewPart", "./body/NewPart.yaml"),
  )
  files.set(
    "parts/body/NewPart.yaml",
    stringify({
      required: true,
      content: {
        "application/json": {
          schema: { $ref: "../common.yaml#/components/schemas/Part" },
          examples: { example: { $ref: "./Example.json" } },
        },
      },
    }),
  )
  files.set("parts/body/Example.json", JSON.stringify({ value: { bins: 2 } }))
  const [standalone] = (await extractOpenApi(read, "parts/standalone.yaml")).operations
  assert.deepEqual(standalone!.requestBody, {
    required: true,
    contentType: "application/json",
    schema: "Part",
    examples: [{ name: "example", value: { bins: 2 } }],
  })
  assert.ok(
    standalone!.components.some(
      (item) => item.source === "parts/body/Example.json" && item.pointer === "",
    ),
  )
  files.set("parts/body/NewPart.yaml", "$ref: './Cycle.yaml'\n")
  files.set("parts/body/Cycle.yaml", "$ref: './NewPart.yaml'\n")
  await assert.rejects(extractOpenApi(read, "parts/standalone.yaml"), {
    code: "DOCS_OPENAPI_REF",
    message: /Circular/,
  })
  files.set("parts/body/NewPart.yaml", "- unexpected\n")
  await assert.rejects(extractOpenApi(read, "parts/standalone.yaml"), {
    code: "DOCS_OPENAPI_REF",
    message: /Unknown requestBodies/,
  })

  files.set(
    "parts/bad.yaml",
    files
      .get("parts/api.yaml")!
      .replace("#/components/requestBodies/NewPart", "#/components/schemas/Part"),
  )
  await assert.rejects(
    extractOpenApi(read, "parts/bad.yaml"),
    (error: unknown) =>
      error instanceof DocsError && error.code === "DOCS_OPENAPI_REF" && error.location.line === 13,
  )
})

test("OpenAPI 3.1 boolean schemas reach the reader and reference page, including external scalar files", async () => {
  const source = "booleans/api.json"
  files.set("booleans/Anything.yaml", "# No restrictions\ntrue\n")
  files.set("booleans/Nothing.json", "false")
  const spec = {
    openapi: "3.1.0",
    paths: {
      "/values": {
        post: {
          operationId: "values",
          requestBody: {
            content: { "application/json": { schema: { type: "array", items: true } } },
          },
          responses: {
            "200": {
              description: "Values",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/Envelope" } },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        Envelope: {
          type: "object",
          properties: {
            arbitrary: true,
            forbidden: false,
            empty: { type: "array", items: false },
            allowed: { $ref: "Anything.yaml" },
            rejected: { $ref: "Nothing.json" },
          },
        },
        Anything: { $ref: "Anything.yaml" },
        Nothing: { $ref: "Nothing.json" },
        Closed: { allOf: [{ type: "string" }, false] },
      },
    },
  }
  files.set(source, JSON.stringify(spec, null, 2))
  const api = await extractOpenApi(read, source)
  assert.equal(api.operations[0]!.requestBody?.schema, "any[]")
  const { index, diagnostics } = buildSemanticIndex([], {
    digest,
    entities: openApiEntities(api, { scope: "policy" }),
  })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  const model = (id: string) => reader.entity(id)!.variants[0]!
  assert.deepEqual(model("schema:policy/Anything").data, {
    name: "Anything",
    type: "any",
    required: [],
  })
  assert.deepEqual(model("schema:policy/Closed").data, {
    name: "Closed",
    type: "never",
    required: [],
  })
  assert.deepEqual(model("schema:policy/Nothing").data, {
    name: "Nothing",
    type: "never",
    required: [],
  })
  assert.ok(
    model("schema:policy/Anything").provenance.some(
      (item) => item.source === "booleans/Anything.yaml" && item.range?.start === 2,
    ),
  )
  for (const [name, type] of [
    ["arbitrary", "any"],
    ["forbidden", "never"],
    ["empty", "never[]"],
  ])
    assert.deepEqual(model("field:policy/Envelope#" + name).data, {
      name,
      type,
      required: false,
      description: "",
    })
  const collection = apiReference({ id: "values", scope: "policy", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )
  const markdown = documentMarkdown(docs[0]!)
  assert.match(markdown, /any\[\]/)
  assert.match(markdown, /forbidden[^\n]*never/)

  files.set(source, JSON.stringify({ ...spec, openapi: "3.0.3" }, null, 2))
  await assert.rejects(
    extractOpenApi(read, source),
    (error: unknown) =>
      error instanceof DocsError &&
      error.code === "DOCS_OPENAPI_INVALID" &&
      error.location.source === source &&
      Number(error.location.line) > 1,
  )
})

test("nullable array models retain their item types, nested fields and evidence in reference pages", async () => {
  const source = "nullable/api.json"
  const nullableArray = (items: unknown) => ({ type: ["array", "null"], items })
  files.set(
    source,
    JSON.stringify(
      {
        openapi: "3.1.0",
        paths: {
          "/deliveries": {
            get: {
              operationId: "deliveries",
              responses: {
                "200": {
                  description: "Deliveries",
                  content: {
                    "application/json": {
                      schema: nullableArray({ $ref: "#/components/schemas/Delivery" }),
                    },
                  },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            Delivery: {
              type: "object",
              properties: {
                stops: nullableArray({
                  type: "object",
                  required: ["name"],
                  properties: { name: { type: ["string", "null"] } },
                }),
                legacy: { type: "string", nullable: true },
                routes: {
                  type: ["object", "array"],
                  properties: { distance: { type: "number" } },
                  items: { type: "object", properties: { name: { type: "string" } } },
                },
              },
            },
          },
        },
      },
      null,
      2,
    ),
  )
  const api = await extractOpenApi(read, source)
  const operation = api.operations[0]!
  assert.equal(operation.responses[0]!.schema, "Delivery[] | null")
  const { entities } = apiEntities(api, operation, { scope: "delivery" })
  const field = entities.find((entity) => entity.id === "field:delivery/Delivery#stops[].name")
  assert.deepEqual(field?.data, {
    name: "stops[].name",
    type: "string | null",
    required: true,
    description: "",
  })
  assert.equal(field?.provenance[0]?.source, source)
  const fields = new Map(api.schemas[0]!.fields.map((field) => [field.name, field.type]))
  assert.equal(fields.get("legacy"), "string")
  assert.equal(fields.get("routes.distance"), "number")
  assert.equal(fields.get("routes[].name"), "string")
  const collection = apiReference({ id: "delivery", scope: "delivery", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )
  const response = docs[0]!.sections.find((section) => section.id === "responses")!.artifacts[0]!
  assert.ok(response.markdown.includes("stops[].name"))
  assert.ok(response.derivedFrom?.includes("schema:delivery/Delivery"))
})

test("composed schemas show their member types and inherit allOf fields, citing the file each field is declared in", async () => {
  files.set(
    "pets/base.json",
    JSON.stringify(
      {
        components: {
          schemas: {
            Base: {
              type: "object",
              required: ["id"],
              properties: {
                id: { type: "string", description: "Identifier." },
              },
            },
          },
        },
      },
      null,
      2,
    ),
  )
  files.set(
    "pets/api.json",
    JSON.stringify(
      {
        openapi: "3.0.3",
        info: { title: "Pets", version: "1" },
        paths: {
          "/dogs": {
            post: {
              operationId: "createDog",
              requestBody: {
                content: { "application/json": { schema: { $ref: "#/components/schemas/Dog" } } },
              },
              responses: { "204": { description: "Created." } },
            },
          },
        },
        components: {
          schemas: {
            Dog: {
              required: ["owner"],
              allOf: [
                { $ref: "base.json#/components/schemas/Base" },
                {
                  type: "object",
                  required: ["bark"],
                  properties: {
                    bark: { type: "string", enum: ["loud", "soft"] },
                    owner: {
                      oneOf: [{ type: "string" }, { $ref: "base.json#/components/schemas/Base" }],
                    },
                    nick: { type: "string", nullable: true },
                    tags: {
                      type: "array",
                      items: { anyOf: [{ type: "string" }, { type: "number" }] },
                    },
                    kind: { const: "dog" },
                    alias: { type: ["string", "null"], nullable: true },
                    status: { type: "string", nullable: true, enum: ["open"] },
                  },
                },
              ],
            },
          },
        },
      },
      null,
      2,
    ),
  )
  const api = await extractOpenApi(read, "pets/api.json")
  const dog = api.schemas.find((schema) => schema.name === "Dog")!
  assert.equal(dog.type, "object")
  assert.deepEqual(
    dog.fields.map((field) => [field.name, field.type, field.required, field.source]),
    [
      ["id", "string", true, "pets/base.json"],
      ["bark", '"loud" | "soft"', true, "pets/api.json"],
      ["owner", "string | Base", true, "pets/api.json"],
      ["nick", "string | null", false, "pets/api.json"],
      ["tags", "(string | number)[]", false, "pets/api.json"],
      ["kind", '"dog"', false, "pets/api.json"],
      ["alias", "string | null", false, "pets/api.json"],
      ["status", '"open"', false, "pets/api.json"],
    ],
  )
  const { entities } = apiEntities(api, api.operations[0]!, { scope: "pets" })
  const id = entities.find((entity) => entity.id === "field:pets/Dog#id")!
  assert.deepEqual(
    [id.provenance[0]!.source, id.provenance[0]!.range!.start, id.data],
    [
      "pets/base.json",
      10,
      { name: "id", type: "string", required: true, description: "Identifier." },
    ],
  )

  async function pinned(baseCommit: string) {
    const spec = await extractOpenApi(
      async (path) => ({
        ...(await read(path)),
        git: {
          source: "upstream",
          path,
          commit: path === "pets/base.json" ? baseCommit : "a".repeat(40),
          ownership: "upstream",
        },
      }),
      "pets/api.json",
    )
    const { entities } = apiEntities(spec, spec.operations[0]!, { scope: "pets" })
    return createSemanticReader(buildSemanticIndex([], { digest, entities }).index)
  }
  const first = await pinned("b".repeat(40)),
    next = await pinned("c".repeat(40))
  const old = first.resolve(id.id),
    current = next.resolve(id.id),
    operation = next.resolve("api:pets/createDog")
  assert.ok(old.status === "exact" && current.status === "exact" && operation.status === "exact")
  assert.deepEqual(current.value.provenance[0]!.git, {
    source: "upstream",
    path: "pets/base.json",
    commit: "c".repeat(40),
    ownership: "upstream",
  })
  assert.equal(operation.value.provenance[0]!.git?.path, "pets/api.json")
  assert.equal(old.value.factRevision, current.value.factRevision)
  assert.notEqual(old.value.provenanceRevision, current.value.provenanceRevision)
})

test("inline objects list their fields after the parent, and referenced schemas stay separate", async () => {
  files.set(
    "people.json",
    JSON.stringify(
      {
        openapi: "3.1.0",
        info: { title: "People", version: "1" },
        paths: {
          "/people": {
            post: {
              operationId: "createPerson",
              requestBody: {
                content: {
                  "application/json": { schema: { $ref: "#/components/schemas/Person" } },
                },
              },
              responses: { "204": { description: "Created." } },
            },
          },
        },
        components: {
          schemas: {
            Tag: { type: "object", properties: { label: { type: "string" } } },
            Person: {
              type: "object",
              required: ["address"],
              properties: {
                address: {
                  type: "object",
                  description: "Where they live.",
                  required: ["street"],
                  properties: {
                    street: { type: "string", description: "Street line." },
                    geo: { type: "object", properties: { lat: { type: "number" } } },
                  },
                },
                links: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["href"],
                    properties: { href: { type: "string" } },
                  },
                },
                tags: { type: "array", items: { $ref: "#/components/schemas/Tag" } },
              },
            },
          },
        },
      },
      null,
      2,
    ),
  )
  const api = await extractOpenApi(read, "people.json")
  const person = api.schemas.find((schema) => schema.name === "Person")!
  assert.deepEqual(
    person.fields.map((field) => [field.name, field.type, field.required]),
    [
      ["address", "object", true],
      ["address.street", "string", true],
      ["address.geo", "object", false],
      ["address.geo.lat", "number", false],
      ["links", "object[]", false],
      ["links[].href", "string", true],
      ["tags", "Tag[]", false],
    ],
  )
  const lines = files.get("people.json")!.split("\n")
  assert.match(lines[person.fields[1]!.range.start - 1]!, /^\s*"street": \{/)
  const { entities } = apiEntities(api, api.operations[0]!, { scope: "people" })
  assert.ok(entities.some((entity) => entity.id === "field:people/Person#links[].href"))
  const collection = apiReference({ id: "api", scope: "people", spec: "people.json" })
  const documents = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )
  assert.match(
    documentMarkdown(documents[0]!),
    /\| `address.street` \| `string` \| Yes \| Street line. \|/,
  )
  const { index, diagnostics } = buildSemanticIndex(documents, { digest })
  assert.deepEqual(diagnostics, [])
  assert.ok(
    checkContracts(index, createSemanticReader(index)).findings.some(
      (finding) => finding.entity === "field:people/Person#address.geo.lat",
    ),
  )
})

test("deprecated operations, parameters and fields are marked in their data and on the page", async () => {
  files.set(
    "old.json",
    JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Old", version: "1" },
      paths: {
        "/items": {
          post: {
            operationId: "createItem",
            deprecated: true,
            summary: "Create an item.",
            parameters: [
              {
                name: "legacy",
                in: "query",
                deprecated: true,
                description: "Ignored.",
                schema: { type: "string" },
              },
              { name: "dryRun", in: "query", schema: { type: "boolean" } },
            ],
            requestBody: {
              content: { "application/json": { schema: { type: "object", properties: {} } } },
            },
            responses: {
              "200": {
                description: "Created.",
                content: { "application/json": { schema: { $ref: "#/components/schemas/Item" } } },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Item: {
            type: "object",
            properties: {
              code: { type: "string", deprecated: true },
              name: { type: "string", description: "Shown." },
            },
          },
        },
      },
    }),
  )
  const api = await extractOpenApi(read, "old.json")
  const [operation] = api.operations
  assert.equal(operation!.deprecated, true)
  assert.deepEqual(
    operation!.parameters.map((parameter) => parameter.deprecated ?? false),
    [true, false],
  )
  assert.ok(!("deprecated" in operation!.parameters[1]!))
  const item = api.schemas.find((schema) => schema.name === "Item")!
  assert.deepEqual(
    item.fields.map((field) => [field.name, field.deprecated ?? false]),
    [
      ["code", true],
      ["name", false],
    ],
  )
  const collection = apiReference({ id: "api", scope: "old", spec: "old.json" })
  const markdown = documentMarkdown(
    (
      await createCompiler(read).collection(collection, await readCollection(collection, read), {
        definitionRevision: "d",
      })
    )[0]!,
  )
  assert.match(markdown, /\*\*Deprecated\.\*\*\n\nCreate an item\./)
  assert.match(
    markdown,
    /\| `legacy` \| query \| `string` \| No \| \*\*Deprecated\.\*\* Ignored\. \|/,
  )
  assert.match(markdown, /\| `code` \| `string` \| No \| \*\*Deprecated\.\*\* \|/)
  assert.match(markdown, /\| `dryRun` \| query \| `boolean` \| No \|  \|/)
})

test("OpenAPI preserves inline examples and external example addresses without opening the payloads", async () => {
  files.set(
    "ex/shared.json",
    JSON.stringify({
      components: {
        examples: {
          Small: { summary: "A small order.", value: { qty: 1 } },
          History: {
            summary: "A sample order history.",
            externalValue: "./samples/history.ndjson",
          },
        },
      },
    }),
  )
  files.set(
    "ex/api.json",
    JSON.stringify(
      {
        openapi: "3.1.0",
        info: { title: "Ex", version: "1" },
        paths: {
          "/orders": {
            post: {
              operationId: "createOrder",
              parameters: [
                {
                  name: "filter",
                  in: "query",
                  content: {
                    "application/json": {
                      schema: { type: "object" },
                      examples: { filter: { externalValue: "./samples/filter.json" } },
                    },
                  },
                },
              ],
              requestBody: {
                content: {
                  "application/json": {
                    schema: { type: "object" },
                    examples: {
                      small: { $ref: "shared.json#/components/examples/Small" },
                      remote: { externalValue: "https://example.com/big.json" },
                      tricky: { value: { note: "has ``` inside" } },
                    },
                  },
                },
              },
              responses: {
                "201": {
                  description: "Created.",
                  headers: {
                    "X-Receipt": {
                      schema: { type: "string" },
                      examples: { receipt: { externalValue: "./samples/receipt.txt" } },
                    },
                  },
                  content: {
                    "application/json": { schema: { type: "object" }, example: { id: "o1" } },
                    "application/x-ndjson": {
                      examples: { history: { $ref: "shared.json#/components/examples/History" } },
                    },
                  },
                },
                "400": {
                  description: "Bad.",
                  content: {
                    "text/plain": { schema: { type: "string" }, example: "qty must be positive" },
                  },
                },
              },
            },
          },
        },
      },
      null,
      2,
    ),
  )
  const opened: string[] = []
  const api = await extractOpenApi((path) => {
    opened.push(path)
    return read(path)
  }, "ex/api.json")
  assert.deepEqual(opened, ["ex/api.json", "ex/shared.json"])
  const [operation] = api.operations
  assert.deepEqual(operation!.requestBody!.examples, [
    { name: "small", summary: "A small order.", value: { qty: 1 } },
    { name: "tricky", value: { note: "has ``` inside" } },
  ])
  const example = {
    name: "history",
    summary: "A sample order history.",
    externalValue: "./samples/history.ndjson",
    source: "ex/shared.json",
  }
  assert.deepEqual(operation!.requestBody!.externalExamples, [
    { name: "remote", externalValue: "https://example.com/big.json", source: "ex/api.json" },
  ])
  assert.deepEqual(operation!.parameters[0]!.externalExamples, [
    { name: "filter", externalValue: "./samples/filter.json", source: "ex/api.json" },
  ])
  assert.deepEqual(operation!.responses[0]!.headers![0]!.externalExamples, [
    { name: "receipt", externalValue: "./samples/receipt.txt", source: "ex/api.json" },
  ])
  assert.deepEqual(
    operation!.responses.map((response) => response.examples),
    [
      [{ name: "example", value: { id: "o1" } }],
      [{ name: "example", value: "qty must be positive" }],
    ],
  )
  const facts = openApiEntities(api, { scope: "ex" })
  assert.deepEqual(
    (facts[0]!.data as { responses: typeof operation.responses }).responses[0]!.alternatives![0]!
      .externalExamples,
    [example],
  )
  assert.ok(
    facts[0]!.provenance.some(
      (source) =>
        source.source === "ex/shared.json" && source.symbol === "#/components/examples/History",
    ),
  )
  const collection = apiReference({ id: "api", scope: "ex", spec: "ex/api.json" })
  const markdown = documentMarkdown(
    (
      await createCompiler(read).collection(collection, await readCollection(collection, read), {
        definitionRevision: "d",
      })
    )[0]!,
  )
  assert.match(markdown, /Example `small` \(A small order\):\n\n```json\n\{\n  "qty": 1\n\}\n```/)
  assert.match(markdown, /````json\n\{\n  "note": "has ``` inside"\n\}\n````/)
  assert.match(markdown, /Example `201 application\/json`:\n\n```json\n\{\n  "id": "o1"\n\}\n```/)
  assert.match(markdown, /Example `400`:\n\n```text\nqty must be positive\n```/)
  assert.match(markdown, /Example `remote` — `https:\/\/example\.com\/big\.json`/)
  assert.match(
    markdown,
    /Example `201 application\/x-ndjson` `history` \(A sample order history\) — `\.\/samples\/history\.ndjson`/,
  )
  assert.match(markdown, /Example `query filter` `filter` — `\.\/samples\/filter\.json`/)
  assert.match(markdown, /Example `201 X-Receipt` `receipt` — `\.\/samples\/receipt\.txt`/)
})

test("security requirements resolve their schemes, defaulting to the document's", async () => {
  const spec = {
    openapi: "3.1.0",
    info: { title: "Auth", version: "1" },
    security: [{ bearer: [] }],
    paths: {
      "/a": {
        get: { operationId: "inherits", responses: { "200": { description: "OK." } } },
        put: {
          operationId: "scoped",
          security: [{ oauth: ["write", "admin"] }, { key: [], bearer: [] }],
          responses: { "200": { description: "OK." } },
        },
        post: { operationId: "open", security: [], responses: { "200": { description: "OK." } } },
        patch: {
          operationId: "optional",
          security: [{}, { bearer: [] }],
          responses: { "200": { description: "OK." } },
        },
      },
    },
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer" },
        key: { type: "apiKey", in: "header", name: "X-Key" },
        oauth: { type: "oauth2", flows: {} },
      },
    },
  }
  files.set("auth.json", JSON.stringify(spec, null, 2))
  const api = await extractOpenApi(read, "auth.json")
  const summary = (operation: (typeof api.operations)[number]) =>
    operation.security?.map((alternative) =>
      alternative.map((item) => `${item.name}:${item.label}:${item.scopes.join("+")}`),
    )
  assert.deepEqual(
    api.operations.map((operation) => [operation.operationId, summary(operation)]),
    [
      ["inherits", [["bearer:HTTP bearer:"]]],
      [
        "scoped",
        [["oauth:OAuth 2:write+admin"], ["key:API key in header `X-Key`:", "bearer:HTTP bearer:"]],
      ],
      ["open", []],
      ["optional", [[], ["bearer:HTTP bearer:"]]],
    ],
  )
  const collection = apiReference({ id: "api", scope: "auth", spec: "auth.json" })
  const pages = (
    await createCompiler(read).collection(collection, await readCollection(collection, read), {
      definitionRevision: "d",
    })
  ).map(documentMarkdown)
  assert.match(
    pages[1]!,
    /Authentication: `oauth` \(OAuth 2, scopes `write`, `admin`\), or `key` \(API key in header `X-Key`\) and `bearer` \(HTTP bearer\)\./,
  )
  assert.match(pages[2]!, /Authentication: none\./)
  assert.match(pages[3]!, /Authentication: none, or `bearer` \(HTTP bearer\)\./)

  const { security: _, ...noDefault } = spec
  files.set(
    "plain.json",
    JSON.stringify({ ...noDefault, paths: { "/a": { get: noDefault.paths["/a"].get } } }),
  )
  assert.equal((await extractOpenApi(read, "plain.json")).operations[0]!.security, undefined)
  files.set("unknown.json", JSON.stringify({ ...spec, security: [{ cookie: [] }] }, null, 2))
  await assert.rejects(
    extractOpenApi(read, "unknown.json"),
    (error: unknown) =>
      error instanceof DocsError &&
      error.code === "DOCS_OPENAPI_REF" &&
      /Unknown security scheme cookie/.test(error.message),
  )
})

test("entities link operations to the schemas they require or return, and schemas to ordered fields", async () => {
  const api = await extractOpenApi(read, spec)
  const { entities } = apiEntities(api, api.operations[2]!, { scope: "reference" })
  const byId = new Map(entities.map((entity) => [entity.id, entity]))
  assert.deepEqual(
    byId
      .get("api:reference/updateComponent")!
      .relations!.map((relation) => [relation.type, relation.target]),
    [
      ["requires", "schema:reference/ComponentInput"],
      ["references", "schema:reference/Component"],
    ],
  )
  assert.deepEqual(
    byId
      .get("schema:reference/ComponentInput")!
      .relations!.map((relation) => [relation.target, relation.order]),
    [
      ["field:reference/ComponentInput#name", 0],
      ["field:reference/ComponentInput#deprecated", 1],
    ],
  )
  assert.equal(
    byId.get("api:reference/updateComponent")!.provenance[0]!.symbol,
    "PUT /components/{id}",
  )
})

test("reference pages omit empty sections and pass the API contracts", async () => {
  const collection = apiReference({ id: "api", scope: "reference", spec })
  const documents = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )
  assert.deepEqual(
    documents.map((document) => [
      document.identity.id,
      document.sections.map((section) => section.id),
    ]),
    [
      ["list-components", ["overview", "parameters", "samples", "responses"]],
      ["get-component", ["overview", "parameters", "samples", "responses"]],
      ["update-component", ["overview", "parameters", "request", "samples", "responses"]],
    ],
  )
  assert.match(documentMarkdown(documents[2]!), /```http\nPUT \/components\/\{id\}\n```/)
  // Response body fields are documented once per schema, after the status table; request bodies keep their own table.
  assert.deepEqual(
    semanticOutline(documents[0]!, {
      include: ["api-endpoint", "api-parameter", "api-response"],
    }).map(({ anchor, kind }) => [anchor, kind]),
    [
      ["overview", "api-endpoint"],
      ["parameter-query-framework", "api-parameter"],
      ["parameter-query-limit", "api-parameter"],
      ["response-200", "api-response"],
    ],
  )
  assert.match(
    documents[0]!.sections.find(({ id }) => id === "responses")!.artifacts[0]!.html,
    /<tr id="response-200">/,
  )
  const update = documentMarkdown(documents[2]!)
  assert.match(
    documentMarkdown(documents[0]!),
    /`Component`:\n\n\| Field \| Type \| Required \| Description \|[^]*\| `deprecated` \| `boolean` \| No \|/,
  )
  assert.equal(update.split("`Component`:").length - 1, 1)
  assert.match(update, /## Request body[^]*\| `name` \| `string` \| Yes \|[^]*## Responses/)
  const twice = JSON.parse(await readFile("apps/playground/" + spec, "utf8")) as {
    paths: Record<string, { get: { responses: Record<string, unknown> } }>
  }
  twice.paths["/components/{id}"].get.responses["202"] = {
    description: "Queued.",
    content: {
      "application/json": {
        schema: { type: "array", items: { $ref: "#/components/schemas/Component" } },
      },
    },
  }
  files.set("twice.json", JSON.stringify(twice, null, 2))
  const repeated = apiReference({ id: "api", scope: "reference", spec: "twice.json" })
  const get = (
    await createCompiler(read).collection(repeated, await readCollection(repeated, read), {
      definitionRevision: "d",
    })
  )[1]!
  assert.equal(documentMarkdown(get).split("`Component`:").length - 1, 1)
  const { index, diagnostics } = buildSemanticIndex(documents, { digest })
  assert.deepEqual(diagnostics, [])
  assert.equal(checkContracts(index, createSemanticReader(index)).status, "pass")
})

test("missing operation IDs, unsupported references and non-OpenAPI input are diagnostics", async () => {
  const base = JSON.parse(await readFile("apps/playground/" + spec, "utf8")) as Record<
    string,
    unknown
  >
  const cases: [string, unknown, string][] = [
    [
      "no-id.json",
      { ...base, paths: { "/x": { get: { responses: {} } } } },
      "DOCS_OPENAPI_INVALID",
    ],
    [
      "remote.json",
      {
        ...base,
        paths: {
          "/x": {
            get: {
              operationId: "x",
              responses: {
                200: {
                  description: "",
                  content: {
                    "application/json": { schema: { $ref: "other.json#/X" } },
                  },
                },
              },
            },
          },
        },
      },
      "DOCS_OPENAPI_REF",
    ],
    [
      "unknown.json",
      {
        ...base,
        paths: {
          "/x": {
            get: {
              operationId: "x",
              responses: {
                200: {
                  description: "",
                  content: {
                    "application/json": { schema: { $ref: "#/components/schemas/Missing" } },
                  },
                },
              },
            },
          },
        },
      },
      "DOCS_OPENAPI_REF",
    ],
    ["swagger.json", { swagger: "2.0" }, "DOCS_OPENAPI_INVALID"],
  ]
  for (const [path, value, code] of cases) {
    files.set(path, JSON.stringify(value))
    await assert.rejects(
      extractOpenApi(read, path),
      (error: unknown) => error instanceof DocsError && error.code === code,
      path,
    )
  }
  files.set("broken.yaml", "openapi: 3.1.0\ninfo:\n  title: [unclosed\n")
  await assert.rejects(extractOpenApi(read, "broken.yaml"), { code: "DOCS_OPENAPI_INVALID" })
  files.set("twice.yml", "openapi: 3.1.0\nopenapi: 3.0.0\n")
  await assert.rejects(
    extractOpenApi(read, "twice.yml"),
    (error: unknown) =>
      error instanceof DocsError &&
      error.code === "DOCS_OPENAPI_INVALID" &&
      error.location.line === 2,
  )
  files.set("list.yaml", "- openapi: 3.1.0\n")
  await assert.rejects(extractOpenApi(read, "list.yaml"), { code: "DOCS_OPENAPI_INVALID" })
})

test("a field without a description is a contract warning pointing at its line", async () => {
  const base = JSON.parse(await readFile("apps/playground/" + spec, "utf8")) as {
    components: {
      schemas: Record<string, { properties: Record<string, { description?: string }> }>
    }
  }
  delete base.components.schemas.ComponentInput.properties.deprecated.description
  files.set("bare.json", JSON.stringify(base, null, 2))
  const collection = apiReference({ id: "api", scope: "reference", spec: "bare.json" })
  const documents = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )
  const { index } = buildSemanticIndex(documents, { digest })
  const report = checkContracts(index, createSemanticReader(index))
  assert.deepEqual(
    report.findings.map((finding) => [finding.contract, finding.severity, finding.entity]),
    [["field-has-description", "warning", "field:reference/ComponentInput#deprecated"]],
  )
  assert.ok(report.findings[0]!.evidence[0]!.range!.start > 1)
})

test("API pages are written in the collection's language, with checked overrides", async () => {
  const french = apiReference({ id: "api-fr", scope: "reference", spec, context: { locale: "fr" } })
  const [list, , update] = (
    await createCompiler(read).collection(french, await readCollection(french, read), {
      definitionRevision: "d",
    })
  ).map(documentMarkdown)
  assert.match(list!, /\| Nom \| Emplacement \| Type \| Requis \| Description \|/)
  assert.match(list!, /\| `framework` \| query \| `string` \| Non \|/)
  assert.match(update!, /Authentification : `publisherToken` \(HTTP bearer\)\./)
  assert.match(update!, /`application\/json`, requis: `ComponentInput`\./)
  assert.match(update!, /\| Statut \| Description \| Corps \|/)
  assert.equal(apiTextFor("fr-CA").yes, "Oui", "a regional locale uses its language")
  assert.equal(apiTextFor("de").yes, "Yes", "a locale without built-in text uses English")
  assert.equal(apiTextFor("fr", { fr: { required: "Obligatoire" } }).required, "Obligatoire")
  assert.throws(
    () =>
      apiReference({ id: "x", scope: "reference", spec, text: { fr: { requird: "x" } as never } }),
    { code: "DOCS_TEMPLATE_INVALID_CONFIG", message: /text\.fr\.requird/ },
  )
})

test("one collection per tag gives each tag its own navigation group, sharing entities through entityScope", async () => {
  const { createNavigation } = await import("@docs-sdk-dev/core")
  const pet = { $ref: "#/components/schemas/Pet" }
  files.set(
    "tagged.json",
    JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Shop", version: "1" },
      paths: {
        "/pets": {
          get: {
            operationId: "listPets",
            tags: ["pets"],
            responses: {
              "200": {
                description: "OK.",
                content: { "application/json": { schema: { type: "array", items: pet } } },
              },
            },
          },
        },
        "/orders": {
          post: {
            operationId: "orderPet",
            tags: ["store", "pets"],
            requestBody: { content: { "application/json": { schema: pet } } },
            responses: { "201": { description: "Ordered." } },
          },
        },
        "/health": { get: { operationId: "health", responses: { "200": { description: "Up." } } } },
      },
      components: {
        schemas: {
          Pet: { type: "object", properties: { name: { type: "string", description: "Name." } } },
        },
      },
    }),
  )
  const collection = (tag: string) =>
    apiReference({
      id: tag,
      scope: `reference/${tag}`,
      spec: "tagged.json",
      tags: [tag],
      entityScope: "reference",
    })
  const documents = (
    await Promise.all(
      ["pets", "store"].map(async (tag) => {
        const c = collection(tag)
        return createCompiler(read).collection(c, await readCollection(c, read), {
          definitionRevision: "d",
        })
      }),
    )
  ).flat()
  assert.deepEqual(
    documents.map((document) => `${document.identity.scope}/${document.identity.id}`),
    ["reference/pets/list-pets", "reference/pets/order-pet", "reference/store/order-pet"],
    "an operation with two tags is in both groups",
  )
  assert.deepEqual(
    createNavigation(documents)
      .for(documents[0]!)
      .groups.map((group) => [group.scope, group.label, group.items.length]),
    [
      ["reference/pets", "Pets", 2],
      ["reference/store", "Store", 1],
    ],
  )
  const { index, diagnostics } = buildSemanticIndex(documents, { digest })
  assert.deepEqual(
    diagnostics,
    [],
    "the shared schema and api entities agree, so nothing conflicts",
  )
  assert.deepEqual(
    index.entities
      .filter((entity) => entity.type === "schema" || entity.type === "api")
      .map((entity) => entity.id)
      .sort(),
    ["api:reference/listPets", "api:reference/orderPet", "schema:reference/Pet"],
  )
  assert.deepEqual(
    (await extractOpenApi(read, "tagged.json")).operations.map(
      (operation) => operation.tags ?? null,
    ),
    [["pets"], ["store", "pets"], null],
  )
  await assert.rejects(async () => await readCollection(collection("stroe"), read), {
    code: "DOCS_OPENAPI_INVALID",
    message: /has the tag stroe/,
  })
  const other = apiReference({
    id: "other",
    scope: "reference/other",
    spec: "tagged.json",
    tags: [],
    untagged: true,
    entityScope: "reference",
  })
  assert.deepEqual(
    (await readCollection(other, read)).map((entry) => entry.id),
    ["health"],
    "untagged operations can have a group of their own",
  )
})

test("path parameters are overridden by name and location after resolving references", async () => {
  const parameter = (location: string, description: string) => ({
    name: "region",
    in: location,
    description,
    schema: { type: "string" },
  })
  const global = parameter("query", "Old default")
  const inherited = { $ref: "#/components/parameters/DefaultRegion" }
  const local = parameter("query", "Current region")
  const declaration = {
    openapi: "3.1.0",
    info: { title: "Regions", version: "1" },
    components: { parameters: { DefaultRegion: global } },
    paths: {
      "/regions": {
        parameters: [inherited, parameter("header", "Header region")],
        get: {
          operationId: "listRegions",
          parameters: [local],
          responses: { "200": { description: "OK" } },
        },
      },
    },
  }
  const name = "regions.json"
  files.set(name, JSON.stringify(declaration, null, 2))
  const api = await extractOpenApi(read, name)
  assert.deepEqual(
    api.operations[0]!.parameters.map((param) => [param.in, param.description]),
    [
      ["query", "Current region"],
      ["header", "Header region"],
    ],
  )
  const collection = apiReference({ id: "regions", scope: "regions", spec: name })
  const [doc] = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const markdown = documentMarkdown(doc!)
  assert.match(markdown, /Current region/)
  assert.match(markdown, /Header region/)
  assert.doesNotMatch(markdown, /Old default/)
  declaration.paths["/regions"].get.parameters.push(local)
  files.set(name, JSON.stringify(declaration, null, 2))
  // The duplicate object starts one line before its name field.
  const duplicateLine = files
    .get(name)!
    .split("\n")
    .findLastIndex((line) => line.trim() === '"name": "region",')
  await assert.rejects(extractOpenApi(read, name), {
    code: "DOCS_OPENAPI_INVALID",
    location: { source: name, line: duplicateLine },
  })
})

test("negotiated representations keep their schemas, examples and semantic dependencies", async () => {
  const source = "negotiated/api.json"
  const payload = (name: string, value: unknown) => ({
    schema: { $ref: "#/components/schemas/" + name },
    example: value,
  })
  files.set(
    source,
    JSON.stringify({
      openapi: "3.1.1",
      info: { title: "Reports", version: "1" },
      paths: {
        "/reports": {
          post: {
            operationId: "createReport",
            requestBody: {
              required: true,
              content: {
                "application/json": payload("Report", { name: "garden" }),
                "text/csv": payload("Csv", "name,garden"),
              },
            },
            responses: {
              "200": {
                description: "Available",
                content: {
                  "text/plain": payload("Summary", "Ready for download"),
                  "application/json": payload("Report", { name: "ready" }),
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Report: { type: "object", properties: { name: { type: "string" } } },
          Csv: { type: "string" },
          Summary: { type: "string" },
        },
      },
    }),
  )
  const spec = await extractOpenApi(read, source)
  const operation = spec.operations[0]!
  assert.equal(operation.requestBody!.schema, "Report")
  assert.deepEqual(operation.requestBody!.alternatives, [
    {
      contentType: "text/csv",
      schema: "Csv",
      examples: [{ name: "example", value: "name,garden" }],
    },
  ])
  assert.deepEqual(operation.responses[0]!.alternatives, [
    {
      contentType: "application/json",
      schema: "Report",
      examples: [{ name: "example", value: { name: "ready" } }],
    },
  ])
  const facts = apiEntities(spec, operation, { scope: "reports" })
  assert.deepEqual(facts.schemas, [
    "schema:reports/Report",
    "schema:reports/Csv",
    "schema:reports/Summary",
  ])
  assert.ok(facts.entities[0]!.relations?.every((edge) => edge.type === "references"))
  const collection = apiReference({ id: "api", scope: "reports", spec: source })
  const [page] = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "v",
    },
  )
  const request = page!.sections.find((section) => section.id === "request")!.artifacts[0]!
  assert.deepEqual(request.derivedFrom, [
    "api:reports/createReport",
    "schema:reports/Report",
    "schema:reports/Csv",
  ])
  assert.match(request.markdown, /`text\/csv`[\s\S]+name,garden/)
  const response = page!.sections.find((section) => section.id === "responses")!.artifacts[0]!
  assert.match(response.markdown, /Example `200 text\/plain`:[\s\S]*Ready for download/)
  assert.match(response.markdown, /Example `200 application\/json`:[\s\S]*"ready"/)
})

test("content parameters retain the negotiated encoding, examples and referenced schemas", async () => {
  const source = "query/api.json"
  const filter = {
    "application/json": {
      schema: { $ref: "#/components/schemas/Filter" },
      example: { state: "ready" },
    },
  }
  const write = (parameter: object) =>
    files.set(
      source,
      JSON.stringify(
        {
          openapi: "3.1.1",
          paths: {
            "/jobs": {
              get: {
                operationId: "listJobs",
                parameters: [{ name: "filter", in: "query", ...parameter }],
                responses: {},
              },
            },
          },
          components: { schemas: { Filter: { type: "object" } } },
        },
        null,
        2,
      ),
    )
  write({ content: filter })
  const spec = await extractOpenApi(read, source)
  const operation = spec.operations[0]!
  assert.deepEqual(operation.parameters[0], {
    name: "filter",
    in: "query",
    required: false,
    description: "",
    type: "Filter",
    schemaReferences: ["Filter"],
    contentType: "application/json",
    examples: [{ name: "example", value: { state: "ready" } }],
  })
  assert.deepEqual(apiEntities(spec, operation, { scope: "jobs" }).schemas, ["schema:jobs/Filter"])
  const collection = apiReference({ id: "jobs", scope: "jobs", spec: source })
  const [page] = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "v",
    },
  )
  assert.match(documentMarkdown(page!), /application\/json[\s\S]*query filter[\s\S]*"ready"/)
  assert.deepEqual(
    page!.sections.find((item) => item.id === "parameters")!.artifacts[0]!.derivedFrom,
    ["api:jobs/listJobs", "schema:jobs/Filter"],
  )
  assert.deepEqual(
    page!.sections.find((item) => item.id === "responses")!.artifacts[0]!.derivedFrom,
    ["api:jobs/listJobs"],
  )
  for (const invalid of [
    { content: {} },
    { content: { ...filter, "text/plain": {} } },
    { schema: {}, content: filter },
  ]) {
    write(invalid)
    const line =
      files
        .get(source)!
        .split("\n")
        .findIndex((text) => text.trim().startsWith('"content":')) + 1
    await assert.rejects(extractOpenApi(read, source), {
      code: "DOCS_OPENAPI_INVALID",
      location: { source, line },
    })
  }
})

test("allOf inherits fields through cross-file aliases and cites the original constraints", async () => {
  const source = "orders/api.yaml",
    constraints = "orders/policy.yaml",
    alias = "orders/alias.yaml"
  files.set(
    alias,
    stringify({
      components: {
        schemas: { PolicyAlias: { $ref: "./policy.yaml#/components/schemas/Policy" } },
      },
    }),
  )
  files.set(
    constraints,
    stringify({
      components: {
        schemas: {
          Policy: {
            required: ["id", "owner"],
            properties: { items: { type: "array", items: { required: ["sku"] } } },
          },
        },
      },
    }),
  )
  files.set(
    source,
    stringify({
      openapi: "3.1.0",
      info: { title: "Orders", version: "1" },
      paths: {
        "/orders": {
          post: {
            operationId: "createOrder",
            requestBody: {
              content: { "application/json": { schema: { $ref: "#/components/schemas/Order" } } },
            },
            responses: { "204": { description: "Accepted." } },
          },
        },
      },
      components: {
        schemas: {
          Order: {
            allOf: [
              { properties: { id: { type: "string" }, owner: { type: "string" } } },
              {
                $ref: "alias.yaml#/components/schemas/PolicyAlias",
                required: ["region"],
                properties: {
                  channel: { type: "string", description: "Originating channel." },
                },
              },
            ],
            properties: {
              id: { type: "string", description: "Stable identifier." },
              items: { type: "array", items: { properties: { sku: { type: "string" } } } },
              sku: { type: "string" },
              region: { type: "string", description: "Destination region." },
            },
          },
        },
      },
    }),
  )
  const collection = apiReference({ id: "orders", scope: "orders", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const markdown = documentMarkdown(docs[0]!)
  assert.match(markdown, /\| `items\[\]\.sku` \| `string` \| Yes \|/)
  assert.match(markdown, /\| `sku` \| `string` \| No \|/)
  assert.match(markdown, /\| `region` \| `string` \| Yes \|/)
  assert.match(markdown, /\| `channel` \| `string` \| No \| Originating channel/)
  const index = buildSemanticIndex(docs, { digest }).index
  const reader = createSemanticReader(index)
  for (const name of ["id", "owner", "items[].sku"]) {
    const field = reader.entity("field:orders/Order#" + name)!.variants[0]!
    assert.equal((field.data as { required: boolean }).required, true)
    assert.equal(
      field.provenance.some((item) => item.source === source),
      true,
    )
    const evidence = field.provenance.find((item) => item.source === constraints)!
    assert.equal(evidence.revision, digest(files.get(constraints)!))
    assert.match(
      files.get(constraints)!.split("\n")[evidence.range!.start - 1]!,
      new RegExp("- " + name.split(".").at(-1) + "$"),
    )
  }
  const region = reader.entity("field:orders/Order#region")!.variants[0]!
  assert.equal((region.data as { required: boolean }).required, true)
  const sourceLines = files.get(source)!.split("\n")
  assert.ok(
    region.provenance.some(
      (item) => item.source === source && sourceLines[item.range!.start - 1]?.trim() === "- region",
    ),
  )
  const channel = reader.entity("field:orders/Order#channel")!.variants[0]!
  assert.equal(channel.provenance[0]?.source, source)
  assert.match(sourceLines[channel.provenance[0]!.range!.start - 1]!, /^\s*channel:/)

  files.set(source, files.get(source)!.replace("3.1.0", "3.0.3"))
  const legacy = (await extractOpenApi(read, source)).schemas.find(
    (schema) => schema.name === "Order",
  )!
  assert.equal(legacy.fields.find((field) => field.name === "region")?.required, false)
  assert.equal(
    legacy.fields.some((field) => field.name === "channel"),
    false,
  )
  assert.equal(legacy.fields.find((field) => field.name === "owner")?.required, true)
  const aliasModel = (await extractOpenApi(read, source)).schemas.find(
    (schema) => schema.name === "PolicyAlias",
  )!
  assert.equal(aliasModel.fields.find((field) => field.name === "items")?.source, constraints)
  files.set(
    alias,
    stringify({
      components: { schemas: { PolicyAlias: { $ref: "./api.yaml#/components/schemas/Order" } } },
    }),
  )
  await assert.rejects(extractOpenApi(read, source), {
    code: "DOCS_OPENAPI_REF",
    message: /field inheritance nests/,
  })
})

test("composed and inline media keep their actual model references in the reader and in each reference section", async () => {
  const source = "transport/api.json"
  const ref = (name: string) => ({ $ref: "models.yaml#/components/schemas/" + name })
  const media = (schema: object) => ({ "application/json": { schema } })
  files.set(
    "transport/models.yaml",
    stringify({
      components: {
        schemas: {
          Photo: { properties: { pixels: { type: "integer" } } },
          Clip: { properties: { seconds: { type: "number" } } },
          Metadata: { properties: { rating: { type: "number" } } },
        },
      },
    }),
  )
  files.set(
    source,
    JSON.stringify({
      openapi: "3.1.1",
      paths: {
        "/media": {
          post: {
            operationId: "upload",
            requestBody: {
              content: media({ type: "array", items: { oneOf: [ref("Photo"), ref("Clip")] } }),
            },
            responses: {
              "200": {
                description: "Envelope",
                content: media({
                  type: "object",
                  properties: {
                    clip: ref("Clip"),
                    attributes: { type: "object", additionalProperties: ref("Metadata") },
                  },
                }),
              },
              "204": { description: "Acknowledgment", content: media({ type: "string" }) },
            },
          },
        },
      },
      components: { schemas: { string: { properties: { wrongField: { type: "string" } } } } },
    }),
  )
  const collection = apiReference({ id: "media", scope: "media", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const request = docs[0]!.sections.find((section) => section.id === "request")!.artifacts[0]!
  const responses = docs[0]!.sections.find((section) => section.id === "responses")!.artifacts[0]!
  assert.deepEqual(request.derivedFrom, [
    "api:media/upload",
    "schema:media/Photo",
    "schema:media/Clip",
  ])
  assert.deepEqual(responses.derivedFrom, [
    "api:media/upload",
    "schema:media/Clip",
    "schema:media/Metadata",
  ])
  assert.match(request.markdown, /Photo \| Clip[\s\S]*pixels[\s\S]*seconds/)
  assert.match(responses.markdown, /seconds[\s\S]*rating/)
  assert.doesNotMatch(responses.markdown, /wrongField|pixels/)
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  assert.deepEqual(
    reader
      .relations("api:media/upload")
      .filter((edge) => edge.target.startsWith("schema:"))
      .map((edge) => [edge.type, edge.target])
      .sort(),
    ["Clip", "Metadata", "Photo"].map((name) => ["references", "schema:media/" + name]),
  )
  assert.equal(
    reader.entity("field:media/Metadata#rating")!.variants[0]!.provenance[0]!.source,
    "transport/models.yaml",
  )
})

test("OpenAPI 3.1 array positions and patterned properties retain referenced models", async () => {
  const source = "telemetry/api.json"
  const models = "telemetry/models.yaml"
  const ref = (name: string) => ({ $ref: "models.yaml#/components/schemas/" + name })
  const media = (schema: object) => ({ "application/json": { schema } })
  const byTopic = {
    type: "object",
    patternProperties: { "^topic/": ref("Metric") },
    additionalProperties: false,
  }
  files.set(
    models,
    stringify({
      components: {
        schemas: {
          Header: { properties: { messageId: { type: "string" } } },
          Metric: { properties: { score: { type: "number" } } },
        },
      },
    }),
  )
  files.set(
    source,
    JSON.stringify({
      openapi: "3.1.0",
      paths: {
        "/telemetry": {
          post: {
            operationId: "ingest",
            requestBody: {
              content: media({ type: "array", prefixItems: [ref("Header")], items: false }),
            },
            responses: {
              "200": { description: "Metrics", content: media(byTopic) },
              "202": {
                description: "Accepted",
                content: media({ $ref: "#/components/schemas/Envelope" }),
              },
              "206": {
                description: "Partial metrics",
                content: media({
                  type: "array",
                  prefixItems: [ref("Header")],
                  minItems: 1,
                  items: ref("Metric"),
                }),
              },
            },
          },
        },
      },
      components: { schemas: { Envelope: byTopic } },
    }),
  )

  const collection = apiReference({ id: "telemetry", scope: "telemetry", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const markdown = documentMarkdown(docs[0]!)
  assert.match(markdown, /`\[Header\?\]`/)
  assert.match(markdown, /`\[Header, \.\.\.Metric\[\]\]`/)
  assert.match(markdown, /\| `messageId` \| `string` \|/)
  assert.match(markdown, /\| `score` \| `number` \|/)
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  const targets = (source: string) =>
    reader
      .relations(source, { type: "references" })
      .map((edge) => edge.target)
      .sort()
  assert.deepEqual(targets("api:telemetry/ingest"), [
    "schema:telemetry/Envelope",
    "schema:telemetry/Header",
    "schema:telemetry/Metric",
  ])
  assert.deepEqual(targets("schema:telemetry/Envelope"), ["schema:telemetry/Metric"])
  for (const name of ["Header#messageId", "Metric#score"]) {
    const field = reader.entity("field:telemetry/" + name)!.variants[0]!
    assert.equal(field.provenance[0]?.source, models)
  }
})

test("published operation graphs reach nested external and recursive models through the declaring fields", async () => {
  const source = "graph/api.json"
  const ref = ($ref: string) => ({ $ref })
  files.set(
    source,
    JSON.stringify(
      {
        openapi: "3.1.0",
        paths: {
          "/trees": {
            get: {
              operationId: "trees",
              responses: {
                "200": {
                  description: "Tree",
                  content: { "application/json": { schema: ref("#/components/schemas/Tree") } },
                },
              },
            },
          },
        },
        components: { schemas: { Tree: ref("Tree.yaml"), Unused: { type: "string" } } },
      },
      null,
      2,
    ),
  )
  files.set(
    "graph/Tree.yaml",
    stringify({
      type: "object",
      properties: {
        branches: { type: "array", items: ref("models.yaml#/components/schemas/Branch") },
        byName: { additionalProperties: ref("models.yaml#/components/schemas/Branch") },
      },
    }),
  )
  files.set(
    "graph/models.yaml",
    stringify({
      components: {
        schemas: {
          Branch: {
            oneOf: [ref("#/components/schemas/Leaf"), ref("Tree.yaml")],
            properties: { next: ref("#/components/schemas/Branch") },
          },
          Leaf: { properties: { label: { type: "string" } } },
        },
      },
    }),
  )
  const extracted = await extractOpenApi(read, source)
  const all = openApiEntities(
    {
      ...extracted,
      operations: [
        ...extracted.operations,
        { ...extracted.operations[0]!, operationId: "treePreview" },
      ],
    },
    { scope: "graph" },
  )
  assert.ok(all.some((entity) => entity.id === "schema:graph/Unused"))
  assert.equal(all.filter((entity) => entity.type === "api").length, 2)
  assert.equal(new Set(all.map((entity) => entity.id)).size, all.length)
  const collection = apiReference({ id: "trees", scope: "graph", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const shards = encodeSemanticShards(index, { digest })
  const reader = createSemanticLoader(
    shards.pointer,
    async (path) => shards.files.find((file) => file.path === path)!.text,
    { digest },
  )
  const targets = async (id: string, relation: string) =>
    (await reader.relations(id))
      .filter((edge) => edge.source === id && edge.type === relation)
      .map((edge) => edge.target)
      .sort()
  assert.deepEqual(await targets("api:graph/trees", "references"), ["schema:graph/Tree"])
  for (const field of ["branches", "byName"])
    assert.deepEqual(await targets("field:graph/Tree#" + field, "references"), [
      "schema:graph/Branch",
    ])
  assert.deepEqual(await targets("schema:graph/Branch", "references"), [
    "schema:graph/Leaf",
    "schema:graph/Tree",
  ])
  assert.deepEqual(await targets("field:graph/Branch#next", "references"), ["schema:graph/Branch"])
  assert.deepEqual(
    (await reader.entity("schema:graph/Tree"))!.variants[0]!.provenance.map(
      (site) => site.source,
    ).sort(),
    [source, "graph/Tree.yaml"].sort(),
  )
  const label = (await reader.entity("field:graph/Leaf#label"))!.variants[0]!.provenance[0]!
  assert.equal(label.source, "graph/models.yaml")
  assert.match(files.get(label.source)!.split("\n")[label.range!.start - 1]!, /label:/)
  assert.ok(!(await reader.entity("schema:graph/Unused")))
  assert.equal(index.entities.filter((entity) => entity.id === "schema:graph/Branch").length, 1)
})

test("schema reference siblings contribute model relations according to the OpenAPI version", async () => {
  const docs = (openapi: string) => ({
    openapi,
    paths: {
      "/record": {
        get: {
          operationId: "record",
          responses: {
            "200": {
              description: "Record",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/Base",
                    properties: { extra: { $ref: "#/components/schemas/Extra" } },
                  },
                },
              },
            },
          },
        },
      },
    },
    components: { schemas: { Base: { type: "object" }, Extra: { type: "string" } } },
  })
  for (const [version, expected] of [
    ["3.0.3", ["Base"]],
    ["3.1.1", ["Base", "Extra"]],
  ] as const) {
    const source = "graph/record-" + version + ".json"
    files.set(source, JSON.stringify(docs(version)))
    const spec = await extractOpenApi(read, source)
    assert.deepEqual(
      apiEntities(spec, spec.operations[0]!, { scope: "graph" }).schemas,
      expected.map((name) => "schema:graph/" + name),
    )
  }
})

test("a model-only OpenAPI provider publishes a readable inventory with no documents or operations", async (t) => {
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const parent = resolve(".docs-sdk")
  await mkdir(parent, { recursive: true })
  const root = await mkdtemp(resolve(parent, "openapi-catalog-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  const spec = "content/catalog.json",
    model = "content/Status.yaml"
  await writeFile(
    resolve(root, spec),
    JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Inventory", version: "1" },
      components: {
        schemas: {
          Stock: { properties: { status: { $ref: "Status.yaml" } } },
          Notes: { type: "string" },
        },
      },
    }),
  )
  await writeFile(resolve(root, model), "type: string\nenum: [available, held]\n")
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/site/config"
    import { extractOpenApi, openApiEntities } from "@docs-sdk-dev/openapi"
    export default defineConfig({ site: { url: "https://catalog.example/inventory/" }, sources: [defineSource({ sourceId: "inventory", implementationRevision: "1", async load({ read }) {
      return { facts: openApiEntities(await extractOpenApi(read, "${spec}"), { scope: "inventory", context: { version: "v1" } }) }
    } })] })`,
  )
  await buildSite(root)
  const file = (path: string) => readFile(resolve(root, "dist/site", path), "utf8")
  const manifest = JSON.parse(await file("manifest.json")) as Manifest
  assert.ok((await file("index.html")).includes('href="/inventory/manifest.json"'))
  assert.deepEqual(manifest.documents, [])
  assert.deepEqual(
    manifest.sources![0].reads.map((input: { path: string }) => input.path),
    [model, spec],
  )
  const reader = createSemanticLoader(manifest.semantic!, file, { digest })
  const discovered = []
  for await (const entity of reader.entities({ subjectPrefix: "inventory/Stock" }))
    discovered.push(entity.id)
  assert.deepEqual(discovered, ["field:inventory/Stock#status", "schema:inventory/Stock"])
  assert.deepEqual(reader.loaded(), ["inventory/Stock"])
  const resumed = []
  for await (const entity of reader.entities({
    subjectPrefix: "inventory/Stock",
    after: discovered[0],
  }))
    resumed.push(entity.id)
  assert.deepEqual(resumed, discovered.slice(1))
  assert.equal((await reader.resolve("schema:inventory/Notes", { version: "v1" })).status, "exact")
  const status = await reader.resolve("schema:inventory/Status", { version: "v1" })
  assert.ok(status.status === "exact")
  assert.equal(status.value.provenance[0]!.source, model)
  assert.deepEqual(
    (await reader.relations("field:inventory/Stock#status", { direction: "out" })).map((edge) => [
      edge.type,
      edge.target,
    ]),
    [["references", "schema:inventory/Status"]],
  )
})

test("GitHub's repository languages endpoint retains byte-count types, examples and evidence", async () => {
  const source = "tests/fixtures/github-openapi/languages.json"
  const collection = apiReference({ id: "github", scope: "github", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const response = docs[0]!.sections.find((section) => section.id === "responses")!.artifacts[0]!
  assert.ok(response.markdown.includes("`language` = `Record<string, integer>`"))
  assert.match(response.markdown, /"Python": 7769/)
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  assert.ok(
    reader
      .relations("api:github/repos/list-languages")
      .some((edge) => edge.target === "schema:github/language"),
  )
  const schema = reader.entity("schema:github/language")!.variants[0]!
  assert.equal((schema.data as { type: string }).type, "Record<string, integer>")
  const evidence = schema.provenance[0]!
  assert.equal(evidence.source, source)
  const lines = (await read(source)).text.split("\n")
  assert.match(
    lines.slice(evidence.range!.start - 1, evidence.range!.end).join("\n"),
    /"additionalProperties": \{\s*"type": "integer"/,
  )
})

test("GitHub's automation pagination header is published as a response fact with an example", async () => {
  const source = "tests/fixtures/github-openapi/automation-pagination.json"
  const collection = apiReference({ id: "github", scope: "github", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const api = createSemanticReader(index).entity("api:github/agent-automations/list-automations")!
    .variants[0]!
  const operation = api.data as {
    responses: { status: string; headers: { name: string; examples: { value: string }[] }[] }[]
  }
  assert.equal(operation.responses[0]!.status, "200")
  const [header] = operation.responses[0]!.headers
  assert.equal(header!.name, "Link")
  assert.match(header!.examples[0]!.value, /per_page=1&type=personal>; rel="next"/)
  const response = docs[0]!.sections.find((section) => section.id === "responses")!.artifacts[0]!
    .markdown
  assert.ok(response.includes("| `200` | `Link` | `string` | No | Pagination links |"))
  assert.ok(response.includes(header!.examples[0]!.value))
})

test("response headers resolve split components and bind their model and evidence to the response section", async () => {
  const source = "response-headers.yaml"
  const component = "result-headers.yaml"
  files.set(
    source,
    stringify({
      openapi: "3.1.1",
      paths: {
        "/job": {
          post: {
            operationId: "startJob",
            responses: {
              "202": {
                description: "Accepted",
                headers: {
                  "CoNtEnT-TyPe": { $ref: "#/ignored" },
                  "X-Job": { $ref: "./result-headers.yaml#/components/headers/Job" },
                },
              },
              "204": { description: "Nothing to do" },
            },
          },
        },
      },
    }),
  )
  files.set(
    component,
    stringify({
      components: {
        headers: {
          Job: {
            required: true,
            deprecated: true,
            description: "Job state",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/State" },
                example: { ready: true },
              },
            },
          },
        },
        schemas: { State: { type: "object", properties: { ready: { type: "boolean" } } } },
      },
    }),
  )

  const collection = apiReference({ id: "jobs", scope: "jobs", spec: source })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "1",
    },
  )
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  const id = "api:jobs/startJob"
  const api = reader.entity(id)!.variants[0]!
  assert.deepEqual((api.data as { responses: unknown[] }).responses, [
    {
      status: "202",
      description: "Accepted",
      headers: [
        {
          name: "X-Job",
          type: "State",
          schemaReferences: ["State"],
          required: true,
          deprecated: true,
          description: "Job state",
          contentType: "application/json",
          examples: [{ name: "example", value: { ready: true } }],
        },
      ],
    },
    { status: "204", description: "Nothing to do" },
  ])
  assert.ok(
    reader
      .relations(id)
      .some((edge) => edge.type === "references" && edge.target === "schema:jobs/State"),
  )
  const headerEvidence = api.provenance.find((item) => item.symbol === "#/components/headers/Job")!
  assert.equal(headerEvidence.source, component)
  assert.match(files.get(component)!.split("\n")[headerEvidence.range!.start - 1]!, /^\s*Job:/)
  const response = docs[0]!.sections.find((section) => section.id === "responses")!.artifacts[0]!
    .markdown
  assert.ok(
    response.includes(
      "| `202` | `X-Job` | `State` · `application/json` | Yes | **Deprecated.** Job state |",
    ),
  )
  assert.ok(response.includes("| `ready` | `boolean` | No |"))
  assert.ok(
    reader
      .relations("section:jobs/start-job#responses")
      .some((edge) => edge.type === "derivedFrom" && edge.target === "schema:jobs/State"),
  )
})

test("dictionary shorthand respects booleans, nested values, nullable types and named fields", async () => {
  const source = "dictionary.json"
  const schemas = {
    Open: { type: "object", additionalProperties: true },
    Closed: { type: "object", additionalProperties: false },
    Mixed: {
      type: "object",
      properties: { label: { type: "string" } },
      additionalProperties: { type: "integer" },
    },
    Nested: {
      type: ["object", "null"],
      additionalProperties: { type: "array", items: { $ref: "#/components/schemas/Mixed" } },
    },
  }
  files.set(source, JSON.stringify({ openapi: "3.1.1", paths: {}, components: { schemas } }))
  const api = await extractOpenApi(read, source)
  assert.deepEqual(
    api.schemas.map((schema) => schema.type),
    ["Record<string, any>", "Record<string, never>", "object", "Record<string, Mixed[]> | null"],
  )
  assert.deepEqual(api.schemas[3]!.schemaReferences, ["Mixed"])
  files.set(
    source,
    JSON.stringify(
      {
        openapi: "3.1.1",
        paths: {},
        components: { schemas: { Invalid: { additionalProperties: "integer" } } },
      },
      null,
      2,
    ),
  )
  await assert.rejects(extractOpenApi(read, source), {
    code: "DOCS_OPENAPI_INVALID",
    location: { source, line: 7 },
  })
})

test("a split Path Item publishes the mounted URL and resolves encoded component pointers", async (t) => {
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const parent = resolve(".docs-sdk")
  await mkdir(parent, { recursive: true })
  const root = await mkdtemp(resolve(parent, "openapi-path-items-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/api/split"), { recursive: true })
  const spec = "content/api/api.yaml",
    endpoint = "content/api/split/stock.yaml"
  const entry = {
    openapi: "3.1.0",
    info: { title: "Inventory", version: "1" },
    paths: {
      "/v1/stock/{sku}": { $ref: "#/components/pathItems/%53tock", description: "Stock by SKU" },
    },
    components: { pathItems: { Stock: { $ref: "./split/stock.yaml" } } },
  }
  const response = "content/api/split/responses/Available.yaml",
    parameter = "content/api/split/Sku.json"
  const content = [
    "parameters:",
    "  - $ref: './Sku.json#/components/parameters/%53ku'",
    "get:",
    "  operationId: getStock",
    "  summary: Read stock",
    "  responses:",
    "    '200':",
    "      $ref: './responses/Available.yaml'",
    "",
  ].join("\n")
  await mkdir(resolve(root, "content/api/split/responses"))
  await writeFile(resolve(root, spec), stringify(entry))
  await writeFile(resolve(root, endpoint), content)
  await writeFile(
    resolve(root, parameter),
    JSON.stringify({
      components: {
        parameters: {
          Sku: {
            name: "sku",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        },
      },
    }),
  )
  const model = "content/api/split/Count.yaml"
  await writeFile(
    resolve(root, response),
    "description: Available stock\ncontent:\n  application/json:\n    schema: { $ref: '../Count.yaml#/components/schemas/%43ount' }\n",
  )
  await writeFile(
    resolve(root, model),
    "components:\n  schemas:\n    Count:\n      type: integer\n",
  )
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineConfig } from "@docs-sdk-dev/site/config"
    import { apiReference } from "@docs-sdk-dev/openapi"
    export default defineConfig({ collections: [apiReference({ id: "inventory", scope: "inventory", spec: "${spec}" })] })`,
  )
  await buildSite(root)
  const artifact = (path: string) => readFile(resolve(root, "dist/site", path), "utf8")
  const manifest = JSON.parse(await artifact("manifest.json")) as Manifest
  const doc = manifest.documents.find(
    (document: { route: string }) => document.route === "/inventory/get-stock/",
  )
  assert.ok(doc)
  const markdown = await artifact(doc.markdown)
  assert.match(markdown, /GET \/v1\/stock\/\{sku\}/)
  assert.match(markdown, /Available stock/)
  assert.match(markdown, /sku.*path.*string/)
  const reader = createSemanticLoader(manifest.semantic!, artifact, { digest })
  const operation = await reader.resolve("api:inventory/getStock")
  assert.equal(operation.status, "exact")
  if (operation.status !== "exact") throw new Error("Missing API entity")
  assert.deepEqual(
    operation.value.provenance.map((item) => [item.source, item.range!.start]),
    [
      [endpoint, 3],
      [spec, 6],
      [spec, 11],
      [endpoint, 1],
      [parameter, 1],
      [response, 1],
    ],
  )
  assert.ok(
    (await reader.relations("api:inventory/getStock")).some(
      (edge) => edge.target === "schema:inventory/Count",
    ),
  )
  const count = await reader.resolve("schema:inventory/Count")
  assert.equal(count.status, "exact")
  if (count.status !== "exact") throw new Error("Missing Count schema")
  assert.deepEqual(
    count.value.provenance.map((item) => [item.source, item.range!.start]),
    [[model, 3]],
  )

  const readLocal = async (path: string) => {
    const text = await readFile(resolve(root, path), "utf8")
    return { text, revision: digest(text) }
  }
  const mount = entry.paths["/v1/stock/{sku}"]
  mount.$ref = "#/components/pathItems/%ZZ"
  await writeFile(resolve(root, spec), stringify(entry))
  await assert.rejects(extractOpenApi(readLocal, spec), {
    code: "DOCS_OPENAPI_REF",
    message: /Invalid .*reference fragment/,
    location: { source: spec, line: 7 },
  })
  mount.$ref = "#/components/pathItems/Missing"
  await writeFile(resolve(root, spec), stringify(entry))
  await assert.rejects(extractOpenApi(readLocal, spec), {
    code: "DOCS_OPENAPI_REF",
    message: /Unknown Path Item/,
  })
  mount.$ref = "#/components/pathItems/Stock"
  await writeFile(resolve(root, spec), stringify(entry))
  await writeFile(resolve(root, endpoint), content + "description: Conflicting description\n")
  await assert.rejects(extractOpenApi(readLocal, spec), {
    code: "DOCS_OPENAPI_REF",
    message: /Conflicting Path Item field description/,
  })
  await writeFile(resolve(root, endpoint), "$ref: '../api.yaml#/components/pathItems/Stock'\n")
  await assert.rejects(extractOpenApi(readLocal, spec), {
    code: "DOCS_OPENAPI_REF",
    message: /Circular/,
  })
})

test("code samples call the server with required parameters, credentials and the body example", async () => {
  const spec = {
    openapi: "3.1.0",
    info: { title: "Shop", version: "1" },
    servers: [
      { url: "https://{region}.shop.example/api/", variables: { region: { default: "eu" } } },
    ],
    components: { securitySchemes: { key: { type: "apiKey", in: "header", name: "X-Api-Key" } } },
    paths: {
      "/orders/{id}": {
        patch: {
          operationId: "updateOrder",
          security: [{ key: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" }, example: "o-1" },
            { name: "dryRun", in: "query", required: true, schema: { type: "boolean" } },
            { name: "verbose", in: "query", schema: { type: "boolean" } },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: { type: "object" },
                example: { paid: true, note: null, items: ["a"] },
              },
            },
          },
          responses: { "200": { description: "Updated." } },
        },
      },
      "/health": {
        servers: [{ url: "/relative" }],
        get: { operationId: "health", responses: { "200": { description: "Up." } } },
      },
      "/status": {
        get: {
          operationId: "status",
          "x-codeSamples": [{ lang: "Go", label: "Go client", source: "client.Status()\n" }],
          responses: { "200": { description: "Up." } },
        },
      },
    },
  }
  files.set("shop.json", JSON.stringify(spec, null, 2))
  const compile = async (options: { codeSamples?: false | ("curl" | "python")[] } = {}) => {
    const collection = apiReference({ id: "shop", scope: "shop", spec: "shop.json", ...options })
    return createCompiler(read).collection(collection, await readCollection(collection, read), {
      definitionRevision: "d",
    })
  }
  const [update, health, status] = await compile()
  const samples = update!.sections.find((section) => section.id === "samples")!
  assert.ok(
    samples.artifacts[0]!.provenance?.some((item) => item.source === "shop.json"),
    "samples cite the spec",
  )
  const text = documentMarkdown(update!)
  assert.match(
    text,
    /```bash title="cURL"\ncurl -X PATCH "https:\/\/eu\.shop\.example\/api\/orders\/o-1\?dryRun=<dryRun>" \\\n  -H "X-Api-Key: <api-key>" \\\n  -H "Content-Type: application\/json" \\\n  -d '\{/,
  )
  assert.doesNotMatch(
    text.slice(text.indexOf("## Code samples"), text.indexOf("## Responses")),
    /verbose/,
    "optional query parameters stay out",
  )
  assert.match(
    text,
    /json=\{\n        "paid": True,\n        "note": None,\n        "items": \[\n            "a",\n        \],\n    \},/,
  )
  assert.match(text, /method: "PATCH",/)
  assert.equal(
    health!.sections.some((section) => section.id === "samples"),
    false,
    "a relative server cannot be called",
  )
  assert.match(
    documentMarkdown(status!),
    /```go title="Go client"\nclient\.Status\(\)\n```/,
    "declared samples win",
  )
  const curlOnly = documentMarkdown((await compile({ codeSamples: ["curl"] }))[0]!)
  assert.match(curlOnly, /title="cURL"/)
  assert.doesNotMatch(curlOnly, /title="Python"/)
  const none = await compile({ codeSamples: false })
  assert.deepEqual(
    none.map((document) => document.sections.some((section) => section.id === "samples")),
    [false, false, true],
  )
  await assert.rejects(
    compile({ codeSamples: ["ruby" as "curl"] }),
    (error: unknown) => error instanceof DocsError && error.code === "DOCS_OPENAPI_INVALID",
  )
})

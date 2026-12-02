---
description: "Generate one page per OpenAPI operation, with field tables, tag groups and schemas shared across files."
---

# API reference

`apiReference` from `@docs-sdk-dev/openapi` builds one page per operation from an OpenAPI 3 document, in JSON or YAML:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { apiReference } from "@docs-sdk-dev/openapi"

export default defineConfig({
  collections: read => [
    apiReference({ id: "api", scope: "reference", spec: "content/api/openapi.yaml" }, read),
  ],
})
```

Page IDs are each operation's `operationId` in kebab case, and titles are its summary. Every operation needs an `operationId`, since it is the page's stable identity.

Path Item references under `paths` can point to a JSON pointer or a whole YAML or JSON file inside the project. The generated operation uses the entry document’s mounted URL and cites the file where its method is declared. Non-overlapping fields next to a reference are accepted. Conflicting fields produce a diagnostic because the OpenAPI specification leaves their behavior undefined. [OpenAPI Path Item Object](https://spec.openapis.org/oas/v3.1.1.html#path-item-object)

A parameter, request body, response, example or security scheme can also reference a standalone YAML or JSON file. References inside that file resolve relative to it. For example, if a response lives in `responses/Available.yaml`, its schema can refer to `../models/Count.yaml`.

## Pages

Each page has Overview, Parameters, Request body, Code samples and Responses sections, without the empty ones. Body schemas get a field table with type, required and description; fields of inline objects follow their parent, as `address.street`. Composition reads as types: `oneOf` as `A | B`, `allOf` as `A & B`, enums as literals. If an operation redeclares a path-level parameter with the same name and location, its Parameters table shows the operation’s definition. The same name in a different location remains a separate parameter. Deprecated operations, parameters and fields say so. Media type examples print as code blocks, and the Overview states each operation's security schemes.

## Code samples

When an operation has an absolute server URL, its page shows how to call it in cURL, JavaScript (`fetch`) and Python (`requests`). The URL comes from the first server that applies: the operation's, then the path's, then the document's, with each server variable at its default. Samples fill in path parameters that have an example and list required query parameters, required headers, the credentials of the first security alternative that needs any, and the request body. The body is the first example when one exists, otherwise the required top-level fields with a placeholder for each type. Values the spec does not give appear as placeholders such as `<token>`.

Samples an operation declares with `x-codeSamples` (each a `lang`, an optional `label` and the `source`) replace the generated ones. Choose languages with `codeSamples: ["curl", "python"]`, or turn generated samples off with `codeSamples: false`. Declared samples still show. Samples are Markdown code blocks, so agents read the same requests as the site shows.

## Try it

On the web, an operation with an absolute `http` or `https` server gets a Try it panel after its Overview. Readers fill in path, query and header parameters, enter credentials and edit the request body, then send the request from their browser with `fetch`. The panel shows the response status, the headers the browser can read and the body, and announces the status to screen readers.

- Fields start from the parameter examples and the body the code samples use. JSON bodies must parse before they are sent.
- Credentials follow the first security alternative that needs any: a bearer token for HTTP bearer, OAuth 2 and OpenID Connect, a user and password for HTTP Basic, and API keys in a header or the query. Cookie parameters and cookie API keys are left out, since a browser request cannot set them. Credentials stay in the page's memory. They are never stored and are gone after the reader leaves the page.
- Bodies are sent as text for JSON, XML, `text/*` and form-encoded media types. Other bodies, such as `multipart/form-data`, are not sent.
- Requests go from the reader's browser to the API, so the API must allow the site's origin with CORS. The panel says so, and reports a failed request when the browser blocks it.

The panel is web-only. Published Markdown, search, `llms-full.txt` and Context keep the same text, and the Overview records an `info` projection loss for Markdown. A relative server or one with an unresolved variable gets no panel. Turn the panel off with `tryIt: false`. Its text is part of the collection's `text`, so `text: { fr: { send: "Lancer" } }` replaces one label.

## Large APIs

Give each tag its own navigation group with one `apiReference` per tag. The same `entityScope` keeps operations and schemas shared between groups instead of copied:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { apiReference } from "@docs-sdk-dev/openapi"

const spec = "content/api/openapi.yaml"

export default defineConfig({
  collections: read => [
    apiReference({ id: "pets", scope: "reference/pets", spec, tags: ["pets"], entityScope: "reference" }, read),
    apiReference({ id: "store", scope: "reference/store", spec, tags: ["store"], entityScope: "reference" }, read),
  ],
})
```

`tags: [], untagged: true` collects the operations without a tag.

## Schemas across files

References resolve within the file, to a pointer in another project file such as `shared.yaml#/components/schemas/Pet`, or to a file holding one schema. Each schema and field cites the file and line it is declared in, so editing a shared schema reports exactly the operations that use it. When a source reader supplies Git evidence, the operation, referenced component, schema or field also cites its upstream commit and path. An inherited field cites the file that declares it, including across an `allOf` reference. A URL, a path outside the project or two schemas with one name fail with `DOCS_OPENAPI_REF` instead of being guessed.

## Facts

Operations are `api:` entities, schemas `schema:` and fields `field:`, and every section is derived from them. `trace`, `impact` and the `api-documented` and `field-has-description` contracts work on them as they do on components.

A model-valued field has an outgoing `references` relation. For example, if `Pet.tags` is an array of `Tag`, read the relations of `field:pets/Pet#tags` to find `schema:pets/Tag`. Follow the schema’s ordered `contains` relations to its fields and inspect their provenance for the declaration file and line. Named unions, arrays and dictionaries can also reference other schemas. Recursive models retain their back-references, and each reachable model is emitted once per operation. A component that re-exports a same-named file through a single `$ref` shares its model identity and cites both declarations.

## Publish a model catalogue

A host can publish an OpenAPI component library before it has any operations or pages. Pass the host’s source reader to the extractor, then contribute the full inventory to a Core provider:

```ts
import { extractOpenApi, openApiEntities } from "@docs-sdk-dev/openapi"
import type { ContentProvider } from "@docs-sdk-dev/core"

const models: ContentProvider = {
  id: "inventory", revision: "1",
  async collect(read) {
    const spec = await extractOpenApi(read, "content/catalog.yaml")
    return { entities: openApiEntities(spec, { scope: "inventory" }) }
  },
}
```

Register `models` in the project’s `providers`, or call `runProviders` in a standalone host. The inventory includes every declared schema, its fields, operations and referenced models. Shared models are emitted once. An operation page can still use `apiEntities(spec, operation, options)` to select only the models it reaches.

When a site publishes only provider data, its root redirects to the manifest.

Discover published models with `docs entities '{"subjectPrefix":"inventory/","type":"schema"}'` or the read-only MCP tool `semantic_entities`. Each result includes the ID and available contexts for an exact read. Pass the returned `nextCursor` with the same filters to continue in subject and ID order. Rebuilds that change the semantic revision require a fresh query.

## Discover operations in a collection

Save this module as `content/collections/api.collection.ts`. The host supplies the captured specification, including supported local references. The collection uses one entry per operation and can use a different template.

```ts
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { apiTemplate, openapi } from "@docs-sdk-dev/openapi"

export default defineCollection({
  id: "api",
  from: openapi("api.json"),
  template: apiTemplate(),
})
```

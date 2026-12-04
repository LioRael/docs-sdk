# Docs SDK OpenAPI Provider

`@docs-sdk-dev/openapi` reads an OpenAPI 3 document in JSON or YAML (`.yaml`, `.yml`) and turns it into Docs SDK entities and reference pages. It depends on Core, the TypeScript compiler (its JSON parser keeps source positions) and `yaml` (the same for YAML), not on a web framework.

```ts
import { apiReference } from "@docs-sdk-dev/openapi"

const api = apiReference({
  id: "api",
  scope: "reference",
  spec: "content/api/components.openapi.json",
})
```

Each operation becomes a page with Overview, Parameters, Request body and Responses sections, an `api:<scope>/<operationId>` entity, and `schema:<scope>/<Name>` and `field:<scope>/<Name>#<field>` entities for the schemas it uses, each with the line range it was declared on. Operations need an `operationId`. Schema references may point into the same file (`#/components/schemas/<Name>`), into another project file (`shared.yaml#/components/schemas/<Name>`), or at a whole file holding one schema (`models/Tag.yaml`), relative to the referring file; each schema records its own source file. Parameters, responses and request bodies may refer to `#/components/parameters|responses|requestBodies/<Name>` here or in another file. Text the pages write inside sections (table headers, Yes/No, required/optional, Example, the Authentication line) follows `context.locale`: English and French are built in, a regional locale uses its language, others use English, and `apiReference({ text: { fr: { required: "Obligatoire" } } })` replaces single strings. Section titles are named in the collection's template config. `oneOf`, `anyOf`, `allOf`, enums, `const` and `nullable` show in field types, and an `allOf` schema lists the fields it inherits. URLs, paths outside the project and other references are reported with `DOCS_OPENAPI_REF`, and malformed documents with `DOCS_OPENAPI_INVALID`.

References accept percent-encoded JSON Pointer fragments. For example, `models.yaml#/components/schemas/%54ag` resolves `Tag` and retains the declaration's source range. Malformed percent encoding reports `DOCS_OPENAPI_REF` at the reference. [JSON Pointer URI fragments](https://www.rfc-editor.org/rfc/rfc6901#section-6)

A field stays required when any applicable `allOf` member lists its name, including a member that declares only the constraint. For nested objects and array items the constraint applies at that location. Field provenance includes the property declaration and the source lines of the matching `required` entries.

An alias to another model inherits that model's fields through the reference chain, including when the alias is used in `allOf`. The original field and constraint locations remain available on the resulting field entities.

In OpenAPI 3.1, `properties` and `required` beside a Schema Object's `$ref` in an `allOf` member contribute fields and constraints from that member. Their provenance points to the declaration beside the reference, while inherited fields retain evidence from the referenced model.

OpenAPI 3.1 boolean schemas display as `any` for `true` and `never` for `false`. Named models can reference a JSON or YAML file containing just a boolean. The model retains that file as evidence.

In OpenAPI 3.1, a type list such as `["array", "null"]` retains its item type. An array of `Delivery` appears as `Delivery[] | null`, and inline object items retain their field paths, such as `stops[].name`. In 3.0, `nullable: true` extends an explicit type. An enum still lists only its declared values.

OpenAPI 3.1 models used by `prefixItems` and `patternProperties` appear in reference dependencies and keep their declared source locations. Array summaries display positional entries as tuple elements and include the remaining item type when the schema allows additional items. [JSON Schema 2020-12 child schemas](https://json-schema.org/draft/2020-12/json-schema-core#section-10.3)

Request bodies and responses retain the first declared media type in `contentType`, `schema` and `examples`. When a spec declares multiple representations, `alternatives` lists the remaining media types in source order. The reference preset documents each representation, and the semantic index links the operation to each named schema. For example, a JSON body whose array items use `oneOf` to select `Photo` or `Clip` records references to both models. Its reference section shows the model name above each field table. Inline properties and dictionary values can also introduce model references. Content negotiation belongs to the API consumer. A named example with an `externalValue` contributes an address in `externalExamples`, with the project-relative source of its declaration as the base for relative addresses. Reference pages show these addresses. The provider reads the specification and its component declarations without opening the example payloads.

Each response can also carry `headers`. Entries preserve the header name, type, description, required and deprecated flags, and declared examples. Headers can use either `schema` or a single `content` representation and can refer to reusable `#/components/headers/<Name>` definitions in the same or another file. The Responses section shows headers by HTTP status and links to their named models. The response's media type comes from `content`.

Browser editors can dynamically import this provider and implement `ReadSource` over a file picker or a map of project-relative paths to browser `File` objects. The reader supplies the original text and revision for each requested path. References resolve relative to the file that declares them, so retain directory names when populating the map. A JSON API can reference a YAML model in another directory, with field provenance pointing back to that model.

For a dictionary with no named or patterned properties, an explicit `additionalProperties` schema supplies the value type. For example, GitHub’s repository languages response is a named `language` model with type `Record<string, integer>`: each language name maps to a byte count. Reference sections show the underlying type of named fieldless models alongside their examples. Models with fixed properties retain their field tables.

## AsyncAPI 3 and GraphQL SDL sources

Use either source in a collection. Adding the reference template publishes a page for each record. Omitting it publishes the collection’s selected entities. The GraphQL subpath requires the optional `graphql` peer, tested with 16.14.2.

```ts
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { asyncapi, schemaReferenceTemplate } from "@docs-sdk-dev/openapi/asyncapi"
import { graphql } from "@docs-sdk-dev/openapi/graphql"

export default {
  collections: [
    defineCollection({
      id: "events",
      from: asyncapi("api/streetlights.yaml"),
      template: schemaReferenceTemplate(),
    }),
    defineCollection({ id: "store", from: graphql("api/store.graphql") }),
  ],
}
```

The AsyncAPI source publishes the specification metadata, channels and operations. Send and receive operations reference their declared channel. The YAML projection retains message examples, traits, bindings and payloads. Structural references used to extract channels and operations must resolve in the captured file. The GraphQL source validates complete local schema SDL, groups type extensions, and records field signatures, named type references and declaration line ranges. The definition projection retains descriptions, directive arguments, enum values and default values. Both sources accept captured local input and perform static extraction. [AsyncAPI 3 specification](https://www.asyncapi.com/docs/reference/specification/v3.0.0) · [GraphQL.js language API](https://www.graphql-js.org/api-v16/language/)

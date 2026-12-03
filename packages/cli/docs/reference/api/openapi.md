# OpenAPI references

## Exports

Import from `@docs-sdk-dev/openapi`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ApiOperation

### ApiSpec

### ApiText

### CodeSampleLanguage

Request samples for an API reference page, written from the operation's facts: its server, path, required query and
header parameters, authentication and request body example. Nothing here reads the network or runs code.

### DeclaredCodeSample

A sample the spec declares with `x-codeSamples`, kept as written.

### Example

A named example payload. `name` is the key in `examples`, or `example` for the single `example` field.

### ExternalExample

A payload URI and the project-relative document against which a relative URI is resolved.

### Field

`source` and `revision` name the file the field is declared in: a field inherited through `allOf` may come from another file.

### LineRange

### MediaType

### Parameter

### RequestPanel

### RequestPanelCredential

A credential the reader can enter: a bearer token, Basic user and password, or an API key in a header or the query.

### RequestPanelParameter

A parameter the reader can fill in. Cookie parameters are left out: a browser `fetch` cannot set them.

### RequestPanelText

The text the panel shows, from the collection's API text. `{server}` is filled in with the server URL.

### Response

### ResponseHeader

### Schema

`source` and `revision` name the file the schema is declared in, which may be another file the spec refers to.

### SecurityScheme

A security scheme an operation requires. `label` describes it for readers, e.g. "HTTP bearer" or "API key in header `X-Key`".

### apiEntities

Build one operation's facts and reachable models for a reference page.

### apiReference

One reference page per operation, in document order. Page IDs are the kebab-case operationId; titles are the
operation summary. Entries carry the api, schema and field entities, so pages, search and contracts share them.

```typescript
/**
 * One reference page per operation, in document order. Page IDs are the kebab-case operationId; titles are the
 * operation summary. Entries carry the api, schema and field entities, so pages, search and contracts share them.
 */
export declare function apiReference(options: {
    id: string;
    scope: string;
    spec: string;
    source?: string;
    templateConfig?: string;
    context?: Context;
    /**
     * Only the operations with any of these tags. Declaring one collection per tag, each with its own scope, gives each
     * tag its own navigation group. Every tag listed must match an operation.
     */
    tags?: readonly string[];
    /** With `tags`, also the operations that have no tags, so a group such as "Other" can hold them. */
    untagged?: boolean;
    /** The scope of entity IDs (api:, schema:, field:), when collections of one spec share them; defaults to `scope`. */
    entityScope?: string;
    /** Replacements for the text API pages write, by locale or language, such as `{ fr: { required: "Obligatoire" } }`. */
    text?: Record<string, Partial<ApiText>>;
    /**
     * The languages of generated request samples, when an operation has an absolute server URL; `false` writes none.
     * Samples a spec declares with `x-codeSamples` are always shown. Defaults to cURL, JavaScript and Python.
     */
    codeSamples?: readonly CodeSampleLanguage[] | false;
    /**
     * A web-only "Try it" panel on pages whose operation has an absolute http(s) server: readers fill in parameters,
     * credentials and the body, and send the request from their browser. `false` turns it off. Defaults to on.
     */
    tryIt?: boolean;
}, read: ReadSource): import("@docs-sdk-dev/core").Collection<Page>;
```

### apiReferencePreset

Install the OpenAPI source and recommended page template as one selectable Extension.

### apiTemplate

Default OpenAPI sections, usable with a custom source or extendTemplate.

### apiTextFor

The text for a locale: project overrides, then built-in text for the locale or its language, then English.

### canTryOperation

Whether the panel can call the operation: it needs an absolute http(s) server with every variable resolved.

### codeSampleLanguages

### englishApiText

The text API pages write inside sections, per locale. Section titles are not here: a collection's template config
names them (`sections.parameters.title`), like any template's.

### extractOpenApi

Read an OpenAPI 3 document in JSON, or in YAML when the source ends in `.yaml` or `.yml`. Operations keep document
order. Schema references resolve to schema names: `#/components/schemas/<Name>` in the same file, the same pointer in
another project file (`schemas.yaml#/components/schemas/<Name>`), or a whole file that is one schema
(`schemas/Pet.yaml`, named after the file). Paths are relative to the file holding the reference, and each schema
records the file it came from. Parameters, responses and request bodies may likewise refer to
`#/components/{parameters,responses,requestBodies,headers}/<Name>`, here or in another file, or to standalone component files. Two different schemas with one
name, and other references, are reported rather than guessed.

```typescript
/**
 * Read an OpenAPI 3 document in JSON, or in YAML when the source ends in `.yaml` or `.yml`. Operations keep document
 * order. Schema references resolve to schema names: `#/components/schemas/<Name>` in the same file, the same pointer in
 * another project file (`schemas.yaml#/components/schemas/<Name>`), or a whole file that is one schema
 * (`schemas/Pet.yaml`, named after the file). Paths are relative to the file holding the reference, and each schema
 * records the file it came from. Parameters, responses and request bodies may likewise refer to
 * `#/components/{parameters,responses,requestBodies,headers}/<Name>`, here or in another file, or to standalone component files. Two different schemas with one
 * name, and other references, are reported rather than guessed.
 */
export declare function extractOpenApi(read: ReadSource, source: string): Promise<ApiSpec>;
```

### extractor

### openApiEntities

All operations, schemas and fields in an extracted specification, including models with no operation consumers.

```typescript
/** All operations, schemas and fields in an extracted specification, including models with no operation consumers. */
export declare function openApiEntities(spec: ApiSpec, options: EntityScope): EntityInput[];
```

### openapi

Discover API entries from a captured specification for any compatible template.

### requestPanel

The panel's props, or undefined when the operation has no server the browser can call.

### requestPanelWidget

The props of the web-only request panel ("Try it") on an API reference page, written from the operation's facts.
The Web host mounts the panel by its widget name and sends requests from the reader's browser. Nothing here is entity
data: the panel's props live only in the web projection.

### schemasOf

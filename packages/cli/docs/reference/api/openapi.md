# OpenAPI references

## Exports

Import from `@docs-sdk-dev/openapi`.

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

### openApiEntities

All operations, schemas and fields in an extracted specification, including models with no operation consumers.

```typescript
/** All operations, schemas and fields in an extracted specification, including models with no operation consumers. */
export declare function openApiEntities(spec: ApiSpec, options: EntityScope): EntityInput[];
```

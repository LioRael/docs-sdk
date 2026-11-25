# Docs SDK OpenAPI Provider

`@docs-sdk-dev/openapi` reads an OpenAPI 3 document in JSON and turns it into Docs SDK entities and reference pages. It depends on Core and the TypeScript compiler (for its JSON parser with source positions), not on a web framework.

```ts
import { apiReference } from "@docs-sdk-dev/openapi"

const api = apiReference({ id: "api", scope: "reference", spec: "content/api/components.openapi.json" }, read)
```

Each operation becomes a page with Overview, Parameters, Request body and Responses sections, an `api:<scope>/<operationId>` entity, and `schema:<scope>/<Name>` and `field:<scope>/<Name>#<field>` entities for the schemas it uses, each with the line range it was declared on. Operations need an `operationId`. Only local `#/components/schemas/...` references are resolved; other references and YAML documents are reported with `DOCS_OPENAPI_REF` or `DOCS_OPENAPI_INVALID`.

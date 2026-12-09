import { FieldLabel } from "@ui-sdk/solid/field"
import { ApiReference, Heading } from "@docs-sdk-dev/solid/content"

export default function ApiReferenceExample() {
  return (
    <ApiReference.Endpoint aria-label="Read the manifest">
      <Heading.Root depth={3} anchor="api-example-endpoint">
        GET /manifest.json
      </Heading.Root>
      <ApiReference.Parameter>
        <FieldLabel>Accept</FieldLabel>
        <ApiReference.Control value="application/json" readonly />
      </ApiReference.Parameter>
    </ApiReference.Endpoint>
  )
}

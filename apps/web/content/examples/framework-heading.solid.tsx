import { Heading } from "@docs-sdk-dev/solid/content"
import "./_shared/demo.css"

export default function HeadingExample() {
  return (
    <div class="framework-demo">
      <Heading.Root anchor="published-artifacts-demo" depth={3}>
        Published artifacts
      </Heading.Root>
      <Heading.Anchor anchor="published-artifacts-demo">Link to published artifacts</Heading.Anchor>
    </div>
  )
}

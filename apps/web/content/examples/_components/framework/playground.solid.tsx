import { Reference } from "@docs-sdk-dev/solid/content"
import "./demo.css"

const destinations = {
  Hosts: "/framework/hosts/",
  Components: "/framework/components/",
} as const

export function PlaygroundExample(props: {
  label: string
  destination: keyof typeof destinations
}) {
  return (
    <div class="framework-demo">
      <Reference.Link href={destinations[props.destination]}>
        {props.label || "Read the guide"}
      </Reference.Link>
    </div>
  )
}

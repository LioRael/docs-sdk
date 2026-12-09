import { Reference } from "@docs-sdk-dev/solid/content"

export function PreviewLabel(props: { label: string }) {
  return (
    <Reference.Link href="/framework/hosts/">
      {props.label || "Read the framework guide"}
    </Reference.Link>
  )
}

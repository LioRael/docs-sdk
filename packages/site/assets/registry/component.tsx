import { defineRenderers } from "@docs-sdk-dev/solid/theme"

export default defineRenderers({
  callout: (props) => <>{props.renderDefault()}</>,
})

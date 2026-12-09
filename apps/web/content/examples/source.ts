import { examples } from "@docs-sdk-dev/core/sources"
import { hostContexts } from "../contexts/framework.context.js"
import { frameworkSetup } from "./_shared/setup.js"

// Every `<id>.solid.tsx` and `<id>.react.tsx` here is an example. Next.js runs the React module.
export default examples({
  root: "content/examples",
  frameworkAliases: { next: "react" },
  contexts: hostContexts,
  defaults: { preload: "intent" },
  frameworkDefaults: frameworkSetup,
})

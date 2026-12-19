import { examples } from "@docs-sdk-dev/core/sources"
import { frameworkExampleVariants, frameworkSetup } from "./_shared/setup.js"

// Every `<id>.solid.tsx` and `<id>.react.tsx` here is an example. Next.js runs the React module.
export default examples({
  root: "content/examples",
  ...frameworkExampleVariants,
  defaults: { preload: "intent", preview: { theme: "inherit" } },
  frameworkDefaults: frameworkSetup,
})

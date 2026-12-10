import { hostContexts } from "../../contexts/framework.context.js"

export const frameworkExampleVariants = {
  frameworkAliases: { next: "react" },
  contexts: hostContexts,
} as const

const release =
  ". Use matching Docs SDK workspace or tarball packages if your registry release does not export these entries."

/** Install guidance per framework. The build infers each example's packages from its imports. */
export const frameworkSetup = {
  solid: { setup: { environment: "Browser with Solid JSX" + release } },
  react: { setup: { environment: "Browser with React JSX" + release } },
  next: {
    setup: { environment: "React Client Component in a Next.js App Router project" + release },
  },
}

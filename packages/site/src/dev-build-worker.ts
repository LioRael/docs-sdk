import { createDevBuilder } from "./dev-builder.js"

const [root, ...flags] = process.argv.slice(2)
const build = createDevBuilder(root!, flags.includes("--ssr"), flags.includes("--workbench"))
process.on("message", () => {
  void build().then(
    (result) => process.send?.(result),
    (error) => {
      console.error(error)
      process.exit(1)
    },
  )
})
process.on("disconnect", () => process.exit())

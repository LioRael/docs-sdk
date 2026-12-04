import { createDevBuilder } from "./dev-builder.js"

const build = createDevBuilder(process.argv[2]!)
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

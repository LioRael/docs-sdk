import { createDevBuilder } from "./dev-builder.js"

const build = createDevBuilder(process.argv[2]!)
process.on("message", async () => process.send?.(await build()))
process.on("disconnect", () => process.exit())

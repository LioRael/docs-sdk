import { fileURLToPath } from "node:url"
import { buildNext, buildPublication } from "@docs-sdk-dev/next/build"
import { nativeRoutes } from "./native-routes.mjs"

const output = ".docs-sdk/next-publication.json"
const options = { nativeRoutes, privateOutput: ".docs-sdk/next-private.json" }
await buildPublication(fileURLToPath(new URL(".", import.meta.url)), output, options)
await buildNext(process.argv.slice(2), ".next", output, options)

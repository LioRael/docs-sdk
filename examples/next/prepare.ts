import { fileURLToPath } from "node:url"
import { buildNext, buildPublication } from "@docs-sdk-dev/next/build"

await buildPublication(fileURLToPath(new URL(".", import.meta.url)))
await buildNext(process.argv.slice(2))

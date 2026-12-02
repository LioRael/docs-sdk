import { fileURLToPath } from "node:url"
import { buildPublication } from "@docs-sdk-dev/next/build"

await buildPublication(fileURLToPath(new URL(".", import.meta.url)))

import { buildNext, buildPublication } from "@docs-sdk-dev/next/build"
import { nativeRoutes } from "./native-routes.mjs"

const publication = ".docs-sdk/web-publication.json"
console.log(
  JSON.stringify(await buildPublication(process.cwd(), publication, nativeRoutes), null, 2),
)
await buildNext(process.argv.slice(2), ".next", publication, nativeRoutes)

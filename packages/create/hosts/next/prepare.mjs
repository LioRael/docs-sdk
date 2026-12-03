import { buildPublication } from "@docs-sdk-dev/next/build"
import { nativeRoutes } from "./native-routes.mjs"

console.log(
  JSON.stringify(
    await buildPublication(process.cwd(), ".docs-sdk/web-publication.json", nativeRoutes),
    null,
    2,
  ),
)

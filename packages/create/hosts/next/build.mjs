import { buildNext } from "@docs-sdk-dev/next/build"
import { nativeRoutes } from "./native-routes.mjs"

await buildNext(process.argv.slice(2), ".next", ".docs-sdk/web-publication.json", nativeRoutes)

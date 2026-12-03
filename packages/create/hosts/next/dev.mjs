import { devNext } from "@docs-sdk-dev/next/build"
import { nativeRoutes } from "./native-routes.mjs"

await devNext(process.argv.slice(2), ".docs-sdk/web-publication.json", nativeRoutes)

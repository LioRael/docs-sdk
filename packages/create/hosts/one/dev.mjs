import { devOne } from "@docs-sdk-dev/one/build"
import { routes } from "./one-routes.mjs"

await devOne(process.argv.slice(2), undefined, { routes })

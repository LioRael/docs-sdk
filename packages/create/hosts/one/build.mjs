import { buildOne } from "@docs-sdk-dev/one/build"
import { routes } from "./one-routes.mjs"

const result = await buildOne(process.argv.slice(2), undefined, { routes })
console.log(`Prepared ${result.documents} documentation pages.`)

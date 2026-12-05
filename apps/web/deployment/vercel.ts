import { cp, rm } from "node:fs/promises"
import { join } from "node:path"
import { prepareDeployment } from "@docs-sdk-dev/node/internal/deployment"

const deployment = await prepareDeployment("apps/web", { target: "vercel", hybrid: true })
const output = ".vercel/output"
await rm(output, { recursive: true, force: true })
await cp(join(deployment.directory, ".vercel/output"), output, { recursive: true })

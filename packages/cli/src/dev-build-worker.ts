import { parentPort, workerData } from "node:worker_threads"
import { createDevBuilder } from "./dev-builder.js"

const build = createDevBuilder(workerData as string)
const port = parentPort!
port.on("message", async () => port.postMessage(await build()))

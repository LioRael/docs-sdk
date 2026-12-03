import { publish as publishOutputs, withDelivery as deliver } from "@docs-sdk-dev/node/internal/web"
import { withWeb } from "./site-host.js"
export * from "@docs-sdk-dev/node/internal/web"
export { withWeb }

export function publish(
  ...[root, snapshot, documents, options, builders, stateRoot]: Parameters<typeof publishOutputs>
) {
  return publishOutputs(root, snapshot, documents, options, builders, stateRoot, withWeb)
}
export function withDelivery(
  ...[root, snapshot, documents, options, run, stateRoot]: Parameters<typeof deliver>
) {
  return deliver(root, snapshot, documents, options, run, stateRoot, withWeb)
}

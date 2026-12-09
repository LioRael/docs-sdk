import { createSignal, onCleanup } from "solid-js"
import {
  createApiRequestBehavior as createRequest,
  type PanelProps,
} from "@docs-sdk-dev/web/api-request"

export {
  buildRequest,
  credentialKey,
  formatBody,
  initialValues,
  parameterKey,
  parseRequestPanel,
  requestPanelFields,
  type BuiltRequest,
  type PanelCredential,
  type PanelParameter,
  type PanelProps,
  type PanelText,
  type RequestResult,
  type RequestSnapshot,
} from "@docs-sdk-dev/web/api-request"

export function createApiRequestBehavior(
  data: PanelProps,
  options: Parameters<typeof createRequest>[1],
) {
  const request = createRequest(data, options)
  const [state, setState] = createSignal(request.snapshot())
  const unsubscribe = request.subscribe(() => setState(request.snapshot()))
  const dispose = () => {
    unsubscribe()
    request.dispose()
  }
  onCleanup(dispose)
  return {
    ...request,
    snapshot: state,
    value: (key: string) => state().values[key] ?? "",
    pending: () => state().pending,
    status: () => state().status,
    result: () => state().result,
    bodyError: () => state().bodyError,
    dispose,
  }
}

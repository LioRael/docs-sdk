import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"

/** The parts of the published OpenAPI document that this console reads. */
interface OpenApiDocument {
  info: { title: string }
  paths: Record<string, { post?: OpenApiOperation } | undefined>
}
interface OpenApiOperation {
  summary?: string
  operationId?: string
  responses: Record<string, { description?: string } | undefined>
}

const spec = (await (await fetch("/openapi.json")).json()) as OpenApiDocument
const session = spec.paths["/session"]
if (!session?.post) throw new Error("The published specification has no POST /session operation.")
const operation = session.post

function SessionConsole() {
  const [result, setResult] = createSignal("")
  async function execute() {
    setResult("Sending request")
    try {
      const response = await fetch("/session", { method: "POST" })
      const description = operation.responses[response.status]?.description ?? response.statusText
      setResult(response.status + " " + description)
    } catch {
      setResult("Request failed. Try again.")
    }
  }
  return (
    <>
      <h1>{spec.info.title}</h1>
      <Collapsible>
        <CollapsibleTrigger>POST /session</CollapsibleTrigger>
        <CollapsiblePanel>
          <p>{operation.summary ?? operation.operationId}</p>
          <Button onClick={execute} pendingAnnouncement="Sending request">
            Execute
          </Button>
          <output aria-live="polite">{result()}</output>
        </CollapsiblePanel>
      </Collapsible>
      <p>
        <a href="/openapi.json">OpenAPI specification</a> ·{" "}
        <a href="/swagger/">Open in Swagger UI</a>
      </p>
    </>
  )
}
render(SessionConsole, document.querySelector("main")!)

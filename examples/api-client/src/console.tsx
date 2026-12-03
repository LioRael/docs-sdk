import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"

const spec = await (await fetch("/openapi.json")).json()
const operation = spec.paths["/session"]?.post
if (!operation) throw new Error("The published specification has no POST /session operation.")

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

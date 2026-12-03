import { Steps } from "@docs-sdk-dev/solid/content"
import "./demo.css"

export function StepsExample(props: { start?: number; firstTitle?: string }) {
  return (
    <div class="framework-demo">
      <Steps.Root start={Math.trunc(props.start ?? 1)}>
        <Steps.Item>
          <Steps.Title>{props.firstTitle ?? "Capture"}</Steps.Title>
          <p>Read the project inputs.</p>
        </Steps.Item>
        <Steps.Item>
          <Steps.Title>Publish</Steps.Title>
          <p>Write the documentation artifacts.</p>
        </Steps.Item>
      </Steps.Root>
    </div>
  )
}

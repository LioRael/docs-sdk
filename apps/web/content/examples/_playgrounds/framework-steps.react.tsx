/** @jsxImportSource react */
"use client"

import { Steps } from "@docs-sdk-dev/react/content/client"
import "./framework-steps.css"

export function StepsExample(props: { start?: number; firstTitle?: string }) {
  return (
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
  )
}

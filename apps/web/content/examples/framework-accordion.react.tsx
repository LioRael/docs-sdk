/** @jsxImportSource react */
"use client"

import { Accordion } from "@docs-sdk-dev/react/content/client"

export default function AccordionExample() {
  return (
    <Accordion.Root defaultValue={["capture"]} multiple>
      <Accordion.Item value="capture">
        <Accordion.Header>
          <Accordion.Trigger>Capture</Accordion.Trigger>
        </Accordion.Header>
        <Accordion.Panel>Read the source files and declared dependencies.</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item value="publish">
        <Accordion.Header>
          <Accordion.Trigger>Publish</Accordion.Trigger>
        </Accordion.Header>
        <Accordion.Panel>Write the manifest and its verified artifacts.</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  )
}

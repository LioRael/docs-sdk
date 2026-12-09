/** @jsxImportSource react */
"use client"

import { Cards } from "@docs-sdk-dev/react/content/client"

export default function CardsExample() {
  return (
    <Cards.Root>
      <Cards.Item>
        <Cards.Link href="/framework/components/code/code-block/">Code Block</Cards.Link>
        <p>Show the source of a single file.</p>
      </Cards.Item>
      <Cards.Item>
        <Cards.Link href="/framework/components/disclosure/tabs/">Tabs</Cards.Link>
        <p>Group alternative instructions.</p>
      </Cards.Item>
    </Cards.Root>
  )
}

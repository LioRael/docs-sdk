/** @jsxImportSource react */
"use client"

import { Reference } from "@docs-sdk-dev/react/content/client"

const destinations = {
  Hosts: "/framework/hosts/",
  Components: "/framework/components/",
} as const

export function PlaygroundExample(props: {
  label: string
  destination: keyof typeof destinations
}) {
  return (
    <Reference.Link href={destinations[props.destination]}>
      {props.label || "Read the guide"}
    </Reference.Link>
  )
}

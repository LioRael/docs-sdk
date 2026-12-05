/** @jsxImportSource react */
"use client"

import { Table } from "@docs-sdk-dev/react/content/client"
import "./demo.css"

export function TableExample() {
  return (
    <div className="framework-demo">
      <Table.Root data-docs-table="">
        <caption>Publication files</caption>
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell scope="col">File</Table.HeaderCell>
            <Table.HeaderCell scope="col">Use</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          <Table.Row>
            <Table.Cell>manifest.json</Table.Cell>
            <Table.Cell>Resolve documents by identity.</Table.Cell>
          </Table.Row>
          <Table.Row>
            <Table.Cell>search.json</Table.Cell>
            <Table.Cell>Find sections by text.</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
    </div>
  )
}

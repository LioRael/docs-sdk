/** @jsxImportSource react */
"use client"

import { TypeTable } from "@docs-sdk-dev/react/content/client"

export default function TypeTableExample() {
  return (
    <TypeTable.Root role="table">
      <caption>Example request options</caption>
      <TypeTable.Header>
        <TypeTable.Row role="row">
          <TypeTable.HeaderCell scope="col" role="columnheader">
            Option
          </TypeTable.HeaderCell>
          <TypeTable.HeaderCell scope="col" role="columnheader">
            Type
          </TypeTable.HeaderCell>
          <TypeTable.HeaderCell scope="col" role="columnheader">
            Description
          </TypeTable.HeaderCell>
        </TypeTable.Row>
      </TypeTable.Header>
      <TypeTable.Body>
        <TypeTable.Row role="row">
          <TypeTable.HeaderCell scope="row" role="rowheader" data-docs-type-field="name">
            <code>signal</code>
          </TypeTable.HeaderCell>
          <TypeTable.Cell role="cell" data-docs-type-field="type">
            <code>AbortSignal</code>
          </TypeTable.Cell>
          <TypeTable.Cell role="cell" data-docs-type-field="description">
            Cancels a pending request.
          </TypeTable.Cell>
        </TypeTable.Row>
      </TypeTable.Body>
    </TypeTable.Root>
  )
}

/** @jsxImportSource react */
"use client"

import { FileList } from "@docs-sdk-dev/react/content/client"

export default function FileListExample() {
  return (
    <FileList.Root>
      <FileList.Node>
        <FileList.Branch open>
          <FileList.Label>content</FileList.Label>
          <FileList.Children>
            <FileList.Node>
              <FileList.Branch>
                <FileList.Label>guides</FileList.Label>
                <FileList.Children>
                  <FileList.Node>install.mdx</FileList.Node>
                </FileList.Children>
              </FileList.Branch>
            </FileList.Node>
            <FileList.Node>index.mdx</FileList.Node>
          </FileList.Children>
        </FileList.Branch>
      </FileList.Node>
      <FileList.Node>
        <code>docs.config.ts</code>
      </FileList.Node>
    </FileList.Root>
  )
}

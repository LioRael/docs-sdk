import { FileList } from "@docs-sdk-dev/solid/content"

export default function FileListExample() {
  return (
    <FileList.Root>
      <FileList.Node>
        <FileList.Branch open>
          <FileList.Label>content</FileList.Label>
          <FileList.Children>
            <FileList.Node>
              <code>docs.config.ts</code>
            </FileList.Node>
          </FileList.Children>
        </FileList.Branch>
      </FileList.Node>
    </FileList.Root>
  )
}

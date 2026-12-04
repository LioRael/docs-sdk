import { content } from "@docs-sdk-dev/core/content"
import { Content, type NativePageProps } from "@docs-sdk-dev/react/server"
import { AuthorCounter, PublishedGuideForm } from "./_components/author-counter"
import { status } from "./_components/author-server"

export const meta = {
  title: "Next native authoring",
  description: "A server page with a client interaction.",
}
export const body = content.group([
  content.heading("Portable setup"),
  content.paragraph("Install the universal authoring fixture."),
])

export default function NativeAuthor({ document, children }: NativePageProps) {
  return (
    <div data-native-route={document.route}>
      <h1>{document.title}</h1>
      <p>{status()}</p>
      {children}
      <Content
        content={content.group([content.paragraph("Extra presentation notes.")])}
        document={document}
      />
      <AuthorCounter />
      <PublishedGuideForm />
    </div>
  )
}

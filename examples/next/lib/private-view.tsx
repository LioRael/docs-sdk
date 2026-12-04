import "server-only"

import type { NativePageProps } from "@docs-sdk-dev/react/server"

export default function PrivateView({ document, children }: NativePageProps) {
  return (
    <div data-private-author-view="">
      <h1>{document.title}</h1>
      {children}
    </div>
  )
}

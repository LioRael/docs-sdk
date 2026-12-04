"use server"

import { openPublicDocs } from "../../../../lib/public-docs"

export async function readPublishedGuide(_previous: string, form: FormData): Promise<string> {
  const guide = form.get("guide")
  if (guide !== "start" && guide !== "reference") return "Choose a published guide."
  const { manifest } = await openPublicDocs()
  const page = manifest.documents.find(({ route }) => route === "/guide/" + guide + "/")
  return page ? "Read on the server: " + page.title : "Publication unavailable."
}

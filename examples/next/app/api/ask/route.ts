import { docs } from "../../../lib/docs"

// A stand-in for a model call, so the example runs without an API key: it answers with the sections that match.
// A real site writes the answer from these sections with the model of its choice.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { question?: unknown }
  const question = typeof body.question === "string" ? body.question.trim() : ""
  if (!question || question.length > 500)
    return Response.json({ error: "Ask a question of 1 to 500 characters." }, { status: 400 })
  const view = await docs.forRequest(request)
  const hits = await (view.runtime?.search(question, { limit: 3 }) ??
    view.search(question, { limit: 3 }))
  return Response.json({
    answer: hits.length
      ? `These sections match “${question}”.`
      : "No section of this documentation matches that question.",
    sources: hits.map(({ title, heading, route }) => ({ title, heading, route })),
  })
}

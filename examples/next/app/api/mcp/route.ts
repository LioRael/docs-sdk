import { docs } from "../../../lib/docs"

export async function POST(request: Request) {
  return (await docs.forRequest(request)).mcp()
}

export { POST as GET, POST as DELETE }

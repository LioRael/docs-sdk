import { docs } from "../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return docs.getResourceAsset((await params).path, request)
}

export { GET as HEAD }

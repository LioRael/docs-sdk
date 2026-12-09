import { docs } from "../../lib/docs"

export function GET(request: Request, { params }: { params: { path: string[] } }) {
  return docs.getResourceAsset(params.path, request)
}

export { GET as HEAD }

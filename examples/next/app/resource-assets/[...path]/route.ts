import { docs } from "../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const published = await docs.getResourceAsset(path, request)
  if (published.status !== 404) return published
  return (await docs.forRequest(request)).getResourceAsset(path)
}

export { GET as HEAD }

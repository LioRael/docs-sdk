import { docs } from "../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const view = await docs.forRequest(request)
  return view.getAsset("protected-assets/" + path.join("/"))
}

export { GET as HEAD }

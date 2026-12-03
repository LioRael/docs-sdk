import { docs } from "../../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ asset: string }> }) {
  return docs.getDiscoveryAsset((await params).asset, request)
}

export const HEAD = GET

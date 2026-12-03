import { docs } from "../../../../lib/docs.js"

export async function GET(request, { params }) {
  return docs.getDiscoveryAsset((await params).asset, request)
}

export const HEAD = GET

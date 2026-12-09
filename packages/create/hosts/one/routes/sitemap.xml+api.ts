import { docs } from "../lib/docs"

export function GET(request: Request) {
  return docs.getDiscoveryAsset("sitemap.xml", request)
}

export { GET as HEAD }

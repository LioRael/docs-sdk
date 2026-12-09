import { docs } from "../lib/docs"

export function GET(request: Request) {
  return docs.getDiscoveryAsset("robots.txt", request)
}

export { GET as HEAD }

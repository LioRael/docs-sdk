import { docs } from "../../../lib/docs.js"

export async function GET(request, { params }) {
  return docs.getResourceAsset((await params).path, request)
}

export { GET as HEAD }

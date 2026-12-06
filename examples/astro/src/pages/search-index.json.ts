import type { APIRoute } from "astro"
import { publicSearchIndex } from "../publication"

export const GET: APIRoute = () =>
  publicSearchIndex ? Response.json(publicSearchIndex) : new Response(null, { status: 404 })

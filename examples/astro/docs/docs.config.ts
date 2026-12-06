import { access } from "./docs.access.js"

export default {
  ...(process.env.DOCS_ASTRO_PRIVATE === "1" && { access }),
  site: { title: "Field guide", url: "https://example.test/handbook/" },
}

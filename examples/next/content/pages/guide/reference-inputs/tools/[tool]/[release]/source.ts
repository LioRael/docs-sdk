import { inlineSource } from "@docs-sdk-dev/core/sources"

export default inlineSource(({ routeParameters }) => {
  if (routeParameters.tool === "weather-kit") return [{ id: "v1", title: "Version 1", data: {} }]
  if (routeParameters.tool === "survey") return [{ id: "v2", title: "Version 2", data: {} }]
  throw new Error("Unknown tool: " + routeParameters.tool)
})

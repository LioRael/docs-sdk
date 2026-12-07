import { inlineSource } from "@docs-sdk-dev/core/sources"

export default inlineSource(() => [
  {
    id: "pressure-standard",
    title: "Pressure Standard",
    data: {
      params: { instrument: { key: "pressure-meter", slug: "pressure" }, calibration: "standard" },
    },
  },
  {
    id: "wind-extended",
    title: "Wind Extended",
    data: { params: { instrument: "wind", calibration: "extended" } },
  },
])

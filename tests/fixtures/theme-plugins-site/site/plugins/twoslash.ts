import { twoslash } from "@docs-sdk-dev/site/plugins/twoslash"
import type { CodeAnnotator } from "@docs-sdk-dev/core"

const types = twoslash()
const annotateCode: CodeAnnotator = block => {
  const result = types.annotateCode!(block)
  if (!result?.code.includes('name: "Ada"')) return result
  const start = result.code.indexOf('"Ada"')
  return {
    ...result,
    notes: [
      {start, length:5, text:"A quoted name."},
      {start:start+1,length:3,text:"Example reader <Ada>."},
    ]
  }
}
export default {annotateCode}

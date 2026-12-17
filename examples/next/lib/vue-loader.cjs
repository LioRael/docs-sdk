const { parse, compileScript } = require("@vue/compiler-sfc")

/**
 * @this {{ resourcePath: string, mode: string }}
 * @param {string} source
 */
module.exports = function (source) {
  const { descriptor, errors } = parse(source, { filename: this.resourcePath })
  if (errors.length) throw new Error(errors.map(String).join("\n"))
  return compileScript(descriptor, {
    id: this.resourcePath,
    inlineTemplate: true,
    isProd: this.mode === "production",
  }).content
}

const { compile } = require("svelte/compiler")

module.exports = function (source) {
  const { js } = compile(source, {
    filename: this.resourcePath,
    generate: "client",
    css: "injected",
  })
  return js.code
}
